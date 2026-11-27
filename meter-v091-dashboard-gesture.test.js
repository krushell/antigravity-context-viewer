'use strict';

// v0.9.1 模块二：卡片拖拽/缩放质感重做（中性磨砂槽 + 合法列数吸格 + 短促弹簧）
//                与手动刷新按钮三态微交互 + 原始 i18n 键泄漏修复

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = require('./meter-core');

const source = fs.readFileSync(path.join(__dirname, 'meter-renderer.js'), 'utf8');
const TPL_SOURCE = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'template.html'), 'utf8');
const I18N_SOURCE = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'i18n.js'), 'utf8');
const STYLES_SOURCE = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'styles.css'), 'utf8');
const GRID_SOURCE = fs.readFileSync(path.join(__dirname, 'src', 'renderer', 'dashboard-grid.js'), 'utf8');

function ruleOf(css, selector) {
  const needle = selector.replace(/\s*\{\s*$/, '') + ' {';
  const idx = css.indexOf(needle);
  if (idx < 0) return '';
  const open = css.indexOf('{', idx);
  const close = css.indexOf('}', open);
  if (open < 0 || close < 0) return '';
  return css.slice(open + 1, close);
}

function harness() {
  const elements = new Map();
  const docElements = new Map();
  const listeners = new Map();
  const element = () => {
    const attrs = new Map();
    const props = new Map();
    const el = {
      style: {
        display: '', opacity: '', position: '', top: '', left: '', right: '', bottom: '', width: '', height: '',
        setProperty(k, v) { props.set(k, v); },
        removeProperty(k) { props.delete(k); },
        getPropertyValue(k) { return props.get(k) || ''; }
      },
      children: [],
      hidden: false,
      textContent: '',
      get id() { return attrs.get('id') || ''; },
      set id(v) { attrs.set('id', String(v)); if (v) docElements.set(String(v), el); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v || '')); },
      classList: {
        add(c) {
          const cur = (attrs.get('class') || '').split(/\s+/).filter(Boolean);
          if (!cur.includes(c)) cur.push(c);
          attrs.set('class', cur.join(' '));
        },
        remove(c) {
          const cur = (attrs.get('class') || '').split(/\s+/).filter(x => x && x !== c);
          attrs.set('class', cur.join(' '));
        },
        toggle(c, on) {
          if (on === undefined) on = !this.contains(c);
          if (on) this.add(c); else this.remove(c);
        },
        contains(c) { return (attrs.get('class') || '').split(/\s+/).includes(c); }
      },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, new Map());
        listeners.get(el).set(type, fn);
      },
      removeEventListener(type) { listeners.get(el)?.delete(type); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id' && v) docElements.set(String(v), el);
      },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      remove() { },
      appendChild(x) { if (x) { x.parentElement = el; el.children.push(x); } },
      querySelectorAll() { return []; },
      querySelector() { return null; },
      closest() { return null; },
      replaceChildren() { el.children = []; },
      click() { listeners.get(el)?.get('click')?.(); },
      getBoundingClientRect() { return { left: 100, top: 100, width: 80, height: 28, right: 180, bottom: 128 }; },
      trigger(type, ev = {}) { listeners.get(el)?.get(type)?.(ev); }
    };
    return el;
  };

  const host = element();
  host.attachShadow = () => ({
    set innerHTML(value) { },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener(type, fn) {
      if (!listeners.has(host)) listeners.set(host, new Map());
      listeners.get(host).set(type, fn);
    },
    removeEventListener() { }
  });

  const scans = [], timers = [];
  const docListeners = new Map();
  const storageMap = new Map();
  const lStore = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); },
    clear() { storageMap.clear(); },
    get(k) { return storageMap.get(k); }
  };

  const sandbox = {
    location: { protocol: 'https:', hostname: '127.0.0.1', pathname: '/c/11111111-1111-1111-1111-111111111111' },
    document: {
      createElement: () => element(),
      getElementById: id => docElements.get(id) || null,
      documentElement: { appendChild() { } },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
      dispatchEvent(ev) {
        const type = ev?.type || ev;
        for (const fn of (docListeners.get(type) || [])) fn(ev);
      },
      querySelectorAll() { return []; },
      querySelector() { return null; },
      hidden: false
    },
    window: {
      innerWidth: 1440,
      innerHeight: 900,
      __APP_CONFIG__: { csrfToken: 'test' },
      contextMeterAPI: { scan: id => new Promise(resolve => scans.push({ id, resolve })) },
      matchMedia: () => ({ matches: false })
    },
    localStorage: lStore,
    __AGContextMeterCore: core,
    AbortController,
    Date,
    setTimeout: () => 1,
    clearTimeout() { },
    setInterval(callback) { timers.push(callback); return 1; },
    clearInterval() { },
    fetch: () => new Promise(() => { })
  };

  let first = true;
  sandbox.document.createElement = () => {
    if (first) { first = false; return host; }
    return element();
  };

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);

  return {
    sandbox,
    host,
    elements,
    lStore,
    flush: () => new Promise(resolve => setImmediate(resolve)),
    finishScan(i = 0) {
      scans[i]?.resolve({
        ok: true,
        data: {
          session: {
            groups: Object.fromEntries(['user', 'assistant', 'thinking', 'tools', 'summaries', 'system', 'definitions'].map(k => [k, core.empty()])),
            total: { chars: 100, low: 10, high: 50 },
            attachmentTotal: core.empty(),
            attachments: [],
            unknownFiles: 0,
            steps: 10,
            userMessages: 2,
            assistantMessages: 3
          },
          scannedAt: Date.now(),
          latest: null
        }
      });
    }
  };
}

test('v0.9.1 模块二 / A: 吸附列数严格锁死合法档位，绝不出现 5 列 7 列 9 列 11 列', async () => {
  const h = harness();
  const api = h.sandbox.__AGContextMeter;
  try {
    h.finishScan();
    await h.flush();

    const spans = (tier) => Array.from(api.legalCockpitSpansForTest(tier));
    assert.deepStrictEqual(spans('xl'), [4, 6, 8, 12], 'xl 宽屏仅允许 4/6/8/12 列');
    assert.deepStrictEqual(spans('wide'), [6, 12], 'wide 侧栏仅允许 6/12 列');
    assert.deepStrictEqual(spans('medium'), [6, 12], 'medium 侧栏仅允许 6/12 列');
    assert.deepStrictEqual(spans('narrow'), [12], 'narrow 窄栏锁死 12 列仅调高度');

    const legalXl = [4, 6, 8, 12];
    for (let raw = 1; raw <= 12; raw++) {
      const snapped = api.snapCockpitSpanForTest(raw, 'xl');
      assert.ok(legalXl.includes(snapped), `xl 下 ${raw} 列必须吸附到合法档位，实际 ${snapped}`);
    }
    assert.equal(api.snapCockpitSpanForTest(7, 'xl'), 8, '7 列必须吸附为 8 列，等距时优先更大一档');
    assert.equal(api.snapCockpitSpanForTest(5, 'xl'), 6, '5 列到 4 与 6 等距，按优先更大一档吸附为 6 列');
    assert.equal(api.snapCockpitSpanForTest(9, 'xl'), 8, '9 列必须吸附为 8 列');
    assert.equal(api.snapCockpitSpanForTest(11, 'xl'), 12, '11 列必须吸附为 12 列');
    for (let raw = 1; raw <= 12; raw++) {
      assert.ok([6, 12].includes(api.snapCockpitSpanForTest(raw, 'wide')), `wide 下 ${raw} 列必须吸附到 6 或 12`);
      assert.equal(api.snapCockpitSpanForTest(raw, 'narrow'), 12, 'narrow 下任何列数都必须锁死 12 列');
    }
  } finally {
    api.dispose();
  }
});

test('v0.9.1 模块二 / A: 拖拽与缩放背后的虚框/定位槽已彻底删除，零紫色零虚线零占位大字', () => {
  // v0.9.1 实机反馈：中空虚框与定位槽非常廉价，必须整体删除
  assert.equal(STYLES_SOURCE.includes('.ag-widget-resize-snap-ghost'), false, '缩放吸附虚框样式必须彻底删除');
  assert.equal(STYLES_SOURCE.includes('.ctx-widget-resize-slot'), false, '缩放定位槽样式必须彻底删除');
  assert.equal(STYLES_SOURCE.includes('.ctx-widget-placeholder'), false, '拖拽占位槽样式必须彻底删除');
  assert.equal(GRID_SOURCE.includes('resize-snap-ghost'), false, '严禁再创建缩放虚框元素');
  assert.equal(GRID_SOURCE.includes('ctx-widget-resize-slot'), false, '严禁再创建缩放定位槽元素');
  assert.equal(GRID_SOURCE.includes('ctx-widget-placeholder'), false, '严禁再创建拖拽占位槽元素');
  assert.doesNotMatch(GRID_SOURCE, /session\.widget\.dropHere/, '拖拽严never写入占位提示文字');
  assert.doesNotMatch(TPL_SOURCE, /松开以调整卡片位置|松开以移动到此位置/, '严禁出现占位提示大字');

  // 缩放角标任何交互态都必须是纯透明热区
  const neutralStates = ruleOf(STYLES_SOURCE, '#pane-ctx-session .ctx-widget-resize-handle:hover');
  assert.equal(neutralStates, '', '悬停态严禁单独定义色块底框规则');
  assert.match(STYLES_SOURCE, /#pane-ctx-session \.ctx-widget-resize-handle:hover,[\s\S]{0,900}background:\s*transparent;[\s\S]{0,120}border:\s*none;[\s\S]{0,80}box-shadow:\s*none;[\s\S]{0,80}outline:\s*none/,
    '缩放角标所有交互态必须统一为透明、无边框、无阴影、无 outline');
  assert.doesNotMatch(STYLES_SOURCE, /ctx-widget-resize-handle:hover\s*\{\s*background:\s*rgba\(192,\s*132,\s*252/, '严禁残留紫色悬停底框');
});

test('v0.9.1 模块二 / A: 会话面板卡片改为固定不可拖动，移除拖拽手柄、缩放抓手与工具栏', () => {
  assert.doesNotMatch(TPL_SOURCE, /ctx-widget-drag-handle|ag-widget-drag-handle/, '固定卡片不应包含拖拽手柄');
  assert.doesNotMatch(TPL_SOURCE, /ctx-widget-resize-handle|ag-widget-resize-handle/, '固定卡片不应包含缩放抓手');
  assert.doesNotMatch(TPL_SOURCE, /id="ctx-cockpit-toolbar"/, '应已移除预设与模块管理工具栏');
  assert.doesNotMatch(TPL_SOURCE, /data-widget-id="overview-kpi"/, '应已移除会话总览与关键指标卡片');
  assert.match(TPL_SOURCE, /data-widget-id="token-breakdown"/, '必须保留 Token 构成与费用卡片');
  assert.match(TPL_SOURCE, /data-widget-id="timing-speed"/, '必须保留耗时与流式效率卡片');
  assert.doesNotMatch(TPL_SOURCE, /id="speed-tokens"/, '应已移除本次输出 KPI 卡片');
  assert.match(STYLES_SOURCE, /#pane-ctx-session \.ctx-timing-kpi-bot\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/, '底部耗时卡片应为 2 列网格');
  const initFnSrc = GRID_SOURCE.slice(GRID_SOURCE.indexOf('function initSessionCockpitGrid()'));
  assert.doesNotMatch(initFnSrc, /pointerdown|ag-widget-resize-handle/, '固定卡片初始化函数不应绑定拖拽/缩放或注入抓手');
});

test('v0.9.1 模块二 / B: 会话总览卡片移除后不再渲染旧刷新按钮，但状态机与降级样式契约无报错', () => {
  assert.doesNotMatch(TPL_SOURCE, /id="btn-ctx-session-refresh"/, '会话总览卡片及其中刷新按钮应已移除');
  assert.match(source, /REFRESH_MIN_SPIN_MS = 420/, '最小旋转时长必须为 420ms');
  assert.match(source, /REFRESH_TERMINAL_HOLD_MS = 800/, '完成态与失败态必须持续 800ms');
  assert.match(source, /if \(refreshFeedbackInFlight\) return false;/, '加载中必须防重复点击');
});

test('v0.9.1 模块二 / C: 原始 i18n 键泄漏修复，session.ov.cacheHitLabel 与 costLabel 词条齐全', () => {
  const bracketRegex = /[（）\(\)]/;
  for (const key of ['session.ov.cacheHitLabel', 'session.ov.costLabel']) {
    const line = I18N_SOURCE.match(new RegExp(`['"]${key.replace(/\./g, '\\.')}['"]:\\s*(?:'(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")`))?.[0] || '';
    assert.ok(line, `必须补齐简体中文词条: ${key}`);
    assert.doesNotMatch(line, bracketRegex, `${key} 词条严禁含中英文括号`);
  }

  // 所有渲染层引用的 i18n 键必须真实存在，杜绝再次泄漏原始键名
  const dir = path.join(__dirname, 'src', 'renderer');
  const defined = new Set();
  for (const m of I18N_SOURCE.matchAll(/['"]([A-Za-z0-9_.]+)['"]:\s*['"]/g)) defined.add(m[1]);
  const namespace = /^(session|settings|composer|radial|tokens|speed|quota|enhance|models|reqLog|heat|status|key|turnFooter|header|msg|overlay|cli|update|unlock|audit|trace|trend|insight|collab)\b/;
  const missing = [];
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'i18n.js')) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const m of src.matchAll(/'([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+)'/g)) {
      const key = m[1];
      if (!namespace.test(key)) continue;
      if (!defined.has(key)) missing.push(`${key} <- ${file}`);
    }
  }
  // models.dev 是数据源品牌名而非 i18n 键，白名单放行
  const realMissing = missing.filter(item => !item.startsWith('models.dev '));
  assert.deepStrictEqual(realMissing, [], `渲染层引用了不存在的 i18n 键: ${realMissing.join(' | ')}`);
});
