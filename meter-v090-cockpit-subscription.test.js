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
      assert.equal(preset.widgets.length, 3);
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

test('v0.9.0 模块一: 12 列驾驶舱 3 预设 / 顺序调整 / Span / Height / 持久化与 4 档容器断点', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-v090-cockpit-'));
  try {
    // 后端清洗与往返持久化
    const dirtyLayout = {
      version: 1,
      presetId: 'speed_cost',
      widgets: [
        { id: 'timing-speed', span: 9, height: 'expanded', visible: true, customHeightPx: 999, customWidth: true },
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
    assert.equal(sanitized.widgets.length, 3, '自动补齐全部 3 个核心模块');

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

    // 详细诊断折叠区已移除
    assert.equal(h.elements.has('ctx-timing-diag-fold'), false);
    assert.equal(h.elements.has('btn-ctx-timing-diag-toggle'), false);

    // 切换 3 套预设并验证各预设差异
    for (const preset of ['minimal', 'speed_cost', 'cockpit']) {
      const pLayout = api.applyCockpitPresetForTest(preset, { persist: true });
      assert.equal(pLayout.presetId, preset);
    }

    // 拖拽重排 + 跨列 + 高度调整 + 持久化重载恢复
    api.reorderCockpitWidgetForTest('timing-speed', 'overview-kpi', false);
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
// 8. 阶段 3 / 补充任务 B: 12 列驾驶舱 Pointer Events 拖拽换位、自由缩放吸格与果冻落位
// ----------------------------------------------------------------------------
test('v0.9.0 阶段 3 / 补充任务 B: 12 列驾驶舱 Pointer Events 拖拽换位、自由缩放吸格与果冻落位', async () => {
  const frames = new Map();
  const observers = [];
  let nextFrame = 0;
  const h = createDomHarness({ scheduler: {
    requestAnimationFrame: fn => { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; this.targets = new Set(); observers.push(this); }
      observe(target) { this.targets.add(target); }
      disconnect() { this.targets.clear(); }
    }
  } });
  const tickFrame = () => {
    const batch = [...frames.values()];
    frames.clear();
    batch.forEach(fn => fn());
  };
  const api = h.sandbox.__AGContextMeter;
  const grid = h.elements.get('ctx-bento-grid');
  grid.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 1400 });
  grid.clientWidth = 800;
  h.elements.get('panel').setAttribute('data-ctx-width-tier', 'wide');
  assert.ok(observers.some(o => o.targets.has(h.elements.get('ctx-w-token-breakdown'))));

  // 1. 验证 DOM 手柄契约: 支持 .ag-widget-drag-handle 与 .ag-widget-resize-handle
  const tpl = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'template.html'), 'utf8');
  assert.match(tpl, /class="[^"]*ag-widget-drag-handle[^"]*"/, 'template.html 必须包含 ag-widget-drag-handle 类名');
  assert.match(tpl, /class="[^"]*ag-widget-resize-handle[^"]*"/, 'template.html 必须包含 ag-widget-resize-handle 类名');

  // 2. 模拟真实 Pointer Events 拖拽手柄移动 >4px 触发拖拽
  const card1 = h.elements.get('ctx-widget-timing-speed');
  const card2 = h.elements.get('ctx-w-token-breakdown');
  card1.getBoundingClientRect = () => ({
    left: 20, top: 100, width: parseFloat(card1.style.width) || (card1.getAttribute('data-span') === '12' ? 800 : 400),
    height: parseFloat(card1.style.height) || 260, right: 420, bottom: 360
  });
  card2.getBoundingClientRect = () => ({ left: 20, top: 400, width: 400, height: 260, right: 420, bottom: 660 });

  const fakeHeader = { closest: () => card1 };
  const fakeHandle = {
    closest: (sel) => {
      if (sel === '.ctx-widget-hdr') return fakeHeader;
      if (sel.includes('ag-widget-drag-handle') || sel.includes('ctx-widget-drag-handle')) return fakeHandle;
      if (sel.includes('widget-id')) return card1;
      return null;
    },
    setPointerCapture: () => {}
  };

  // 模拟 pointerdown -> pointermove (移动 8px > 4px)
  grid.trigger('pointerdown', {
    clientX: 30,
    clientY: 110,
    pointerId: 1,
    target: fakeHandle
  });

  // 验证在手柄上移动超过 4px 激活拖拽态
  const moveEv = { clientX: 30, clientY: 125, pointerId: 1 };
  h.sandbox.window.trigger('pointermove', moveEv);
  assert.equal(card1.classList.contains('is-dragging'), true);
  h.sandbox.window.trigger('pointercancel', moveEv);
  assert.equal(card1.classList.contains('is-dragging'), false);

  // 3. 验证右下角缩放手柄拖拽与吸格角标 (文案零括号)
  const fakeResizeHandle = {
    closest: (sel) => {
      if (sel.includes('ag-widget-resize-handle') || sel.includes('ctx-widget-resize-handle')) return fakeResizeHandle;
      if (sel.includes('widget-id')) return card1;
      return null;
    },
    setPointerCapture: () => {}
  };

  // 模拟缩放时的跟手宽高与右边缘角标
  const resizeWidget = api.getCockpitLayoutForTest().widgets.find(widget => widget.id === 'timing-speed');
  resizeWidget.widthRatio = 0.5;
  api.applyCockpitLayoutForTest();
  assert.equal(card1.getBoundingClientRect().width, 400);
  const body = h.sandbox.document.createElement('div');
  body.getBoundingClientRect = () => ({ height: 260 });
  const queryCard = card1.querySelector.bind(card1);
  card1.querySelector = selector => selector === '.ctx-widget-body' ? body : queryCard(selector);
  grid.trigger('pointerdown', { target: fakeResizeHandle, clientX: 415, clientY: 355, pointerId: 2 });
  const resizeMove = {
    clientX: 495,
    clientY: 420,
    pointerId: 2
  };
  h.sandbox.window.trigger('pointermove', resizeMove);
  tickFrame();
  assert.equal(card1.style.height, '325px');
  assert.equal(card1.style.width, '480px');
  // v0.9.1：缩放全程不再渲染任何虚框/定位槽，卡片本体即时呈现最终尺寸
  assert.equal(grid.children.some(child => child && typeof child.className === 'string' && /resize-snap-ghost|resize-slot|ctx-widget-placeholder/.test(child.className)), false,
    '缩放与拖拽期间严禁再渲染虚框或占位槽');
  h.sandbox.window.trigger('pointercancel', resizeMove);
  assert.equal(card1.style.height, '');
  await h.flush();
  assert.equal(h.savedSettingsCalls.filter(call => call.sessionCockpitLayout).length, 0);

  const animations = [];
  card1.animate = (frames, options) => {
    animations.push({ frames, options });
    return { cancel() {}, finished: Promise.resolve() };
  };
  grid.trigger('pointerdown', { target: fakeResizeHandle, clientX: 1100, clientY: 355, pointerId: 3 });
  h.sandbox.window.trigger('pointermove', { clientX: 1410, clientY: 0, pointerId: 3 });
  tickFrame();
  // v0.9.1：最小高度下限收紧到 180px，宽度与高度全程逐像素跟手
  assert.equal(card1.style.height, '180px');
  const dragWidthPx = parseFloat(card1.style.width);
  // 自由缩放：宽度逐像素跟手并夹紧在容器宽内，且不得吸附到 6 列或 12 列的整列宽
  assert.ok(dragWidthPx > 600, `拖动期宽度必须跟手放大，实际 ${dragWidthPx}`);
  assert.ok(dragWidthPx <= 715, `拖动期宽度不得超过容器宽度，实际 ${dragWidthPx}`);
  const badge = h.shadow.children.find(child => child.className === 'ag-widget-resize-badge');
  assert.ok(badge && parseFloat(badge.style.left) + 112 <= 1432);
  assert.match(String(badge.textContent || ''), /^\d+ × \d+px$/, '尺寸胶囊只显示简洁中性像素，严禁括号');
  h.sandbox.window.trigger('pointerup', { pointerId: 3 });
  // v0.9.1：松手按 widthRatio 持久化并落地 2D 排版，宽度允许 1–8px 的容器换算误差，高度严格保留
  assert.equal(card1.style.height, '180px');
  const settledWidthPx = parseFloat(card1.style.width);
  // 松手后自由宽度保留：绝不被吸回 6 列或 12 列整列宽，允许行尾贴齐带来的小幅增宽
  assert.ok(settledWidthPx >= dragWidthPx - 8, `松手后宽度不得回缩，实际 ${settledWidthPx}`);
  assert.ok(settledWidthPx <= 1000, `松手后宽度必须落在容器范围内，实际 ${settledWidthPx}`);
  assert.ok(settledWidthPx > 0 && settledWidthPx <= 1000, '自由宽度必须落在容器范围内');
  assert.equal(animations[0].options.duration, 190);
  assert.equal(animations[0].options.easing, 'cubic-bezier(0.2, 1.08, 0.32, 1)');
  assert.match(animations[0].frames[0].transform, /translate3d.*scale\(/);

  // 4. 双击缩放手柄还原预设尺寸
  grid.trigger('dblclick', {
    target: fakeResizeHandle
  });
  assert.equal(card1.style.gridColumn, '');

  // 5. CSS 动效契约验证: 必须包含 Squish & Pop 与 Jelly Settle 关键帧，仅动画 transform/opacity
  const css = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'styles.css'), 'utf8');
  assert.match(css, /@keyframes\s+agWidgetSquishPop/);
  assert.match(css, /@keyframes\s+agWidgetJellySettle/);
  // v0.9.1：松手落位收紧为 220ms 清脆回弹，回弹关键帧为 1.016/0.986 起手
  assert.match(css, /scale\(1\.016,\s*0\.986\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  api.dispose();
});

test('模块管理折行到最左侧时保持 8px 边距，窗口变化后重新夹紧并按可用空间翻转', () => {
  const h = createDomHarness();
  try {
    const toolbar = h.elements.get('ctx-cockpit-toolbar');
    const button = h.elements.get('btn-ctx-widget-mgr');
    const panel = h.elements.get('panel');
    const popover = h.elements.get('ctx-widget-mgr-popover');
    const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
    panel.getBoundingClientRect = () => rect(100, 40, 340, 400);
    button.getBoundingClientRect = () => rect(117, 104, 72, 22);
    popover.getBoundingClientRect = () => rect(parseFloat(popover.style.left), parseFloat(popover.style.top),
      Math.min(268, parseFloat(popover.style.getPropertyValue('--ctx-widget-mgr-max-width'))),
      Math.min(310, parseFloat(popover.style.getPropertyValue('--ctx-widget-mgr-max-height'))));

    toolbar.trigger('click', { target: button });
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(popover.getBoundingClientRect().left, 117, '左侧按钮向右展开');
    assert.ok(popover.getBoundingClientRect().right <= 432);

    panel.getBoundingClientRect = () => rect(100, 40, 236, 400);
    button.getBoundingClientRect = () => rect(254, 374, 72, 22);
    h.sandbox.window.innerWidth = 322;
    h.sandbox.window.trigger('resize');
    const shrunk = popover.getBoundingClientRect();
    assert.equal(shrunk.left, 108);
    assert.equal(shrunk.right, 314, '同时夹紧到可见视口');
    assert.ok(shrunk.bottom <= 368, '下方空间不足时向上展开');
    assert.ok(shrunk.top >= 48);
  } finally {
    h.sandbox.__AGContextMeter.dispose();
  }
});

test('模块管理 Pointer Events 浮起实体行，实时移动空槽并同步排序，Esc 恢复且控件免拖拽', async () => {
  const h = createDomHarness();
  try {
    await h.flush();
    let clearedSelection = 0;
    h.sandbox.window.getSelection = () => ({ removeAllRanges: () => { clearedSelection += 1; } });
    const toolbar = h.elements.get('ctx-cockpit-toolbar');
    toolbar.trigger('click', { target: h.elements.get('btn-ctx-widget-mgr') });
    const list = h.elements.get('ctx-widget-mgr-list');
    const popover = h.elements.get('ctx-widget-mgr-popover');
    const grid = h.elements.get('ctx-bento-grid');
    const orderOf = (parent, key) => Array.from(parent.children, child => child.getAttribute(key));
    const before = orderOf(list, 'data-mgr-order-id');
    const initial = Array.from(list.children);
    const floating = () => popover.querySelector('.ctx-widget-mgr-float');
    const slotIndex = () => list.children.findIndex(child => child.classList.contains('ctx-widget-mgr-slot'));
    const press = (target, clientY) => list.trigger('pointerdown', { target, button: 0, pointerId: 1, clientX: 10, clientY });
    const pointer = (type, clientY) => h.sandbox.window.trigger(type, { pointerId: 1, clientX: 10, clientY });
    const animations = [];
    assert.equal(before.length, 3);
    const lastRowY = (before.length - 1) * 30 + 6;
    list.getBoundingClientRect = () => ({ left: 0, top: 0, width: 268, height: 330, bottom: 330 });
    initial.forEach((row, index) => {
      Object.defineProperty(row, 'offsetTop', { get: () => Math.max(0, list.children.indexOf(row)) * 30 });
      row.offsetHeight = 26;
      row.getBoundingClientRect = () => ({ left: 0, top: list.children.includes(row) ? row.offsetTop : index * 30, width: 268, height: 26 });
      row.animate = (frames, options) => { animations.push({ frames, options }); return { cancel() {} }; };
    });

    const [grip, label, arrows] = initial.at(-1).children;
    for (const control of [label.children[0], ...arrows.children]) {
      press(control, lastRowY);
      pointer('pointermove', 2);
      await h.flush();
      assert.equal(floating(), null);
      pointer('pointerup', 2);
    }
    assert.equal(clearedSelection, 0);

    press(grip, lastRowY);
    pointer('pointermove', lastRowY - 4);
    assert.equal(floating().children[0], initial.at(-1), '手柄位移超过 3px 即浮起真实行');
    pointer('pointermove', 2);
    assert.equal(slotIndex(), 0);
    h.sandbox.window.trigger('keydown', { key: 'Escape', stopImmediatePropagation() {} });
    assert.equal(floating(), null);
    assert.deepEqual(orderOf(list, 'data-mgr-order-id'), before);
    assert.deepEqual(orderOf(grid, 'data-widget-id'), before);

    press(label.children[1], lastRowY);
    assert.equal(floating(), null, '点在文字上时先等待长按');
    await new Promise(resolve => setTimeout(resolve, 15));
    assert.equal(floating().children[0], initial.at(-1));
    assert.equal(slotIndex(), before.length - 1);
    pointer('pointermove', 2);
    assert.equal(slotIndex(), 0, '跨越行中线时空槽已移动');
    assert.match(floating().style.transform, /^translate3d/);
    assert.ok(animations.some(animation => animation.options.duration === 220));
    assert.equal(clearedSelection, 2);
    pointer('pointerup', 2);
    const expected = [before.at(-1), ...before.slice(0, -1)];
    assert.equal(floating(), null);
    assert.deepEqual(orderOf(list, 'data-mgr-order-id'), expected);
    assert.deepEqual(orderOf(grid, 'data-widget-id'), expected);
    assert.deepEqual(Array.from(h.getSettingsSnapshot().sessionCockpitLayout.widgets, item => item.id), expected);
  } finally {
    h.sandbox.__AGContextMeter.dispose();
  }
});

test('Phase 4B (图 4): 预设栏扁平混合轨迹、presetOrder 长按拖拽与最右 Sort 按键降级排序及后端持久往返', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-preset-order-'));
  try {
    // 1. 后端 sanitizeSessionCockpitLayout 与持久化往返保留混合 presetOrder
    const customPresets = [
      { id: 'custom-alpha', name: 'Alpha Flow', presetId: 'cockpit', widgets: [{ id: 'overview-kpi', visible: true }] }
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
    assert.deepEqual(loaded.presetOrder, desiredOrder, '自定义与系统预设顺序必须完整保存与读取');

    // 2. 前端验证扁平轨道 + 最右 Sort 按钮位置 + 按键排序 + 拖拽跨类重排 + 切换预设保持顺序
    const tpl = fs.readFileSync(path.join(__dirname, 'src/renderer/template.html'), 'utf8');
    assert.match(tpl, /id="ctx-cockpit-presets-track"[\s\S]*id="btn-ctx-preset-sort"/, 'Sort 按钮必须位于预设轨道最右侧');

    const h = createDomHarness();
    await h.flush();
    const api = h.sandbox.__AGContextMeter;
    const savedCustom = api.createCustomCockpitPresetForTest('My Custom Layout');
    const customId = savedCustom.activeCustomId;
    assert.ok(customId);

    // 模拟拖入系统预设之间（把自定义预设移到 speed_cost 之前）
    api.reorderCockpitPresetsForTest(customId, 'speed_cost', false);
    let trackState = api.getPresetTrackStateForTest();
    assert.ok(trackState.presetOrder.indexOf(customId) < trackState.presetOrder.indexOf('speed_cost'), '长按拖拽应能将个人预设移到系统预设之前');

    // 切换 Sort 模式并用 offset 移动（降级按钮入口）
    assert.equal(api.togglePresetSortModeForTest(true), true);
    api.moveCockpitPresetForTest('minimal', -1);
    trackState = api.getPresetTrackStateForTest();
    assert.equal(trackState.sortMode, true);
    assert.equal(trackState.presetOrder[0], 'minimal');

    // 切换不同预设时不得冲掉用户刚调整好的 presetOrder
    const afterSwitch = api.applyCockpitPresetForTest('speed_cost', { persist: true });
    assert.deepEqual(Array.from(afterSwitch.presetOrder), Array.from(trackState.presetOrder));

    // 重载实例校验 presetOrder 复原
    const snap = h.getSettingsSnapshot();
    api.dispose();
    const h2 = createDomHarness({ initialSettings: snap });
    await h2.flush();
    assert.deepEqual(
      Array.from(h2.sandbox.__AGContextMeter.getPresetTrackStateForTest().presetOrder),
      Array.from(trackState.presetOrder)
    );
    h2.sandbox.__AGContextMeter.dispose();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
