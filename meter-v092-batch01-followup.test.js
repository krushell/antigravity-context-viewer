'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const core = require('./meter-core');
const mainMod = require('./meter-main');

const RENDERER_SOURCE = fs.readFileSync(path.join(__dirname, 'meter-renderer.js'), 'utf8');
const I18N_SOURCE = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'i18n.js'), 'utf8');
const TPL_SOURCE = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'template.html'), 'utf8');

/**
 * 构建带真实 Antigravity 宿主设置 DOM 与 Shadow DOM 支持的轻量渲染器测试夹具。
 */
function createBatch01Harness(options = {}) {
  const shadowElements = new Map();
  const docElements = new Map();
  const docListeners = new Map();
  const bodyChildren = [];
  const headChildren = [];
  const savedSettingsPayloads = [];
  const accountsActionCalls = [];
  const overviewQueue = [...(options.overviewQueue || [])];
  let activeOverview = options.initialOverview || null;
  let storedSettings = {
    ok: true,
    uiPreferences: {
      panelLanguage: 'zh-CN',
      themeMode: 'dark',
      allowBetaUpdates: false,
      nextPromptEnabled: false,
      ...(options.initialUiPrefs || {})
    }
  };

  function makeNode(tag = 'div') {
    const attrs = new Map();
    const listeners = new Map();
    const styleProps = new Map();
    let _innerHtml = '';
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      parentElement: null,
      hidden: false,
      disabled: false,
      checked: false,
      value: '',
      textContent: '',
      title: '',
      tabIndex: 0,
      scrollTop: 0,
      isConnected: true,
      shadowRoot: null,
      style: {
        display: '',
        visibility: '',
        left: '',
        top: '',
        right: '',
        bottom: '',
        opacity: '',
        pointerEvents: '',
        width: '',
        height: '',
        setProperty(k, v) {
          styleProps.set(k, String(v));
          if (k === 'display') this.display = String(v);
        },
        removeProperty(k) {
          styleProps.delete(k);
          if (k === 'display') this.display = '';
        },
        getPropertyValue(k) {
          if (styleProps.has(k)) return styleProps.get(k);
          return k === 'display' ? this.display : '';
        }
      },
      get id() { return attrs.get('id') || ''; },
      set id(v) {
        const prev = attrs.get('id');
        if (prev && docElements.get(prev) === node) docElements.delete(prev);
        attrs.set('id', String(v || ''));
        if (v) docElements.set(String(v), node);
      },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v || '')); },
      classList: {
        add(...cs) {
          const list = (attrs.get('class') || '').split(/\s+/).filter(Boolean);
          for (const c of cs) if (c && !list.includes(c)) list.push(c);
          attrs.set('class', list.join(' '));
        },
        remove(...cs) {
          const list = (attrs.get('class') || '').split(/\s+/).filter((x) => x && !cs.includes(x));
          attrs.set('class', list.join(' '));
        },
        contains(c) {
          return (attrs.get('class') || '').split(/\s+/).includes(c);
        },
        toggle(c, force) {
          const has = this.contains(c);
          const next = force !== undefined ? Boolean(force) : !has;
          if (next) this.add(c);
          else this.remove(c);
          return next;
        }
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id' && v) docElements.set(String(v), node);
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        if (k === 'id') {
          const prev = attrs.get('id');
          if (prev && docElements.get(prev) === node) docElements.delete(prev);
        }
        attrs.delete(k);
      },
      appendChild(child) {
        if (!child) return child;
        if (child.parentElement && typeof child.remove === 'function') child.remove();
        child.parentElement = node;
        child.isConnected = true;
        node.children.push(child);
        if (child.id && (node.getRootNode?.() === shadowRoot || node._inShadow)) {
          shadowElements.set(child.id, child);
        }
        return child;
      },
      prepend(...items) {
        for (let i = items.length - 1; i >= 0; i--) {
          const child = items[i];
          if (!child) continue;
          if (child.parentElement && typeof child.remove === 'function') child.remove();
          child.parentElement = node;
          child.isConnected = true;
          node.children.unshift(child);
        }
      },
      after(...items) {
        if (!node.parentElement) return;
        for (const it of items) {
          if (!it) continue;
          if (it.parentElement && typeof it.remove === 'function') it.remove();
          const idx = node.parentElement.children.indexOf(node);
          it.parentElement = node.parentElement;
          it.isConnected = true;
          node.parentElement.children.splice(idx + 1, 0, it);
        }
      },
      remove() {
        if (node.parentElement && Array.isArray(node.parentElement.children)) {
          const idx = node.parentElement.children.indexOf(node);
          if (idx >= 0) node.parentElement.children.splice(idx, 1);
        }
        node.parentElement = null;
        node.isConnected = false;
      },
      replaceChildren(...items) {
        node.children = [];
        for (const it of items) if (it && typeof it !== 'string') node.appendChild(it);
      },
      contains(target) {
        if (!target) return false;
        if (target === node) return true;
        return node.children.some((c) => c === target || c.contains?.(target));
      },
      closest(sel) {
        let cur = node;
        while (cur) {
          if (matchesSel(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of (n.children || [])) {
            if (matchesSel(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(node);
        return out;
      },
      querySelector(sel) {
        return node.querySelectorAll(sel)[0] || null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const arr = listeners.get(type);
        if (!arr) return;
        const idx = arr.indexOf(fn);
        if (idx >= 0) arr.splice(idx, 1);
      },
      dispatchEvent(ev = {}) {
        const evt = typeof ev === 'string' ? { type: ev } : { ...ev };
        if (!evt.target) evt.target = node;
        if (!evt.currentTarget) evt.currentTarget = node;
        if (!evt.preventDefault) evt.preventDefault = () => { };
        if (!evt.stopPropagation) evt.stopPropagation = () => { };
        let cur = node;
        while (cur) {
          const fns = cur._listenersMap?.get(evt.type) || [];
          for (const fn of [...fns]) fn(evt);
          cur = cur.parentElement;
        }
      },
      click() {
        node.dispatchEvent({ type: 'click', target: node });
      },
      trigger(type, extra = {}) {
        node.dispatchEvent({ type, target: node, ...extra });
      },
      focus() { },
      scrollIntoView() { },
      attachShadow() {
        const sr = makeNode('shadow-root');
        sr.host = node;
        sr.getElementById = (id) => {
          const found = findById(sr, id);
          return found || null;
        };
        node.shadowRoot = sr;
        return sr;
      },
      getRootNode() {
        let cur = node;
        while (cur.parentElement) cur = cur.parentElement;
        return cur;
      },
      get firstElementChild() {
        return Array.isArray(node.children) && node.children.length > 0 ? node.children[0] : null;
      },
      get nextElementSibling() {
        if (!node.parentElement || !Array.isArray(node.parentElement.children)) return null;
        const idx = node.parentElement.children.indexOf(node);
        return idx >= 0 && idx + 1 < node.parentElement.children.length ? node.parentElement.children[idx + 1] : null;
      },
      get previousElementSibling() {
        if (!node.parentElement || !Array.isArray(node.parentElement.children)) return null;
        const idx = node.parentElement.children.indexOf(node);
        return idx > 0 ? node.parentElement.children[idx - 1] : null;
      },
      get innerHTML() { return _innerHtml; },
      set innerHTML(val) {
        _innerHtml = String(val || '');
        if (!val) {
          node.children = [];
        } else if (/<[a-z0-9-][^>]*\bid="/i.test(_innerHtml)) {
          node.children = [];
          let nsRoot = null;
          for (const m of _innerHtml.matchAll(/<(section|button|div|span|h1|h2|p|input|select|label|header)\b([^>]*)>/gi)) {
            const rawAttrs = m[2] || '';
            const idMatch = rawAttrs.match(/\bid="([^"]+)"/i);
            const hasNsAttr = /\bdata-ag-ns-(seg|switch|select|input|action|color)\b/i.test(rawAttrs);
            if (!idMatch && !hasNsAttr) continue;
            const sub = makeNode(m[1]);
            if (idMatch) sub.id = idMatch[1];
            for (const am of rawAttrs.matchAll(/\b(data-[a-z0-9-]+|role|type|aria-[a-z-]+)="([^"]*)"/gi)) {
              sub.setAttribute(am[1], am[2]);
            }
            if (sub.id === 'ag-ns-root') {
              nsRoot = sub;
              node.appendChild(sub);
            } else if (nsRoot) {
              nsRoot.appendChild(sub);
            } else {
              node.appendChild(sub);
            }
          }
        }
      },
      getBoundingClientRect() {
        return { left: 20, top: 20, width: 320, height: 48, right: 340, bottom: 68 };
      },
      _listenersMap: listeners
    };
    return node;
  }

  function findById(root, id) {
    if (!root || !id) return null;
    for (const c of (root.children || [])) {
      if (c.id === id) return c;
      const deep = findById(c, id);
      if (deep) return deep;
    }
    return null;
  }

  function matchesSel(node, sel) {
    if (!node || !sel) return false;
    const parts = String(sel).split(',').map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (p === '.relative.flex.w-full.h-full') {
        if (node.classList?.contains('relative') && node.classList?.contains('flex') && node.classList?.contains('w-full') && node.classList?.contains('h-full')) return true;
        continue;
      }
      if (p === '[data-testid="settings-sidebar"]') {
        if (node.getAttribute?.('data-testid') === 'settings-sidebar') return true;
        continue;
      }
      if (p === '[data-settings-content-pane="true"]') {
        if (node.getAttribute?.('data-settings-content-pane') === 'true') return true;
        continue;
      }
      if (p === '[role="dialog"]') {
        if (node.getAttribute?.('role') === 'dialog') return true;
        continue;
      }
      if (p === '[role="tab"]') {
        if (node.getAttribute?.('role') === 'tab') return true;
        continue;
      }
      if (p === 'button[id^="settings-nav-item-"]') {
        if (node.tagName === 'BUTTON' && String(node.id || '').startsWith('settings-nav-item-')) return true;
        continue;
      }
      if (p === 'button[data-testid^="settings-nav-item-"]') {
        if (node.tagName === 'BUTTON' && String(node.getAttribute?.('data-testid') || '').startsWith('settings-nav-item-')) return true;
        continue;
      }
      const attrOnly = p.match(/^\[([a-z0-9-]+)\]$/i);
      if (attrOnly) {
        if (node.hasAttribute?.(attrOnly[1])) return true;
        continue;
      }
      const attrEq = p.match(/^\[([a-z0-9-]+)="([^"]*)"\]$/i);
      if (attrEq) {
        if (node.getAttribute?.(attrEq[1]) === attrEq[2]) return true;
        continue;
      }
      if (p.startsWith('#') && node.id === p.slice(1)) return true;
      if (p.startsWith('.') && node.classList?.contains(p.slice(1))) return true;
      if (p === 'button' && node.tagName === 'BUTTON') return true;
    }
    return false;
  }

  // 解析真实 template.html 的结构树，确保测试针对真实控件 ID 与关系运行
  const shadowRoot = makeNode('shadow-root');
  function buildTemplateTreeIntoShadow() {
    const bodyBtnCloseRe = /<([a-z0-9-]+)([^>]*?)\b(id="([^"]+)"[^>]*)?>/gi;
    const ensureEl = (id, tag = 'div', attrs = {}) => {
      if (shadowElements.has(id)) return shadowElements.get(id);
      const n = makeNode(tag);
      n.id = id;
      n._inShadow = true;
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') n.className = v;
        else if (k === 'hidden') n.hidden = Boolean(v);
        else n.setAttribute(k, v);
      }
      shadowElements.set(id, n);
      shadowRoot.appendChild(n);
      return n;
    };

    // 从 template.html 提取所有 id 建立兜底节点
    for (const m of TPL_SOURCE.matchAll(/<([a-z0-9-]+)([^>]*?)\bid="([^"]+)"([^>]*)>/gi)) {
      const attrsStr = (m[2] || '') + ' ' + (m[4] || '');
      const clsMatch = attrsStr.match(/\bclass="([^"]*)"/i);
      const hiddenAttr = /\bhidden\b/i.test(attrsStr);
      const roleMatch = attrsStr.match(/\brole="([^"]*)"/i);
      const dataTabMatch = attrsStr.match(/\bdata-ctx-tab="([^"]*)"/i);
      const n = ensureEl(m[3], m[1], {
        ...(clsMatch ? { class: clsMatch[1] } : {}),
        ...(hiddenAttr ? { hidden: true } : {}),
        ...(roleMatch ? { role: roleMatch[1] } : {})
      });
      if (dataTabMatch) n.setAttribute('data-ctx-tab', dataTabMatch[1]);
      if (m[1].toLowerCase() === 'input') {
        const typeM = attrsStr.match(/\btype="([^"]*)"/i);
        if (typeM) n.type = typeM[1];
      }
    }

    // 精确建立关键父子关系以便测试移动工作区、折叠与标签栏顺序
    const panel = ensureEl('panel', 'section');
    const ctxTabsBar = ensureEl('ctx-tabs-bar', 'div');
    const tabs = ['session', 'speed', 'models', 'accounts'].map((k) => {
      const b = ensureEl(`tab-ctx-${k}`, 'button', { role: 'tab', class: 'ctx-tab' });
      b.setAttribute('data-ctx-tab', k);
      return b;
    });
    ctxTabsBar.replaceChildren(...tabs);
    panel.appendChild(ctxTabsBar);

    for (const k of ['session', 'speed', 'models', 'accounts', 'settings']) {
      panel.appendChild(ensureEl(`pane-ctx-${k}`, 'div'));
    }

    // 关键工作区和弹窗层级关系（对应真实 template.html）
    const paneSettings = ensureEl('pane-ctx-settings', 'div');
    const workspace = ensureEl('ag-cm-settings-workspace', 'div');
    const fallbackBanner = ensureEl('settings-fallback-banner', 'div');
    paneSettings.appendChild(fallbackBanner);
    paneSettings.appendChild(workspace);
    for (const cardId of [
      'settings-general-card', 'settings-display-card', 'settings-region-card',
      'settings-accounts-card', 'settings-unlock-card', 'settings-enhance-card',
      'settings-rehydrate-card', 'settings-update-card', 'settings-diag-card'
    ]) {
      workspace.appendChild(ensureEl(cardId, 'div'));
    }
    const acctCard = ensureEl('settings-accounts-card', 'div');
    for (const cid of [
      'chk-auto-switch-enabled', 'sel-auto-switch-pool', 'sel-auto-switch-metric',
      'sel-auto-switch-window', 'inp-auto-switch-threshold', 'auto-switch-candidates-list',
      'btn-save-auto-switch', 'auto-switch-save-status', 'auto-switch-status-pill', 'accounts-list'
    ]) {
      acctCard.appendChild(ensureEl(cid, cid.startsWith('chk') || cid.startsWith('inp') ? 'input' : 'div'));
    }
    const paneAccounts = ensureEl('pane-ctx-accounts', 'div');
    const secSwitch = ensureEl('ctx-accounts-switch-section', 'div');
    const secPools = ensureEl('ctx-shared-pools-section', 'div');
    paneAccounts.appendChild(secSwitch);
    paneAccounts.appendChild(secPools);
    for (const aid of [
      'btn-tab-acct-refresh', 'btn-tab-acct-oauth-add', 'ctx-acct-active-summary',
      'ctx-acct-feedback', 'ctx-accounts-list', 'ctx-autoswitch-summary-card',
      'ctx-autoswitch-status-pill', 'ctx-autoswitch-rule-summary', 'ctx-autoswitch-reason',
      'btn-ctx-open-autoswitch-rules'
    ]) {
      secSwitch.appendChild(ensureEl(aid, aid.startsWith('btn') ? 'button' : 'div'));
    }
    for (const pid of [
      'ctx-pools-account-tag', 'ctx-pools-updated-at', 'btn-ctx-pools-refresh',
      'ctx-pools-banner', 'ctx-pools-current-card', 'ctx-pools-cur-model',
      'ctx-pools-cur-reset', 'ctx-pools-cur-badges', 'ctx-pools-others-list', 'quota-compare-list'
    ]) {
      secPools.appendChild(ensureEl(pid, pid.startsWith('btn') ? 'button' : 'div'));
    }

    // 确认弹窗位于顶层 shadow 而不是 workspace 内部（验收重点）
    ensureEl('global-restart-modal', 'div', { hidden: true });
    ensureEl('account-remove-modal', 'div', { hidden: true });
    ensureEl('ctx-unlock-restart-modal', 'div', { hidden: true });

    // 让 ctx-tabs-bar 保留真实的源码 DOM 顺序检测
    void bodyBtnCloseRe;
  }

  buildTemplateTreeIntoShadow();

  const origShadowQsa = shadowRoot.querySelectorAll.bind(shadowRoot);
  const origShadowQs = shadowRoot.querySelector.bind(shadowRoot);
  Object.defineProperty(shadowRoot, 'innerHTML', {
    get: () => '',
    set: () => { },
    configurable: true
  });
  const host = makeNode('div');
  host.id = 'ag-context-meter';
  host.attachShadow = () => {
    shadowRoot.host = host;
    shadowRoot.getElementById = (id) => shadowElements.get(id) || findById(shadowRoot, id) || null;
    shadowRoot.querySelectorAll = (sel) => origShadowQsa(sel);
    shadowRoot.querySelector = (sel) => origShadowQs(sel);
    return shadowRoot;
  };

  const bodyNode = makeNode('body');
  bodyNode.children = bodyChildren;
  const headNode = makeNode('head');
  headNode.children = headChildren;
  const docEl = makeNode('html');
  docEl.appendChild(headNode);
  docEl.appendChild(bodyNode);

  const lStoreMap = new Map(Object.entries(options.initialLocalStorage || {}));
  let firstCreate = true;
  const sandbox = {
    core,
    __AGContextMeterCore: core,
    location: { protocol: 'https:', hostname: '127.0.0.1', pathname: '/c/batch01-followup-route' },
    localStorage: {
      getItem: (k) => (lStoreMap.has(k) ? lStoreMap.get(k) : null),
      setItem: (k, v) => lStoreMap.set(k, String(v)),
      removeItem: (k) => lStoreMap.delete(k)
    },
    navigator: { platform: 'Win32' },
    document: {
      hidden: false,
      head: headNode,
      body: bodyNode,
      documentElement: docEl,
      activeElement: null,
      createElement(tag) {
        if (firstCreate) {
          firstCreate = false;
          return host;
        }
        return makeNode(tag);
      },
      getElementById(id) {
        return findById(docEl, id) || null;
      },
      querySelectorAll(sel) {
        return docEl.querySelectorAll(sel);
      },
      querySelector(sel) {
        return docEl.querySelector(sel);
      },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        docListeners.get(type)?.delete(fn);
      },
      dispatchEvent(ev = {}) {
        const t = ev.type || ev;
        for (const fn of (docListeners.get(t) || [])) fn(ev);
      }
    },
    window: {
      innerWidth: 1280,
      innerHeight: 860,
      outerWidth: 1280,
      outerHeight: 860,
      __APP_CONFIG__: { csrfToken: 'batch01-csrf' },
      contextMeterAPI: {
        scan: async () => ({ ok: true, data: { session: null, scannedAt: Date.now() } }),
        getSettings: async () => ({ ...storedSettings }),
        saveSettings: async (payload) => {
          savedSettingsPayloads.push(payload);
          if (payload?.uiPreferences) {
            storedSettings.uiPreferences = { ...storedSettings.uiPreferences, ...payload.uiPreferences };
          }
          if (payload?.allowBetaUpdates !== undefined) storedSettings.uiPreferences.allowBetaUpdates = Boolean(payload.allowBetaUpdates);
          if (payload?.nextPromptEnabled !== undefined) storedSettings.uiPreferences.nextPromptEnabled = Boolean(payload.nextPromptEnabled);
          return { ok: true, ...storedSettings };
        },
        getRuntimeInfo: async () => ({ ok: true, backendVersion: '0.9.2', runtimeMode: 'installed' }),
        getQuota: async () => ({ ok: true, collectorVersion: '0.9.2', pools: [] }),
        getAccountsOverview: async () => {
          if (overviewQueue.length > 0) {
            const next = overviewQueue.shift();
            if (typeof next === 'function') return await next();
            activeOverview = next;
          }
          return activeOverview || { ok: true, accounts: [], autoSwitch: { enabled: false }, autoSwitchStatus: { state: 'off' } };
        },
        accountsAction: async (req) => {
          const action = req?.action;
          accountsActionCalls.push(req);
          if (typeof options.onAccountsAction === 'function') {
            const custom = await options.onAccountsAction(action, req);
            if (custom) return custom;
          }
          return { ok: true, overview: activeOverview };
        },
        openExternal: async () => ({ ok: true })
      },
      getComputedStyle: () => ({ backgroundColor: 'rgb(30, 30, 30)', color: 'rgb(220, 220, 220)' }),
      addEventListener() { },
      removeEventListener() { }
    },
    fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    AbortController,
    EventSource: undefined,
    WebSocket: undefined,
    MutationObserver: undefined,
    requestAnimationFrame: (fn) => { try { fn(); } catch { } return 1; },
    cancelAnimationFrame() { },
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval() { },
    URL,
    Blob: undefined,
    performance: { now: () => Date.now() },
    console
  };
  sandbox.globalThis = sandbox;
  sandbox.window.document = sandbox.document;
  sandbox.window.localStorage = sandbox.localStorage;
  sandbox.self = sandbox.window;

  vm.createContext(sandbox);
  vm.runInContext(RENDERER_SOURCE, sandbox);

  const flush = () => new Promise((r) => setTimeout(r, 15));

  function mountRealHostSettingsModal() {
    const dialog = makeNode('div');
    dialog.setAttribute('role', 'dialog');
    dialog.className = 'settings-modal-container';

    const headerBar = makeNode('div');
    const closeBtn = makeNode('button');
    closeBtn.setAttribute('aria-label', 'Close settings');
    closeBtn.textContent = '×';
    headerBar.appendChild(closeBtn);
    dialog.appendChild(headerBar);

    const splitRow = makeNode('div');
    splitRow.className = 'relative flex w-full h-full';

    const sidebar = makeNode('div');
    sidebar.setAttribute('data-testid', 'settings-sidebar');
    const listRoot = makeNode('div');

    // 第 1 组：常规大组（General, Editor, Browser）
    const groupGeneral = makeNode('div');
    groupGeneral.className = 'settings-group-general';
    const mkNavBtn = (id, label, active = false) => {
      const b = makeNode('button');
      b.id = `settings-nav-item-${id}`;
      b.textContent = label;
      b.setAttribute('aria-selected', active ? 'true' : 'false');
      b.setAttribute('data-active', active ? 'true' : 'false');
      if (active) b.classList.add('active', 'bg-accent');
      return b;
    };
    const btnGeneral = mkNavBtn('General', 'General', true);
    const btnEditor = mkNavBtn('Editor', 'Editor', false);
    const btnBrowser = mkNavBtn('Browser', 'Browser', false);
    groupGeneral.appendChild(btnGeneral);
    groupGeneral.appendChild(btnEditor);
    groupGeneral.appendChild(btnBrowser);

    // 第 2 组：账户大组（验证跨大组切换时高亮不重影且不误把组当右栏）
    const groupAccount = makeNode('div');
    groupAccount.className = 'settings-group-account';
    const btnAccount = mkNavBtn('Account', 'Account', false);
    groupAccount.appendChild(btnAccount);

    listRoot.appendChild(groupGeneral);
    listRoot.appendChild(groupAccount);
    sidebar.appendChild(listRoot);

    const rightPane = makeNode('div');
    rightPane.setAttribute('data-settings-content-pane', 'true');
    rightPane.className = 'flex-1 overflow-y-auto';
    rightPane.scrollTop = 140;
    const nativeGeneralContent = makeNode('div');
    nativeGeneralContent.id = 'native-general-content';
    nativeGeneralContent.textContent = 'Native General Settings Body';
    rightPane.appendChild(nativeGeneralContent);

    splitRow.appendChild(sidebar);
    splitRow.appendChild(rightPane);
    dialog.appendChild(splitRow);
    bodyNode.appendChild(dialog);

    const switchNativeTo = (name, text) => {
      for (const b of [btnGeneral, btnEditor, btnBrowser, btnAccount]) {
        b.classList.remove('active', 'bg-accent');
        b.setAttribute('aria-selected', 'false');
        b.setAttribute('data-active', 'false');
      }
      const cur = name === 'Browser' ? btnBrowser : name === 'Account' ? btnAccount : btnGeneral;
      cur.classList.add('active', 'bg-accent');
      cur.setAttribute('aria-selected', 'true');
      cur.setAttribute('data-active', 'true');
      nativeGeneralContent.textContent = text;
    };
    btnGeneral.addEventListener('click', () => switchNativeTo('General', 'Native General Settings Body'));
    btnBrowser.addEventListener('click', () => switchNativeTo('Browser', 'Native Browser Settings Body'));
    btnAccount.addEventListener('click', () => switchNativeTo('Account', 'Native Account Settings Body'));

    return {
      dialog,
      closeBtn,
      sidebar,
      splitRow,
      groupGeneral,
      groupAccount,
      btnGeneral,
      btnBrowser,
      btnAccount,
      rightPane,
      nativeGeneralContent
    };
  }

  return {
    sandbox,
    api: sandbox.__AGContextMeter,
    elements: shadowElements,
    docElements,
    makeNode,
    bodyNode,
    mountRealHostSettingsModal,
    savedSettingsPayloads,
    accountsActionCalls,
    getStoredSettings: () => storedSettings,
    getActiveOverview: () => activeOverview,
    setActiveOverview: (ov) => { activeOverview = ov; },
    flush
  };
}

test('第 1 项：宿主设置真实结构独立 Context Meter 页、右侧保存读回、原生恢复与降级横幅', async () => {
  const h = createBatch01Harness();
  try {
    await h.api.restoreSettingsForTest();
    const modal = h.mountRealHostSettingsModal();
    assert.equal(h.api.syncHostSettingsForTest(), true, '应准确识别真实 settings-sidebar 与右栏 splitRow');

    // 验证导航插在 Browser 后，而非 Account 大组，且移除旧回跳按钮
    const navBtn = h.docElements.get('ag-cm-host-settings-nav');
    assert.ok(navBtn, '左侧导航必须插入 Context Meter 独立入口');
    assert.equal(navBtn.parentElement, modal.groupGeneral);
    const generalChildren = modal.groupGeneral.children;
    assert.equal(generalChildren.indexOf(navBtn), generalChildren.indexOf(modal.btnBrowser) + 1);
    assert.equal(modal.closeBtn.hidden, false, '右上角原生关闭按钮绝不能被隐藏');

    // 点开 Context Meter 独立页
    h.api.openContextSettingsForTest({ section: 'general' });
    await h.flush();

    const routeState = h.api.getSettingsRouteStateForTest();
    assert.equal(routeState.mode, 'host');
    assert.equal(routeState.reason, 'matched_settings_sidebar_splitrow');
    assert.equal(navBtn.getAttribute('data-active'), 'true');
    assert.equal(navBtn.getAttribute('aria-selected'), 'true');
    assert.equal(modal.btnGeneral.getAttribute('aria-selected'), 'false', '原生导航高亮必须消退');
    assert.equal(modal.nativeGeneralContent.hidden, true, '原生右侧内容在 Context Meter 页下应隐藏');

    // 验证原生设置页挂载于右栏 Shadow DOM，且移除了旧跳回看板按钮 ag-hs-btn-open-settings
    const hsState = h.api.getHostSettingsStateForTest();
    assert.equal(hsState.mounted, true);
    assert.equal(hsState.selected, true);
    assert.equal(hsState.nativeSettingsPageReady, true);
    assert.equal(hsState.hasShadowRoot, true);
    const workspace = h.elements.get('ag-cm-settings-workspace');
    assert.equal(modal.rightPane.querySelector('#ag-hs-btn-open-settings'), null, '不得再渲染跳回插件看板的旧按钮');

    // 确认弹窗位于顶层 shadow 而不是被吞进宿主右栏内部
    assert.notEqual(h.elements.get('global-restart-modal').parentElement, workspace);

    // 在右侧真实控件（#ag-cm-host-settings-page Shadow DOM 内 #ag-ns-sw-betaChannel）直接修改并保存，再切回原生与重开读回
    const hostPage = modal.rightPane.querySelector('#ag-cm-host-settings-page');
    assert.ok(hostPage?.shadowRoot, '右侧设置容器必须创建 Shadow DOM');
    const swBeta = hostPage.shadowRoot.getElementById('ag-ns-sw-betaChannel');
    assert.ok(swBeta, '右侧设置 Shadow DOM 内必须包含 #ag-ns-sw-betaChannel');
    swBeta.click();
    await h.flush();
    assert.ok(h.savedSettingsPayloads.some((p) => p.allowBetaUpdates === true || p.uiPreferences?.allowBetaUpdates === true));

    // 切回跨组原生导航 Account，确认原生右栏恢复、scrollTop 保留、Context Meter 取消高亮
    modal.btnAccount.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, false);
    assert.equal(modal.nativeGeneralContent.hidden, false);
    assert.equal(modal.rightPane.scrollTop, 140);
    assert.equal(navBtn.getAttribute('data-active'), 'false');
    assert.equal(navBtn.getAttribute('aria-selected'), 'false');
    assert.equal(modal.btnAccount.getAttribute('aria-selected'), 'true');

    // 验证 Browser -> Context Meter -> Account -> Context Meter 连续往返与右栏 DOM 重建后重绑定
    modal.btnBrowser.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, false);
    assert.equal(modal.btnBrowser.getAttribute('aria-selected'), 'true');

    // 模拟宿主框架重绘右栏节点（替换 rightPane），再点 Context Meter
    const replacedPane = h.makeNode('div');
    replacedPane.setAttribute('data-settings-content-pane', 'true');
    replacedPane.className = 'flex-1 overflow-y-auto';
    const freshNativeBody = h.makeNode('div');
    freshNativeBody.id = 'native-replaced-body';
    freshNativeBody.textContent = 'Rebuilt Models Content';
    replacedPane.appendChild(freshNativeBody);
    modal.rightPane.remove();
    modal.splitRow.appendChild(replacedPane);

    navBtn.click();
    await h.flush();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, true);
    assert.equal(navBtn.getAttribute('data-active'), 'true');
    assert.equal(navBtn.getAttribute('aria-selected'), 'true');
    assert.equal(modal.btnBrowser.getAttribute('aria-selected'), 'false', '切回 Context Meter 时上一次原生导航选中态必须消退');
    assert.equal(freshNativeBody.hidden, true, '新替换右栏中的原生内容节点必须被隐藏');
    assert.ok(replacedPane.querySelector('#ag-cm-host-settings-page'), '必须重新挂载或绑定到新右栏节点');
    modal.rightPane = replacedPane;
    modal.nativeGeneralContent = freshNativeBody;

    // 模拟重开读回：重置当前表单值后经 restoreSettingsForTest() 从持久化读取并重新进入 Context Meter 核对
    await h.api.restoreSettingsForTest();
    h.api.openContextSettingsForTest({ section: 'settings-update-card' });
    await h.flush();
    assert.equal(h.api.getUpdateStateForTest().allowBetaUpdates, true, '重新读回必须恢复已保存更新通道状态');
    assert.equal(hostPage.shadowRoot.getElementById('ag-ns-sw-betaChannel').getAttribute('aria-checked'), 'true', '右侧页重新打开必须显示已保存开关值');

    // 卸载宿主设置模态框 -> 降级到面板内置 #pane-ctx-settings 并显式说明原因
    modal.dialog.remove();
    h.api.openContextSettingsForTest({ section: 'general' });
    await h.flush();
    const fallbackRoute = h.api.getSettingsRouteStateForTest();
    assert.equal(fallbackRoute.mode, 'fallback');
    assert.ok(fallbackRoute.reason);
    assert.equal(h.elements.get('pane-ctx-settings').hidden, false);
    assert.equal(h.elements.get('settings-fallback-banner').hidden, false);
    assert.ok(String(h.elements.get('settings-fallback-reason-text').textContent || '').length > 5);
  } finally {
    h.api.dispose();
  }
});

test('v0.9.3 实机返工回归：2.35.1 VX外层包装导航零重建与旧节点重绑、Windows独立菜单栏拖拽与dialog重启弹窗', async () => {
  // 1. P0-1: 真实 Antigravity 2.35.1 DOM（div.relative.group/nav-item.mx-2 包裹 button[data-testid="settings-nav-item-Browser"]）
  const h = createBatch01Harness();
  try {
    await h.api.restoreSettingsForTest();

    const modal = h.makeNode('div');
    modal.className = 'settings-modal-container';
    modal.setAttribute('role', 'dialog');
    const splitRow = h.makeNode('div');
    splitRow.className = 'relative flex w-full h-full';

    const sidebar = h.makeNode('div');
    sidebar.setAttribute('data-testid', 'settings-sidebar');
    const listRoot = h.makeNode('div');
    const groupGeneral = h.makeNode('div');
    groupGeneral.className = 'flex flex-col gap-0.5';

    const makeVxItem = (name, active = false) => {
      const wrap = h.makeNode('div');
      wrap.className = 'relative group/nav-item mx-2';
      const btn = h.makeNode('button');
      btn.setAttribute('data-testid', `settings-nav-item-${name}`);
      btn.className = active ? 'flex items-center w-full bg-sidebar-secondary' : 'flex items-center w-full hover:bg-sidebar-muted';
      btn.textContent = name;
      wrap.appendChild(btn);
      return { wrap, btn };
    };
    const itemGeneral = makeVxItem('General', true);
    const itemBrowser = makeVxItem('Browser', false);
    // 预埋一个未绑定当前控制器的僵尸旧导航节点，验证 syncModalMount 会替换并重新绑定
    const staleWrap = h.makeNode('div');
    staleWrap.setAttribute('data-ag-hs-nav-wrapper', 'true');
    const staleBtn = h.makeNode('button');
    staleBtn.id = 'ag-cm-host-settings-nav';
    staleBtn.textContent = 'Stale Context Meter';
    staleWrap.appendChild(staleBtn);

    groupGeneral.appendChild(itemGeneral.wrap);
    groupGeneral.appendChild(itemBrowser.wrap);
    groupGeneral.appendChild(staleWrap);
    listRoot.appendChild(groupGeneral);
    sidebar.appendChild(listRoot);

    const rightPane = h.makeNode('div');
    rightPane.className = 'relative w-full h-full flex-1 flex flex-col';
    const nativeGeneral = h.makeNode('div');
    nativeGeneral.id = 'native-general-pane';
    nativeGeneral.textContent = 'General';
    rightPane.appendChild(nativeGeneral);

    splitRow.appendChild(sidebar);
    splitRow.appendChild(rightPane);
    modal.appendChild(splitRow);
    h.bodyNode.appendChild(modal);

    // 宿主先开设置（插件面板保持收起）
    h.api.syncHostSettingsForTest();
    const firstNavBtn = h.docElements.get('ag-cm-host-settings-nav');
    assert.ok(firstNavBtn && firstNavBtn !== staleBtn, '必须替换未绑定当前控制器的遗留僵尸按钮');
    assert.equal(firstNavBtn.parentElement.getAttribute('data-ag-hs-nav-wrapper'), 'true', 'VX 模式下应以同构 wrapper 挂入 navList');
    assert.equal(firstNavBtn.parentElement.parentElement, groupGeneral, 'wrapper 必须是 navList 直接子项');
    assert.equal(itemBrowser.wrap.nextElementSibling, firstNavBtn.parentElement, '必须紧跟在 Browser wrapper 之后而非塞进 Browser wrapper 内部');

    // 连续多次 syncModalMount 绝不得销毁重建按钮
    h.api.syncHostSettingsForTest();
    h.api.syncHostSettingsForTest();
    assert.equal(h.docElements.get('ag-cm-host-settings-nav'), firstNavBtn, '多次 syncModalMount 不得销毁重建导航按钮');

    // 一次点击直接激活 Context Meter
    firstNavBtn.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, true, '一次点击必须立即选中 Context Meter');
    assert.equal(nativeGeneral.hidden, true, '激活后必须隐藏原生 General 内容');
    assert.equal(firstNavBtn.getAttribute('data-active'), 'true');

    // General -> Context Meter -> Browser -> Context Meter 往返
    itemGeneral.btn.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, false);
    assert.equal(nativeGeneral.hidden, false);

    firstNavBtn.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, true);

    itemBrowser.btn.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, false);
    assert.equal(nativeGeneral.hidden, false);

    firstNavBtn.click();
    await h.flush();
    assert.equal(h.api.getHostSettingsStateForTest().selected, true);

    // 2. P0-2: Windows 独立菜单栏存在时仍注入 drag/no-drag 标题栏规则
    const titleMenuBar = h.makeNode('div');
    titleMenuBar.setAttribute('data-testid', 'title-menu-bar');
    h.bodyNode.appendChild(titleMenuBar);
    h.api.syncWindowControlsOverlayForTest();
    const fixStyle = h.docElements.get('ag-topbar-host-fix');
    assert.ok(fixStyle, '必须存在 #ag-topbar-host-fix 样式节点');
    assert.match(fixStyle.textContent, /\[data-testid="title-menu-bar"\][\s\S]*?-webkit-app-region:\s*drag/);
    assert.match(fixStyle.textContent, /\[class\*="@container\/titlebar"\]:not\(\[style\*="cursor: grab"\]\)/);
    assert.match(fixStyle.textContent, /\[data-testid="title-menu-bar"\] \[data-testid="title-menu-bar-item"\]/);

    // 3. P0-3: #global-restart-modal 模板必须为原生 <dialog>
    assert.match(TPL_SOURCE, /<dialog\s+id="global-restart-modal"/, 'global-restart-modal 必须使用原生 <dialog> 元素');
  } finally {
    h.api.dispose();
  }
});
