'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const core = require('./meter-core');
const {
  sanitizeSessionCockpitLayout,
  savePluginSettings,
  getPluginSettings
} = require('./meter-collector');

const rendererPath = path.join(__dirname, 'meter-renderer.js');
const stylesSrc = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'styles.css'), 'utf8');
const templateSrc = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'template.html'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'i18n.js'), 'utf8');

function createDomHarness(options = {}) {
  const rendererSrc = fs.readFileSync(rendererPath, 'utf8');
  const elements = new Map();
  const listeners = new Map();
  const savedSettingsCalls = [];

  const makeEl = (tagName = 'div', id = '') => {
    const attrs = new Map();
    if (id) attrs.set('id', id);
    const props = new Map();
    const classSet = new Set();
    let _className = '';
    const node = {
      tagName: String(tagName || 'div').toUpperCase(),
      id,
      parentElement: null,
      children: [],
      options: [],
      hidden: false,
      value: '',
      checked: false,
      disabled: false,
      textContent: '',
      title: '',
      tabIndex: 0,
      scrollTop: 0,
      scrollLeft: 0,
      get className() {
        return _className;
      },
      set className(val) {
        _className = String(val || '');
        classSet.clear();
        for (const c of _className.split(/\s+/).filter(Boolean)) classSet.add(c);
      },
      classList: {
        add(...names) {
          for (const n of names) {
            if (!n) continue;
            classSet.add(n);
          }
          _className = Array.from(classSet).join(' ');
        },
        remove(...names) {
          for (const n of names) classSet.delete(n);
          _className = Array.from(classSet).join(' ');
        },
        toggle(n, force) {
          const on = typeof force === 'boolean' ? force : !classSet.has(n);
          if (on) classSet.add(n);
          else classSet.delete(n);
          _className = Array.from(classSet).join(' ');
          return on;
        },
        contains(n) {
          return classSet.has(n);
        }
      },
      style: {
        display: '',
        opacity: '',
        left: '',
        bottom: '',
        right: '',
        top: '',
        setProperty(k, v) { props.set(k, v); this[k] = v; },
        removeProperty(k) { props.delete(k); delete this[k]; },
        getPropertyValue(k) { return this[k] || props.get(k) || ''; }
      },
      addEventListener(type, fn) {
        if (!listeners.has(node)) listeners.set(node, new Map());
        const map = listeners.get(node);
        if (!map.has(type)) map.set(type, []);
        map.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(node)?.get(type);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      trigger(type, ev = {}) {
        const list = listeners.get(node)?.get(type) || [];
        for (const fn of list.slice()) {
          fn({ target: node, currentTarget: node, stopPropagation() {}, preventDefault() {}, ...ev });
        }
      },
      click() {
        node.trigger('click');
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id' && v) {
          node.id = String(v);
          elements.set(String(v), node);
        }
      },
      getAttribute(k) {
        return attrs.get(k) ?? null;
      },
      removeAttribute(k) {
        attrs.delete(k);
      },
      appendChild(child) {
        if (!child) return child;
        child.remove();
        child.parentElement = node;
        node.children.push(child);
        if (child.tagName === 'OPTION') node.options.push(child);
        return child;
      },
      replaceChildren(...items) {
        for (const child of node.children.slice()) child.remove();
        for (const it of items) node.appendChild(it);
      },
      insertBefore(newNode, refNode) {
        if (!newNode) return newNode;
        if (newNode === refNode) return newNode;
        if (newNode.parentElement) newNode.remove();
        newNode.parentElement = node;
        const idx = node.children.indexOf(refNode);
        if (idx >= 0) node.children.splice(idx, 0, newNode);
        else node.children.push(newNode);
        return newNode;
      },
      remove() {
        if (node.parentElement) {
          const idx = node.parentElement.children.indexOf(node);
          if (idx >= 0) node.parentElement.children.splice(idx, 1);
          node.parentElement = null;
        }
      },
      querySelector(sel) {
        return node.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const mAttr = sel.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
        const mCls = sel.startsWith('.') ? sel.slice(1) : null;
        const walk = (cur) => {
          for (const ch of cur.children || []) {
            if (mAttr) {
              const av = ch.getAttribute?.(mAttr[1]);
              if (av !== null && (mAttr[2] === undefined || av === mAttr[2])) out.push(ch);
            } else if (mCls) {
              if (ch.classList?.contains?.(mCls)) out.push(ch);
            }
            walk(ch);
          }
        };
        walk(node);
        return out;
      },
      closest(sel) {
        let cur = node;
        const mAttr = sel.match(/^\[([a-z0-9-]+)\]$/i);
        const mCls = sel.startsWith('.') ? sel.slice(1) : null;
        const mId = sel.startsWith('#') ? sel.slice(1) : null;
        const tag = /^[a-z]+$/i.test(sel) ? sel.toUpperCase() : null;
        while (cur) {
          if (tag && cur.tagName === tag) return cur;
          if (mId && cur.id === mId) return cur;
          if (mCls && cur.classList?.contains?.(mCls)) return cur;
          if (mAttr && cur.getAttribute?.(mAttr[1]) !== null) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      getBoundingClientRect() {
        return { left: 100, top: 100, width: 320, height: 220, right: 420, bottom: 320 };
      },
      scrollIntoView() {},
      focus() {}
    };
    if (id) elements.set(id, node);
    return node;
  };

  // 从 template.html 预注册全部 widget 卡片与其 data-widget-id 到 #ctx-bento-grid
  const ensureEl = (id) => {
    if (!elements.has(id)) makeEl('div', id);
    return elements.get(id);
  };
  const bentoGrid = ensureEl('ctx-bento-grid');
  const timingCard = makeEl('section', 'ctx-widget-timing-speed');
  timingCard.setAttribute('data-widget-id', 'timing-speed');
  bentoGrid.appendChild(timingCard);

  for (const wid of ['overview-kpi', 'token-breakdown']) {
    if (wid === 'timing-speed') continue;
    const card = makeEl('section', `ctx-w-${wid}`);
    card.setAttribute('data-widget-id', wid);
    card.setAttribute('data-span', '6');
    card.setAttribute('data-height-mode', 'standard');
    const hdr = makeEl('header');
    hdr.className = 'ctx-widget-hdr';
    const act = makeEl('div');
    act.className = 'ctx-widget-hdr-actions';
    const spanBtn = makeEl('button');
    spanBtn.setAttribute('data-widget-action', 'cycle-span');
    const hBtn = makeEl('button');
    hBtn.setAttribute('data-widget-action', 'cycle-height');
    act.appendChild(spanBtn);
    act.appendChild(hBtn);
    hdr.appendChild(act);
    const body = makeEl('div');
    body.className = 'ctx-widget-body';
    card.appendChild(hdr);
    card.appendChild(body);
    bentoGrid.appendChild(card);
  }

  const host = makeEl('div', 'ag-context-meter');
  const shadow = makeEl('div', 'ag-shadow-root');
  shadow.getElementById = (id) => ensureEl(id);
  Object.defineProperty(shadow, 'innerHTML', { set() {} });
  host.attachShadow = () => shadow;

  let restoredSettings = options.initialSettings || { ok: true, customPlan: null };
  const pending = [];
  const scans = [];
  const sandbox = {
    location: { protocol: 'https:', hostname: '127.0.0.1', pathname: '/c/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' },
    document: {
      createElement: (tag) => makeEl(tag),
      createElementNS: (_ns, tag) => makeEl(tag),
      documentElement: makeEl('html'),
      getElementById: (id) => elements.get(id) || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      hidden: false
    },
    window: {
      ...makeEl('window'),
      __APP_CONFIG__: { csrfToken: 'test' },
      innerWidth: 1440,
      innerHeight: 900,
      contextMeterAPI: {
        scan: (id) => new Promise(resolve => scans.push({ id, resolve })),
        getSettings: async () => restoredSettings,
        saveSettings: async (req) => {
          savedSettingsCalls.push(req);
          if (req?.sessionCockpitLayout) {
            restoredSettings = { ...restoredSettings, sessionCockpitLayout: req.sessionCockpitLayout };
          }
          if (req?.customPlan) {
            restoredSettings = { ...restoredSettings, customPlan: req.customPlan };
          }
          return { ok: true, customPlan: restoredSettings.customPlan || null, sessionCockpitLayout: restoredSettings.sessionCockpitLayout || null };
        }
      }
    },
    navigator: { clipboard: { writeText: async () => {} } },
    __AGContextMeterCore: core,
    AbortController: global.AbortController,
    ...(options.scheduler || {}),
    Date,
    setTimeout: (cb) => { if (typeof cb === 'function') global.setTimeout(cb, 0); return 1; },
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    fetch: (url, opts) => new Promise(resolve => pending.push({ url, opts, resolve }))
  };
  let hostCreated = false;
  const origCreate = sandbox.document.createElement;
  sandbox.document.createElement = (tag) => {
    if (!hostCreated) {
      hostCreated = true;
      return host;
    }
    return origCreate(tag);
  };
  vm.createContext(sandbox);
  vm.runInContext(rendererSrc, sandbox);
  return {
    sandbox,
    host,
    shadow,
    elements,
    scans,
    pending,
    savedSettingsCalls,
    getSettingsSnapshot: () => restoredSettings,
    flush: () => new Promise(resolve => setImmediate(resolve))
  };
}

// ----------------------------------------------------------------------------
// 1. 模块一：12 列驾驶舱布局引擎、3 套预设、拖拽/跨列/高度、4 档宽度与持久化往返
// ----------------------------------------------------------------------------
test('personal presets persist independently without truncation and retain card dimensions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-preset-library-'));
  try {
    const customPresets = Array.from({ length: 8 }, (_, i) => ({
      id: `custom-${i}`,
      name: `Layout ${i}`,
      presetId: 'speed_cost',
      widgets: [
        { id: 'token-breakdown', widthRatio: 0.42, heightPx: 215, visible: true },
        { id: 'timing-speed', visible: false }
      ]
    }));
    assert.equal(savePluginSettings({
      sessionCockpitLayout: {
        ...customPresets[7],
        customPresets,
        activeCustomId: 'custom-7'
      }
    }, { agDir: tmpDir }).ok, true);
    const layout = getPluginSettings({ agDir: tmpDir }).sessionCockpitLayout;
    assert.equal(layout.activeCustomId, 'custom-7');
    assert.equal(layout.customPresets.length, 8);
    for (const preset of layout.customPresets) {
      assert.equal(preset.widgets.length, 2);
      assert.equal(preset.widgets[0].id, 'token-breakdown');
      assert.equal(preset.widgets[0].widthRatio, 0.42);
      assert.equal(preset.widgets[0].customHeightPx, 215);
      assert.equal(preset.widgets[1].id, 'timing-speed');
      assert.equal(preset.widgets[1].visible, false);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('v0.9.0 模块一: 固定双卡片布局清洗、持久化与 4 档容器断点', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v090-cockpit-'));
  try {
    // 后端清洗与往返持久化
    const dirtyLayout = {
      version: 1,
      presetId: 'speed_cost',
      widgets: [
        { id: 'timing-speed', span: 9, height: 'expanded', visible: true, customHeightPx: 999, customWidth: true },
        { id: 'overview-kpi', span: 12, height: 'standard', visible: true },
        { id: 'invalid-widget', span: 99, height: 'bogus', visible: true }
      ]
    };
    const sanitized = sanitizeSessionCockpitLayout(dirtyLayout);
    assert.equal(sanitized.presetId, 'speed_cost');
    assert.equal(sanitized.widgets[0].id, 'timing-speed');
    assert.equal(sanitized.widgets[0].span, 9);
    assert.equal(sanitized.widgets[0].customWidth, true);
    assert.equal(sanitized.widgets[0].customHeightPx, 680);
    assert.ok(!sanitized.widgets.some(w => w.id === 'invalid-widget'));
    assert.ok(!sanitized.widgets.some(w => w.id === 'overview-kpi'));
    assert.equal(sanitized.widgets.length, 2, '自动补齐全部 2 个核心模块');

    const saveRes = savePluginSettings({ sessionCockpitLayout: sanitized }, { agDir: tmpDir });
    assert.equal(saveRes.ok, true);
    const loaded = getPluginSettings({ agDir: tmpDir });
    assert.equal(loaded.sessionCockpitLayout.presetId, 'speed_cost');
    assert.equal(loaded.sessionCockpitLayout.widgets[0].id, 'timing-speed');
    assert.equal(loaded.sessionCockpitLayout.widgets[0].span, 9);
    assert.equal(loaded.sessionCockpitLayout.widgets[0].customWidth, true);

    // 前端驾驶舱全交互验证
    const h = createDomHarness();
    await h.flush();
    const api = h.sandbox.__AGContextMeter;

    // 4 档响应宽度阈值
    assert.equal(api.setPanelWidthForTest(1280).tier, 'xl');
    assert.equal(api.setPanelWidthForTest(960).tier, 'wide');
    assert.equal(api.setPanelWidthForTest(640).tier, 'medium');
    assert.equal(api.setPanelWidthForTest(460).tier, 'narrow');

    // 详细诊断折叠区、工具栏与会话总览卡均已移除
    assert.equal(h.elements.has('ctx-timing-diag-fold'), false);
    assert.equal(h.elements.has('btn-ctx-timing-diag-toggle'), false);

    // 切换 3 套预设并验证各预设均保持双卡片可见
    for (const preset of ['minimal', 'speed_cost', 'cockpit']) {
      const pLayout = api.applyCockpitPresetForTest(preset, { persist: true });
      assert.equal(pLayout.presetId, preset);
      assert.equal(pLayout.widgets.length, 2);
      assert.ok(pLayout.widgets.every(w => w.visible === true));
    }

    // 重排 + 跨列 + 高度调整 + 持久化重载恢复
    api.reorderCockpitWidgetForTest('timing-speed', 'token-breakdown', false);
    api.setCockpitWidgetSpanForTest('timing-speed', 8);
    const afterH = api.setCockpitWidgetHeightForTest('timing-speed', 'expanded', 420);
    assert.equal(afterH.widgets[0].id, 'timing-speed');
    assert.equal(afterH.widgets[0].span, 8);
    assert.equal(afterH.widgets[0].customHeightPx, 420);

    // 销毁并重建实例（携带刚才持久化的 sessionCockpitLayout）验证完整复原
    const savedSnap = h.getSettingsSnapshot();
    api.dispose();
    const h2 = createDomHarness({ initialSettings: savedSnap });
    await h2.flush();
    const api2 = h2.sandbox.__AGContextMeter;
    const restoredLayout = api2.getCockpitLayoutStateForTest();
    assert.equal(restoredLayout.widgets[0].id, 'timing-speed');
    assert.equal(restoredLayout.widgets[0].span, 8);
    assert.equal(restoredLayout.widgets[0].customHeightPx, 420);
    api2.dispose();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ----------------------------------------------------------------------------
// 2. 核心会话卡片 (Token 构成环图) 与已移除趋势/跨会话洞察 DOM 校验
// ----------------------------------------------------------------------------
test('v0.9.0 核心会话卡片 (Token 构成环图) 与移除趋势/跨会话卡片校验', async () => {
  const sampleCalls = [
    {
      index: 1, stepIndex: 1, turnIndex: 1, callId: 'c1',
      model: 'gemini-4-neon', modelLabel: 'Gemini 4 Neon',
      inputTokens: 12000, cacheReadTokens: 8000, outputTokens: 600, thinkingTokens: 200,
      totalTokens: 12600, totalInputTokens: 20000, contextWindowTokens: 20000,
      ttftSec: 0.9, streamingSec: 1.5, durationSec: 2.4, toolExecSeconds: 0.6,
      timestamp: Date.parse('2026-11-22T08:00:00.000Z'),
      agentRole: 'main', costUSD: 0.042
    },
    {
      index: 2, stepIndex: 2, turnIndex: 1, callId: 'c2',
      model: 'gemini-4-flash', modelLabel: 'Gemini 4 Flash',
      inputTokens: 3000, cacheReadTokens: 2000, outputTokens: 350, thinkingTokens: 50,
      totalTokens: 3350, totalInputTokens: 5000, contextWindowTokens: 5000,
      ttftSec: 0.4, streamingSec: 0.8, durationSec: 1.2,
      timestamp: Date.parse('2026-11-22T08:00:05.000Z'),
      agentRole: 'subagent', subagentType: 'research', parentStepIndex: 1, childCid: 'sub-1',
      costUSD: 0.008
    }
  ];

  const h = createDomHarness();
  await h.flush();
  const api = h.sandbox.__AGContextMeter;

  const timelinePayload = {
    turns: [{
      turnIndex: 1,
      stepIndex: 0,
      turnKey: 'turn-1-0',
      calls: sampleCalls,
      lastContextTokens: 20000
    }],
    totalCalls: 2,
    sessionTokenTotals: { freshInputTokens: 15000, cacheReadTokens: 10000, outputTokens: 950, thinkingTokens: 250, totalTokens: 25950 },
    cacheSummary: { cacheStatus: 'ok', cacheReadPct: 40 }
  };

  h.scans[0]?.resolve({
    ok: true,
    data: {
      scannedAt: Date.now(),
      session: {
        title: 'Cockpit Smoke',
        steps: 3,
        userMessages: 1,
        assistantMessages: 1,
        groups: {
          system: { chars: 4000, low: 1000, high: 1200 },
          definitions: { chars: 2000, low: 500, high: 600 },
          user: { chars: 800, low: 200, high: 240 },
          assistant: { chars: 1200, low: 300, high: 360 },
          thinking: { chars: 400, low: 100, high: 120 },
          tools: { chars: 1600, low: 400, high: 480 },
          summaries: core.empty()
        },
        total: { chars: 10000, low: 2500, high: 3000 }
      }
    }
  });
  await h.flush();
  api.setSessionTimelineForTest?.(timelinePayload);
  h.elements.get('csb-group-context').click();
  api.setContextLatestForTest({ model: 'Gemini 4 Neon', actual: 20000, budget: 512000, percent: 3.9 });

  const m3 = api.getModule3WidgetsStateForTest();
  assert.ok(m3.tokenDonutSegs >= 2, 'Token 构成环形图必须渲染');

  // 趋势脉冲与跨会话全局洞察/会话档案卡片流已按要求移除
  assert.equal(h.elements.has('btn-trend-compress-all'), false);
  assert.equal(h.elements.has('ctx-trend-step-quickbar'), false);
  assert.equal(h.elements.has('cross-session-insights-section'), false);
  assert.equal(h.elements.has('csi-archive-list'), false);

  api.setTokenHistoryForTest({
    dailyMap: {
      '2026-11-21': { total: 50000, input: 20000, cache: 25000, output: 5000, steps: 10 },
      '2026-11-22': { total: 80000, input: 30000, cache: 40000, output: 10000, steps: 14 }
    }
  });
  api.dispose();
});

// ----------------------------------------------------------------------------
// 3. 模块四：全局丁香紫复选框矢量 CSS 与候选芯片高亮门禁
// ----------------------------------------------------------------------------
test('v0.9.0 模块四: 全局丁香紫自定义矢量复选框 CSS 契约', () => {
  assert.match(stylesSrc, /input\[type="checkbox"\][\s\S]*appearance:\s*none;/);
  assert.match(stylesSrc, /input\[type="checkbox"\]:checked[\s\S]*#C084FC/);
  assert.match(stylesSrc, /:host\(\[data-theme="light"\]\)[\s\S]*input\[type="checkbox"\]:checked[\s\S]*#A855F7/);
  assert.doesNotMatch(templateSrc, /<input[^>]*type="checkbox"[^>]*accent-color/);
  assert.equal(/子档未知|子檔未知|Sub-tier unknown/.test(i18nSrc), false, 'i18n 字典不得保留子档未知文案');
});

// ----------------------------------------------------------------------------
// 6. 阶段 2: 会话总览精简（移除状态行与双轨）后核心计数器与统一分档函数校验
// ----------------------------------------------------------------------------
test('v0.9.0 阶段 2: 会话总览精简后核心用量与统一 6 档分档函数及自定义阈值联动测试', async () => {
  const h = createDomHarness();
  const api = h.sandbox.__AGContextMeter;
  assert.equal(h.elements.has('ctx-ov-pct-summary'), false, '#ctx-ov-pct-summary 已按要求移除');
  assert.equal(h.elements.has('key-summary'), false, '#key-summary 已按要求移除');
  assert.ok(h.elements.get('key-used') && h.elements.get('key-limit'), '核心用量与上限数字必须保留');

  h.elements.get('csb-group-context').click();

  // 覆盖全部百分比节点及统一分档函数映射
  const cases = [
    { used: 0, limit: 1000, expectedTier: 'safe' },
    { used: 59, limit: 1000, expectedTier: 'safe' },
    { used: 490, limit: 1000, expectedTier: 'safe' },
    { used: 500, limit: 1000, expectedTier: 'moderate' },
    { used: 620, limit: 1000, expectedTier: 'moderate' },
    { used: 740, limit: 1000, expectedTier: 'moderate' },
    { used: 750, limit: 1000, expectedTier: 'warn' },
    { used: 800, limit: 1000, expectedTier: 'warn' },
    { used: 890, limit: 1000, expectedTier: 'warn' },
    { used: 900, limit: 1000, expectedTier: 'danger' },
    { used: 940, limit: 1000, expectedTier: 'danger' },
    { used: 1000, limit: 1000, expectedTier: 'full' },
    { used: 1020, limit: 1000, expectedTier: 'full' }
  ];

  for (const c of cases) {
    const pct = (c.used / c.limit) * 100;
    assert.equal(
      api.computeContextUsageTierForTest(pct, { exceeded: c.used > c.limit }),
      c.expectedTier
    );
    api.setContextLatestForTest({
      actual: c.used,
      budget: c.limit,
      percent: Math.min(100, Math.round(pct)),
      exceeded: c.used > c.limit
    });
    assert.ok(h.elements.get('key-limit').textContent.includes('1K'));
  }

  // 自定义阈值联动: 自定义警告线设为 50%，危急线设为 80%
  api.setCustomThresholdsForTest({ warning: 50, critical: 80 });
  assert.equal(api.computeContextUsageTierForTest(55), 'warn', '自定义 50% 警告线生效后 55% 应当属于 warn 档');
  api.setCustomThresholdsForTest({ warning: 75, critical: 90 });

  api.dispose();
});

// ----------------------------------------------------------------------------
// 7. 阶段 3 / 补充任务 A: 底栏四组按钮悬停浮卡居中(<=2px)与点击首帧直达二次点击关闭
// ----------------------------------------------------------------------------
test('v0.9.0 阶段 3 / 补充任务 A: 底栏四组按钮悬停浮卡居中(<=2px)与点击首帧直达二次点击关闭', async () => {
  const h = createDomHarness();
  const api = h.sandbox.__AGContextMeter;

  const btnSpeed = h.elements.get('csb-group-speed');
  const btnTokens = h.elements.get('csb-group-tokens');
  const btnContext = h.elements.get('csb-group-context');
  const btnQuota = h.elements.get('csb-group-quota');

  const cardSpeed = h.elements.get('csb-card-speed');
  const cardTokens = h.elements.get('csb-card-tokens');
  const cardContext = h.elements.get('csb-card-context');
  const cardQuota = h.elements.get('csb-card-quota');

  assert.ok(btnSpeed && btnTokens && btnContext && btnQuota, '四组底栏按钮必须完整存在');
  assert.ok(cardSpeed && cardTokens && cardContext && cardQuota, '四组顶层悬停缩略卡必须完整存在');

  // 1. 原生 title 必须清空以杜绝系统黑框双气泡
  assert.equal(btnSpeed.title || '', '', '速度按钮 title 必须清空');
  assert.equal(btnTokens.title || '', '', 'Token 按钮 title 必须清空');
  assert.equal(btnContext.title || '', '', '上下文按钮 title 必须清空');
  assert.equal(btnQuota.title || '', '', '额度按钮 title 必须清空');

  // 2. 模拟按钮在正常视口位置 (left: 400, width: 80)，验证水平居中偏差 <= 2px
  btnSpeed.getBoundingClientRect = () => ({ left: 400, top: 750, width: 80, height: 26, right: 480, bottom: 776 });
  btnSpeed.trigger('mouseenter');
  assert.equal(cardSpeed.hidden, false, '悬停速度项时浮卡必须可见');
  const cardLeft = parseFloat(cardSpeed.style.left || cardSpeed.style.getPropertyValue('left') || '0');
  const cardW = 228;
  const idealCenter = 400 + 40; // 440
  const actualCenter = cardLeft + cardW / 2;
  const centerDiff = Math.abs(actualCenter - idealCenter);
  assert.ok(centerDiff <= 2, `浮卡中心偏差必须 <= 2px，实际偏差: ${centerDiff}px`);

  // 3. 移开鼠标立即收起
  btnSpeed.trigger('mouseleave');
  assert.equal(cardSpeed.hidden, true, '移开鼠标后浮卡必须立即隐藏');

  // 4. 模拟在右边界靠边 (按钮靠右边界，理想中心会超出视口)，验证 clamp 留安全边距不遮挡右下角
  const screenW = h.sandbox.window ? h.sandbox.window.innerWidth : 1440;
  btnQuota.getBoundingClientRect = () => ({ left: screenW - 80, top: 750, width: 70, height: 26, right: screenW - 10, bottom: 776 });
  btnQuota.trigger('mouseenter');
  assert.equal(cardQuota.hidden, false, '悬停额度项时浮卡必须可见');
  const clampedQuotaLeft = parseFloat(cardQuota.style.left || cardQuota.style.getPropertyValue('left') || '0');
  assert.ok(clampedQuotaLeft + cardW <= screenW - 8, '浮卡右侧必须留有安全边界，严禁向右溢出');
  assert.ok(clampedQuotaLeft >= 8, '浮卡左侧必须大于等于安全边距');
  btnQuota.trigger('mouseleave');
  assert.equal(cardQuota.hidden, true);

  // 5. 点击直达与二次点击关闭
  // (a) 速度项: 打开当前会话面板（聚焦单轮耗时与速度卡片），再点关闭
  btnSpeed.click();
  assert.equal(h.elements.get('panel').hidden, false, '点击速度按钮打开面板');
  assert.equal(h.elements.get('pane-ctx-session').hidden, false, '点击速度按钮展示当前会话面板');
  assert.equal(h.elements.get('tab-ctx-speed'), undefined, '跨模型速度对比标签页已移除');
  btnSpeed.click();
  assert.equal(h.elements.get('panel').hidden, true, '二次点击速度按钮关闭面板');

  // (b) Token 项: 直达实时请求，再点关闭
  btnTokens.click();
  assert.equal(h.elements.get('panel-tokens').hidden, false, '点击 Token 按钮打开实时请求');
  btnTokens.click();
  assert.equal(h.elements.get('panel-tokens').hidden, true, '二次点击 Token 按钮关闭实时请求');

  // (c) 上下文项: 直达当前会话，再点关闭
  btnContext.click();
  assert.equal(h.elements.get('panel').hidden, false, '点击上下文按钮打开当前会话');
  assert.equal(h.elements.get('pane-ctx-session').hidden, false, '首帧直达当前会话');
  btnContext.click();
  assert.equal(h.elements.get('panel').hidden, true, '二次点击上下文按钮关闭当前会话');

  // (d) 额度项: 直达模型额度，再点关闭
  btnQuota.click();
  assert.equal(h.elements.get('panel-quota').hidden, false, '点击额度按钮打开模型额度看板');
  btnQuota.click();
  assert.equal(h.elements.get('panel-quota').hidden, true, '二次点击额度按钮关闭模型额度看板');

  api.dispose();
});

// ----------------------------------------------------------------------------
// 8. 固定卡片布局契约校验：移除拖拽手柄、缩放抓手、模块管理与预设工具栏
// ----------------------------------------------------------------------------
test('v0.9.0 阶段 3 / 补充任务 B: 会话面板双卡片改为固定展示，移除拖拽与缩放交互', async () => {
  const h = createDomHarness();
  await h.flush();
  const api = h.sandbox.__AGContextMeter;
  try {
    const tpl = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'template.html'), 'utf8');
    assert.doesNotMatch(tpl, /ag-widget-drag-handle|ctx-widget-drag-handle/, '固定卡片不应包含拖拽手柄');
    assert.doesNotMatch(tpl, /ag-widget-resize-handle|ctx-widget-resize-handle/, '固定卡片不应包含缩放抓手');
    assert.doesNotMatch(tpl, /id="ctx-cockpit-toolbar"/, '应已移除预设工具栏与模块管理');
    assert.doesNotMatch(tpl, /data-widget-id="overview-kpi"/, '应已移除会话总览与关键指标卡片');
    assert.match(tpl, /data-widget-id="token-breakdown"/, '保留 Token 构成与费用卡片');
    assert.match(tpl, /data-widget-id="timing-speed"/, '保留耗时与流式效率卡片');

    const grid = h.elements.get('ctx-bento-grid');
    api.applyCockpitLayoutForTest();
    assert.equal(grid.getAttribute('data-layout-engine'), null, '固定布局不应进入 skyline 绝对定位');
    assert.equal(grid.getAttribute('data-widget-gesture'), null);
    assert.equal(api.getResizeBadgeNodeCountForTest(), 0);
  } finally {
    api.dispose();
  }
});

test('Phase 4B: 后端 sanitizeSessionCockpitLayout 保持 presetOrder 持久化兼容且前端已移除预设工具栏', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-preset-order-'));
  try {
    const customPresets = [
      { id: 'custom-alpha', name: 'Alpha Flow', presetId: 'cockpit', widgets: [{ id: 'token-breakdown', visible: true }] }
    ];
    const desiredOrder = ['custom-alpha', 'speed_cost', 'cockpit', 'minimal'];
    const saved = savePluginSettings({
      sessionCockpitLayout: {
        presetId: 'speed_cost',
        customPresets,
        presetOrder: desiredOrder,
        widgets: []
      }
    }, { agDir: tmpDir });
    assert.equal(saved.ok, true);
    const loaded = getPluginSettings({ agDir: tmpDir }).sessionCockpitLayout;
    assert.deepEqual(loaded.presetOrder, desiredOrder, '自定义与系统预设顺序在后端清洗中保持兼容');

    const tpl = fs.readFileSync(path.join(__dirname, 'src/renderer/template.html'), 'utf8');
    assert.doesNotMatch(tpl, /id="ctx-cockpit-presets-track"|id="btn-ctx-preset-sort"|id="btn-ctx-widget-mgr"/, '前端预设工具栏与模块管理入口已移除');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
