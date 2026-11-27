(function () {
  const METER_VERSION = '0.9.0';
  const METER_DISPLAY_VERSION = '0.9.0';

  'use strict';
  if ((location.protocol !== 'https:' && location.protocol !== 'http:') || location.hostname !== '127.0.0.1') return;

  const HOT_RELOAD_SCROLL_IDS = ['panel', 'panel-tokens', 'panel-quota', 'view-quota', 'quota-view-body'];

  // 在替换或重载旧实例之前捕获当前打开面板、滚动位置与未保存设置草稿（同时兼容无 captureHotReloadState 的旧版本）
  let inheritedHotReloadState = null;
  try {
    if (typeof globalThis.__AGContextMeter?.captureHotReloadState === 'function') {
      inheritedHotReloadState = globalThis.__AGContextMeter.captureHotReloadState();
      const quotaScrollTop = document.getElementById('ag-context-meter')?.shadowRoot?.getElementById('view-quota')?.scrollTop;
      if (inheritedHotReloadState && quotaScrollTop > 0) {
        inheritedHotReloadState = {
          ...inheritedHotReloadState,
          scrollTops: { ...inheritedHotReloadState.scrollTops, 'view-quota': quotaScrollTop }
        };
      }
    } else if (typeof document !== 'undefined') {
      const prevHost = document.getElementById('ag-context-meter');
      const prevRoot = prevHost?.shadowRoot;
      if (prevRoot) {
        const pCtx = prevRoot.getElementById('panel');
        const pTokens = prevRoot.getElementById('panel-tokens');
        const pQuota = prevRoot.getElementById('panel-quota');
        const openPanel = (pQuota && !pQuota.hidden) ? 'quota'
          : ((pTokens && !pTokens.hidden) ? 'tokens'
            : ((pCtx && !pCtx.hidden) ? 'context' : 'none'));
        const activeTab = ['session', 'settings'].find(
          k => prevRoot.getElementById(`tab-ctx-${k}`)?.classList?.contains('active')
        ) || null;
        const scrollTops = {};
        for (const sId of HOT_RELOAD_SCROLL_IDS) {
          const n = prevRoot.getElementById(sId);
          if (n && Number(n.scrollTop) > 0) scrollTops[sId] = Number(n.scrollTop);
        }
        const openDrawers = [];
        for (const btnId of ['btn-toggle-rehydrate-details']) {
          if (prevRoot.getElementById(btnId)?.getAttribute?.('aria-expanded') === 'true') {
            openDrawers.push(btnId);
          }
        }
        const prevUpdatePop = prevRoot.getElementById('update-popover');
        inheritedHotReloadState = {
          capturedAt: Date.now(),
          openPanel,
          activeContextTab: activeTab === 'settings' ? 'session' : activeTab,
          isContextSettingsView: activeTab === 'settings',
          updatePopoverOpen: Boolean(prevUpdatePop && prevUpdatePop.style && prevUpdatePop.style.display === 'block'),
          updatePopoverTrigger: 'ctx',
          scrollTops,
          openDrawers,
          drafts: {}
        };
      }
    }
  } catch { }

  globalThis.__AGContextMeter?.dispose?.();
  const activeDisposers = (globalThis.__AGContextMeterDisposers = globalThis.__AGContextMeterDisposers || new Set());
  for (const fn of Array.from(activeDisposers)) {
    try { fn(); } catch { }
  }
  activeDisposers.clear();
  // 清理此前初始化异常或重复挂载遗留的孤儿宿主容器（含顶层径向宿主），保证页面内永远仅有唯一实例
  try {
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('#ag-context-meter, #ag-context-meter-radial-host, #ag-context-meter-modal-host, [data-ag-radial-top-layer], [data-ag-modal-top-layer]').forEach(node => {
        try {
          const isRadialTopNode = node.id === 'ag-context-meter-radial-host'
            || node.id === 'ag-context-meter-modal-host'
            || node.getAttribute?.('data-ag-radial-top-layer') === 'true'
            || node.getAttribute?.('data-ag-modal-top-layer') === 'true';
          if (typeof node.__agForceDispose === 'function') {
            node.__agForceDispose();
          }
          if (node.shadowRoot && typeof node.shadowRoot.innerHTML === 'string') {
            node.shadowRoot.innerHTML = '';
          }
          node.remove?.();
          if (isRadialTopNode) {
            return;
          }
          // 无主历史主宿主闭包节点：若无法完整卸载则剥离 ID 并维持静默，避免重插死循环
          node.removeAttribute?.('id');
          node.setAttribute?.('data-ag-retired', '1');
          if (node.style) {
            node.style.cssText = 'display:none!important;width:0!important;height:0!important;overflow:hidden!important;pointer-events:none!important;position:absolute!important;';
          }
        } catch { }
      });
    }
  } catch { }
  const {
    summarize,
    extractGeneratorMaxStep,
    isCheckpointNewerThanGenerator,
    buildPostCompactSummary,
    detectContextChangeEvents,
    parseGeneratorCall,
    calculateRequestApiCost,
    normalizeModelId,
    resolveStableModelId,
    resolveRequestedModelDisplay,
    formatEffortLabel,
    detectModelVendor,
    groupModelProduct,
    formatTokensK,
    isValidSpeedSample,
    resolveRequestRowSpeed,
    summarizeSessionSpeed,
    computeMedian,
    computeCacheReadStats,
    summarizeCacheReadStats,
    computeCacheHitSummary,
    normalizeSessionCallRecord,
    sanitizeTurnPreviewText,
    groupSessionCallsByTurns,
    ELV91_SCORE_RULE_VERSION,
    formatHumanDuration,
    computeStreamStability,
    calculateExperienceScore,
    evaluateGenerationExperience,
    getLvlForRange,
    getDailyModelCost,
    calculateIntervalCost,
    convertToCNY,
    selectPrimaryQuotaBucket,
    resolveQuotaWindowBucketPair,
    evaluateQuotaPace,
    splitModelDisplayAndEffort,
    resolvePlaceholderModelInfo,
    buildSessionCompositionBreakdown,
    sanitizeCompositionPreview,
    evaluateSessionRuntimeStatus,
    computeContextSegments,
    buildContextTrendSeries
  } = (globalThis.__AGContextMeterCore || {});
  const VALID_DOCK_POSITIONS = ['flow', 'compact', 'aux', 'page'];
  const VALID_QUOTA_WINDOW_MODES = ['auto', '5h', 'weekly', 'both'];
  const VALID_QUICK_MENU_STYLES = ['floating', 'topbar', 'bottombar', 'classic'];
  const RADIAL_STAGGER_MS = 34;
  const RADIAL_R_REST_360 = 56;
  const RADIAL_R_REST_180 = 92;
  const RADIAL_BAR_CLEARANCE_PX = 6;
  const RADIAL_R_FAR_MULTIPLIER = 1.85;
  const RADIAL_R_CLOSE_MULTIPLIER = 1.75;
  const RADIAL_BLUR_START_PX = 10;
  const RADIAL_DRAG_THRESHOLD_PX = 5;
  const RADIAL_EDGE_MARGIN_PX = 84;
  const ORB_RING_CIRCUMFERENCE = 122.52;
  const DEFAULT_VIEW_PREFS_KEY = 'ag_default_view_prefs_v1';
  const DEFAULT_VIEW_PREFS_FALLBACK = Object.freeze({
    heatView: 'daily',
    modelUsagePeriodDays: 7,
    costScope: 'period',
    contextTrendMode: 'total',
    contextTrendGranularity: 'step',
    timelineDeltaOnly: false,
    timelineSortOrder: 'newest',
    reqLogSortBy: 'time_desc'
  });

  function normalizeDefaultViewPrefs(raw, fallbackHeatView = null) {
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    const validHeat = new Set(['daily', 'weekly', 'monthly', 'yearly', 'cum']);
    const fbHeat = (typeof fallbackHeatView === 'string' && validHeat.has(fallbackHeatView))
      ? fallbackHeatView
      : DEFAULT_VIEW_PREFS_FALLBACK.heatView;
    const rawPeriod = Number(src.modelUsagePeriodDays);
    return {
      heatView: validHeat.has(src.heatView) ? src.heatView : fbHeat,
      modelUsagePeriodDays: (rawPeriod === 7 || rawPeriod === 30) ? rawPeriod : DEFAULT_VIEW_PREFS_FALLBACK.modelUsagePeriodDays,
      costScope: ['period', 'all'].includes(src.costScope) ? src.costScope : DEFAULT_VIEW_PREFS_FALLBACK.costScope,
      contextTrendMode: ['total', 'delta'].includes(src.contextTrendMode) ? src.contextTrendMode : DEFAULT_VIEW_PREFS_FALLBACK.contextTrendMode,
      contextTrendGranularity: ['step', 'turn'].includes(src.contextTrendGranularity) ? src.contextTrendGranularity : DEFAULT_VIEW_PREFS_FALLBACK.contextTrendGranularity,
      timelineDeltaOnly: typeof src.timelineDeltaOnly === 'boolean' ? src.timelineDeltaOnly : DEFAULT_VIEW_PREFS_FALLBACK.timelineDeltaOnly,
      timelineSortOrder: ['newest', 'oldest', 'delta_desc'].includes(src.timelineSortOrder) ? src.timelineSortOrder : DEFAULT_VIEW_PREFS_FALLBACK.timelineSortOrder,
      reqLogSortBy: ['time_desc', 'tokens_desc', 'cost_desc', 'duration_desc', 'speed_desc'].includes(src.reqLogSortBy) ? src.reqLogSortBy : DEFAULT_VIEW_PREFS_FALLBACK.reqLogSortBy
    };
  }

  function readInitialDefaultViewPrefs() {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(DEFAULT_VIEW_PREFS_KEY);
        if (raw) return normalizeDefaultViewPrefs(JSON.parse(raw));
      }
    } catch { }
    return { ...DEFAULT_VIEW_PREFS_FALLBACK };
  }
  let defaultViewPrefs = readInitialDefaultViewPrefs();
  let showTurnFooterStats = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_show_turn_footer_stats') : null;
      return saved === 'false' ? false : true;
    } catch { return true; }
  })();
  let showComposerQuotaSummary = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_show_composer_quota') : null;
      return saved === 'true';
    } catch { return false; }
  })();
  const quotaExpandedPoolKeys = new Set();
  let lastComputedQuotaView = null;
  let tflCardPinned = false;
  const VALID_TOPBAR_MODES = ['full', 'compact', 'hidden'];
  const VALID_PANEL_DOCK_MODES = ['popover', 'aux', 'page'];
  let topbarMode = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_topbar_mode') : null;
      if (VALID_TOPBAR_MODES.includes(saved)) return saved;
      const hideSaved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_hide_topbar') : null;
      const dock = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_dock_position') : null;
      if (hideSaved === 'true' || dock === 'hide') return 'hidden';
      if (dock === 'compact' || dock === 'fixed') return 'compact';
      return 'full';
    } catch { return 'full'; }
  })();
  let panelDockMode = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_panel_dock_mode') : null;
      if (VALID_PANEL_DOCK_MODES.includes(saved)) return saved;
      const dock = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_dock_position') : null;
      if (dock === 'aux') return 'aux';
      if (dock === 'page') return 'page';
      return 'popover';
    } catch { return 'popover'; }
  })();
  let autoHideTopbarOnDockedPanel = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_autohide_topbar_docked') : null;
      return saved === 'true';
    } catch { return false; }
  })();
  let isTopbarHidden = topbarMode === 'hidden';
  let dockPosition = (() => {
    if (panelDockMode === 'aux') return 'aux';
    if (panelDockMode === 'page') return 'page';
    return topbarMode === 'compact' ? 'compact' : 'flow';
  })();
  let dockFallbackReason = '';
  let auxViewTab = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_aux_view_tab') : null;
      return saved === 'browser' ? 'browser' : 'plugin';
    } catch { return 'plugin'; }
  })();
  let auxCollapsed = (() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('ag_aux_collapsed') === 'true';
    } catch { return false; }
  })();
  let auxWidthPx = (() => {
    try {
      const n = typeof localStorage !== 'undefined' ? Number(localStorage.getItem('ag_aux_width_px')) : NaN;
      return Number.isFinite(n) && n >= 260 && n <= 1200 ? Math.round(n) : null;
    } catch { return null; }
  })();
  const auxSavedPanelScrolls = new Map();
  let auxHiddenHostNodes = new Set();
  let quotaBadgeWindowMode = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_quota_badge_window_mode') : null;
      return VALID_QUOTA_WINDOW_MODES.includes(saved) ? saved : 'auto';
    } catch { return 'auto'; }
  })();
  // 旧 4 选 1 单选仅作为迁移输入保留，运行期真实状态由 3 个独立布尔开关承载
  let legacyQuickMenuStyle = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_quick_menu_style') : null;
      if (saved === 'orb') return 'floating';
      return VALID_QUICK_MENU_STYLES.includes(saved) ? saved : 'classic';
    } catch { return 'classic'; }
  })();
  const readRadialSwitchPref = (key, legacyStyle, list) => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    } catch { }
    return list.includes(legacyStyle);
  };
  let radialTopbarEnabled = readRadialSwitchPref('ag_radial_topbar_enabled', legacyQuickMenuStyle, ['topbar']);
  let radialBottombarEnabled = readRadialSwitchPref('ag_radial_bottombar_enabled', legacyQuickMenuStyle, ['bottombar']);
  let radialOrbHidden = (() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const savedOrb = localStorage.getItem('ag_radial_orb_enabled');
        if (savedOrb === 'false') return true;
        if (savedOrb === 'true') return false;
        if (localStorage.getItem('ag_radial_orb_hidden') === 'true') return true;
      }
    } catch { }
    return legacyQuickMenuStyle !== 'floating';
  })();
  let radialOrbEnabled = !radialOrbHidden;
  const deriveLegacyQuickMenuStyle = () => radialOrbEnabled
    ? 'floating'
    : (radialTopbarEnabled ? 'topbar' : (radialBottombarEnabled ? 'bottombar' : 'classic'));
  let quickMenuStyle = deriveLegacyQuickMenuStyle();
  let radialOrbPos = (() => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('ag_radial_orb_pos') : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Number.isFinite(Number(parsed.x)) && Number.isFinite(Number(parsed.y))) {
        return { x: Math.round(Number(parsed.x)), y: Math.round(Number(parsed.y)) };
      }
    } catch { }
    return null;
  })();
  const RADIAL_TOP_HOST_ID = 'ag-context-meter-radial-host';
  const RADIAL_TOP_Z_INDEX = '2147483000';
  const RADIAL_SYNC_ATTRS = new Set([
    'data-theme',
    'data-panel-tone',
    'data-occupancy',
    'data-marketplace-active',
    'data-quick-menu-style',
    'data-compacting'
  ]);
  const RADIAL_TOP_NODE_IDS = new Set([
    'ctx-radial-orb',
    'ctx-radial-layer',
    'ctx-radial-center-close',
    'ctx-orb-ring-fill',
    'ctx-orb-pct'
  ]);
  let radialHost = null;
  let radialShadow = null;
  let radialDisposed = false;

  const host = document.createElement('div');
  host.id = 'ag-context-meter';
  host.setAttribute('data-layout', 'wide');
  host.setAttribute('data-dock', dockPosition);
  host.setAttribute('data-topbar-mode', topbarMode);
  host.setAttribute('data-panel-dock-mode', panelDockMode);
  if (topbarMode === 'hidden') host.setAttribute('data-topbar-hidden', 'true');
  host.setAttribute('data-window-active', 'true');

  function syncRadialHostAttributes() {
    if (radialDisposed || !radialHost) return;
    for (const attrName of RADIAL_SYNC_ATTRS) {
      const val = host.getAttribute?.(attrName);
      if (val !== null && val !== undefined) radialHost.setAttribute?.(attrName, val);
      else radialHost.removeAttribute?.(attrName);
    }
  }

  function disposeRadialTopLayer() {
    radialDisposed = true;
    try {
      if (radialShadow && typeof radialShadow.innerHTML === 'string') {
        radialShadow.innerHTML = '';
      }
    } catch { }
    try { radialHost?.remove?.(); } catch { }
    radialHost = null;
    radialShadow = null;
  }

  if (typeof host.setAttribute === 'function') {
    const origSetAttr = host.setAttribute.bind(host);
    host.setAttribute = (name, value) => {
      origSetAttr(name, value);
      if (radialHost && RADIAL_SYNC_ATTRS.has(name)) {
        radialHost.setAttribute?.(name, value);
      }
    };
  }
  if (typeof host.removeAttribute === 'function') {
    const origRemoveAttr = host.removeAttribute.bind(host);
    host.removeAttribute = (name) => {
      origRemoveAttr(name);
      if (radialHost && RADIAL_SYNC_ATTRS.has(name)) {
        radialHost.removeAttribute?.(name);
      }
    };
  }

  const shadow = host.attachShadow({ mode: 'open' });
  // 防止点击插件顶栏、额度/上下文/速度/用量入口或右栏面板时抢走宿主分屏窗格焦点并跳回左窗格（PR #79）
  const bindShadowFocusGuard = (rootNode) => {
    if (typeof rootNode?.addEventListener !== 'function') return;
    const EDITABLE_TARGET_SELECTOR = 'input, textarea, select, option, label, [contenteditable]';
    rootNode.addEventListener('mousedown', (e) => {
      const target = e?.target;
      const targetEl = target && typeof target.closest === 'function' ? target : target?.parentElement;
      const isEditable = Boolean(targetEl?.closest?.(EDITABLE_TARGET_SELECTOR));
      if (!isEditable) e?.preventDefault?.();
      e?.stopPropagation?.();
    });
    rootNode.addEventListener('pointerdown', (e) => {
      e?.stopPropagation?.();
    });
    rootNode.addEventListener('click', (e) => {
      e?.stopPropagation?.();
    });
  };
  bindShadowFocusGuard(shadow);

  // Antigravity 本地真实 Token 统计基准数据（纯净初始状态，启动时由宿主实时扫描本地实际账本注入）
  const ANTIGRAVITY_TOKEN_DATA = {
    updatedAt: "",
    firstUseDate: null,
    recentRequestLogs: [],
    summary: {
      grandTotalTokens: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalCacheTokens: 0,
      todayTokens: 0,
      monthTokens: 0,
      yearTokens: 0,
      totalSteps: 0,
      totalConversations: 0,
      firstUseDate: null,
      activeDaysCount: 0
    },
    dailyMap: {},
    dailyModelMap: {},
    dailyModelMapBySource: null,
    modelMetaByKey: null,
    speedRecords: []
  };

  const RING_RADIUS = 6.5;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  /* @INSERT_STYLES_AND_TEMPLATE */

  (document.body || document.documentElement).appendChild(host);

  function extractRadialTopLayerCss() {
    let fullCss = '';
    try {
      fullCss = shadow.querySelector?.('style')?.textContent || '';
    } catch { }
    if (!fullCss && typeof shadow.innerHTML === 'string') {
      const m = shadow.innerHTML.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
      if (m) fullCss = m[1];
    }
    const startMarker = '/* @RADIAL_TOP_LAYER_CSS_START */';
    const endMarker = '/* @RADIAL_TOP_LAYER_CSS_END */';
    const startIdx = fullCss.indexOf(startMarker);
    const endIdx = fullCss.indexOf(endMarker);
    const bodyCss = (startIdx >= 0 && endIdx > startIdx)
      ? fullCss.slice(startIdx, endIdx + endMarker.length)
      : fullCss;
    return `
      :host {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        display: block !important;
        width: 0 !important;
        height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 0 !important;
        background: transparent !important;
        overflow: visible !important;
        pointer-events: none !important;
        z-index: ${RADIAL_TOP_Z_INDEX} !important;
        font: 12px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
        --ag-ring-warn: #f59e0b;
        --ag-ring-danger: #ef4444;
      }
      :host([data-marketplace-active="true"]) #ctx-radial-orb,
      :host([data-marketplace-active="true"]) #ctx-radial-layer {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
      ${bodyCss}
    `;
  }

  function ensureRadialHostAtBodyEnd() {
    if (radialDisposed || !radialHost) return false;
    if (globalThis.__AGContextMeterActiveHost && globalThis.__AGContextMeterActiveHost !== host) return false;
    const topParent = document.body || document.documentElement;
    if (!topParent || typeof topParent.appendChild !== 'function') return false;
    try {
      if (typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('#ag-context-meter-radial-host, [data-ag-radial-top-layer]').forEach(extra => {
          if (!extra || extra === radialHost) return;
          try {
            if (typeof extra.__agForceDispose === 'function') extra.__agForceDispose();
            if (extra.shadowRoot && typeof extra.shadowRoot.innerHTML === 'string') extra.shadowRoot.innerHTML = '';
            extra.remove?.();
          } catch { }
        });
      }
    } catch { }
    const currentLast = topParent.lastElementChild ?? (Array.isArray(topParent.children) ? topParent.children[topParent.children.length - 1] : null);
    if (radialHost.parentElement !== topParent || currentLast !== radialHost) {
      topParent.appendChild(radialHost);
      return true;
    }
    return false;
  }

  // 将悬浮圆球与径向菜单抽离到 document.body 末尾独立顶层容器，避免被宿主侧栏/辅助栏/浏览器层叠上下文遮挡
  (() => {
    try {
      const topParent = document.body || document.documentElement;
      if (!topParent || typeof topParent.appendChild !== 'function' || typeof document.createElement !== 'function') return;
      if (typeof shadow.appendChild !== 'function' || typeof shadow.querySelector !== 'function') return;
      const orbNode = shadow.getElementById?.('ctx-radial-orb');
      const layerNode = shadow.getElementById?.('ctx-radial-layer');
      if (!orbNode || !layerNode) return;
      const candidate = document.createElement('div');
      if (!candidate || typeof candidate.attachShadow !== 'function') return;
      const candidateShadow = candidate.attachShadow({ mode: 'open' });
      if (!candidateShadow || candidateShadow === shadow) return;

      radialHost = candidate;
      radialShadow = candidateShadow;
      radialHost.id = RADIAL_TOP_HOST_ID;
      radialHost.setAttribute?.('data-ag-radial-top-layer', 'true');
      if (radialHost.style) {
        radialHost.style.cssText = `position:fixed!important;top:0!important;left:0!important;width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:visible!important;pointer-events:none!important;z-index:${RADIAL_TOP_Z_INDEX}!important;`;
      }
      const styleEl = document.createElement('style');
      if (styleEl) {
        styleEl.textContent = extractRadialTopLayerCss();
        radialShadow.appendChild?.(styleEl);
      }
      for (const node of [orbNode, layerNode]) {
        const prevParent = node.parentElement;
        if (prevParent && prevParent !== radialShadow && Array.isArray(prevParent.children)) {
          const idx = prevParent.children.indexOf(node);
          if (idx >= 0) prevParent.children.splice(idx, 1);
        }
        radialShadow.appendChild?.(node);
      }
      bindShadowFocusGuard(radialShadow);
      radialHost.__agForceDispose = disposeRadialTopLayer;
      activeDisposers.add(disposeRadialTopLayer);
      topParent.appendChild(radialHost);
      syncRadialHostAttributes();
    } catch {
      radialHost = null;
      radialShadow = null;
    }
  })();

  let hostSettingsCtrl = null;
  const MODAL_TOP_HOST_ID = 'ag-context-meter-modal-host';
  let modalTopHost = null;
  let modalTopShadow = null;
  const composerSummary = shadow.getElementById('composer-status-bar');
  const isRadialTopLayerId = id => RADIAL_TOP_NODE_IDS.has(id) || id.startsWith('radial-slot-') || id.startsWith('radial-item-');
  const getPluginSearchRoots = () => {
    const roots = [shadow];
    if (radialShadow && !roots.includes(radialShadow)) roots.push(radialShadow);
    if (modalTopShadow && !roots.includes(modalTopShadow)) roots.push(modalTopShadow);
    const hsRoot = hostSettingsCtrl?.getPageRoot?.();
    if (hsRoot && !roots.includes(hsRoot)) roots.push(hsRoot);
    return roots;
  };
  const syncHostSettingsThemeAttrs = (targetNode = null) => {
    const target = targetNode || hostSettingsCtrl?.getPageHost?.();
    if (!target) return;
    try {
      const themeAttr = host.getAttribute?.('data-theme');
      if (themeAttr) target.setAttribute?.('data-theme', themeAttr);
      else target.removeAttribute?.('data-theme');
      const toneAttr = host.getAttribute?.('data-panel-tone');
      if (toneAttr) target.setAttribute?.('data-panel-tone', toneAttr);
      else target.removeAttribute?.('data-panel-tone');
        const copyVars = [
        '--ag-host-bg', '--ag-host-accent', '--ag-accent', '--ag-custom-panel-bg', '--ag-custom-ring-used', '--ag-custom-ring-track',
        '--ag-custom-context-text', '--ag-custom-speed', '--ag-custom-token-total', '--ag-custom-token-accent',
        '--ag-custom-heat-low', '--ag-custom-heat-high',
        '--ag-heat-lvl-0', '--ag-heat-lvl-1', '--ag-heat-lvl-2', '--ag-heat-lvl-3', '--ag-heat-lvl-4'
      ];
      for (const vName of copyVars) {
        const val = host.style?.getPropertyValue?.(vName);
        if (val) target.style?.setProperty?.(vName, val);
        else target.style?.removeProperty?.(vName);
      }
    } catch { }
  };
  const el = id => {
    if (id === 'composer-status-bar') return composerSummary;
    if (id.startsWith('csb-') || id.startsWith('tfl-') || id === 'token-five-line-card') return shadow.getElementById(id) || composerSummary?.querySelector?.('#' + id) || null;
    if (isRadialTopLayerId(id) && radialShadow) {
      const topNode = radialShadow.getElementById?.(id);
      if (topNode) return topNode;
    }
    let node = shadow.getElementById(id);
    if (!node && hostSettingsCtrl && typeof hostSettingsCtrl.findElementById === 'function') {
      node = hostSettingsCtrl.findElementById(id);
    }
    if (!node) {
      if (id === 'btn-github-repo-ctx') node = shadow.getElementById('btn-github-repo') || hostSettingsCtrl?.findElementById?.('btn-github-repo');
      else if (id === 'btn-check-update-ctx') node = shadow.getElementById('btn-check-update') || hostSettingsCtrl?.findElementById?.('btn-check-update');
      else if (id === 'btn-github-repo') node = shadow.getElementById('btn-github-repo-ctx') || hostSettingsCtrl?.findElementById?.('btn-github-repo-ctx');
      else if (id === 'btn-check-update') node = shadow.getElementById('btn-check-update-ctx') || hostSettingsCtrl?.findElementById?.('btn-check-update-ctx');
    }
    return node;
  };
  /* @INSERT_I18N_MODULE */
  const fmt = v => v == null ? '—' : Math.round(v).toLocaleString('en-US');
  const short = v => {
    if (v == null) return '—';
    if (v >= 1e9) return `${parseFloat((v / 1e9).toFixed(2))}B`;
    if (v >= 1e6) return `${parseFloat((v / 1e6).toFixed(2))}M`;
    if (v >= 1000) return `${parseFloat((v / 1000).toFixed(1))}K`;
    return fmt(v);
  };
  // 悬停信息气泡专用紧凑计数格式（如 37k、475k、1.05M）
  const fmtBubbleToken = v => {
    if (v == null) return t('common.unknown');
    if (v >= 1e9) return `${parseFloat((v / 1e9).toFixed(2))}B`;
    if (v >= 1e6) return `${parseFloat((v / 1e6).toFixed(2))}M`;
    if (v >= 1000) {
      const k = v / 1000;
      return k >= 10 ? `${Math.round(k)}k` : `${parseFloat(k.toFixed(1))}k`;
    }
    return String(Math.round(v));
  };
  const range = value => value ? `≈ ${short(value.low)}–${short(value.high)}` : '—';
  const token = value => value == null ? t('common.notProvided') : `${fmt(value)} tokens`;
  const state = {
    route: null, count: 0, latest: null, requestAt: 0, requestError: '',
    requestBusy: false, requestNext: 0, scanBusy: false, scanNext: 0,
    scanError: '', scan: null, generation: 0, controllers: new Set(),
    disposed: false, layoutMode: 'wide', tooltipOpen: false,
    callsHydrated: false, syncedFinalMap: new Map(), pendingFinalCalls: new Map(),
    quarantinedOversizeMap: new Map(), flushFinalsBusy: false, pendingFlushForceSync: false,
    nextFlushRetryAt: 0, nextOversizeRetryAt: 0,
    displayedCallRecord: null, displayedCallSig: '', pendingLatestCallRecord: null,
    pinnedCallRecord: null, latestCallDetailOpen: false, lastAnimatedCallSig: '',
    historyDrawerOpen: false, sessionTimeline: null, timelineLoading: false,
    timelineError: '', expandedTurnKeys: new Set(), timelinePageLimit: 10,
    timelineAutoExpandedRoute: null, timelineRenderedRoute: null,
    timelineInsightTab: 'turns', timelineDeltaOnly: Boolean(defaultViewPrefs.timelineDeltaOnly),
    timelineSortOrder: defaultViewPrefs.timelineSortOrder,
    contextTrendMode: defaultViewPrefs.contextTrendMode,
    contextTrendGranularity: defaultViewPrefs.contextTrendGranularity,
    selectedTrendCallId: null, lastTrendSeries: null,
    timelineFileFilter: 'all', timelineFileQuery: '',
    timelineCmdFilter: 'all', timelineCmdQuery: '',
    ctxSubtrackMode: null, ctxZerosExpanded: false, ctxHoveredCategory: null,
    ctxTreeMode: 'full', ctxCompareBase: 'prev_step', expandedTreeCats: new Set(),
    ctxFocusedTreeCat: null, ctxCockpitTab: 'tree', ctxWidthTier: 'narrow', ctxAutoExpandedAuxRoute: null,
    timingDiagExpanded: false, trendCompressAll: false, trendLatencyOverlay: false,
    inspectorViewMode: 'tree', inspectorSearchQuery: '', inspectorSortBy: 'size',
    inspectorAsstSubFilter: 'all', inspectorPreviewMode: 'raw',
    csiSelectedDate: null, csiWorkspaceFilter: 'all', csiSearchQuery: '', csiSortBy: 'recent',
    forcedPanelWidthForTest: null,
    radialMenuOpen: false, radialClosing: false, radialAnchorMode: 'floating', radialCloseTimer: null, radialAlignTimer: null,
    orbLinkedPanel: null, orbSwapAnimTimer: null,
    orbLastSnapshotKey: '', orbOverrideForTest: null,
    lastTimelineFetchAt: 0, lastTimelineCallSig: '', callRenderTimer: null,
    callEnterAnimTimer: null,
    speedBreakdownOpen: false, livePendingRequest: null, liveWaitTickTimer: null,
    lastRequestedModelByCascade: new Map(),
    streamSampleTracker: null, liveSpeed: null, turnState: null, lastSpeedEval: null, speedOverrideForTest: null,
    compacting: null, compactProbeTimer: null, pendingCompactForceScan: false,
    lastCompactForceScanAt: 0, hostContextWindowUsage: null,
    lastDomCompactingActive: false, lastDomCompactedBannerCount: -1,
    layout: null, lastLayoutKey: '', lastHostFocusedRoute: null, lastActiveSideChatId: null, pinnedViewRoute: null, restoredFromCache: false
  };
  const UUID_STRICT_RE = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
  const SIDE_CHAT_TAB_PREFIXES = [
    { prefix: 'subagent_convo__', kind: 'subagent' },
    { prefix: 'side_question__', kind: 'side_question' },
    { prefix: 'subagent__', kind: 'browser_subagent' }
  ];
  const SNAPSHOT_STATE_KEYS = [
    'count', 'latest', 'sessionCostTotal', 'requestAt', 'requestError',
    'scan', 'scanError', 'displayedCallRecord', 'displayedCallSig',
    'sessionTimeline', 'timelineRenderedRoute', 'lastSpeedEval'
  ];
  const SESSION_SNAPSHOT_TTL_MS = 10 * 60 * 1000;
  const sessionSnapshotCache = new Map();
  let lastScopeRenderSig = '';
  const safeDecode = raw => { try { return decodeURIComponent(raw); } catch { return raw; } };
  const sameRouteId = (a, b) => Boolean(a && b && String(a).toLowerCase() === String(b).toLowerCase());

  function parseSideChatTabId(raw) {
    const val = String(raw || '').trim();
    for (const { prefix, kind } of SIDE_CHAT_TAB_PREFIXES) {
      if (!val.startsWith(prefix)) continue;
      const id = val.slice(prefix.length).trim();
      return UUID_STRICT_RE.test(id) ? { id, kind, tabId: val } : null;
    }
    return null;
  }

  // 解析同屏会话拓扑：支持 Split 多窗格 (/c/<id1>+<id2>?focused=<id>) 与右侧 Side Chat (?tab= 及 DOM [data-tab-id])
  function parseConversationLayout(
    loc = (typeof location !== 'undefined' ? location : null),
    doc = (typeof document !== 'undefined' ? document : null)
  ) {
    const pathname = String(loc?.pathname || '');
    const search = String(loc?.search || '');
    const segMatch = pathname.match(/^\/c\/([^/?#]+)(?:\/|$)/i) || search.match(/[?&]cascadeId=([^&#]*)/i);
    const rawTokens = segMatch ? safeDecode(segMatch[1]).split('+').map(s => s.trim()).filter(Boolean) : [];
    const hasBlankSplitPane = rawTokens.includes('_new');
    const panes = [];
    const seenPane = new Set();
    for (const tok of rawTokens) {
      const lower = tok.toLowerCase();
      if (UUID_STRICT_RE.test(tok) && !seenPane.has(lower)) {
        seenPane.add(lower);
        panes.push(tok);
      }
    }

    const focusMatch = search.match(/[?&]focused=([^&#]*)/i);
    const rawFocused = focusMatch ? safeDecode(focusMatch[1]).trim() : null;
    const focusedIsBlankPane = rawFocused === '_new';
    const focusedPaneId = (rawFocused && panes.find(id => sameRouteId(id, rawFocused))) || panes[0] || null;

    const sideChats = [];
    const pushSideChat = (parsed, title = '', active = false) => {
      if (!parsed || seenPane.has(parsed.id.toLowerCase())) return;
      const cleanTitle = String(title || '').replace(/\s+tab$/i, '').trim();
      const hit = sideChats.find(s => sameRouteId(s.id, parsed.id));
      if (hit) {
        if (active) hit.isActiveTab = true;
        if (!hit.titleHint && cleanTitle) hit.titleHint = cleanTitle;
        return;
      }
      sideChats.push({ id: parsed.id, kind: parsed.kind, tabId: parsed.tabId, titleHint: cleanTitle, isActiveTab: Boolean(active) });
    };

    const tabMatch = search.match(/[?&]tab=([^&#]*)/i);
    const urlTab = tabMatch ? parseSideChatTabId(safeDecode(tabMatch[1])) : null;
    try {
      const nodes = doc?.querySelectorAll?.('[data-tab-id]') || [];
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const parsed = parseSideChatTabId(node?.getAttribute?.('data-tab-id'));
        if (!parsed) continue;
        const cls = String(node.className || node.getAttribute?.('class') || '').split(/\s+/);
        const domActive = node.getAttribute?.('aria-selected') === 'true'
          || node.getAttribute?.('data-active') === 'true'
          || (cls.includes('bg-secondary') && !cls.includes('bg-transparent'));
        const title = node.getAttribute?.('title') || node.getAttribute?.('aria-label') || node.textContent || '';
        pushSideChat(parsed, title, urlTab ? sameRouteId(parsed.id, urlTab.id) : domActive);
      }
    } catch { }
    if (urlTab) pushSideChat(urlTab, '', true);

    const sideChat = sideChats.find(s => s.isActiveTab) || sideChats[0] || null;
    const targets = [
      ...panes.map((id, index) => ({ id, role: 'pane', kind: 'pane', index, isFocused: Boolean(id === focusedPaneId && !focusedIsBlankPane) })),
      ...sideChats.map((s, sIdx) => ({ ...s, role: 'sidechat', sideIndex: sIdx, index: panes.length + sIdx, isFocused: false }))
    ];
    const sideKey = sideChats.map(s => `${s.kind}:${s.id}${s.isActiveTab ? '*' : ''}`).join(',');
    return {
      panes, focusedPaneId, focusedIsBlankPane, hasBlankSplitPane,
      sideChat, sideChats, activeSideChatId: sideChat?.id || null,
      targets, isMultiSession: targets.length > 1,
      layoutKey: `${panes.join('+')}|${focusedPaneId || ''}|${focusedIsBlankPane ? 'blank' : ''}|${sideKey}`
    };
  }

  function resolveEffectiveRoute(layout, commit = false) {
    if (!layout) return null;
    let pinned = state.pinnedViewRoute || null;
    if (pinned && state.lastHostFocusedRoute && layout.focusedPaneId && !sameRouteId(state.lastHostFocusedRoute, layout.focusedPaneId)) {
      pinned = null;
    }
    if (
      pinned && state.lastActiveSideChatId && layout.activeSideChatId &&
      !sameRouteId(state.lastActiveSideChatId, layout.activeSideChatId) &&
      layout.sideChats.some(s => sameRouteId(s.id, pinned))
    ) {
      pinned = layout.activeSideChatId;
    }
    if (pinned) {
      pinned = layout.targets.find(t => sameRouteId(t.id, pinned))?.id || null;
      if (pinned && layout.focusedPaneId && !layout.focusedIsBlankPane && sameRouteId(pinned, layout.focusedPaneId)) {
        pinned = null;
      }
    }
    if (commit) {
      state.pinnedViewRoute = pinned;
      state.lastHostFocusedRoute = layout.focusedPaneId || null;
      state.lastActiveSideChatId = layout.activeSideChatId || null;
      state.layout = layout;
    }
    return pinned || layout.focusedPaneId || layout.sideChat?.id || null;
  }

  const route = () => resolveEffectiveRoute(parseConversationLayout(), true);

  function saveSessionSnapshotToCache(routeId) {
    if (!routeId || (!state.latest && !state.scan && !state.sessionCalls?.length)) return;
    const patch = { sessionCalls: Array.isArray(state.sessionCalls) ? state.sessionCalls.slice() : [] };
    for (const k of SNAPSHOT_STATE_KEYS) {
      if (state[k] !== undefined) patch[k] = state[k];
    }
    sessionSnapshotCache.delete(routeId);
    sessionSnapshotCache.set(routeId, {
      savedAt: Date.now(),
      accountScope: quotaState.accountScopeKey || null,
      patch,
      callsEntries: state.sessionCallsMap ? Array.from(state.sessionCallsMap.entries()) : []
    });
    if (sessionSnapshotCache.size > 10) {
      sessionSnapshotCache.delete(sessionSnapshotCache.keys().next().value);
    }
  }

  function readSessionSnapshotFromCache(routeId) {
    const snap = routeId ? sessionSnapshotCache.get(routeId) : null;
    if (!snap) return null;
    if (
      Date.now() - snap.savedAt > SESSION_SNAPSHOT_TTL_MS ||
      (snap.accountScope && quotaState.accountScopeKey && snap.accountScope !== quotaState.accountScopeKey)
    ) {
      sessionSnapshotCache.delete(routeId);
      return null;
    }
    return snap;
  }

  function isSameScreenSessionSwitch(prevLayout, nextLayout, prevId, nextId) {
    if (!prevId || !nextId || prevId === nextId || !prevLayout || !nextLayout) return false;
    const prevIds = new Set(prevLayout.targets.map(item => item.id.toLowerCase()));
    const nextIds = new Set(nextLayout.targets.map(item => item.id.toLowerCase()));
    let shared = false;
    for (const id of prevIds) {
      if (nextIds.has(id)) { shared = true; break; }
    }
    return shared && (prevIds.has(prevId.toLowerCase()) || nextIds.has(prevId.toLowerCase()))
      && (prevIds.has(nextId.toLowerCase()) || nextIds.has(nextId.toLowerCase()));
  }

  function getScopeTargetLabel(target, layout) {
    if (!target) return '';
    if (target.role !== 'sidechat') {
      return (layout?.panes?.length || 0) <= 1 ? t('scope.pane.single') : t('scope.pane.indexed', { n: (target.index || 0) + 1 });
    }
    const base = target.kind === 'side_question'
      ? t('scope.side.question')
      : (target.kind === 'browser_subagent' ? t('scope.side.browser') : t('scope.side.subagent'));
    const peers = (layout?.sideChats || []).filter(s => s.kind === target.kind);
    const idx = peers.length > 1 ? peers.findIndex(s => sameRouteId(s.id, target.id)) : -1;
    return idx >= 0 ? `${base} ${idx + 1}` : base;
  }

  function selectConversationScopeView(targetId) {
    if (state.disposed || !targetId) return false;
    const cur = state.layout || parseConversationLayout();
    const hit = cur.targets.find(item => sameRouteId(item.id, targetId));
    if (!hit) return false;
    state.pinnedViewRoute = (cur.focusedPaneId && !cur.focusedIsBlankPane && sameRouteId(hit.id, cur.focusedPaneId)) ? null : hit.id;
    lastScopeRenderSig = '';
    tick();
    return true;
  }

  function resumeFollowFocusView() {
    if (state.disposed) return false;
    const wasPinned = Boolean(state.pinnedViewRoute);
    state.pinnedViewRoute = null;
    lastScopeRenderSig = '';
    if (wasPinned) tick(); else renderConversationScopeUI(true);
    return true;
  }

  const paneCloseSelection = new Set();
  let paneBatch = false;
  let paneCloseBusy = false;
  let paneMenuId = null;
  let paneHoverId = null;
  let paneHighlightFrame = 0;
  let paneLastPaint = 0;

  function findNativePane(id) {
    const views = document.querySelectorAll?.('[data-testid="conversation-view"][data-cascade-id]') || [];
    const view = Array.from(views).find(node => sameRouteId(node.getAttribute('data-cascade-id'), id));
    const content = view?.closest?.('[data-pane-id]');
    const paneId = content?.getAttribute('data-pane-id');
    if (!paneId) return null;
    let container = content;
    let close = null;
    while (container?.getAttribute('data-pane-id') === paneId) {
      close = Array.from(container.querySelectorAll('[data-testid="close-pane-button"]'))
        .find(button => button.closest('[data-pane-id]')?.getAttribute('data-pane-id') === paneId);
      if (close) break;
      const parent = container.parentElement?.closest('[data-pane-id]');
      if (parent?.getAttribute('data-pane-id') !== paneId) break;
      container = parent;
    }
    return { content, container, close };
  }

  function setScopeTopLayer(node, open) {
    if (!node) return;
    if (!open && !node.hidden) {
      try { node.hidePopover?.(); } catch { }
    }
    if (open && node.hidden) {
      node.hidden = false;
      try { node.showPopover?.(); } catch { }
    }
    node.hidden = !open;
  }

  function dismissPaneMenu() {
    paneMenuId = null;
    setScopeTopLayer(el('ctx-scope-menu'), false);
  }

  function syncPaneHighlights() {
    if (paneHighlightFrame || typeof requestAnimationFrame !== 'function') return;
    paneHighlightFrame = requestAnimationFrame(now => {
      paneHighlightFrame = 0;
      const overlay = el('ctx-scope-highlights');
      if (!overlay) return;
      const visible = !state.disposed && !el('panel')?.hidden && !el('pane-ctx-session')?.hidden && !el('ctx-scope-bar')?.hidden;
      if (!visible) {
        paneHoverId = null;
        paneBatch = false;
        paneCloseSelection.clear();
        dismissPaneMenu();
        syncPaneBatchControls();
      }
      const hover = paneMenuId || paneHoverId;
      const marked = visible ? new Set([...paneCloseSelection, hover].filter(Boolean)) : new Set();
      if (marked.size && now - paneLastPaint < 48) {
        syncPaneHighlights();
        return;
      }
      paneLastPaint = now;
      const boxes = [];
      for (const id of marked) {
        const pane = findNativePane(id);
        const rect = pane?.container.getBoundingClientRect();
        if (!rect?.width || !rect.height) continue;
        const verticalPad = Math.min(4, rect.height / 2);
        const box = document.createElement('div');
        box.className = 'ctx-scope-highlight';
        box.style.left = `${Math.max(0, rect.left + 2)}px`;
        box.style.width = `${Math.max(0, Math.min(window.innerWidth, rect.right) - Math.max(0, rect.left + 2) - 2)}px`;
        box.style.top = `${Math.max(0, rect.top + verticalPad)}px`;
        box.style.height = `${Math.max(0, Math.min(window.innerHeight, rect.bottom) - Math.max(0, rect.top + verticalPad) - verticalPad)}px`;
        if (id === hover) {
          const row = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]'))
            .find(node => sameRouteId(node.getAttribute('data-cascade-id'), id));
          const message = pane.content.querySelector('[data-testid="user-message"], [data-testid="user-input"], [data-testid="chat-message-user"]');
          const title = (row?.textContent?.trim() || message?.textContent?.trim() || '').replace(/[（）()]/g, '').slice(0, 180);
          if (title) {
            const label = document.createElement('span');
            label.textContent = title;
            box.appendChild(label);
          }
        }
        boxes.push(box);
      }
      const signature = boxes.map(box => box.getAttribute('style') + box.textContent).join('|');
      if (overlay._paneSig !== signature) {
        overlay.replaceChildren(...boxes);
        overlay._paneSig = signature;
      }
      setScopeTopLayer(overlay, boxes.length > 0);
      if (marked.size) syncPaneHighlights();
    });
  }

  function syncPaneBatchControls(layout = state.layout || parseConversationLayout()) {
    const toggle = el('ctx-scope-batch');
    const actions = el('ctx-scope-batch-actions');
    const close = el('ctx-scope-batch-close');
    if (!toggle || !actions || !close) return;
    for (const id of paneCloseSelection) {
      if (!layout.panes.includes(id)) paneCloseSelection.delete(id);
    }
    toggle.hidden = layout.panes.length < 2;
    if (toggle.hidden) {
      paneBatch = false;
      paneCloseSelection.clear();
    }
    toggle.setAttribute('aria-pressed', String(paneBatch));
    actions.hidden = !paneBatch;
    close.disabled = paneCloseBusy || !paneCloseSelection.size;
    close.textContent = t('scope.closeSelected', { n: Math.min(paneCloseSelection.size, Math.max(0, layout.panes.length - 1)) });
    for (const pill of el('ctx-scope-pills')?.children || []) {
      if (pill.getAttribute?.('data-scope-role') !== 'pane') continue;
      const selected = paneCloseSelection.has(pill.getAttribute('data-scope-id'));
      pill.classList?.toggle?.('is-marked', selected);
      if (paneBatch) {
        pill.setAttribute('role', 'checkbox');
        pill.setAttribute('aria-checked', String(selected));
        pill.removeAttribute('aria-selected');
      }
    }
  }

  async function closeNativePanes(ids, keepId) {
    if (paneCloseBusy) return;
    paneCloseBusy = true;
    syncPaneBatchControls();
    let skipped = false;
    try {
      for (const id of ids) {
        const { panes } = parseConversationLayout();
        if (!panes.includes(id)) continue;
        if (panes.length < 2 || id === keepId) { skipped = true; continue; }
        const button = findNativePane(id)?.close;
        if (!button?.isConnected || button.disabled) { skipped = true; continue; }
        button.click();
        for (let retry = 0; retry < 24 && parseConversationLayout().panes.includes(id); retry++) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        if (parseConversationLayout().panes.includes(id)) { skipped = true; break; }
      }
    } finally {
      paneCloseBusy = false;
      paneBatch = false;
      paneCloseSelection.clear();
      lastScopeRenderSig = '';
      tick();
      syncPaneHighlights();
      if (skipped) showSpeedToast(t('scope.closeSkipped'));
    }
  }

  function openPaneMenu(event, item) {
    if (!findNativePane(item.id)) return;
    event.preventDefault();
    const menu = el('ctx-scope-menu');
    if (!menu) return;
    paneMenuId = item.id;
    const { panes } = parseConversationLayout();
    for (const button of menu.querySelectorAll('[data-pane-action]')) {
      const action = button.getAttribute('data-pane-action');
      button.disabled = action === 'right' ? panes.indexOf(item.id) === panes.length - 1 : action !== 'focus' && panes.length < 2;
    }
    menu.style.left = '0px';
    menu.style.top = '0px';
    setScopeTopLayer(menu, true);
    const anchor = event.currentTarget.getBoundingClientRect();
    menu.style.left = `${Math.max(4, Math.min(event.clientX || anchor.left, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(event.clientY || anchor.bottom, window.innerHeight - menu.offsetHeight - 4))}px`;
    menu.querySelector('button')?.focus();
    syncPaneHighlights();
  }

  function renderConversationScopeUI(force = false) {
    const layout = state.layout || parseConversationLayout();
    const activeId = state.route || null;
    const activeTarget = (layout?.isMultiSession && activeId)
      ? (layout.targets.find(item => sameRouteId(item.id, activeId)) || null)
      : null;
    const isLocked = Boolean(state.pinnedViewRoute && activeTarget);
    const sig = `${layout?.layoutKey || ''}|${activeId || ''}|${isLocked ? 1 : 0}|${currentPanelLanguage}`;
    if (!force && sig === lastScopeRenderSig) return;
    lastScopeRenderSig = sig;

    const badgeTag = el('badge-scope-tag');
    if (badgeTag) {
      const shortTag = !activeTarget ? ''
        : (activeTarget.role === 'sidechat' ? t('scope.badge.sideShort')
          : (layout.panes.length > 1 ? `${activeTarget.index + 1}/${layout.panes.length}`
            : (layout.sideChat ? t('scope.badge.plusSide') : '')));
      badgeTag.textContent = shortTag;
      badgeTag.hidden = !shortTag;
      if (shortTag) badgeTag.setAttribute('data-scope-locked', isLocked ? 'true' : 'false');
      else badgeTag.removeAttribute?.('data-scope-locked');
    }

    const keyChip = el('key-scope-chip');
    if (keyChip) {
      keyChip.textContent = activeTarget ? getScopeTargetLabel(activeTarget, layout) : '';
      keyChip.hidden = !activeTarget;
      if (activeTarget) keyChip.setAttribute('data-scope-kind', activeTarget.role === 'sidechat' ? 'sidechat' : 'pane');
      else keyChip.removeAttribute?.('data-scope-kind');
    }

    const scopeBar = el('ctx-scope-bar');
    const pillsWrap = el('ctx-scope-pills');
    if (!scopeBar || !pillsWrap) return;
    pillsWrap.replaceChildren();
    scopeBar.hidden = !activeTarget;
    if (!activeTarget) return;

    for (const item of layout.targets) {
      const btn = document.createElement('button');
      const selected = sameRouteId(item.id, activeTarget.id);
      const label = getScopeTargetLabel(item, layout);
      const displayLabel = (item.role === 'sidechat' && item.titleHint && item.titleHint !== label) ? `${label} · ${item.titleHint}` : label;
      btn.type = 'button';
      btn.className = `ctx-scope-pill${selected ? ' is-active' : ''}${item.role === 'sidechat' ? ' is-sidechat' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.setAttribute('data-scope-id', item.id);
      btn.setAttribute('data-scope-role', item.role);
      btn.title = t(item.isFocused ? 'scope.pill.titleFocused' : 'scope.pill.titleOther', { label: displayLabel, id: `${item.id.slice(0, 8)}…` });
      if (item.isFocused || (item.role === 'sidechat' && item.isActiveTab)) {
        const dot = document.createElement('span');
        dot.className = 'ctx-scope-pill-dot';
        dot.setAttribute('aria-hidden', 'true');
        btn.appendChild(dot);
      }
      const txt = document.createElement('span');
      txt.textContent = label;
      btn.appendChild(txt);
      btn.addEventListener('click', () => {
        if (!paneBatch || item.role !== 'pane') return selectConversationScopeView(item.id);
        if (!paneCloseSelection.delete(item.id)) paneCloseSelection.add(item.id);
        syncPaneBatchControls(layout);
        syncPaneHighlights();
      });
      if (item.role === 'pane' && layout.panes.length > 1) {
        const hover = () => { paneHoverId = item.id; syncPaneHighlights(); };
        const leave = () => { if (paneHoverId === item.id) paneHoverId = null; syncPaneHighlights(); };
        btn.addEventListener('pointerenter', hover);
        btn.addEventListener('pointerleave', leave);
        btn.addEventListener('focus', hover);
        btn.addEventListener('blur', leave);
        btn.addEventListener('contextmenu', event => openPaneMenu(event, item));
      }
      pillsWrap.appendChild(btn);
    }

    syncPaneBatchControls(layout);
    const followBtn = el('btn-ctx-scope-follow');
    const followLabel = el('ctx-scope-follow-label');
    if (followBtn && followLabel) {
      followBtn.setAttribute('data-following', isLocked ? 'false' : 'true');
      followLabel.textContent = t(isLocked ? 'scope.follow.locked' : 'scope.follow.auto');
      followBtn.title = isLocked
        ? t('scope.follow.lockedTitle')
        : (layout.focusedIsBlankPane ? t('scope.pill.titleBlankFallback', { label: getScopeTargetLabel(activeTarget, layout) }) : t('scope.follow.title'));
    }
  }
  let activeHeatView = defaultViewPrefs.heatView;
  let heatPageOffset = 0;
  let heatMonthOffset = 0;
  let heatYearOffset = 0;
  let activeCostModel = 'gemini-3.8-flash';
  let activeCostMode = 'ref';
  let autoCheckUpdate = false;
  let allowBetaUpdates = false;
  let cachedLatestRelease = null;
  let updateActionPhase = 'idle';
  let lastCheckUpdateResult = null;
  let lastApplyUpdateResult = null;
  let updateTargetVersion = null;
  let updateActivatedTarget = false;
  let lastUpdateError = null;
  let cachedStrictUpdateState = null;

  const METER_RENDERER_VERSION = typeof METER_VERSION !== 'undefined' ? METER_VERSION : '0.9.0-beta.1';
  function formatDisplayVersion(rawVer) {
    const clean = String(rawVer ?? METER_RENDERER_VERSION).replace(/^v/i, '').trim();
    const buildDisplay = typeof METER_DISPLAY_VERSION !== 'undefined' && METER_DISPLAY_VERSION
      ? String(METER_DISPLAY_VERSION).trim()
      : '0.9.0 beta1';
    if (!clean) return buildDisplay;
    const normalizedCurrent = String(METER_RENDERER_VERSION || '').replace(/^v/i, '').trim();
    if (normalizedCurrent && clean === normalizedCurrent) return buildDisplay;
    if (clean === '0.8.8') return '0.8.8 α';
    const betaMatch = clean.match(/^(\d+\.\d+\.\d+)-beta(?:\.(\d+))?$/i);
    if (betaMatch) {
      return `${betaMatch[1]} beta${betaMatch[2] || '1'}`;
    }
    return `v${clean}`;
  }
  const backendStatus = {
    rendererVersion: METER_RENDERER_VERSION,
    backendSource: null,
    backendVersion: null,
    backendPid: null,
    ipcBackendVersion: (typeof window !== 'undefined' && window.__AGContextMeterBootBackend?.backendVersion)
      ? String(window.__AGContextMeterBootBackend.backendVersion)
      : null,
    liveHostVersion: (typeof window !== 'undefined' && window.__AGContextMeterLive?.version)
      ? String(window.__AGContextMeterLive.version)
      : null,
    liveHealthy: null,
    hotReloadFallback: false,
    backendVersionMismatch: false,
    lastVerifiedAtMs: null,
    lastQuotaDurationMs: null,
    lastError: null
  };

  function hasLiveHttpBridge() {
    return typeof window !== 'undefined' && Boolean(window.__AGContextMeterLive?.port && window.__AGContextMeterLive?.token);
  }

  function hasLiveRouteCapability(routePath) {
    if (!hasLiveHttpBridge()) return false;
    const caps = window.__AGContextMeterLive?.capabilities;
    if (!caps || typeof caps !== 'object') return true;
    const map = {
      '/quota': 'quota',
      '/scan': 'scan',
      '/token-history': 'tokenHistory',
      '/record-calls': 'recordCalls',
      '/get-settings': 'settings',
      '/save-settings': 'settings',
      '/rehydrate-status': 'rehydrate',
      '/rehydrate-apply': 'rehydrate',
      '/rehydrate-disable': 'rehydrate',
      '/rehydrate-restore': 'rehydrate',
      '/rehydrate-install-python': 'rehydrate',
      '/check-update': 'checkUpdate',
      '/apply-update': 'applyUpdate'
    };
    const key = map[routePath];
    if (!key) return true;
    if (key === 'rehydrate') {
      if (!caps || typeof caps !== 'object') return false;
      return Array.isArray(caps) ? caps.includes('rehydrate') : caps.rehydrate === true;
    }
    if (Array.isArray(caps)) return caps.includes(key);
    return caps[key] !== false;
  }

  function shouldPreferLiveHost(ipcAvailable = false, routePath = '') {
    if (!hasLiveHttpBridge()) return false;
    if (routePath && !hasLiveRouteCapability(routePath)) return false;
    if (!ipcAvailable) return true;
    if (backendStatus.liveHealthy === false) return false;
    const live = window.__AGContextMeterLive || {};
    if (backendStatus.ipcBackendVersion === METER_RENDERER_VERSION) {
      return false;
    }
    if (live.version && live.version === METER_RENDERER_VERSION) {
      return true;
    }
    if (typeof window !== 'undefined' && window.__AGContextMeterHotReloadContext?.preferLiveHost) {
      return true;
    }
    return false;
  }

  async function postLiveHttpEndpoint(routePath, body = {}, opts = {}) {
    const live = typeof window !== 'undefined' ? window.__AGContextMeterLive : null;
    if (!live?.port || !live?.token) {
      throw new Error('LIVE_BRIDGE_UNAVAILABLE');
    }
    const headers = { 'Content-Type': 'application/json', 'X-AG-Context-Token': live.token };
    const fetchOpts = {
      method: 'POST',
      headers,
      body: JSON.stringify(body || {})
    };
    if (opts.signal) fetchOpts.signal = opts.signal;
    const r = await fetch(`http://127.0.0.1:${live.port}${routePath}`, fetchOpts);
    if (!r.ok) {
      const errBody = typeof r.json === 'function' ? await r.json().catch(() => null) : null;
      const err = new Error(errBody?.error || `HTTP ${r.status}`);
      err.httpStatus = r.status;
      err.responseData = errBody;
      throw err;
    }
    return await r.json();
  }

  function syncObservedBackendMeta(source, payloadOrRes, durationMs = null) {
    if (Number.isFinite(durationMs)) backendStatus.lastQuotaDurationMs = durationMs;
    const ver = payloadOrRes?.collectorVersion || payloadOrRes?.backendVersion || payloadOrRes?.version || payloadOrRes?.data?.collectorVersion || payloadOrRes?.data?.backendVersion || null;
    if (source === 'live-host') {
      backendStatus.liveHealthy = true;
      backendStatus.backendSource = 'live-host';
      backendStatus.hotReloadFallback = false;
      if (ver) {
        backendStatus.backendVersion = String(ver);
        backendStatus.liveHostVersion = String(ver);
      } else if (window.__AGContextMeterLive?.version) {
        backendStatus.backendVersion = String(window.__AGContextMeterLive.version);
      }
      if (payloadOrRes?.pid) backendStatus.backendPid = payloadOrRes.pid;
    } else if (source === 'electron-ipc') {
      backendStatus.backendSource = 'electron-ipc';
      if (ver) {
        backendStatus.backendVersion = String(ver);
        backendStatus.ipcBackendVersion = String(ver);
      }
    }
    backendStatus.backendVersionMismatch = Boolean(
      backendStatus.backendVersion &&
      backendStatus.backendVersion !== METER_RENDERER_VERSION
    );
    backendStatus.lastVerifiedAtMs = Date.now();
    if (!backendStatus.backendVersionMismatch && backendStatus.backendVersion === METER_RENDERER_VERSION) {
      if (lastApplyUpdateResult?.liveInjected || (updateActivatedTarget && lastApplyUpdateResult?.diskInstalled !== false)) {
        pendingUpdateRestart = false;
      }
    }
    if (typeof recomputeStrictUpdateState === 'function') {
      recomputeStrictUpdateState();
      syncHostSettingsUi();
    }
  }

  async function callBackendWithPriority({ ipcCall = null, liveRoute = '', liveBody = {}, liveFetchOpts = {}, onFallback = null } = {}) {
    const hasIpc = typeof ipcCall === 'function';
    const preferLive = shouldPreferLiveHost(hasIpc, liveRoute);
    if (preferLive && liveRoute) {
      try {
        const res = await postLiveHttpEndpoint(liveRoute, liveBody, liveFetchOpts);
        syncObservedBackendMeta('live-host', res?.data || res);
        return { source: 'live-host', result: res };
      } catch (liveErr) {
        if (liveErr?.name === 'AbortError') throw liveErr;
        backendStatus.liveHealthy = false;
        backendStatus.lastError = liveErr?.message || String(liveErr || '');
        if (!hasIpc) throw liveErr;
        backendStatus.hotReloadFallback = true;
        if (typeof onFallback === 'function') onFallback(liveErr);
      }
    }
    if (hasIpc) {
      const res = await ipcCall();
      syncObservedBackendMeta('electron-ipc', res?.data || res);
      return { source: 'electron-ipc', result: res };
    }
    if (hasLiveHttpBridge() && liveRoute) {
      const res = await postLiveHttpEndpoint(liveRoute, liveBody, liveFetchOpts);
      syncObservedBackendMeta('live-host', res?.data || res);
      return { source: 'live-host', result: res };
    }
    return { source: 'none', result: null };
  }

  /**
   * 获取当前有效设备像素比，用于跨屏混合 DPI 下的物理像素网格对齐
   */
  function getEffectiveDpr() {
    try {
      const dpr = typeof window !== 'undefined' ? Number(window.devicePixelRatio) : 1;
      return Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    } catch {
      return 1;
    }
  }

  /**
   * 将 CSS 逻辑坐标对齐到最近的物理设备像素边界，防止 100%/175% 混合缩放下出现亚像素偏移发虚
   */
  function snapToDevicePixel(px) {
    const num = Number(px);
    if (!Number.isFinite(num)) return 0;
    const dpr = getEffectiveDpr();
    return Math.round(num * dpr) / dpr;
  }

  /* @INSERT_COLORS_MODULE */
  // =========================================================================
  // 模块 2: 宿主布局挂载、右上角原生窗口控制区预留、渐进式宽度收缩与悬浮层定位
  // =========================================================================
  let resizeObserver = null;
  let hostDomObserver = null;
  let observedTitlebar = null;
  let layoutRaf = 0;
  const earlyDisposeHooks = [];
  const earlyForceDispose = () => {
    state.disposed = true;
    radialDisposed = true;
    for (const controller of state.controllers) {
      try { controller.abort(); } catch { }
    }
    if (layoutRaf && typeof cancelAnimationFrame === 'function') {
      try { cancelAnimationFrame(layoutRaf); } catch { }
      layoutRaf = 0;
    }
    if (state.radialAlignTimer) {
      try { clearTimeout(state.radialAlignTimer); } catch { }
      state.radialAlignTimer = null;
    }
    while (earlyDisposeHooks.length) {
      const hook = earlyDisposeHooks.pop();
      try { hook(); } catch { }
    }
    try { resizeObserver?.disconnect?.(); } catch { }
    try { hostDomObserver?.disconnect?.(); } catch { }
    if (globalThis.__AGContextMeterActiveHost === host) {
      globalThis.__AGContextMeterActiveHost = null;
    }
    activeDisposers.delete(earlyForceDispose);
    disposeRadialTopLayer();
    try { host.remove?.(); } catch { }
  };
  globalThis.__AGContextMeterActiveHost = host;
  host.__agForceDispose = earlyForceDispose;
  if (radialHost) radialHost.__agForceDispose = earlyForceDispose;
  activeDisposers.add(earlyForceDispose);

  function findHostTitlebar() {
    try {
      if (typeof document.querySelector !== 'function') return null;
      const candidates = typeof document.querySelectorAll === 'function'
        ? Array.from(document.querySelectorAll('[class*="@container/titlebar"]'))
        : [];
      if (candidates.length > 1) {
        // 多窗格下优先停靠最右上角窗格顶栏，避免被夹在分割线或下层窗格
        let best = null, bestTop = Infinity, bestRight = -Infinity;
        for (const node of candidates) {
          const rect = node?.getBoundingClientRect?.();
          if (!rect || (rect.width <= 0 && rect.height <= 0)) continue;
          const top = Number.isFinite(rect.top) ? rect.top : 0;
          const right = Number.isFinite(rect.right) ? rect.right : 0;
          if (!best || top < bestTop - 4 || (Math.abs(top - bestTop) <= 4 && right > bestRight)) {
            best = node; bestTop = top; bestRight = right;
          }
        }
        if (best) return best;
      }
      if (candidates.length === 1) return candidates[0];

      const byClass = document.querySelector('[class*="@container/titlebar"]');
      if (byClass) return byClass;

      // 回退方案：通过 "打开 IDE" / "Open IDE" 按钮反查其所属标题栏容器
      const allBtns = Array.from(document.querySelectorAll('button, a, [role="button"]') || []);
      const ideBtn = allBtns.find(b => {
        const text = (b?.textContent || '').trim();
        return text === 'Open IDE' || text === '打开 IDE' || text.includes('Open IDE') || text.includes('打开 IDE');
      });
      if (ideBtn) {
        const bar = ideBtn.closest('header, nav, [class*="titlebar"], [class*="toolbar"], div.flex.items-center');
        if (bar) return bar;
      }
      return null;
    } catch {
      return null;
    }
  }

  function isTopRightToolbarCluster(el) {
    if (!el || typeof el.getAttribute !== 'function') return false;
    const cls = el.className || '';
    if (typeof cls !== 'string') return false;
    const classList = typeof el.classList?.contains === 'function'
      ? el.classList
      : { contains: c => cls.split(/\s+/).includes(c) };
    if (!classList.contains('absolute') || !classList.contains('right-0')) return false;

    const styleTop = el.style?.top || el.getAttribute('style') || '';
    const hasTopClass = classList.contains('top-0');
    const hasTopStyle = /(?:^|;)\s*top:\s*0(?:px)?(?:\s*;|$)/i.test(styleTop);
    const rectTop = el.getBoundingClientRect ? el.getBoundingClientRect().top : 0;
    if (el.getBoundingClientRect && rectTop >= 20) return false;
    const isAtTop = hasTopClass || hasTopStyle || (rectTop <= 10 && rectTop >= 0);
    if (!isAtTop) return false;

    // 排除明显非顶栏容器（右侧全高抽屉、全屏浮层或带有明确非零高度下沉定位的浮层）
    if (classList.contains('bottom-0') || classList.contains('h-screen') || classList.contains('h-full')) {
      return false;
    }

    // 排除右侧滚动条滑槽（特征：包含 top-0.5 / bottom-0.5 / w-3 等滚动条特征）
    if (classList.contains('w-3') || classList.contains('right-0.5')) {
      return false;
    }

    // 必须符合顶栏控制按钮容器特征：
    // a) 包含右侧栏切换按钮
    // b) 或包含 z-50 并具有 flex / items-center 水平布局
    const hasAuxToggle = Boolean(el.querySelector && el.querySelector('[data-testid="toggle-aux-sidebar"]'));
    const hasToolbarLayout = classList.contains('z-50') && (classList.contains('items-center') || classList.contains('flex'));

    return hasAuxToggle || hasToolbarLayout;
  }

  function findTopRightCluster() {
    try {
      if (typeof document.querySelector !== 'function') return null;
      // 1. 优先从右侧栏切换按钮向上寻找最近的顶栏容器
      const auxToggle = document.querySelector('[data-testid="toggle-aux-sidebar"]');
      if (auxToggle?.closest) {
        // 先尝试带 top-0 的经典结构（Antigravity 1.x）
        let cluster = auxToggle.closest('div.absolute.right-0.top-0');
        if (cluster && isTopRightToolbarCluster(cluster)) return cluster;
        // 兼容 Antigravity 2.x（top: 0px 写在内联 style，class 无 top-0）
        cluster = auxToggle.closest('div.absolute.right-0');
        if (cluster && isTopRightToolbarCluster(cluster)) return cluster;
      }

      // 2. 备用安全探测：当 auxToggle 尚未挂载或被动态卸载时，精确匹配顶栏容器
      // 严格检查顶部坐标与容器特征，绝不误伤滚动条、侧栏抽屉或模态弹窗
      const selectors = [
        'div.h-screen.w-screen > div.flex-1 > div.absolute.right-0.top-0.z-50',
        'div.h-screen.w-screen > div.flex-1 > div.absolute.right-0.z-50',
        'div.absolute.right-0.z-50'
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && isTopRightToolbarCluster(el)) return el;
      }
      return null;
    } catch {
      return null;
    }
  }

  // 动态计算右上角原生窗口控制区（Minimize / Maximize / Close）独占宽度（CSS px）
  function computeWindowControlsWidth(topRight) {
    if (!topRight) return 0;
    try {
      const plat = (typeof navigator !== 'undefined' && navigator.platform) || '';
      if (/^Mac|iPhone|iPad/i.test(plat)) return 0;
      if (topRight?.getBoundingClientRect) {
        const tr = topRight.getBoundingClientRect();
        // 若顶部已单独渲染菜单栏（top >= 20），则 40px 工具栏不在窗口顶边，无需重复留白
        if (tr.height > 0 && tr.top >= 20) return 0;
      }
      const vw = (typeof window !== 'undefined' && window.innerWidth) || 0;
      // 优先 1: 标准 WCO 接口 navigator.windowControlsOverlay
      const wco = typeof navigator !== 'undefined' ? navigator.windowControlsOverlay : null;
      if (wco?.visible && typeof wco.getTitlebarAreaRect === 'function') {
        const rect = wco.getTitlebarAreaRect();
        if (rect && rect.width > 0 && vw > 0 && rect.width < vw) {
          return Math.max(0, Math.ceil(vw - rect.right));
        }
      }
      // 优先 2: 根据 Electron titleBarOverlay 几何规格（Windows 3 颗原生控制按钮共 138 OS DIP）与实时缩放比动态换算
      let zoomFactor = 1;
      if (typeof window !== 'undefined') {
        const nativeZoom = window.electronNative?.getZoomLevel?.();
        if (typeof nativeZoom === 'number' && nativeZoom >= 0.25 && nativeZoom <= 5) {
          zoomFactor = nativeZoom;
        } else if (window.outerWidth > 0 && window.innerWidth > 0) {
          const ratio = window.outerWidth / window.innerWidth;
          if (ratio >= 0.25 && ratio <= 5) zoomFactor = ratio;
        }
      }
      const rawCssWidth = Math.ceil(138 / zoomFactor);
      let existingSpacerWidth = 0;
      if (topRight?.querySelectorAll) {
        const spacers = topRight.querySelectorAll('div[aria-hidden="true"]');
        for (const sp of spacers) {
          if (sp.id !== 'ag-wco-spacer' && sp.getBoundingClientRect) {
            existingSpacerWidth += Math.round(sp.getBoundingClientRect().width || parseFloat(sp.style?.width) || 0);
          }
        }
      }
      return Math.max(0, rawCssWidth - existingSpacerWidth);
    } catch {
      return 98;
    }
  }

  function syncWindowControlsOverlay() {
    if (state.disposed) return;
    try {
      const topRight = findTopRightCluster();
      const wcoWidth = computeWindowControlsWidth(topRight);
      const spacer = typeof document.getElementById === 'function' ? document.getElementById('ag-wco-spacer') : null;
      if (topRight && typeof document.createElement === 'function' && wcoWidth > 0) {
        let activeSpacer = spacer;
        if (!activeSpacer || activeSpacer.parentElement !== topRight) {
          activeSpacer?.remove?.();
          activeSpacer = document.createElement('div');
          activeSpacer.id = 'ag-wco-spacer';
          activeSpacer.setAttribute('aria-hidden', 'true');
          topRight.appendChild(activeSpacer);
        }
        const targetCss = `width:${wcoWidth}px;height:100%;flex-shrink:0;pointer-events:none;`;
        if (activeSpacer.style.cssText !== targetCss) {
          activeSpacer.style.cssText = targetCss;
        }
      } else {
        if (spacer) {
          spacer.remove();
        }
        if (topRight?.querySelectorAll) {
          const oldSpacers = topRight.querySelectorAll('#ag-wco-spacer');
          for (const s of oldSpacers) {
            s.remove?.();
          }
        }
      }

      // 主对话区顶栏若处于窗口最顶行（无独立菜单栏，top < 20）且靠最右边，需同步避让系统控制按钮及右侧独立浮动簇
      let titlebarWcoPad = 0;
      const titlebar = findHostTitlebar();
      if (titlebar?.getBoundingClientRect) {
        const tbRect = titlebar.getBoundingClientRect();
        const vw = (typeof window !== 'undefined' && window.innerWidth) || 0;
        if (tbRect.height > 0 && tbRect.top < 20 && (vw <= 0 || tbRect.right >= vw - 16)) {
          const baseWco = computeWindowControlsWidth(titlebar);
          if (baseWco > 0) {
            titlebarWcoPad = baseWco;
            if (topRight && topRight !== titlebar && !titlebar.contains?.(topRight) && topRight.getBoundingClientRect) {
              const trRect = topRight.getBoundingClientRect();
              if (trRect.width > 0 && trRect.top < 20 && vw > 0 && trRect.left < vw) {
                titlebarWcoPad = Math.max(titlebarWcoPad, Math.ceil(vw - trRect.left) + 6);
              }
            }
          }
        }
      }

      if (typeof document.head !== 'undefined' && document.head && typeof document.createElement === 'function') {
        let styleEl = typeof document.getElementById === 'function' ? document.getElementById('ag-topbar-host-fix') : null;
        if (!styleEl) {
          styleEl = document.createElement('style');
          styleEl.id = 'ag-topbar-host-fix';
          document.head.appendChild(styleEl);
        }
        const isMacPlatform = /^Mac/i.test((typeof navigator !== 'undefined' && navigator.platform) || '');
        const hasStandaloneMenuBar = (() => {
          try {
            const mb = typeof document.querySelector === 'function' ? document.querySelector('[data-testid="title-menu-bar"]') : null;
            const r = mb?.getBoundingClientRect?.();
            return Boolean(r && r.height >= 16);
          } catch {
            return false;
          }
        })();
        const isStandaloneWeb = Boolean(typeof window !== 'undefined' && window.__AG_CM_STANDALONE_BROWSER__);
        const activeWco = wcoWidth > 0 || titlebarWcoPad > 0;
        // 桌面宿主窗口（无论是否显示顶部独立菜单栏）均开启标题栏与菜单栏空白区拖动，
        // 同时将交互控件与可见插件入口精确标记为 no-drag，不遮挡系统四边四角缩放热区与控制按钮
        const enableTitlebarDrag = !isStandaloneWeb && (activeWco || isMacPlatform || hasStandaloneMenuBar || !hasStandaloneMenuBar);
        const cssText = [
          '[data-aux-pane-focus-scope="true"] > div[data-active-tab-id] {',
          '  padding-right: calc(var(--right-cluster-width, 140px) - 4px) !important;',
          '}',
          titlebarWcoPad > 0 ? [
            '[class*="@container/titlebar"] {',
            `  padding-right: ${titlebarWcoPad}px !important;`,
            '}'
          ].join('\n') : '',
          enableTitlebarDrag ? [
            '[class*="@container/titlebar"]:not([style*="cursor: grab"]),',
            '[data-testid="titlebar-service-announcement-slot"],',
            '[data-testid="title-menu-bar"],',
            '[data-aux-pane-focus-scope="true"] > div[data-active-tab-id],',
            'div[role="navigation"][aria-label] > div.shrink-0:first-child {',
            '  -webkit-app-region: drag;',
            '}',
            '[class*="@container/titlebar"] button,',
            '[class*="@container/titlebar"] a,',
            '[class*="@container/titlebar"] input,',
            '[class*="@container/titlebar"] select,',
            '[class*="@container/titlebar"] textarea,',
            '[class*="@container/titlebar"] [role="button"],',
            '[class*="@container/titlebar"] [role="tab"],',
            '[data-testid="title-menu-bar"] button,',
            '[data-testid="title-menu-bar"] a,',
            '[data-testid="title-menu-bar"] input,',
            '[data-testid="title-menu-bar"] [role="button"],',
            '[data-testid="title-menu-bar"] [role="menuitem"],',
            '[data-testid="title-menu-bar"] [data-testid="title-menu-bar-item"],',
            '[data-testid="pane-titlebar-toolbar"] > :not([aria-hidden="true"]),',
            '[data-aux-pane-focus-scope="true"] > div[data-active-tab-id] button,',
            '[data-aux-pane-focus-scope="true"] > div[data-active-tab-id] [data-tab-id],',
            'div[role="navigation"][aria-label] > div.shrink-0:first-child button,',
            'div[role="navigation"][aria-label] > div.shrink-0:first-child a,',
            '#ag-context-meter:not([hidden]):not([data-collapsed-hidden="true"]) {',
            '  -webkit-app-region: no-drag;',
            '}'
          ].join('\n') : '',
          // 仅对可见且非隐藏的插件宿主及其内部控件保持可点击，避免隐藏占位吞掉顶栏拖动或边缘缩放
          '#ag-context-meter[hidden], #ag-context-meter[data-collapsed-hidden="true"] { pointer-events: none !important; }',
          '#ag-context-meter:not([hidden]):not([data-collapsed-hidden="true"]), #ag-context-meter:not([hidden]):not([data-collapsed-hidden="true"]) *:not([hidden]) { -webkit-app-region: no-drag !important; pointer-events: auto; }'
        ].join('\n');
        if (styleEl.textContent !== cssText) {
          styleEl.textContent = cssText;
        }
      }
      syncNativeOverlayTheme();
    } catch { }
  }

  let layoutMeasurementDirty = true;
  let cachedMeasuredAvailWidth = null;
  let cachedMeasuredAvailAt = 0;
  let cachedMeasuredWinWidth = 0;

  function isSearchOrFilterTextbox(node) {
    if (!node) return false;
    try {
      const type = String(node.type || node.getAttribute?.('type') || '').toLowerCase();
      if (type === 'search') return true;
      const meta = [
        node.getAttribute?.('placeholder'),
        node.getAttribute?.('aria-label'),
        node.getAttribute?.('name'),
        node.getAttribute?.('data-testid')
      ].filter(Boolean).join(' ').toLowerCase();
      if (/\b(search|filter|find|extension|plugin|marketplace)\b|搜索|过滤|筛选|扩展|插件/.test(meta)) return true;
      if (node.closest?.('[data-testid*="customization"], [data-testid*="marketplace"], [class*="customization"], [class*="marketplace"]')) {
        return true;
      }
    } catch { }
    return false;
  }

  function hasRealChatComposer() {
    try {
      const selectors = '[data-testid="composer"], [data-testid="chat-input"], [data-testid="prompt-input"], textarea, [contenteditable="true"], [role="textbox"]';
      let candidates = [];
      if (typeof document?.querySelectorAll === 'function') {
        candidates = Array.from(document.querySelectorAll(selectors) || []);
      }
      if (!candidates.length && typeof document?.querySelector === 'function') {
        for (const singleSel of selectors.split(',')) {
          const hit = document.querySelector(singleSel.trim());
          if (hit) candidates.push(hit);
        }
      }
      for (const node of candidates) {
        if (!node) continue;
        if (typeof host?.contains === 'function' && host.contains(node)) continue;
        if (node.closest?.('#ag-context-meter')) continue;
        if (isSearchOrFilterTextbox(node)) continue;
        if (typeof node.getBoundingClientRect === 'function') {
          const rect = node.getBoundingClientRect();
          if (rect && Number(rect.width) === 0 && Number(rect.height) === 0) continue;
        }
        return true;
      }
    } catch { }
    return false;
  }

  function isHostNavOrSideUtilityNode(node) {
    if (!node) return false;
    try {
      if (typeof host?.contains === 'function' && host.contains(node)) return true;
      if (node.closest?.('#ag-context-meter')) return true;
      if (node.closest?.('nav, aside, [data-side-panel-open], [data-side-panel-focus-scope]')) return true;
      if (node.tagName === 'A' && node.getAttribute?.('href')) return true;
    } catch { }
    return false;
  }

  function hasActiveConversationContentInDom() {
    try {
      if (typeof document?.querySelector !== 'function') return false;
      return Boolean(
        document.querySelector('[data-testid="conversation-view"], [data-testid="cascade-system-message-toolbar"], .ag-cm-turn-footer')
      );
    } catch { return false; }
  }

  function isNonConversationSubview() {
    return isHostMarketplaceActive();
  }

  function isHostMarketplaceActive() {
    try {
      const locPath = String(typeof location !== 'undefined' ? (location.pathname || '') : '');
      const locHash = String(typeof location !== 'undefined' ? (location.hash || '') : '');
      const locCombined = `${locPath} ${locHash}`.toLowerCase();
      if (/(?:^|\/|#)(?:extensions|marketplace|customizations|installed|plugin|plugins)(?:\/|$|\?|#)/i.test(locCombined)) {
        return true;
      }
      if (typeof document?.querySelector !== 'function') return false;
      const customNav = document.querySelector(
        '[data-testid*="customization"].active, [data-testid*="marketplace"].active, [data-testid*="installed"].active, '
        + '[aria-label*="自定义"].active, [aria-label*="Customization"].active, '
        + 'button[aria-selected="true"][data-testid*="customization"], button[aria-selected="true"][data-testid*="marketplace"], '
        + '[role="tab"][aria-selected="true"][data-testid*="customization"], [role="tab"][aria-selected="true"][data-testid*="marketplace"], '
        + '[aria-current="page"][data-testid*="customization"], [aria-current="page"][data-testid*="marketplace"]'
      );
      if (customNav && !host?.contains?.(customNav) && !customNav.closest?.('#ag-context-meter')) return true;

      // 仅把真正的对话输入框视为聊天视图，自定义扩展/插件市场中的搜索框不得触发误放行
      const hasComposer = hasRealChatComposer();
      if (hasComposer) return false;

      // 排除左侧常驻导航/右侧工具栏；移除单字泛词防止命中无关菜单标签
      const headings = typeof document?.querySelectorAll === 'function'
        ? Array.from(document.querySelectorAll('h1, h2, h3, [role="heading"], [role="tab"][aria-selected="true"], button[aria-selected="true"]'))
        : [];
      const CUSTOMIZATION_TITLES = new Set([
        '自定义扩展', '插件市场', '已安装', '自定义扩展与技能',
        'Marketplace', 'Customizations', 'Customizations & Skills', 'Installed', 'Plugins', 'Extensions',
        'Browse the Marketplace'
      ]);
      const hasHeading = headings.some(node => {
        if (!node || isHostNavOrSideUtilityNode(node)) return false;
        const txt = String(node.textContent || '').trim();
        return CUSTOMIZATION_TITLES.has(txt);
      });
      if (hasHeading) return true;

      // 若页面明确处于带消息记录的会话视图（含无输入框的已归档历史会话 /c/...），不再走宽松的全局 Back 猜测
      if (hasActiveConversationContentInDom()) return false;

      // 兼容插件详情子页：顶部标题切换为具体插件名，出现 Back 返回按钮且存在扩展容器或安装/启用操作
      const backBtn = document.querySelector('button[aria-label*="Back"], button[aria-label*="返回"], [data-testid*="back"]');
      const hasHostBack = Boolean(backBtn && !isHostNavOrSideUtilityNode(backBtn));
      if (hasHostBack) {
        const customContainerNodes = typeof document?.querySelectorAll === 'function'
          ? Array.from(document.querySelectorAll('[data-testid*="customization"], [class*="customization"], [data-testid*="marketplace"], [class*="marketplace"]'))
          : [];
        const hasMainCustomContainer = customContainerNodes.some(node => node && !isHostNavOrSideUtilityNode(node));
        if (hasMainCustomContainer) {
          return true;
        }
        const actionNodes = typeof document?.querySelectorAll === 'function'
          ? Array.from(document.querySelectorAll('button, [role="button"]'))
          : [];
        const hasPluginDetailAction = actionNodes.some(btn => {
          if (!btn || isHostNavOrSideUtilityNode(btn)) return false;
          const label = String(btn.textContent || '').trim();
          return /^(Install|Uninstall|Enable|Disable|Configure|Connect|\+\s*Add|Details|安装|卸载|启用|禁用|移除|配置|详情)$/i.test(label);
        });
        if (hasPluginDetailAction && !document.querySelector('[data-testid="conversation-view"]')) {
          return true;
        }
      }
      return false;
    } catch { return false; }
  }

  function enforceMarketplaceAvoidance(forceActive) {
    const active = typeof forceActive === 'boolean' ? forceActive : isHostMarketplaceActive();
    if (active && host.getAttribute?.('data-marketplace-active') === 'true') return true;
    try {
      if (active) {
        host.setAttribute('data-marketplace-active', 'true');
        if (typeof clearBadgeLongPress === 'function') clearBadgeLongPress();
        if (typeof cancelClosePanelPicker === 'function') cancelClosePanelPicker();
        if (typeof closeRadialMenu === 'function') closeRadialMenu(true);
        state.tooltipOpen = false;
        for (const id of ['panel', 'panel-tokens', 'panel-quota', 'overflow-menu', 'ctx-radial-orb', 'ctx-radial-layer', 'token-five-line-card', 'dock-aux-context-bar', 'composer-status-bar']) {
          const node = el(id);
          if (node) {
            node.hidden = true;
            if (node.style && (id === 'token-five-line-card' || id === 'overflow-menu' || id === 'ctx-radial-orb' || id === 'ctx-radial-layer')) {
              node.style.display = 'none';
              node.style.pointerEvents = 'none';
            }
          }
        }
        const tip = el('context-tooltip');
        if (tip) tip.setAttribute('data-visible', 'false');
        const upPop = el('update-popover');
        if (upPop && upPop.style) upPop.style.display = 'none';
        if (typeof hidePopover === 'function') hidePopover();
        for (const bid of ['badge', 'badge-speed', 'badge-tokens', 'badge-quota', 'badge-overflow', 'badge-dock-wake']) {
          const btn = el(bid);
          btn?.setAttribute?.('aria-expanded', 'false');
          btn?.removeAttribute?.('data-picker-open');
        }
        if (typeof syncHostStackingElevation === 'function') syncHostStackingElevation(false);
        if (typeof syncDockedPanelsAttribute === 'function') syncDockedPanelsAttribute();
        if (typeof syncPanelPickerActiveState === 'function') syncPanelPickerActiveState();
      } else {
        const hadAttr = host.getAttribute?.('data-marketplace-active') === 'true';
        if (hadAttr) {
          host.removeAttribute('data-marketplace-active');
          const tflCard = el('token-five-line-card');
          if (tflCard && tflCard.hidden && tflCard.style) tflCard.style.display = 'none';
          const ovMenu = el('overflow-menu');
          if (ovMenu && ovMenu.style) {
            ovMenu.style.display = '';
            ovMenu.style.pointerEvents = '';
          }
          ensureComposerStatusBarMounted({ marketplaceActive: false });
          const orbEl = el('ctx-radial-orb');
          if (orbEl && orbEl.style) {
            orbEl.style.display = '';
            orbEl.style.pointerEvents = '';
          }
          const radialEl = el('ctx-radial-layer');
          if (radialEl && radialEl.style) {
            radialEl.style.display = '';
            radialEl.style.pointerEvents = '';
          }
          if (typeof syncRadialOrbVisibility === 'function') syncRadialOrbVisibility();
          if (typeof syncAuxContextBar === 'function') syncAuxContextBar();
        }
      }
    } catch { }
    return active;
  }

  function findAuxSidebarContainer() {
    try {
      // 1. 优先识别 Antigravity 2.34.0 展开态右侧辅助栏 ([data-side-panel-open="true"] / [data-aux-pane-open="true"])
      if (typeof document?.querySelectorAll === 'function') {
        const modernCandidates = Array.from(document.querySelectorAll(
          '[data-side-panel-open="true"] [data-side-panel-focus-scope="true"], [data-aux-pane-open="true"] [data-side-panel-focus-scope="true"]'
        ) || []);
        const visibleModern = modernCandidates.filter(node => {
          if (!node) return false;
          if (typeof node.getBoundingClientRect === 'function') {
            const rect = node.getBoundingClientRect();
            const hasBox = rect && (Number(rect.height) > 0 || Number(rect.top) > 0 || Number(rect.left) > 0);
            if (hasBox && Number(rect.width) <= 120) return false;
          }
          return true;
        });
        if (visibleModern.length > 0) {
          const outerStripHost = visibleModern.find(n => {
            try { return Boolean(n.querySelector?.('[data-side-panel-strip="true"], [data-side-panel-strip]')); } catch { return false; }
          });
          return outerStripHost || visibleModern[0];
        }
      }
      if (typeof document?.querySelector !== 'function') return null;
      // 2. 兼容旧版宿主与单元测 DOM ([data-aux-pane-focus-scope="true"])
      const auxScope = document.querySelector('[data-aux-pane-focus-scope="true"]');
      if (auxScope) {
        if (typeof auxScope.getBoundingClientRect === 'function') {
          const rect = auxScope.getBoundingClientRect();
          const hasBox = rect && (Number(rect.height) > 0 || Number(rect.top) > 0 || Number(rect.left) > 0);
          if (hasBox && Number(rect.width) <= 120 && !auxScope.querySelector?.('div[data-active-tab-id]')) {
            return null;
          }
        }
        const tabContent = auxScope.querySelector?.('div[data-active-tab-id]') || auxScope;
        return tabContent;
      }
      // 3. 回退常见 VS Code / Electron 右侧栏容器
      const legacy = document.querySelector(
        '[data-testid="aux-sidebar"], [data-testid="right-sidebar"], [id="workbench.parts.auxiliarybar"], .auxiliary-bar, .part.auxiliarybar'
      );
      if (legacy && typeof legacy.getBoundingClientRect === 'function') {
        const lr = legacy.getBoundingClientRect();
        const hasBox = lr && (Number(lr.height) > 0 || Number(lr.top) > 0 || Number(lr.left) > 0);
        if (hasBox && Number(lr.width) <= 120) return null;
      }
      return legacy;
    } catch { return null; }
  }

  function isAuxSidebarExpanded() {
    try {
      const auxToggle = document?.querySelector?.('[data-testid="toggle-aux-sidebar"]');
      if (auxToggle?.getAttribute?.('aria-expanded') === 'true') return true;
      if (document?.querySelector?.('[data-side-panel-open="true"], [data-aux-pane-open="true"]')) return true;
      return Boolean(findAuxSidebarContainer());
    } catch { return false; }
  }

  async function ensureAuxSidebarExpanded({ timeoutMs = 1000 } = {}) {
    const existing = findAuxSidebarContainer();
    if (existing) return existing;
    const auxToggle = document?.querySelector?.('[data-testid="toggle-aux-sidebar"]');
    if (!auxToggle) return null;
    if (!isAuxSidebarExpanded()) {
      try { auxToggle.click(); } catch { }
    }
    const immediate = findAuxSidebarContainer();
    if (immediate) return immediate;
    const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
    while (Date.now() < deadline && !state.disposed) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const found = findAuxSidebarContainer();
      if (found) return found;
    }
    return findAuxSidebarContainer();
  }

  async function copyTextToClipboardSafe(text) {
    if (!text) return false;
    if (typeof navigator !== 'undefined' && typeof navigator?.clipboard?.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(String(text));
        return true;
      } catch { }
    }
    return false;
  }

  function formatAuxRoleText(focusTarget) {
    if (focusTarget?.isSideChat) return t('settings.dock.auxRoleSideChat');
    if (focusTarget?.kind === 'split' || (state.layout?.panes?.length || 0) > 1) return t('settings.dock.auxRoleSplit');
    return t('settings.dock.auxRoleMain');
  }

  function captureAuxPanelScrolls() {
    for (const sId of ['panel', 'panel-tokens', 'panel-quota', 'view-quota', 'files']) {
      const node = el(sId);
      if (node && typeof node.scrollTop === 'number') {
        auxSavedPanelScrolls.set(sId, node.scrollTop);
      }
    }
  }

  function restoreAuxPanelScrolls() {
    for (const [sId, topVal] of auxSavedPanelScrolls.entries()) {
      const node = el(sId);
      if (node && typeof node.scrollTop === 'number' && topVal > 0) {
        try { node.scrollTop = topVal; } catch { }
      }
    }
  }

  function restoreAuxHostSiblings() {
    for (const node of Array.from(auxHiddenHostNodes)) {
      try {
        if (!node) continue;
        const orig = node.getAttribute?.('data-ag-aux-orig-display');
        if (node.style) node.style.display = orig || '';
        node.removeAttribute?.('data-ag-aux-orig-display');
        node.removeAttribute?.('data-ag-aux-host-hidden');
      } catch { }
    }
    auxHiddenHostNodes.clear();
  }

  function clampAuxWidthPx(rawWidth) {
    const n = Number(rawWidth);
    if (!Number.isFinite(n)) return 420;
    const vw = (typeof window !== 'undefined' && Number(window.innerWidth) > 320) ? Number(window.innerWidth) : 1440;
    const maxW = Math.max(360, Math.min(920, Math.round(vw * 0.72)));
    return Math.max(280, Math.min(maxW, Math.round(n)));
  }

  function resolveAuxSizingContainer(auxEl) {
    if (!auxEl) return null;
    return auxEl.closest?.('[data-side-panel-focus-scope="true"], [data-aux-pane-focus-scope="true"]')
      || auxEl;
  }

  function applyAuxWidthPx(widthPx, { persist = false } = {}) {
    if (widthPx == null) return null;
    const clamped = clampAuxWidthPx(widthPx);
    auxWidthPx = clamped;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ag_aux_width_px', String(clamped));
    } catch { }
    const activeAux = dockPosition === 'aux' && !dockFallbackReason;
    if (activeAux) {
      const auxEl = findAuxSidebarContainer();
      const target = resolveAuxSizingContainer(auxEl);
      if (target && target.style) {
        target.style.width = `${clamped}px`;
        target.style.minWidth = '280px';
        target.style.flexBasis = `${clamped}px`;
      }
      layoutMeasurementDirty = true;
      updateResponsiveLayout(true);
    }
    if (persist && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({ auxWidthPx: clamped });
    }
    return clamped;
  }

  function syncAuxHostCoexistence() {
    const marketplaceBlocked = isHostMarketplaceActive();
    const activeAux = !marketplaceBlocked && dockPosition === 'aux' && !dockFallbackReason;
    const resizer = el('dock-aux-resizer');
    if (!activeAux) {
      host.removeAttribute('data-aux-view');
      host.removeAttribute('data-aux-collapsed');
      if (resizer) resizer.hidden = true;
      restoreAuxHostSiblings();
      return;
    }
    host.setAttribute('data-aux-view', auxViewTab);
    host.setAttribute('data-aux-collapsed', auxCollapsed ? 'true' : 'false');
    if (resizer) resizer.hidden = false;

    const btnPlug = el('btn-dock-aux-view-plugin');
    const btnBrw = el('btn-dock-aux-view-browser');
    if (btnPlug) {
      btnPlug.classList?.toggle?.('active', auxViewTab === 'plugin');
      btnPlug.setAttribute?.('aria-selected', auxViewTab === 'plugin' ? 'true' : 'false');
    }
    if (btnBrw) {
      btnBrw.classList?.toggle?.('active', auxViewTab === 'browser');
      btnBrw.setAttribute?.('aria-selected', auxViewTab === 'browser' ? 'true' : 'false');
    }
    const collapseBtn = el('btn-dock-aux-collapse');
    if (collapseBtn) {
      collapseBtn.textContent = auxCollapsed ? t('settings.dock.auxRestore') : t('settings.dock.auxCollapse');
      collapseBtn.setAttribute?.('aria-expanded', auxCollapsed ? 'false' : 'true');
    }

    const auxEl = findAuxSidebarContainer();
    if (auxEl) {
      if (auxWidthPx != null) applyAuxWidthPx(auxWidthPx, { persist: false });
      const children = Array.from(auxEl.children || []);
      const showHostBrowser = auxViewTab === 'browser';
      if (showHostBrowser) {
        captureAuxPanelScrolls();
        restoreAuxHostSiblings();
      } else {
        for (const node of children) {
          if (!node || node === host || node.id === 'ag-context-meter') continue;
          if (!auxHiddenHostNodes.has(node) && node.getAttribute?.('data-ag-aux-host-hidden') !== 'true') {
            const origDisp = node.style?.display || '';
            node.setAttribute?.('data-ag-aux-orig-display', origDisp);
            node.setAttribute?.('data-ag-aux-host-hidden', 'true');
          }
          if (node.style) node.style.display = 'none';
          auxHiddenHostNodes.add(node);
        }
        if (!auxCollapsed) restoreAuxPanelScrolls();
      }
    }
  }

  function setAuxViewTab(tab, opts = {}) {
    const next = tab === 'browser' ? 'browser' : 'plugin';
    if (next !== auxViewTab && next === 'browser') {
      captureAuxPanelScrolls();
    }
    auxViewTab = next;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ag_aux_view_tab', auxViewTab);
    } catch { }
    syncAuxHostCoexistence();
    if (auxViewTab === 'plugin' && !auxCollapsed && dockPosition === 'aux' && !dockFallbackReason) {
      if (!isAnyPanelOpen()) showPanel('context');
      restoreAuxPanelScrolls();
    }
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({ auxViewTab });
    }
    return auxViewTab;
  }

  function setAuxCollapsed(collapsed, opts = {}) {
    const next = Boolean(collapsed);
    if (next && !auxCollapsed) captureAuxPanelScrolls();
    auxCollapsed = next;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ag_aux_collapsed', auxCollapsed ? 'true' : 'false');
    } catch { }
    syncAuxHostCoexistence();
    if (!auxCollapsed && auxViewTab === 'plugin' && dockPosition === 'aux' && !dockFallbackReason) {
      if (!isAnyPanelOpen()) showPanel('context');
      restoreAuxPanelScrolls();
    }
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({ auxCollapsed });
    }
    return auxCollapsed;
  }

  function syncAuxContextBar() {
    const bar = el('dock-aux-context-bar');
    const lbl = el('dock-aux-session-label');
    const marketplaceBlocked = isHostMarketplaceActive();
    const activeAux = !marketplaceBlocked && dockPosition === 'aux' && !dockFallbackReason;
    if (bar) bar.hidden = !activeAux;
    if (lbl) {
      if (activeAux && auxViewTab === 'browser') {
        lbl.textContent = t('settings.dock.auxBrowserHint');
        lbl.title = '';
      } else {
        const ft = resolveFocusedSessionTarget();
        if (ft?.sessionId) {
          lbl.textContent = t('settings.dock.auxFollowing', {
            role: formatAuxRoleText(ft),
            id: ft.sessionId.slice(0, 8)
          });
          lbl.title = ft.sessionId;
        } else {
          lbl.textContent = t('settings.dock.auxUnresolved');
          lbl.title = '';
        }
      }
    }
    syncAuxHostCoexistence();
  }

  function findEditorPageContainer() {
    try {
      if (typeof document?.querySelector !== 'function') return null;
      const standard = document.querySelector('[id="workbench.parts.editor"], .editor-group-container, main[role="main"], .monaco-workbench .part.editor');
      if (standard) return standard;
      const convView = document.querySelector('[data-testid="conversation-view"]');
      if (convView && (!host || !host.contains?.(convView))) {
        return convView.parentElement || convView;
      }
      const hubMain = document.querySelector('[data-main-pane], [data-testid="chat-pane"], main');
      if (hubMain && (!host || !host.contains?.(hubMain))) return hubMain;
      return null;
    } catch { return null; }
  }

  function syncDockCollapsedTopbar() {
    const isDockedActive = (panelDockMode === 'aux' || panelDockMode === 'page' || dockPosition === 'aux' || dockPosition === 'page') && !dockFallbackReason;
    const isPanelOpen = ['panel', 'panel-tokens', 'panel-quota'].some(id => {
      const p = el(id);
      return p && !p.hidden && p.style.display !== 'none';
    });
    if (isDockedActive && isPanelOpen && autoHideTopbarOnDockedPanel) {
      host.setAttribute('data-dock-collapsed-topbar', 'true');
    } else {
      host.removeAttribute('data-dock-collapsed-topbar');
    }
  }

  function syncDockPositionUi() {
    // 1. 顶栏入口形态分段器
    const topbarSeg = el('topbar-mode-segmented');
    if (topbarSeg) {
      for (const btn of Array.from(topbarSeg.children || [])) {
        const mode = btn.getAttribute?.('data-topbar-mode');
        const active = mode === topbarMode;
        btn.classList?.toggle?.('active', active);
        btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      }
    }
    const topbarDescEl = el('topbar-mode-desc');
    if (topbarDescEl) {
      topbarDescEl.textContent = t(`settings.topbarMode.${topbarMode}Desc`) || '';
    }

    // 2. 面板显示位置分段器
    const panelSeg = el('panel-dock-mode-segmented');
    if (panelSeg) {
      for (const btn of Array.from(panelSeg.children || [])) {
        const mode = btn.getAttribute?.('data-panel-dock-mode');
        const active = mode === panelDockMode;
        btn.classList?.toggle?.('active', active);
        btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      }
    }
    const panelDescEl = el('panel-dock-mode-desc');
    if (panelDescEl) {
      panelDescEl.textContent = t(`settings.panelDockMode.${panelDockMode}Desc`) || '';
    }

    // 3. 联动与兼容复选框
    const chkAutoCol = el('chk-autohide-topbar-docked');
    if (chkAutoCol) {
      chkAutoCol.checked = Boolean(autoHideTopbarOnDockedPanel);
    }
    const chkHide = el('chk-hide-topbar');
    if (chkHide) {
      chkHide.checked = Boolean(isTopbarHidden || topbarMode === 'hidden');
    }

    // 4. 兼容旧分段器与说明
    const seg = el('dock-pos-segmented');
    if (seg) {
      for (const btn of Array.from(seg.children || [])) {
        const mode = btn.getAttribute?.('data-dock-mode');
        const active = mode === dockPosition;
        btn.classList?.toggle?.('active', active);
        btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      }
    }
    const descEl = el('dock-mode-desc');
    if (descEl) {
      const descKey = `settings.dock.${dockPosition}Desc`;
      descEl.textContent = t(descKey) || '';
    }

    const noteEl = el('dock-fallback-note');
    if (noteEl) {
      let fbRaw = '';
      if (dockFallbackReason === 'aux') {
        fbRaw = t('settings.dock.fallbackAux');
      } else if (dockFallbackReason === 'page') {
        fbRaw = t('settings.dock.fallbackPage');
      }
      const fbTxt = String(fbRaw || '').trim();
      if (fbTxt) {
        noteEl.hidden = false;
        noteEl.textContent = fbTxt;
      } else {
        noteEl.hidden = true;
        noteEl.textContent = '';
      }
    }
    const pageActions = el('dock-page-actions');
    if (pageActions) {
      pageActions.style.display = (panelDockMode === 'page' || dockPosition === 'page') ? 'block' : 'none';
    }
    // “返回聊天”按钮仅在独立页面模式且未回退时显示
    const pageBackBtn = el('btn-dock-page-back');
    if (pageBackBtn) {
      pageBackBtn.hidden = !((panelDockMode === 'page' || dockPosition === 'page') && !dockFallbackReason);
    }
    const wakeBtn = el('badge-dock-wake');
    if (wakeBtn) {
      wakeBtn.hidden = !(isTopbarHidden || topbarMode === 'hidden');
    }
    syncQuickMenuStyleUi();
    syncAuxContextBar();
    syncDockCollapsedTopbar();
    const fbActions = el('dock-fallback-actions');
    const fbEl = el('dock-open-feedback');
    if (fbEl && !String(fbEl.textContent || '').trim()) {
      fbEl.hidden = true;
      fbEl.textContent = '';
    }
    if (fbActions) {
      fbActions.hidden = !((fbEl && !fbEl.hidden) || dockFallbackReason === 'aux' || dockFallbackReason === 'page');
    }
  }

  function syncDockedPanelsAttribute() {
    const docked = (panelDockMode === 'aux' || panelDockMode === 'page' || dockPosition === 'aux' || dockPosition === 'page') && !dockFallbackReason;
    for (const id of ['panel', 'panel-tokens', 'panel-quota']) {
      const p = el(id);
      if (!p) continue;
      if (docked) {
        p.setAttribute?.('data-panel-docked', 'true');
      } else {
        const wasDocked = p.getAttribute?.('data-panel-docked') === 'true' || p.style?.position === 'static';
        p.removeAttribute?.('data-panel-docked');
        if (p.style && p.style.position === 'static') p.style.position = '';
        if (wasDocked) p._lastPlacedGeomKey = null;
      }
    }
  }

  function setTopbarMode(mode, opts = {}) {
    let next = mode;
    if (!VALID_TOPBAR_MODES.includes(mode)) next = 'full';
    topbarMode = next;
    isTopbarHidden = next === 'hidden';
    // 兼容维护旧 dockPosition，且 page 模式不得覆盖持久化为 page
    if (panelDockMode === 'aux') {
      dockPosition = 'aux';
    } else if (panelDockMode === 'page') {
      dockPosition = 'page';
    } else {
      dockPosition = topbarMode === 'compact' ? 'compact' : 'flow';
    }
    const persistDock = dockPosition === 'page' ? 'flow' : dockPosition;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('ag_topbar_mode', topbarMode);
        localStorage.setItem('ag_hide_topbar', isTopbarHidden ? 'true' : 'false');
        localStorage.setItem('ag_dock_position', persistDock);
      }
    } catch { }
    host.setAttribute('data-topbar-mode', topbarMode);
    if (isTopbarHidden) {
      host.setAttribute('data-topbar-hidden', 'true');
    } else {
      host.removeAttribute('data-topbar-hidden');
    }
    host.setAttribute('data-dock', dockPosition);
    layoutMeasurementDirty = true;
    ensureHostDocked();
    syncDockPositionUi();
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({
        topbarMode,
        hideTopbar: isTopbarHidden,
        dockPosition: persistDock
      });
    }
    return topbarMode;
  }

  function setPanelDockMode(mode, opts = {}) {
    let next = mode;
    if (!VALID_PANEL_DOCK_MODES.includes(mode)) next = 'popover';
    panelDockMode = next;
    // 严格保持用户当前 topbarMode，绝不强行将顶栏恢复为 full
    if (panelDockMode === 'aux') {
      dockPosition = 'aux';
    } else if (panelDockMode === 'page') {
      dockPosition = 'page';
    } else {
      dockPosition = topbarMode === 'compact' ? 'compact' : 'flow';
    }
    const persistDock = dockPosition === 'page' ? 'flow' : dockPosition;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('ag_panel_dock_mode', panelDockMode);
        localStorage.setItem('ag_dock_position', persistDock);
      }
    } catch { }
    host.setAttribute('data-panel-dock-mode', panelDockMode);
    host.setAttribute('data-dock', dockPosition);
    layoutMeasurementDirty = true;
    ensureHostDocked();
    syncDockPositionUi();
    syncDockedPanelsAttribute();
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({
        panelDockMode,
        dockPosition: persistDock
      });
    }
    return panelDockMode;
  }

  function setAutoHideTopbarOnDockedPanel(enable, opts = {}) {
    autoHideTopbarOnDockedPanel = Boolean(enable);
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ag_autohide_topbar_docked', autoHideTopbarOnDockedPanel ? 'true' : 'false');
    } catch { }
    syncDockCollapsedTopbar();
    syncDockPositionUi();
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({
        autoHideTopbarOnDockedPanel
      });
    }
    return autoHideTopbarOnDockedPanel;
  }

  function setDockPosition(mode, opts = {}) {
    let next = mode;
    if (mode === 'hide') {
      setTopbarMode('hidden', opts);
      return 'hide';
    }
    if (mode === 'compact' || mode === 'fixed') {
      setTopbarMode('compact', opts);
      setPanelDockMode('popover', opts);
      return 'compact';
    }
    if (mode === 'aux') {
      setPanelDockMode('aux', opts);
      return 'aux';
    }
    if (mode === 'page') {
      setPanelDockMode('page', opts);
      return 'page';
    }
    setTopbarMode('full', opts);
    setPanelDockMode('popover', opts);
    return 'flow';
  }

  function setHideTopbar(hidden, opts = {}) {
    const isHide = Boolean(hidden);
    setTopbarMode(isHide ? 'hidden' : 'full', opts);
  }

  function resolveFocusedSessionTarget() {
    try {
      const layout = typeof parseConversationLayout === 'function' ? parseConversationLayout() : null;
      const resolved = layout ? resolveEffectiveRoute(layout, false) : null;
      const targetId = resolved || state.route || null;
      const targetMeta = (layout?.targets || []).find(item => sameRouteId(item.id, targetId)) || null;
      return {
        sessionId: targetId,
        source: 'desktop',
        role: targetMeta?.role || 'pane',
        kind: targetMeta?.kind || 'pane',
        isSideChat: targetMeta?.role === 'sidechat'
      };
    } catch {
      return { sessionId: state.route || null, source: 'desktop', role: 'pane', kind: 'pane', isSideChat: false };
    }
  }

  function setDockOpenFeedback(msg, isWarn = false, { showActions = true } = {}) {
    const fb = el('dock-open-feedback');
    const fbActions = el('dock-fallback-actions');
    const cleanMsg = String(msg || '').trim();
    if (fb) {
      if (!cleanMsg) {
        fb.hidden = true;
        fb.textContent = '';
        if (fbActions && !dockFallbackReason) fbActions.hidden = true;
      } else {
        fb.hidden = false;
        fb.textContent = cleanMsg;
        fb.style.color = isWarn ? 'var(--ag-ring-warn, #f59e0b)' : 'var(--ag-text-secondary)';
        if (fbActions) fbActions.hidden = !showActions;
      }
    }
  }

  async function openDashboardInRightPanel() {
    if (enforceMarketplaceAvoidance()) {
      return { ok: false, blocked: 'marketplace', mode: 'blocked' };
    }
    const focusTarget = resolveFocusedSessionTarget();
    // 仅在辅助栏未展开时触发 toggle，并异步等待右侧容器动画/挂载就绪后再执行停靠
    try {
      await ensureAuxSidebarExpanded({ timeoutMs: 1000 });
      setDockPosition('aux', { persist: true });
      if (typeof switchContextTab === 'function') switchContextTab('session');
      showPanel('context');
    } catch { }

    const hasSid = Boolean(focusTarget.sessionId);
    const shortTag = focusTarget.sessionId ? focusTarget.sessionId.slice(0, 8) : '';
    if (!hasSid) {
      setDockOpenFeedback(t('settings.dock.openRightNoSession'), true, { showActions: true });
    } else if (dockFallbackReason === 'aux') {
      setDockOpenFeedback(t('settings.dock.openRightFallback'), true, { showActions: true });
    } else {
      setDockOpenFeedback(t('settings.dock.openRightOk', {
        role: formatAuxRoleText(focusTarget),
        id: shortTag
      }), false, { showActions: true });
    }
    syncAuxContextBar();
    return {
      ok: true,
      mode: dockFallbackReason === 'aux' ? 'fallback_popover' : 'aux_dock',
      focusTarget
    };
  }

  function findComposerControlsContainer() {
    try {
      if (typeof document?.querySelector !== 'function') return null;

      // 1. 寻找核心控制按钮
      // A. 发送按钮
      const sendBtn = document.querySelector(
        'button[aria-label*="Send" i], button[aria-label*="发送"], [data-testid*="send" i], button.send-button, form button[type="submit"]'
      );

      // B. 麦克风/语音按钮
      const micBtn = document.querySelector(
        'button[aria-label*="mic" i], button[aria-label*="麦克风"], button[aria-label*="voice" i], [data-testid*="voice" i], button[aria-label*="Audio" i]'
      );

      // C. 本地权限/运行模式按钮 (如"极速", "fast", "local", "permission", 包含盾牌图标的按钮)
      const allButtons = Array.from(document.querySelectorAll('button') || []);
      const permissionBtn = allButtons.find(b => {
        if (!b || b === sendBtn || b === micBtn) return false;
        const aria = (typeof b.getAttribute === 'function' ? (b.getAttribute('aria-label') || '') : '').toLowerCase();
        const text = String(b.textContent || '').trim().toLowerCase();
        const testId = (typeof b.getAttribute === 'function' ? (b.getAttribute('data-testid') || '') : '').toLowerCase();
        if (/permission|极速|权限|fast\b|local\b|auto\b/i.test(aria) || /permission|极速|权限/i.test(text) || /permission/i.test(testId)) {
          return true;
        }
        const svg = typeof b.querySelector === 'function' ? b.querySelector('svg') : null;
        if (svg && /shield|security|lock|bolt/i.test(svg.innerHTML || '')) return true;
        return false;
      });

      // D. 模型选择器按钮 (在左侧)
      const modelBtn = allButtons.find(b => {
        if (!b || b === sendBtn || b === micBtn || b === permissionBtn) return false;
        const text = String(b.textContent || '').trim();
        const aria = (typeof b.getAttribute === 'function' ? (b.getAttribute('aria-label') || '') : '').toLowerCase();
        return /Gemini|Claude|GPT|DeepSeek|Auto|模型|Model/i.test(text) || /model/i.test(aria);
      });

      // 2. 确定锚点元素 anchorBtn (状态条应放在其紧左侧)
      // 优先级：权限按钮 > 麦克风 > 发送按钮
      const anchorBtn = permissionBtn || micBtn || sendBtn;

      if (!anchorBtn) {
        const composer = document.querySelector('[data-testid="composer"], textarea');
        if (composer) {
          const parent = composer.closest('div[class*="composer"], div[class*="chat-input"]') || composer.parentElement;
          const bottomBar = parent?.querySelector?.('div.flex:last-child');
          if (bottomBar && bottomBar !== composer) {
            return { bar: bottomBar, insertBeforeNode: null, isRightGroup: false };
          }
        }
        return null;
      }

      // 3. 分析 anchorBtn 的父层级结构
      const directParent = anchorBtn.parentElement;
      if (!directParent || directParent === document.body) return null;

      // 检查 directParent 是否是右侧独立按钮组 (例如包含 permissionBtn, micBtn, sendBtn 的右侧 flex wrapper)
      // 如果 directParent 包含了 sendBtn 并且不包含 modelBtn，说明 directParent 就是右侧按钮组！
      if (modelBtn && !directParent.contains(modelBtn) && directParent.contains(sendBtn || anchorBtn)) {
        const targetInsertBefore = (permissionBtn && directParent.contains(permissionBtn))
          ? permissionBtn
          : (directParent.firstChild || anchorBtn);
        return {
          bar: directParent,
          insertBeforeNode: targetInsertBefore,
          modelBtn,
          isRightGroup: true
        };
      }

      // 单层扁平工具栏
      return {
        bar: directParent,
        insertBeforeNode: anchorBtn,
        modelBtn,
        isRightGroup: false
      };
    } catch {
      return null;
    }
  }

  function ensureComposerStatusBarStyles() {
    try {
      if (typeof document === 'undefined' || !document.head) return;
      if (document.getElementById('ag-csb-host-styles')) return;
      const st = document.createElement('style');
      st.id = 'ag-csb-host-styles';
      st.textContent = `
        #composer-status-bar {
          display: flex !important;
          flex-wrap: wrap !important;
          align-items: center !important;
          justify-content: flex-end !important;
          vertical-align: middle !important;
          flex-shrink: 0 !important;
          position: relative !important;
          min-height: 22px !important;
          height: auto !important;
          box-sizing: border-box !important;
          border: none !important;
          background: transparent !important;
          box-shadow: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          padding: 0 !important;
          margin: 2px 0 0 auto !important; width: fit-content !important; max-width: 100% !important; overflow: visible !important;
          row-gap: 2px !important;
          column-gap: 4px !important;
          font-family: inherit !important;
          font-size: 10px !important;
          font-weight: 450 !important;
          line-height: 1 !important;
          color: var(--muted-foreground, #94a3b8) !important;
          user-select: none !important;
          -webkit-user-select: none !important;
          z-index: 10 !important;
        }
        #composer-status-bar[hidden] { display: none !important; }
        #composer-status-bar .csb-pill {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          height: 22px !important;
          padding: 0 5px !important;
          gap: 3px !important;
          flex-shrink: 0 !important;
          max-width: 100% !important;
          box-sizing: border-box !important;
          border: none !important;
          background: transparent !important;
          color: inherit !important;
          font-family: inherit !important;
          font-size: 10px !important;
          font-weight: 450 !important;
          line-height: 1 !important;
          border-radius: 4px !important;
          cursor: pointer !important;
          transition: width 180ms ease, min-width 180ms ease, height 180ms ease, padding 180ms ease, gap 180ms ease, border-radius 180ms ease, background-color 0.15s ease, color 0.15s ease !important;
          white-space: nowrap !important;
          outline: none !important;
        }
        #composer-status-bar .csb-pill:hover,
        #composer-status-bar .csb-pill:focus-visible {
          background-color: var(--accent, rgba(128, 128, 128, 0.15)) !important;
          color: var(--foreground, #eee) !important;
          outline: none !important;
        }
        #composer-status-bar .csb-svg-icon {
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          flex-shrink: 0 !important;
          margin-right: 3px !important;
          color: inherit !important;
        }
        #composer-status-bar .csb-svg-icon svg {
          display: block !important;
          width: 12px !important;
          height: 12px !important;
        }
        #composer-status-bar .csb-ring-morph-wrap {
          position: relative !important;
          width: 13px !important;
          height: 13px !important;
          display: inline-flex !important;
          align-items: center !important;
          justify-content: center !important;
          flex-shrink: 0 !important;
          margin-right: 3px !important;
          transition: margin 180ms ease !important;
        }
        #composer-status-bar .csb-text {
          display: inline-block !important;
          max-width: none !important;
          overflow: visible !important;
          white-space: nowrap !important;
          transition: max-width 180ms ease, opacity 140ms ease, margin 180ms ease, padding 180ms ease !important;
        }
        #composer-status-bar #csb-group-context #csb-context-text {
          max-width: 72px !important;
          overflow: hidden !important;
        }
        #composer-status-bar .csb-ring-morph-wrap .csb-ring-svg {
          width: 13px !important;
          height: 13px !important;
          margin-right: 0 !important;
          transition: opacity 180ms ease, transform 220ms ease !important;
        }
        #composer-status-bar .csb-ring-close-svg {
          position: absolute !important;
          inset: 0 !important;
          margin: auto !important;
          width: 12px !important;
          height: 12px !important;
          opacity: 0 !important;
          transform: rotate(0deg) scale(0.5) !important;
          pointer-events: none !important;
          color: currentColor !important;
          transition: opacity 180ms ease, transform 260ms cubic-bezier(0.22, 1.25, 0.36, 1) !important;
        }
        #composer-status-bar #csb-group-context[data-radial-open="true"] {
          width: 22px !important;
          min-width: 22px !important;
          height: 22px !important;
          padding: 0 !important;
          gap: 0 !important;
          border-radius: 50% !important;
          background-color: var(--accent, rgba(128, 128, 128, 0.18)) !important;
          color: var(--foreground, currentColor) !important;
          transition: width 180ms ease, min-width 180ms ease, height 180ms ease, padding 180ms ease, gap 180ms ease, border-radius 180ms ease, background-color 180ms ease, color 180ms ease !important;
        }
        #composer-status-bar #csb-group-context[data-radial-open="true"] .csb-ring-morph-wrap {
          margin-right: 0 !important;
        }
        #composer-status-bar #csb-group-context[data-radial-open="true"] #csb-context-text,
        #composer-status-bar #csb-group-context[data-radial-open="true"] .csb-text {
          max-width: 0 !important;
          opacity: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          overflow: hidden !important;
          pointer-events: none !important;
        }
        #composer-status-bar #csb-group-context[data-radial-open="true"] .csb-ring-svg {
          opacity: 0 !important;
          transform: scale(0.55) rotate(45deg) !important;
        }
        #composer-status-bar #csb-group-context[data-radial-open="true"] .csb-ring-close-svg {
          opacity: 1 !important;
          transform: rotate(45deg) scale(1) !important;
        }
        #composer-status-bar .csb-ring-svg {
          width: 13px !important;
          height: 13px !important;
        }
        #composer-status-bar .csb-sep {
          width: 1px !important;
          height: 11px !important;
          background-color: var(--border, rgba(128, 128, 128, 0.2)) !important;
          margin: 0 1px !important;
          flex-shrink: 0 !important;
        }
        #composer-status-bar .token-five-line-card {
          position: absolute !important;
          bottom: calc(100% + 8px) !important;
          right: 0 !important;
          min-width: 220px !important;
          max-width: 280px !important;
          padding: 10px 12px !important;
          border-radius: 8px !important;
          border: 1px solid var(--border, rgba(128, 128, 128, 0.2)) !important;
          background: var(--popover, #1e1e1e) !important;
          color: var(--popover-foreground, #eee) !important;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.25) !important;
          backdrop-filter: blur(12px) !important;
          -webkit-backdrop-filter: blur(12px) !important;
          z-index: 99999 !important;
          display: flex !important;
          flex-direction: column !important;
          gap: 6px !important;
          font-family: inherit !important;
          font-size: 11px !important;
          pointer-events: auto !important;
        }
        #composer-status-bar .token-five-line-card[hidden] {
          display: none !important;
          visibility: hidden !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
        #composer-status-bar .tfl-row,
        #composer-status-bar .tfl-hdr,
        #composer-status-bar .tfl-line {
          display: flex !important;
          align-items: center !important;
          justify-content: space-between !important;
          gap: 12px !important;
          line-height: 1.3 !important;
        }
        #composer-status-bar .tfl-hdr,
        #composer-status-bar .tfl-row.tfl-bold,
        #composer-status-bar .tfl-line.tfl-bold {
          font-weight: 600 !important;
          color: var(--foreground, #fff) !important;
        }
        #composer-status-bar .tfl-sep {
          height: 1px !important;
          background-color: var(--border, rgba(128, 128, 128, 0.2)) !important;
          margin: 2px 0 !important;
        }
        #composer-status-bar .tfl-label {
          color: var(--muted-foreground, #888) !important;
        }
        #composer-status-bar .tfl-val {
          font-variant-numeric: tabular-nums !important;
          color: var(--foreground, #ddd) !important;
          font-weight: 500 !important;
        }
        #composer-status-bar .csb-speed-text,
        #composer-status-bar .csb-tokens-text,
        #composer-status-bar .csb-context-text {
          font-variant-numeric: tabular-nums !important;
        }
        #composer-status-bar .csb-runtime-pill {
          order: -10 !important;
          flex-shrink: 0 !important;
          gap: 5px !important;
          cursor: pointer !important;
        }
        #composer-status-bar[data-csb-width="tight"] .csb-runtime-pill {
          display: inline-flex !important;
          order: -10 !important;
          flex-shrink: 0 !important;
          max-width: none !important;
          overflow: visible !important;
        }
        #composer-status-bar[data-csb-width="tight"] #csb-runtime-text {
          max-width: none !important;
          overflow: visible !important;
        }
        #composer-status-bar .csb-status-dot {
          display: inline-block !important;
          width: 7px !important;
          height: 7px !important;
          border-radius: 50% !important;
          background: #94a3b8 !important;
          flex-shrink: 0 !important;
        }
        #composer-status-bar .csb-status-dot.is-idle { background: #34d399 !important; }
        #composer-status-bar .csb-status-dot.is-running { background: #38bdf8 !important; animation: agCsbPulse 1.4s infinite ease-in-out !important; }
        #composer-status-bar .csb-status-dot.is-slow { background: #fbbf24 !important; }
        #composer-status-bar .csb-status-dot.is-error { background: #f87171 !important; }
        @keyframes agCsbPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        #composer-status-bar .tfl-pin-badge {
          font-size: 9.5px !important;
          padding: 1px 5px !important;
          border-radius: 4px !important;
          border: 1px solid rgba(148, 163, 184, 0.35) !important;
          color: var(--muted-foreground, #94a3b8) !important;
        }
        #composer-status-bar .tfl-pin-badge[data-pinned="true"] {
          border-color: #38bdf8 !important;
          color: #38bdf8 !important;
          background: rgba(56, 189, 248, 0.14) !important;
        }
        #composer-status-bar .tfl-seg-wrap { display: flex !important; flex-direction: column !important; gap: 3px !important; }
        #composer-status-bar .tfl-seg-bar {
          width: 100% !important;
          height: 5px !important;
          border-radius: 3px !important;
          overflow: hidden !important;
          display: flex !important;
          background: rgba(148, 163, 184, 0.18) !important;
        }
        #composer-status-bar .tfl-seg-bar[data-threshold="warning"] { outline: 1px solid rgba(251, 191, 36, 0.7) !important; }
        #composer-status-bar .tfl-seg-bar[data-threshold="critical"] { outline: 1px solid rgba(248, 113, 113, 0.85) !important; }
        #composer-status-bar .key-seg-part { height: 100% !important; display: block !important; }
        #composer-status-bar .key-seg-fresh { background: #38bdf8 !important; }
        #composer-status-bar .key-seg-write { background: #f59e0b !important; }
        #composer-status-bar .key-seg-read { background: #34d399 !important; }
        #composer-status-bar .tfl-seg-legend { display: flex !important; flex-wrap: wrap !important; gap: 3px 8px !important; font-size: 9.5px !important; color: var(--muted-foreground, #94a3b8) !important; }
        #composer-status-bar .tfl-runtime-note { font-size: 10px !important; padding: 4px 6px !important; border-radius: 5px !important; background: rgba(251, 191, 36, 0.12) !important; color: #fbbf24 !important; line-height: 1.35 !important; }
        #composer-status-bar .tfl-runtime-note[data-level="error"] { background: rgba(248, 113, 113, 0.12) !important; color: #f87171 !important; }
        #composer-status-bar .tfl-actions { display: flex !important; justify-content: flex-end !important; }
        #composer-status-bar .tfl-action-link { border: 0 !important; background: none !important; padding: 0 !important; font-size: 10px !important; color: #38bdf8 !important; cursor: pointer !important; }
        .ag-cm-turn-footer {
          display: inline-flex !important;
          align-items: center !important;
          gap: 3px !important;
          font-size: 11px !important;
          line-height: 1.2 !important;
          padding: 1px 4px !important;
          margin-right: 8px !important;
          border-radius: 4px !important;
          border: 0 !important;
          color: var(--muted-foreground, #94a3b8) !important;
          background: transparent !important;
          box-shadow: none !important;
          opacity: 0.82 !important;
          font-variant-numeric: tabular-nums !important;
          user-select: none !important;
          vertical-align: middle !important;
          min-width: 0 !important;
          max-width: min(100%, 560px) !important;
          flex: 0 1 auto !important;
          overflow: hidden !important;
          text-overflow: ellipsis !important;
          white-space: nowrap !important;
          cursor: pointer !important;
          transition: opacity .12s ease, color .12s ease, background-color .12s ease, transform .1s ease !important;
        }
        .ag-cm-turn-footer:hover,
        .ag-cm-turn-footer:focus-visible {
          opacity: 1 !important;
          outline: none !important;
          color: var(--foreground, #ececef) !important;
          background: rgba(255, 255, 255, 0.06) !important;
        }
        .ag-cm-turn-footer:active {
          transform: scale(0.98) !important;
        }
        .ag-cm-turn-footer:focus-visible {
          text-decoration: underline dotted currentColor !important;
          text-underline-offset: 2px !important;
        }
        .ag-cm-turn-footer ~ button,
        .ag-cm-turn-footer ~ [role="button"] {
          flex-shrink: 0 !important;
        }
        #composer-status-bar .csb-quota-pill {
          gap: 6px !important;
          min-width: 0 !important;
          max-width: 100% !important;
          overflow: visible !important;
          flex-shrink: 0 !important;
        }
        #composer-status-bar .csb-quota-pill[hidden],
        #composer-status-bar .csb-quota-win[hidden],
        #composer-status-bar .csb-quota-dot[hidden],
        #composer-status-bar .csb-quota-alt-warn[hidden],
        #composer-status-bar .csb-quota-more[hidden] {
          display: none !important;
        }
        #composer-status-bar .csb-quota-win {
          display: inline-flex !important;
          align-items: center !important;
          gap: 3px !important;
          white-space: nowrap !important;
          flex-shrink: 0 !important;
        }
        #composer-status-bar .csb-quota-svg {
          width: 13px !important;
          height: 13px !important;
          display: block !important;
          flex-shrink: 0 !important;
          overflow: visible !important;
        }
        #composer-status-bar .csb-quota-track { stroke: rgba(148, 163, 184, 0.28) !important; }
        #composer-status-bar .csb-quota-ring { stroke: #22c55e !important; transition: stroke-dashoffset .22s ease, stroke .18s ease !important; }
        #composer-status-bar .csb-quota-win[data-pace-tier="1"] .csb-quota-ring { stroke: #22c55e !important; }
        #composer-status-bar .csb-quota-win[data-pace-tier="2"] .csb-quota-ring { stroke: #34d399 !important; }
        #composer-status-bar .csb-quota-win[data-pace-tier="3"] .csb-quota-ring { stroke: #f59e0b !important; }
        #composer-status-bar .csb-quota-win[data-pace-tier="4"] .csb-quota-ring { stroke: #ef4444 !important; }
        #composer-status-bar .csb-quota-win[data-quota-state="exhausted"] .csb-quota-ring { stroke: #ef4444 !important; }
        #composer-status-bar .csb-quota-win[data-quota-state="no_permission"] .csb-quota-ring { stroke: #a855f7 !important; }
        #composer-status-bar .csb-quota-win[data-quota-state="unknown"] .csb-quota-ring { stroke: #94a3b8 !important; opacity: 0.65 !important; }
        #composer-status-bar .csb-quota-dot {
          fill: #ffffff !important;
          stroke: rgba(15, 23, 42, 0.85) !important;
          stroke-width: 0.75 !important;
        }
        #composer-status-bar .csb-quota-alt-warn {
          display: inline-flex !important;
          align-items: center !important;
          padding: 1px 4px !important;
          border-radius: 4px !important;
          font-size: 9.5px !important;
          font-weight: 600 !important;
          line-height: 1.15 !important;
          white-space: nowrap !important;
          flex-shrink: 0 !important;
        }
        #composer-status-bar .csb-quota-alt-warn[data-pace-tier="3"] {
          color: #fbbf24 !important;
          background: rgba(245, 158, 11, 0.16) !important;
        }
        #composer-status-bar .csb-quota-alt-warn[data-pace-tier="4"] {
          color: #f87171 !important;
          background: rgba(239, 68, 68, 0.18) !important;
        }
        #composer-status-bar .csb-quota-more {
          font-size: 9.5px !important;
          font-weight: 600 !important;
          opacity: 0.72 !important;
          white-space: nowrap !important;
          flex-shrink: 0 !important;
        }
        #composer-status-bar[data-csb-width="narrow"] .csb-quota-more,
        #composer-status-bar[data-csb-width="tight"] .csb-quota-more {
          display: none !important;
        }
        #composer-status-bar[data-csb-width="tight"] .csb-quota-win[data-secondary="true"] {
          display: none !important;
        }
      `;
      document.head.appendChild(st);
    } catch { }
  }

  function ensureComposerStatusBarMounted(opts = {}) {
    try {
      const csbBar = el('composer-status-bar');
      if (!csbBar) return;
      const marketplaceActive = typeof opts.marketplaceActive === 'boolean'
        ? opts.marketplaceActive
        : isHostMarketplaceActive();
      if (marketplaceActive || (!showComposerQuotaSummary && !radialBottombarEnabled)) {
        csbBar.hidden = true;
        return;
      }
      ensureComposerStatusBarStyles();
      // 已稳妥挂载在真实输入框表单之后时直接短路，避免高频 DOM 变动反复全页扫描按钮
      if (
        csbBar.isConnected === true &&
        csbBar.parentElement &&
        (!document.contains || document.contains(csbBar))
      ) {
        const prevSibling = csbBar.previousElementSibling;
        if (
          prevSibling &&
          (prevSibling.tagName === 'FORM' || Boolean(prevSibling.querySelector?.('[contenteditable="true"],textarea')))
        ) {
          csbBar.hidden = false;
          return;
        }
      }
      csbBar.hidden = true;
      const target = findComposerControlsContainer();
      if (!target || !target.bar) return;

      let composer = target.bar.closest('form');
      if (!composer) {
        composer = target.bar;
        while (composer && !composer.querySelector('[contenteditable="true"],textarea')) composer = composer.parentElement;
      }
      if (!composer || composer === document.body || composer === document.documentElement ||
          composer.closest?.('header,[role="dialog"],#ag-context-meter')) return;
      if (composer.nextElementSibling !== csbBar) composer.after(csbBar);
      csbBar.hidden = false;
    } catch (e) {
      console.warn('[Context Meter CSB Mount Warning]:', e);
    }
  }

  function ensureHostDocked() {
    if (state.disposed) return;
    if (globalThis.__AGContextMeterActiveHost && globalThis.__AGContextMeterActiveHost !== host) {
      earlyForceDispose();
      return;
    }
    dockFallbackReason = '';

    if (enforceMarketplaceAvoidance()) {
      if (isAnyPanelOpen()) showPanel('none');
    }

    try {
      host.style.removeProperty?.('z-index');
      host.style.removeProperty?.('pointer-events');
      host.style.removeProperty?.('left');
    } catch { }
    host.style.zIndex = '';
    host.style.pointerEvents = '';
    host.style.left = '';

    if (isTopbarHidden) {
      host.setAttribute('data-topbar-hidden', 'true');
    } else {
      host.removeAttribute('data-topbar-hidden');
    }

    // 辅助栏内嵌模式
    if (dockPosition === 'aux') {
      const auxEl = findAuxSidebarContainer();
      if (auxEl) {
        if (host.parentElement !== auxEl) {
          if (auxEl.firstChild) auxEl.insertBefore(host, auxEl.firstChild);
          else auxEl.appendChild(host);
        }
        host.setAttribute('data-dock', 'aux');
        host.style.right = '';
        host.style.top = '';
        host.style.bottom = '';
        host.style.position = 'relative';
        syncDockPositionUi();
        syncDockedPanelsAttribute();
        ensureComposerStatusBarMounted();
        syncAuxHostCoexistence();
        updateResponsiveLayout(layoutMeasurementDirty);
        return;
      }
      restoreAuxHostSiblings();
      dockFallbackReason = 'aux';
    } else {
      restoreAuxHostSiblings();
    }

    // 独立页面模式
    if (dockPosition === 'page') {
      const editorEl = findEditorPageContainer();
      if (editorEl) {
        if (host.parentElement !== editorEl) {
          if (editorEl.firstChild) editorEl.insertBefore(host, editorEl.firstChild);
          else editorEl.appendChild(host);
        }
        host.setAttribute('data-dock', 'page');
        host.style.right = '';
        host.style.top = '';
        host.style.bottom = '';
        host.style.position = 'static';
        syncDockPositionUi();
        syncDockedPanelsAttribute();
        ensureComposerStatusBarMounted();
        updateResponsiveLayout(layoutMeasurementDirty);
        return;
      }
      dockFallbackReason = 'page';
    }

    // 常态 (flow) 与 缩略态 (compact)：
    // 始终内联锚定在会话标题栏右侧工具组内，宿主原生 ⋮ 的紧左侧！从左往右：插件 -> 宿主 ⋮ -> 打开 IDE
    syncWindowControlsOverlay();
    const effectiveDock = dockPosition === 'compact' ? 'compact' : 'flow';
    const titlebar = findHostTitlebar();
    if (titlebar) {
      try {
        const convPane = titlebar.closest?.('div.flex[style*="min-width"]');
        if (convPane?.style && (!convPane.style.flexGrow || convPane.style.flexGrow === '0')) {
          convPane.style.flexGrow = '1';
        }
      } catch { }

      let targetContainer = titlebar;
      try {
        const rightGroup = titlebar.querySelector(':scope > div.shrink-0') || titlebar.lastElementChild;
        if (rightGroup && rightGroup !== titlebar.firstElementChild) {
          targetContainer = rightGroup;
        }
      } catch { }

      // 在 targetContainer 内部寻找原生 ⋮ 和 打开 IDE 按钮
      let anchorBtn = null;
      try {
        const btns = Array.from(targetContainer.querySelectorAll('button, a, [role="button"]'));
        const openIdeBtn = btns.find(b => {
          const text = (b.textContent || '').trim();
          return text === 'Open IDE' || text === '打开 IDE' || text.includes('Open IDE') || text.includes('打开 IDE');
        });
        if (openIdeBtn) {
          const prevBtn = openIdeBtn.previousElementSibling;
          if (prevBtn && prevBtn !== host && prevBtn.tagName === 'BUTTON') {
            anchorBtn = prevBtn; // 锚定在原生 ⋮ 的紧左侧
          } else {
            anchorBtn = openIdeBtn; // 紧贴在打开 IDE 前面
          }
        }
      } catch { }

      // 确定实际要挂入的容器 actualParent 和参考子节点 actualRef
      let actualParent = targetContainer;
      let actualRef = anchorBtn;

      if (anchorBtn) {
        if (anchorBtn.parentElement && anchorBtn.parentElement !== targetContainer) {
          actualParent = anchorBtn.parentElement;
        }
        actualRef = anchorBtn;
      } else {
        // 无原生按钮锚点时挂到队首：跳过 host 自身，防止 actualRef === host 时重复触发 insertBefore(host, host)
        // 导致 Chromium 重新连接 Shadow DOM 并清空所有打开面板的 scrollTop。
        let firstNonHost = targetContainer.firstElementChild || targetContainer.firstChild || null;
        while (firstNonHost && firstNonHost === host) {
          firstNonHost = firstNonHost.nextElementSibling || firstNonHost.nextSibling || null;
        }
        actualRef = firstNonHost;
      }

      const isDirectChild = (p, c) => {
        if (!p || !c) return false;
        if (c.parentElement === p || c.parentNode === p) return true;
        if (Array.isArray(p.children) && p.children.includes(c)) return true;
        return false;
      };

      const alreadyInPosition = host.parentElement === actualParent && (
        actualRef
          ? (host.nextElementSibling === actualRef || host.nextSibling === actualRef)
          : !host.nextElementSibling
      );

      if (!alreadyInPosition && actualRef !== host) {
        const savedPanelScrolls = [];
        for (const sId of ['panel', 'panel-tokens', 'panel-quota', 'view-quota', 'files']) {
          const n = el(sId);
          if (n && typeof n.scrollTop === 'number' && n.scrollTop > 0) {
            savedPanelScrolls.push([n, n.scrollTop]);
          }
        }
        try {
          if (actualRef && isDirectChild(actualParent, actualRef)) {
            actualParent.insertBefore(host, actualRef);
          } else {
            actualParent.appendChild(host);
          }
        } catch {
          try { actualParent.appendChild(host); } catch { }
        }
        if (savedPanelScrolls.length > 0) {
          for (const [n, topVal] of savedPanelScrolls) {
            try { n.scrollTop = topVal; } catch { }
          }
        }
      }
      host.setAttribute('data-dock', effectiveDock);
      try {
        host.style.removeProperty?.('right');
        host.style.removeProperty?.('top');
        host.style.removeProperty?.('bottom');
        host.style.removeProperty?.('position');
      } catch { }
      host.style.right = '';
      host.style.top = '';
      host.style.bottom = '';
      host.style.position = '';

      if (observedTitlebar !== titlebar) {
        observedTitlebar = titlebar;
        try {
          if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver.observe(titlebar);
            if (document.body) resizeObserver.observe(document.body);
          }
        } catch { }
      }
    } else {
      const nativeAnchor = findNativeTopRightAnchor();
      if (nativeAnchor && nativeAnchor !== document.body && nativeAnchor !== document.documentElement) {
        if (host.parentElement !== nativeAnchor) {
          if (nativeAnchor.firstChild) nativeAnchor.insertBefore(host, nativeAnchor.firstChild);
          else nativeAnchor.appendChild(host);
        }
        host.setAttribute('data-dock', effectiveDock);
        host.style.right = '';
        host.style.top = '';
        host.style.bottom = '';
        host.style.position = '';
      } else {
        const fallbackParent = document.body || document.documentElement;
        if (fallbackParent && host.parentElement !== fallbackParent) {
          fallbackParent.appendChild(host);
        }
        host.setAttribute('data-dock', effectiveDock);
        host.style.position = 'relative';
        host.style.top = '';
        host.style.right = '';
        host.style.bottom = '';
      }
    }
    syncDockPositionUi();
    syncDockedPanelsAttribute();
    ensureComposerStatusBarMounted();
    updateResponsiveLayout(layoutMeasurementDirty);
  }

  function findNativeTopRightAnchor() {
    try {
      if (typeof document.querySelector !== 'function') return null;
      const buttons = Array.from(document.querySelectorAll('button, a, [role="button"]'));
      const openIdeBtn = buttons.find(b => {
        const text = (b.textContent || '').trim();
        return (text === 'Open IDE' || text === '打开 IDE' || text.includes('Open IDE') || text.includes('打开 IDE')) && b.getBoundingClientRect?.().top < 50;
      });
      if (openIdeBtn) {
        const parentGroup = openIdeBtn.closest('div.flex.items-center, div.absolute.right-0') || openIdeBtn;
        return parentGroup;
      }
      const auxToggle = document.querySelector('[data-testid="toggle-aux-sidebar"]');
      if (auxToggle?.closest) {
        return auxToggle.closest('div.absolute.right-0.top-0') || auxToggle;
      }
      return document.querySelector('div.absolute.right-0.top-0');
    } catch {
      return null;
    }
  }

  function updateFixedFallbackPosition() {
    // 彻底废除 fixed 模式，宿主始终内联锚定，严禁设置 top: 6px 飞至最上方标题栏
    try {
      host.style.removeProperty?.('right');
      host.style.removeProperty?.('top');
    } catch { }
    host.style.right = '';
    host.style.top = '';
  }

  // 带迟滞区间（Hysteresis）的四阶段渐进收缩计算，防止临界宽度抖动
  function computeNextLayoutMode(availWidth, currentMode) {
    // 阈值设计：
    // wide <-> compact: 收缩 < 195px, 恢复 >= 210px
    // compact <-> minimal: 收缩 < 135px, 恢复 >= 150px
    // minimal <-> ring-only: 收缩 < 68px, 恢复 >= 82px
    if (availWidth == null || Number.isNaN(availWidth)) return 'wide';
    if (currentMode === 'wide') {
      if (availWidth < 68) return 'ring-only';
      if (availWidth < 135) return 'minimal';
      if (availWidth < 195) return 'compact';
      return 'wide';
    }
    if (currentMode === 'compact') {
      if (availWidth >= 210) return 'wide';
      if (availWidth < 68) return 'ring-only';
      if (availWidth < 135) return 'minimal';
      return 'compact';
    }
    if (currentMode === 'minimal') {
      if (availWidth >= 210) return 'wide';
      if (availWidth >= 150) return 'compact';
      if (availWidth < 68) return 'ring-only';
      return 'minimal';
    }
    // currentMode === 'ring-only'
    if (availWidth >= 210) return 'wide';
    if (availWidth >= 150) return 'compact';
    if (availWidth >= 82) return 'minimal';
    return 'ring-only';
  }

  function measureAvailableWidth(force = false) {
    try {
      const now = Date.now();
      const curWinW = typeof window !== 'undefined' ? (window.innerWidth || 0) : 0;
      if (
        !force
        && !layoutMeasurementDirty
        && cachedMeasuredAvailWidth !== null
        && curWinW === cachedMeasuredWinWidth
        && now - cachedMeasuredAvailAt < 300
      ) {
        return cachedMeasuredAvailWidth;
      }
      const titlebar = findHostTitlebar();
      if (titlebar?.getBoundingClientRect) {
        const tbRect = titlebar.getBoundingClientRect();
        if (tbRect.width > 0) {
          const inSubview = isNonConversationSubview();
          const titleEl = titlebar.firstElementChild;
          const titleInner = titleEl?.firstElementChild;
          const contentStart = titleInner?.getBoundingClientRect
            ? Math.max(inSubview ? 48 : 8, titleInner.getBoundingClientRect().left - tbRect.left)
            : (inSubview ? 56 : (tbRect.left < 168 ? (168 - tbRect.left) : 12));
          const titleRealW = titleEl?.scrollWidth ? Math.min(320, titleEl.scrollWidth) : 160;
          const minTitleWidth = inSubview
            ? Math.max(160, titleRealW)
            : (tbRect.width < 760 ? Math.max(96, Math.min(180, titleRealW)) : Math.max(150, titleRealW));
          let nativeButtonsWidth = inSubview ? 120 : 64;
          let rightPad = inSubview ? 16 : 8;
          let titlebarOwnPadRight = 0;
          if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
            titlebarOwnPadRight = parseFloat(window.getComputedStyle(titlebar).paddingRight) || 0;
          }
          const rightGroup = host.parentElement;
          if (rightGroup && rightGroup !== titlebar) {
            const auxOpen = typeof document.querySelector === 'function'
              && !!document.querySelector('[data-testid="aux-pane-sash"]');
            const root = typeof document.querySelector === 'function'
              ? document.querySelector('div.h-screen.w-screen')
              : null;
            const rightClusterVar = root?.style?.getPropertyValue?.('--right-cluster-width')?.trim() || '';
            if (auxOpen) {
              rightPad = inSubview ? 16 : 8;
            } else if (rightClusterVar) {
              rightPad = Math.max(inSubview ? 16 : 8, (parseFloat(rightClusterVar) || 44) - 4);
            } else if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
              rightPad = parseFloat(window.getComputedStyle(rightGroup).paddingRight) || 0;
            }
            if (rightGroup.children) {
              let sum = 0;
              for (const child of rightGroup.children) {
                if (child !== host && child.getBoundingClientRect) {
                  sum += child.getBoundingClientRect().width;
                }
              }
              if (sum > 0) nativeButtonsWidth = sum + (inSubview ? 14 : 6);
            }
          }
          const effectiveRightReserve = Math.max(rightPad, titlebarOwnPadRight);
          const avail = tbRect.width - contentStart - minTitleWidth - effectiveRightReserve - nativeButtonsWidth;
          cachedMeasuredAvailWidth = avail;
          cachedMeasuredAvailAt = now;
          cachedMeasuredWinWidth = curWinW;
          layoutMeasurementDirty = false;
          return avail;
        }
      }
      if (typeof window !== 'undefined' && window.innerWidth) {
        const avail = window.innerWidth - 360;
        cachedMeasuredAvailWidth = avail;
        cachedMeasuredAvailAt = now;
        cachedMeasuredWinWidth = curWinW;
        layoutMeasurementDirty = false;
        return avail;
      }
    } catch { }
    return 400;
  }

  let sessionCostCalls = null;
  let sessionHybridCost = null;
  function renderSessionCost() {
    const roundCostText = el('round-cost-text');
    const sessionCostText = el('session-cost-text');
    if (!roundCostText || !sessionCostText) return;
    const activeCalls = state.sessionCalls || [];
    const latestCall = activeCalls[activeCalls.length - 1];
    if (sessionCostCalls !== activeCalls) {
      sessionCostCalls = activeCalls;
      sessionHybridCost = __AGContextMeterCore.summarizeSessionHybridCost(activeCalls);
    }
    const sessTotal = sessionHybridCost.combinedTotalUSD;
    if (latestCall?.isPriced && Number.isFinite(latestCall.costUSD)) {
      const roundCost = latestCall.costUSD || 0;
      const roundCostStr = roundCost < 0.01 ? '<$0.01' : `≈$${roundCost.toFixed(4)}`;
      const estLabel = latestCall.status === 'streaming' ? t('cost.streamingEst') : t('cost.returnedEst');
      roundCostText.textContent = t('cost.latestTurn', { val: roundCostStr, label: estLabel });
      roundCostText.title = t('cost.modelTip', {
        model: latestCall.model,
        input: fmt(latestCall.inputTokens),
        cache: fmt(latestCall.cacheTokens),
        output: fmt(latestCall.outputTokens),
        cost: roundCost.toFixed(6)
      });
    } else if (sessionHybridCost.latestEstimateUSD !== null) {
      const roundCost = sessionHybridCost.latestEstimateUSD;
      roundCostText.textContent = t('cost.latestTurn', { val: roundCost < 0.01 ? '<$0.01' : `≈$${roundCost.toFixed(4)}`, label: t('cost.hybridBadge') });
      roundCostText.title = t('cost.sessionReferenceTip');
    } else if (latestCall) {
      roundCostText.textContent = t('cost.unpriced');
      roundCostText.title = latestCall.model ? t('cost.unpricedTip', { model: latestCall.model }) : t('cost.missingModel');
    } else {
      roundCostText.textContent = t('cost.latestDash');
      roundCostText.title = '';
    }
    sessionCostText.textContent = sessTotal > 0 ? t('cost.sessionTotal', { val: sessTotal.toFixed(4) }) : t('session.sessionCost.dash');
    sessionCostText.title = sessionHybridCost.unpricedResidualTokens > 0
      ? `${t('cost.hybridSub', { known: sessionHybridCost.knownCostUSD.toFixed(4), res: sessionHybridCost.unpricedResidualCostUSD.toFixed(4) })} · ${t('cost.sessionReferenceTip')}`
      : '';
  }

  function applyLayoutMode(nextMode) {
    if (!nextMode) return;
    const prev = state.layoutMode;
    state.layoutMode = nextMode;
    host.setAttribute('data-layout', nextMode);
    if (prev !== nextMode) {
      if (nextMode !== 'minimal' && nextMode !== 'ring-only') {
        const om = el('overflow-menu');
        if (om) om.hidden = true;
        el('badge-overflow')?.setAttribute('aria-expanded', 'false');
      }
      syncSpeedBadgeText();
    }
    renderSessionCost();
  }

  function updateResponsiveLayout(forceMeasure = false) {
    if (state.disposed) return;
    if (forceMeasure) layoutMeasurementDirty = true;
    syncWindowControlsOverlay();
    const avail = measureAvailableWidth(forceMeasure);
    const nextMode = computeNextLayoutMode(avail, state.layoutMode);
    applyLayoutMode(nextMode);
    if (state.tooltipOpen) positionContextTooltip();
    if (isAnyPanelOpen() || !el('overflow-menu')?.hidden) positionFloatingPanels();
  }

  function scheduleLayoutSync() {
    if (state.disposed) return;
    if (typeof requestAnimationFrame === 'function') {
      if (layoutRaf) return;
      layoutRaf = requestAnimationFrame(() => {
        layoutRaf = 0;
        ensureHostDocked();
      });
    } else {
      ensureHostDocked();
    }
  }

  // 定位上下文悬停气泡：空间足够时优先在圆环上方，顶部空间不足时自动翻转至下方，左右防裁切
  function positionContextTooltip() {
    const tip = el('context-tooltip');
    const badge = el('badge');
    if (!tip || !badge || !badge.getBoundingClientRect) return;
    try {
      const bRect = badge.getBoundingClientRect();
      if (bRect.width === 0 && bRect.height === 0) return;
      const tRect = tip.getBoundingClientRect ? tip.getBoundingClientRect() : { width: 190, height: 66 };
      const tipW = tRect.width || 190;
      const tipH = tRect.height || 66;
      const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
      const vh = (typeof window !== 'undefined' && window.innerHeight) || 800;
      const gap = 7;

      const spaceAbove = bRect.top;
      const spaceBelow = vh - bRect.bottom;
      let top;
      if (spaceAbove >= tipH + gap + 6 || spaceAbove > spaceBelow) {
        top = bRect.top - tipH - gap;
        tip.setAttribute('data-placement', 'top');
      } else {
        top = bRect.bottom + gap;
        tip.setAttribute('data-placement', 'bottom');
      }
      top = snapToDevicePixel(Math.max(6, Math.min(vh - tipH - 6, top)));

      let left = bRect.left + bRect.width / 2 - tipW / 2;
      const om = el('overflow-menu');
      if (om && !om.hidden && typeof om.getBoundingClientRect === 'function') {
        const omRect = om.getBoundingClientRect();
        if (omRect && omRect.width > 0 && omRect.left - tipW - 8 >= 8) {
          left = omRect.left - tipW - 8;
          if (Number.isFinite(omRect.top) && omRect.top > 0) {
            top = snapToDevicePixel(Math.max(6, Math.min(vh - tipH - 6, omRect.top)));
          }
        }
      }
      left = snapToDevicePixel(Math.max(8, Math.min(vw - tipW - 8, left)));

      tip.style.top = `${top}px`;
      tip.style.left = `${left}px`;
    } catch { }
  }

  function showContextTooltip() {
    if (enforceMarketplaceAvoidance()) return;
    const tip = el('context-tooltip');
    if (!tip || isAnyPanelOpen()) return;
    state.tooltipOpen = true;
    tip.setAttribute('data-visible', 'true');
    positionContextTooltip();
  }

  function hideContextTooltip() {
    const tip = el('context-tooltip');
    if (!tip) return;
    state.tooltipOpen = false;
    tip.setAttribute('data-visible', 'false');
  }

  let elevatedStackAncestor = null;

  function syncHostStackingElevation(elevate) {
    try {
      if (elevate) {
        const z0 = host.closest?.('div.relative.z-0');
        if (z0?.style) {
          elevatedStackAncestor = z0;
          z0.style.zIndex = '40';
        }
      } else if (elevatedStackAncestor?.style) {
        elevatedStackAncestor.style.zIndex = '';
        elevatedStackAncestor = null;
      }
    } catch { }
  }

  function getLeftProjectSidebarRight(vw) {
    try {
      if (typeof document.querySelector === 'function') {
        const navEl = document.querySelector('div[role="navigation"]');
        if (navEl?.getBoundingClientRect) {
          const nr = navEl.getBoundingClientRect();
          if (nr.width > 0 && nr.left <= 8 && nr.right > 0 && nr.right < vw - 260) {
            return Math.ceil(nr.right);
          }
        }
      }
    } catch { }
    return 0;
  }

  function positionFloatingPanels() {
    if (!host.getBoundingClientRect) return;
    try {
      const hRect = host.getBoundingClientRect();
      if (hRect.width === 0 && hRect.height === 0) return;
      const vw = (typeof window !== 'undefined' && window.innerWidth) || 1280;
      const vh = (typeof window !== 'undefined' && window.innerHeight) || 800;
      const navRight = getLeftProjectSidebarRight(vw);
      const minLeft = navRight > 0 ? Math.max(12, navRight + 12) : 12;

      const placePanel = (panelEl, targetW, anchorBtn) => {
        if (!panelEl) return;
        const effectiveDock = host.getAttribute?.('data-dock') || 'fixed';
        if ((effectiveDock === 'aux' || effectiveDock === 'page') && panelEl.id !== 'overflow-menu') {
          panelEl.setAttribute?.('data-panel-docked', 'true');
          panelEl.style.position = 'static';
          panelEl.style.top = '';
          panelEl.style.left = '';
          panelEl.style.right = '';
          panelEl.style.maxWidth = '100%';
          panelEl.style.maxHeight = '';
          panelEl._lastPlacedGeomKey = null;
          return;
        }
        panelEl.removeAttribute?.('data-panel-docked');
        panelEl.style.position = '';
        const isCsbAnchor = Boolean(anchorBtn?.id?.startsWith?.('csb-'));
        const anchorRect = anchorBtn && anchorBtn.getBoundingClientRect ? anchorBtn.getBoundingClientRect() : null;
        const bRect = (anchorRect && anchorBtn !== host && (isCsbAnchor || anchorRect.right > hRect.left))
          ? anchorRect
          : hRect;
        const dpr = getEffectiveDpr();
        const isPickerMenu = panelEl.id === 'overflow-menu';
        const openAbove = isPickerMenu
          ? Boolean(bRect.bottom > vh * 0.62)
          : (isCsbAnchor && bRect.bottom > vh * 0.52);
        const top = openAbove
          ? snapToDevicePixel(Math.max(40, bRect.top - (isPickerMenu ? 210 : Math.max(220, Math.min(540, bRect.top - 52))) - 8))
          : snapToDevicePixel(Math.max(36, Math.min(vh - 120, (bRect.bottom || hRect.bottom) + 6)));
        const isCompact = panelEl.classList?.contains?.('cost-compact-view') || panelEl.getAttribute?.('class')?.includes?.('cost-compact-view');
        const isWideRequests = panelEl.classList?.contains?.('requests-wide-view') || panelEl.getAttribute?.('class')?.includes?.('requests-wide-view');
        const effW = isCompact ? 400 : (isWideRequests ? 1040 : targetW);

        const maxAvailW = Math.max(260, vw - minLeft - 12);
        const finalW = Math.min(effW, maxAvailW);

        // 核心锚点：右侧精确对齐到触发按钮右边缘，并按当前 DPI 物理像素网格对齐
        let left = snapToDevicePixel(bRect.right - finalW);
        left = Math.min(left, snapToDevicePixel(vw - finalW - 12));
        left = Math.max(snapToDevicePixel(minLeft), left);

        const maxWidthPx = Math.max(260, vw - left - 12);
        const maxHeightPx = openAbove
          ? Math.max(220, Math.min(540, bRect.top - top - 8))
          : Math.max(160, vh - top - 16);
        const anchorKey = anchorBtn?.id || '';
        const geomKey = `${anchorKey}|${top}|${left}|${maxWidthPx}|${maxHeightPx}|${isCompact ? 1 : 0}|${openAbove ? 1 : 0}|${dpr}`;
        if (panelEl._lastPlacedGeomKey === geomKey) return;
        panelEl._lastPlacedGeomKey = geomKey;

        panelEl.style.top = `${top}px`;
        panelEl.style.left = `${left}px`;
        panelEl.style.right = 'auto';
        panelEl.style.maxWidth = `${maxWidthPx}px`;
        panelEl.style.maxHeight = `${maxHeightPx}px`;
        panelEl.style.transformOrigin = openAbove ? 'bottom right' : 'top right';
        if (isPickerMenu) panelEl.setAttribute?.('data-placement', openAbove ? 'top' : 'bottom');
      };

      placePanel(el('panel'), 472, el(activeContextAnchorId) || el('badge'));
      placePanel(el('panel-quota'), 460, el(activeQuotaAnchorId) || el('badge-quota'));
      placePanel(el('panel-tokens'), 730, el(activeTokensAnchorId) || el('badge-tokens'));
      placePanel(el('overflow-menu'), 220, el(activePickerAnchorId || 'badge-overflow') || el('badge-overflow'));
      if (typeof syncContextPanelContainerWidthTier === 'function') syncContextPanelContainerWidthTier();
      positionCockpitWidgetManagerPopover();
    } catch { }
  }

  let lastObservedHostModelSig = null;
  let hostModelSyncTimer = null;
  let domMutationThrottleTimer = null;
  function scheduleHostModelSync() {
    try {
      if (state.disposed || typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
      if (hostModelSyncTimer) return;
      hostModelSyncTimer = setTimeout(() => {
        hostModelSyncTimer = null;
        try {
          if (state.disposed || typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
          const trig = document.querySelector('[data-testid="model-selector-trigger"]');
          const nextSig = trig ? `${trig.getAttribute?.('aria-label') || ''}|${trig.textContent || ''}` : '';
          if (nextSig === lastObservedHostModelSig) return;
          lastObservedHostModelSig = nextSig;
          if (typeof syncContextModelSelectionFromState === 'function') {
            syncContextModelSelectionFromState();
          }
        } catch { }
      }, 60);
    } catch { }
  }

  // 兼容宿主压缩提示及其动态读秒后缀（如 "Compacting"、"Compacting · 46s"、"Compacting · 1m 12s"、"正在压缩上下文 · 46s" 等）
  const HOST_COMPACTING_TIMER_TAIL = '(?:\\s*(?:[·•|\\-–—]|\\()\\s*<?\\d[\\d\\s.:hms分秒钟鐘小时小時/]*\\)?|\\s+\\(?<?\\d+(?:\\.\\d+)?\\s*(?:h|hr|m|min|s|sec|秒|分(?:钟|鐘)?)[\\d\\s.:hms分秒钟鐘]*\\)?)?';
  const HOST_COMPACTING_TEXT_RE = new RegExp(
    `^(?:compacting(?:\\s+(?:conversation|context))?(?:\\.{1,3}|…)?${HOST_COMPACTING_TIMER_TAIL}|正在压缩(?:上下文|对话|会话)?(?:\\.{1,3}|…)?${HOST_COMPACTING_TIMER_TAIL}|正在壓縮(?:上下文|對話|工作階段)?(?:\\.{1,3}|…)?${HOST_COMPACTING_TIMER_TAIL})$`,
    'i'
  );

  let lastCompactionDomCheckAt = 0;
  let lastCompactionCheckedRoute = null;

  function checkHostDomCompactionSignals(opts = {}) {
    if (state.disposed || !state.route || typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    try {
      const nowMs = Date.now();
      const isInitialRouteCheck = state.lastDomCompactedBannerCount < 0;
      if (!isInitialRouteCheck && !opts?.force && !opts?.urgent) {
        const latestCallRec = typeof resolveLatestSessionCallRecord === 'function' ? resolveLatestSessionCallRecord() : null;
        const isActivelyBusy = Boolean(
          state.compacting ||
          state.lastDomCompactingActive ||
          state.livePendingRequest ||
          (latestCallRec && latestCallRec.status === 'streaming')
        );
        const minIntervalMs = isActivelyBusy ? 250 : 5000;
        if (nowMs - lastCompactionDomCheckAt < minIntervalMs) return;
      }
      lastCompactionCheckedRoute = state.route;
      lastCompactionDomCheckAt = nowMs;
      const convRoot = typeof document.querySelector === 'function'
        ? document.querySelector('[data-testid="conversation-view"]')
        : null;
      const nodes = (convRoot && typeof convRoot.querySelectorAll === 'function')
        ? convRoot.querySelectorAll('span, div, p')
        : document.querySelectorAll('span, div, p');
      if (!Array.isArray(nodes) && typeof nodes?.length !== 'number') return;
      let sawCompacting = false;
      let compactedBannerCount = 0;
      const totalNodes = nodes.length;
      const minIdx = Math.max(0, totalNodes - 4000);
      for (let i = totalNodes - 1; i >= minIdx; i--) {
        const n = nodes[i];
        if (!n || n === host || n.className === 'ag-cm-turn-footer') continue;
        if (n.hasAttribute && (
          n.hasAttribute('data-markdown-root') ||
          n.hasAttribute('data-markdown-virtualized') ||
          n.hasAttribute('data-markdown-block-index') ||
          n.hasAttribute('data-quotable') ||
          n.hasAttribute('data-turn-index') ||
          n.hasAttribute('data-bubble-side')
        )) continue;
        if (!convRoot && n.closest?.('[role="dialog"], .settings-modal-container')) continue;
        const childCount = n.childElementCount !== undefined ? n.childElementCount : (n.children ? n.children.length : 0);
        if (childCount > 40) continue;
        if (childCount > 3) {
          const firstChildEl = n.firstElementChild || (n.children && n.children[0]);
          const grandChildCount = firstChildEl
            ? (firstChildEl.childElementCount !== undefined ? firstChildEl.childElementCount : (firstChildEl.children ? firstChildEl.children.length : 0))
            : 0;
          if (grandChildCount > 0) continue;
        }
        if (typeof host.contains === 'function' && host.contains(n)) continue;
        const rawTxt = n.textContent;
        if (typeof rawTxt !== 'string' || rawTxt.length < 4 || rawTxt.length > 140) continue;
        const txt = rawTxt.replace(/[\u200b-\u200d\ufeff]/g, '').trim();
        if (!txt || txt.length < 4 || txt.length > 120) continue;
        if (HOST_COMPACTING_TEXT_RE.test(txt)) {
          // 若父节点与子节点均包含相同文本，仅需标记布尔位即可，不受重复嵌套影响
          sawCompacting = true;
        } else if (
          childCount <= 3 && (
            txt.includes('The conversation was compacted') ||
            txt.includes('会话已被压缩以适应上下文窗口') ||
            txt.includes('会话上下文已执行压缩') ||
            txt.includes('工作階段已被壓縮以適應上下文視窗')
          )
        ) {
          compactedBannerCount++;
        }
      }
      const prevCompacting = Boolean(state.lastDomCompactingActive);
      state.lastDomCompactingActive = sawCompacting;
      let needUrgentCompactScan = false;
      if (sawCompacting) {
        if (!state.compacting || state.compacting.cascadeId !== state.route) {
          beginCompactingTransition(state.route);
        } else {
          state.compacting.domEndedAtMs = 0;
          state.compacting.postDomEndScans = 0;
        }
      } else if (prevCompacting) {
        if (state.compacting && state.compacting.cascadeId === state.route) {
          state.compacting.domEndedAtMs = Date.now();
          state.compacting.postDomEndScans = 0;
        }
        needUrgentCompactScan = true;
      }
      const prevBanners = state.lastDomCompactedBannerCount;
      state.lastDomCompactedBannerCount = compactedBannerCount;
      if (prevBanners >= 0 && compactedBannerCount > prevBanners) {
        needUrgentCompactScan = true;
      }
      if (needUrgentCompactScan) {
        triggerImmediateCompactScan(state.route, { urgent: true });
      }
    } catch { }
  }

  function flushHostDomMutationCheck() {
    domMutationThrottleTimer = null;
    if (state.disposed) return;
    const actualDockNow = host.getAttribute?.('data-dock') || dockPosition;
    const needsTitlebarDock = actualDockNow === 'flow' || actualDockNow === 'compact' || Boolean(dockFallbackReason);
    const auxStateChanged = dockPosition === 'aux'
      && ((actualDockNow === 'aux' && !findAuxSidebarContainer())
        || (dockFallbackReason === 'aux' && Boolean(findAuxSidebarContainer())));
    if (!host.isConnected || auxStateChanged || (needsTitlebarDock && !findHostTitlebar()?.contains?.(host))) {
      ensureHostDocked();
    }
    const marketplaceActive = isHostMarketplaceActive();
    ensureComposerStatusBarMounted({ marketplaceActive });
    hostSettingsCtrl?.syncModalMount?.();
    scheduleHostModelSync();
    checkHostDomCompactionSignals();
    // 进入 Customizations / Marketplace / Installed 页面时自动收起已打开面板、浮层与辅助栏
    if (enforceMarketplaceAvoidance(marketplaceActive)) {
      if (isAnyPanelOpen()) showPanel('none');
    }
  }

  try {
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateResponsiveLayout(true));
      if (document.body) resizeObserver.observe(document.body);
    }
    if (typeof MutationObserver !== 'undefined' && document.body) {
      hostDomObserver = new MutationObserver((mutations) => {
        if (state.disposed) return;
        // host 自身的属性更新来自本插件的布局/避让逻辑，不是宿主页面变化。
        // 忽略这批记录，避免插件页隐藏面板时自触发下一轮全页检测。
        if (mutations?.length && Array.from(mutations).every(m => m?.type === 'attributes' && m?.target === host)) return;
        if (!host.isConnected) {
          layoutMeasurementDirty = true;
          ensureHostDocked();
        } else if (Array.isArray(mutations) && mutations.length > 0) {
          const isIdleConv = !state.compacting && !state.lastDomCompactingActive && !state.livePendingRequest && state.lastDomCompactedBannerCount >= 0;
          const shouldIgnore = (m) => {
            const target = m.target;
            if (!target) return false;
            const elNode = target.nodeType === 1 ? target : target.parentElement;
            if (!elNode) return false;
            if (elNode === host || (typeof host.contains === 'function' && host.contains(elNode))) return true;
            if (elNode.id === 'ag-composer-status-bar' || elNode.id === 'ag-cm-host-settings-nav' || elNode.id === 'ag-cm-host-settings-page' || elNode.className === 'ag-cm-turn-footer') return true;
            if (elNode.closest?.('#ag-context-meter, #ag-composer-status-bar, .ag-cm-turn-footer, #ag-cm-host-settings-nav, #ag-cm-host-settings-page')) return true;
            if (isIdleConv && elNode.closest?.('[data-testid="conversation-view"]')) return true;
            return false;
          };
          if (mutations.every(shouldIgnore)) return;
        }
        if (!domMutationThrottleTimer) {
          domMutationThrottleTimer = setTimeout(flushHostDomMutationCheck, 60);
        }
      });
      hostDomObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['aria-label', 'aria-selected', 'aria-current', 'data-state', 'data-side-panel-open', 'data-aux-pane-open', 'hidden', 'class']
      });
    }
  } catch { }

  const onWindowResize = () => {
    updateResponsiveLayout(true);
    try { syncCumResponsiveNarrowState(); } catch { }
  };
  const handleDpiOrZoomChange = () => {
    try {
      for (const id of ['panel', 'panel-quota', 'panel-tokens', 'overflow-menu']) {
        const node = el(id);
        if (node) node._lastPlacedGeomKey = '';
      }
      layoutMeasurementDirty = true;
      updateResponsiveLayout(true);
      const upPop = el('update-popover');
      if (upPop && upPop.style.display === 'block') {
        positionUpdatePopover();
      }
      if (state.tooltipOpen) positionContextTooltip();
    } catch { }
  };
  let removeDpiWatcher = null;
  const attachDpiWatcher = () => {
    try {
      if (removeDpiWatcher) {
        removeDpiWatcher();
        removeDpiWatcher = null;
      }
      if (state.disposed || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mql = window.matchMedia(`(resolution: ${getEffectiveDpr()}dppx)`);
      if (!mql) return;
      const onChange = () => {
        if (state.disposed) return;
        attachDpiWatcher();
        handleDpiOrZoomChange();
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
        removeDpiWatcher = () => {
          try { mql.removeEventListener?.('change', onChange); } catch { }
        };
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onChange);
        removeDpiWatcher = () => {
          try { mql.removeListener?.(onChange); } catch { }
        };
      }
    } catch { }
  };
  const onWindowFocus = () => {
    host.setAttribute('data-window-active', 'true');
    if (typeof onQuotaWindowFocus === 'function') onQuotaWindowFocus();
  };
  const onWindowBlur = () => {
    host.setAttribute('data-window-active', 'false');
    if (typeof onQuotaWindowBlur === 'function') onQuotaWindowBlur();
  };
  try {
    window.addEventListener?.('resize', onWindowResize);
    window.addEventListener?.('focus', onWindowFocus);
    window.addEventListener?.('blur', onWindowBlur);
    navigator?.windowControlsOverlay?.addEventListener?.('geometrychange', onWindowResize);
    attachDpiWatcher();
    earlyDisposeHooks.push(() => {
      try {
        window.removeEventListener?.('resize', onWindowResize);
        window.removeEventListener?.('focus', onWindowFocus);
        window.removeEventListener?.('blur', onWindowBlur);
        navigator?.windowControlsOverlay?.removeEventListener?.('geometrychange', onWindowResize);
        if (removeDpiWatcher) {
          removeDpiWatcher();
          removeDpiWatcher = null;
        }
        if (hostModelSyncTimer) { clearTimeout(hostModelSyncTimer); hostModelSyncTimer = null; }
        if (domMutationThrottleTimer) { clearTimeout(domMutationThrottleTimer); domMutationThrottleTimer = null; }
      } catch { }
    });
  } catch { }

  ensureHostDocked();

  // =========================================================================
  // 模块 3: 面板、气泡与溢出菜单交互
  // =========================================================================
  function withStepError(value, metadata) {
    const error = state.scan?.session?.currentError;
    if (!error || value?.error) return value;
    const lastStep = Math.max(
      -1,
      ...(metadata?.stepIndices || []),
      metadata?.chatModel?.chatStartMetadata?.startStepIndex ?? -1,
      (value?.compacted && Number.isInteger(value?.checkpointIndex)) ? value.checkpointIndex : -1
    );
    if (lastStep > error.index) return value;
    const failure = summarize({ chatModel: { retryInfos: [{ error: error.text }] } }, {
      currentModel: value?.model || state.latest?.model || '',
      cascadeModelConfigs: state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [],
      previousValidContext: value
    });
    return {
      ...(value || {}),
      error: failure.error,
      errorClassification: failure.errorClassification,
      exceeded: failure.exceeded,
      network: failure.network,
      serviceLimit: failure.serviceLimit || value?.serviceLimit || null,
      status: failure.status,
      // 解耦：保留已有有效上下文数据，不归零、不清空
      used: value?.used ?? failure?.used ?? null,
      actual: failure.exceeded ? null : (value?.actual ?? null),
      estimate: value?.estimate ?? failure?.estimate ?? null,
      budget: value?.budget ?? failure?.budget ?? null,
      percent: failure.exceeded ? 100 : (value?.percent ?? null),
      estimated: value?.actual == null
    };
  }

  function isAnyPanelOpen() {
    return !el('panel').hidden || !el('panel-tokens').hidden || Boolean(el('panel-quota') && !el('panel-quota').hidden);
  }

  function showPanel(target) {
    if (target !== 'none' && enforceMarketplaceAvoidance()) {
      target = 'none';
    }
    // PR #83：切页或收起额度看板时立即取消待恢复任务，与 #81 切页滚动记忆互不干扰
    if (target !== 'quota' && typeof cancelQuotaScrollRestore === 'function') {
      cancelQuotaScrollRestore();
    }
    if (target !== 'context') closeCockpitWidgetManager();
    const pContext = el('panel');
    const pTokens = el('panel-tokens');
    const pQuota = el('panel-quota');
    const pOverflow = el('overflow-menu');
    const bContext = el('badge');
    const bSpeed = el('badge-speed');
    const bTokens = el('badge-tokens');
    const bQuota = el('badge-quota');
    const bOverflow = el('badge-overflow');

    hideUpdatePopover();
    if (pOverflow) pOverflow.hidden = true;
    bOverflow?.setAttribute('aria-expanded', 'false');
    if (target !== 'quota' && typeof clearQuotaBarChargeAnimations === 'function') {
      clearQuotaBarChargeAnimations();
    }

    if (target === 'tokens') {
      hideContextTooltip();
      pContext.hidden = true;
      if (pQuota) pQuota.hidden = true;
      bContext.setAttribute('aria-expanded', 'false');
      bSpeed?.setAttribute('aria-expanded', 'false');
      bQuota?.setAttribute('aria-expanded', 'false');
      bTokens.setAttribute('aria-expanded', 'true');
      syncHostStackingElevation(true);
      positionFloatingPanels();
      pTokens.hidden = false;
      if (activeTokenView === 'models') renderModelUsageView();
      else if (activeTokenView === 'requests') renderRequestsLiveView({ force: true });
      else if (activeTokenView === 'tokens') renderActiveHeatView();
      const hasCachedHistory = Boolean(ANTIGRAVITY_TOKEN_DATA.updatedAt || ANTIGRAVITY_TOKEN_DATA.summary?.grandTotalTokens);
      if (!hasCachedHistory || !lastHistorySync || (Date.now() - lastHistorySync) > 15000) {
        void syncTokenHistoryFromHost(false);
      }
    } else if (target === 'quota') {
      hideContextTooltip();
      pContext.hidden = true;
      pTokens.hidden = true;
      bContext.setAttribute('aria-expanded', 'false');
      bSpeed?.setAttribute('aria-expanded', 'false');
      bTokens.setAttribute('aria-expanded', 'false');
      bQuota?.setAttribute('aria-expanded', 'true');
      syncHostStackingElevation(true);
      positionFloatingPanels();
      if (pQuota) pQuota.hidden = false;
      if (typeof renderQuotaBoard === 'function') renderQuotaBoard();
      if (typeof maybeRefreshQuotaOnOpen === 'function') void maybeRefreshQuotaOnOpen();
    } else if (target === 'context') {
      hideContextTooltip();
      pTokens.hidden = true;
      if (pQuota) pQuota.hidden = true;
      bContext.setAttribute('aria-expanded', String(activeContextAnchorId === 'badge'));
      bSpeed?.setAttribute('aria-expanded', String(activeContextAnchorId === 'badge-speed'));
      bTokens.setAttribute('aria-expanded', 'false');
      bQuota?.setAttribute('aria-expanded', 'false');
      syncHostStackingElevation(true);
      positionFloatingPanels();
      pContext.hidden = false;
      applyContextViewVisibility?.();
      syncAuxContextBar?.();
      // 面板真正显示后立刻让 2D Skyline 装箱接管，避免首屏停在 engine=null
      if (typeof applyCockpitLayoutToDom === 'function') {
        try {
          requestAnimationFrame(() => {
            try {
              applyCockpitLayoutToDom({ renderManager: false });
              requestAnimationFrame(() => { try { applyCockpitLayoutToDom({ renderManager: false }); } catch { } });
            } catch { }
          });
        } catch { }
      }
      if (dockPosition === 'aux' && !dockFallbackReason && activeContextTab === 'session' && !state.historyDrawerOpen && state.route && state.ctxAutoExpandedAuxRoute !== state.route) {
        state.historyDrawerOpen = true;
        state.ctxAutoExpandedAuxRoute = state.route;
      }
      if (typeof syncContextPanelContainerWidthTier === 'function') syncContextPanelContainerWidthTier();
      if (activeContextTab === 'session' && !isContextSettingsView && typeof renderContextTrendCard === 'function') {
        renderContextTrendCard();
        if (typeof renderSessionBentoSections === 'function') renderSessionBentoSections();
        if (state.historyDrawerOpen && typeof renderSessionTimeline === 'function') renderSessionTimeline();
        if (state.route && !state.sessionTimeline && !state.timelineLoading && typeof fetchSessionTimeline === 'function') {
          void fetchSessionTimeline(state.route, { force: false });
        }
      }
    } else {
      pContext.hidden = true;
      pTokens.hidden = true;
      if (pQuota) pQuota.hidden = true;
      bContext.setAttribute('aria-expanded', 'false');
      bSpeed?.setAttribute('aria-expanded', 'false');
      bTokens.setAttribute('aria-expanded', 'false');
      bQuota?.setAttribute('aria-expanded', 'false');
      hidePopover();
      syncHostStackingElevation(false);
    }
    if (target === 'none') {
      state.orbLinkedPanel = null;
    }
    syncDockedPanelsAttribute();
    syncPanelPickerActiveState();
    syncDockCollapsedTopbar();
    if (typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
  }

  let activeTokenView = 'tokens';
  let activeContextTab = 'session';
  let isContextSettingsView = false;
  let activeContextAnchorId = 'badge';
  let activeTokensAnchorId = 'badge-tokens';
  let activeQuotaAnchorId = 'badge-quota';
  let activePickerAnchorId = 'badge-overflow';
  let panelPickerCloseTimer = null;
  let suppressFocusPickerUntil = 0;
  let lastPickerHoverOpen = { anchorId: '', ts: 0 };

  function canOpenPickerOnFocus(elm) {
    if (Date.now() < suppressFocusPickerUntil) return false;
    if (typeof elm?.matches === 'function') {
      try { return elm.matches(':focus-visible'); } catch { return true; }
    }
    return true;
  }

  function getCurrentPickerTarget() {
    if (el('panel-quota') && !el('panel-quota').hidden) return 'quota';
    if (el('panel-tokens') && !el('panel-tokens').hidden) {
      return activeTokenView === 'requests' ? 'requests' : 'tokens';
    }
    if (el('panel') && !el('panel').hidden) {
      if (isContextSettingsView || activeContextTab === 'settings') return 'settings';
      if (activeContextTab === 'session' && state.historyDrawerOpen) return 'context_detail';
      return 'context';
    }
    return null;
  }

  function syncPanelPickerActiveState() {
    const om = el('overflow-menu');
    if (!om) return;
    const currentTarget = getCurrentPickerTarget();
    const btns = Array.from(om.children || []);
    for (const btn of btns) {
      const target = btn?.getAttribute?.('data-picker-target');
      const isCur = Boolean(target && target === currentTarget);
      if (isCur) {
        btn.setAttribute?.('data-active', 'true');
        btn.setAttribute?.('aria-current', 'true');
      } else {
        btn?.removeAttribute?.('data-active');
        btn?.removeAttribute?.('aria-current');
      }
    }
  }

  function cancelClosePanelPicker() {
    if (panelPickerCloseTimer) {
      clearTimeout(panelPickerCloseTimer);
      panelPickerCloseTimer = null;
    }
  }

  function closePanelPicker() {
    cancelClosePanelPicker();
    const pOverflow = el('overflow-menu');
    if (pOverflow) pOverflow.hidden = true;
    el('badge-overflow')?.setAttribute('aria-expanded', 'false');
    for (const tid of ['badge-quota', 'badge', 'badge-overflow', 'badge-dock-wake']) {
      el(tid)?.removeAttribute?.('data-picker-open');
    }
    syncHostStackingElevation(isAnyPanelOpen());
  }

  function scheduleClosePanelPicker(delayMs = 180) {
    cancelClosePanelPicker();
    panelPickerCloseTimer = setTimeout(() => {
      panelPickerCloseTimer = null;
      closePanelPicker();
    }, delayMs);
  }

  function openPanelPicker(anchorId = 'badge-overflow', opts = null) {
    if (enforceMarketplaceAvoidance()) return;
    if (opts?.viaHover && (state.radialMenuOpen || state.radialClosing)) return;
    if (opts?.viaHover && anchorId === 'badge' && radialTopbarEnabled) return;
    if (state.radialMenuOpen || state.radialClosing) closeRadialMenu(true);
    cancelClosePanelPicker();
    const pOverflow = el('overflow-menu');
    if (!pOverflow) return;
    if (anchorId) activePickerAnchorId = anchorId;
    if (opts && opts.viaHover) {
      lastPickerHoverOpen = { anchorId: activePickerAnchorId, ts: Date.now() };
    } else {
      lastPickerHoverOpen = { anchorId: '', ts: 0 };
    }
    syncOverflowMenuMetrics?.();
    syncRadialOrbHiddenUi?.();
    syncPanelPickerActiveState();
    positionFloatingPanels();
    pOverflow.hidden = false;
    pOverflow.setAttribute?.('data-anchor', activePickerAnchorId);
    el('badge-overflow')?.setAttribute('aria-expanded', activePickerAnchorId === 'badge-overflow' ? 'true' : 'false');
    for (const tid of ['badge-quota', 'badge', 'badge-overflow', 'badge-dock-wake']) {
      const btn = el(tid);
      if (btn) {
        if (tid === activePickerAnchorId) btn.setAttribute?.('data-picker-open', 'true');
        else btn.removeAttribute?.('data-picker-open');
      }
    }
    syncHostStackingElevation(true);
  }

  function resolvePickerTargetAnchor(defaultId) {
    if (state.layoutMode === 'minimal' || state.layoutMode === 'ring-only') {
      if (defaultId !== 'badge' && el('badge-overflow')) return 'badge-overflow';
    }
    const anchor = activePickerAnchorId || defaultId;
    return (anchor && el(anchor)) ? anchor : defaultId;
  }

  function switchPanelFromPicker(target) {
    if (!target) return;
    if (enforceMarketplaceAvoidance()) return;
    const current = getCurrentPickerTarget();
    if (current && current === target) {
      // 误点已选项时保持当前面板，仅收起选择器且不关闭右侧栏/浮层
      closePanelPicker();
      return;
    }
    if (target === 'quota') {
      activeQuotaAnchorId = resolvePickerTargetAnchor('badge-quota');
      showPanel('quota');
    } else if (target === 'context') {
      openContextSessionPanel(resolvePickerTargetAnchor('badge'), {
        toggleWhenSameAnchor: false,
        historyDrawerOpen: false
      });
      renderSessionTimeline?.();
    } else if (target === 'context_detail') {
      activeContextAnchorId = resolvePickerTargetAnchor('badge');
      state.historyDrawerOpen = true;
      switchContextTab('session');
      showPanel('context');
      renderSessionTimeline?.();
      if (state.route && !state.timelineLoading && typeof fetchSessionTimeline === 'function') {
        void fetchSessionTimeline(state.route, { force: !state.sessionTimeline });
      }
    } else if (target === 'speed') {
      openContextSessionPanel(resolvePickerTargetAnchor('badge-speed'), {
        toggleWhenSameAnchor: false
      });
      if (typeof revealAndScrollToCockpitWidget === 'function') {
        revealAndScrollToCockpitWidget('timing-speed', { flash: true });
      }
    } else if (target === 'tokens') {
      activeTokensAnchorId = resolvePickerTargetAnchor('badge-tokens');
      if (typeof switchTokenView === 'function') switchTokenView('tokens');
      showPanel('tokens');
    } else if (target === 'requests' || target === 'cache') {
      openRequestsLivePanel(resolvePickerTargetAnchor('badge-tokens'), { toggleWhenSameAnchor: false });
    }
    closePanelPicker();
  }

  /**
   * 零闪烁直达统计面板「实时请求」第一屏：必须先切换内部视图再置面板可见，杜绝先闪出其他标签页。
   */
  function openRequestsLivePanel(anchorId = 'badge-tokens', opts = {}) {
    if (enforceMarketplaceAvoidance()) {
      showPanel('none');
      return false;
    }
    const pTokens = el('panel-tokens');
    const alreadyOnRequests = Boolean(pTokens && !pTokens.hidden && activeTokenView === 'requests');
    if (opts.toggleWhenSameAnchor && alreadyOnRequests && activeTokensAnchorId === anchorId) {
      showPanel('none');
      return false;
    }
    activeTokensAnchorId = anchorId || 'badge-tokens';
    if (typeof switchTokenView === 'function') {
      switchTokenView('requests');
    }
    showPanel('tokens');
    positionFloatingPanels();
    syncPanelPickerActiveState();
    return true;
  }

  /**
   * 零闪烁直达上下文面板「当前会话」第一屏：先切换内部标签至 session 再置面板可见；
   * 仅当面板已打开且当前正处于「当前会话」时，再次点击同一入口才关闭面板。
   */
  function openContextSessionPanel(anchorId = 'badge', opts = {}) {
    if (enforceMarketplaceAvoidance()) {
      showPanel('none');
      return false;
    }
    const resolvedAnchor = anchorId || 'badge';
    const pContext = el('panel');
    const alreadyOnSession = Boolean(
      pContext && !pContext.hidden && activeContextTab === 'session' && !isContextSettingsView
    );
    if (opts.toggleWhenSameAnchor && alreadyOnSession && activeContextAnchorId === resolvedAnchor) {
      showPanel('none');
      return false;
    }
    activeContextAnchorId = resolvedAnchor;
    if (typeof opts.historyDrawerOpen === 'boolean') {
      state.historyDrawerOpen = opts.historyDrawerOpen;
    }
    if (typeof switchContextTab === 'function') {
      switchContextTab('session');
    }
    showPanel('context');
    positionFloatingPanels();
    syncPanelPickerActiveState();
    return true;
  }

  function toggle(open, tab = 'context') {
    if (!open) {
      showPanel('none');
    } else {
      showPanel(tab === 'tokens' ? 'tokens' : (tab === 'quota' ? 'quota' : 'context'));
    }
  }

  function toggleContext(anchorId = 'badge') {
    return openContextSessionPanel(anchorId, { toggleWhenSameAnchor: true });
  }

  function toggleTokens(anchorId = 'badge-tokens') {
    if (enforceMarketplaceAvoidance()) {
      showPanel('none');
      return;
    }
    if (!el('panel-tokens').hidden && activeTokensAnchorId === anchorId) {
      showPanel('none');
    } else {
      activeTokensAnchorId = anchorId || 'badge-tokens';
      showPanel('tokens');
    }
  }

  function toggleQuota(anchorId = 'badge-quota') {
    if (enforceMarketplaceAvoidance()) {
      showPanel('none');
      return;
    }
    if (el('panel-quota') && !el('panel-quota').hidden && activeQuotaAnchorId === anchorId) {
      showPanel('none');
    } else {
      activeQuotaAnchorId = anchorId || 'badge-quota';
      showPanel('quota');
    }
  }

  function toggleOverflowMenu() {
    if (enforceMarketplaceAvoidance()) return;
    const pOverflow = el('overflow-menu');
    if (!pOverflow) return;
    if (pOverflow.hidden) {
      openPanelPicker('badge-overflow');
      return;
    }
    // 鼠标移入触发 mouseenter 刚打开选择器后紧接着 click 时保持展开，避免同一次点击动作立刻反关
    if (lastPickerHoverOpen.anchorId === 'badge-overflow' && (Date.now() - lastPickerHoverOpen.ts) < 600) {
      lastPickerHoverOpen = { anchorId: '', ts: 0 };
      cancelClosePanelPicker();
      return;
    }
    closePanelPicker();
  }

  // =========================================================================
  // 模块 1B: 上下文圆环 · 外向内虚化汇聚径向菜单 (floating / topbar / bottombar / classic)
  // =========================================================================
  const RADIAL_TARGETS = ['context', 'quota', 'tokens', 'requests'];

  function getViewportSizeSafe() {
    const w = typeof window !== 'undefined' && Number.isFinite(Number(window.innerWidth)) && window.innerWidth > 0
      ? Number(window.innerWidth)
      : 1280;
    const h = typeof window !== 'undefined' && Number.isFinite(Number(window.innerHeight)) && window.innerHeight > 0
      ? Number(window.innerHeight)
      : 800;
    return { width: w, height: h };
  }

  function clampOrbPosition(pos, vw, vh) {
    const orbW = 46;
    const margin = 12;
    const minX = margin;
    const minY = margin;
    const maxX = Math.max(minX, vw - orbW - margin);
    const maxY = Math.max(minY, vh - orbW - margin);
    if (!pos || !Number.isFinite(Number(pos.x)) || !Number.isFinite(Number(pos.y))) {
      return {
        x: Math.round(Math.max(minX, Math.min(maxX, vw - 68))),
        y: Math.round(Math.max(minY, Math.min(maxY, vh * 0.62)))
      };
    }
    return {
      x: Math.round(Math.max(minX, Math.min(maxX, Number(pos.x)))),
      y: Math.round(Math.max(minY, Math.min(maxY, Number(pos.y))))
    };
  }

  function applyOrbPositionToDom() {
    const orb = el('ctx-radial-orb');
    if (!orb || !orb.style) return;
    const { width, height } = getViewportSizeSafe();
    const pos = clampOrbPosition(radialOrbPos, width, height);
    orb.style.left = `${pos.x}px`;
    orb.style.top = `${pos.y}px`;
  }

  function formatOrbWaitElapsed(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m${String(rem).padStart(2, '0')}s`;
  }

  function formatOrbCompactNumber(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return '--';
    if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '')}K`;
    return String(Math.round(n));
  }

  function resolveOrbToneFromWaitSec(sec) {
    const s = Number(sec) || 0;
    if (s < 5) return 'fast';
    if (s < 15) return 'mid';
    if (s < 45) return 'warn';
    return 'slow';
  }

  function resolveOrbToneFromSpeed(tps, evalRes) {
    const sev = evalRes?.badge?.severity;
    if (sev === 'danger' || sev === 'critical') return 'slow';
    if (sev === 'warn') return 'warn';
    const n = Number(tps);
    if (Number.isFinite(n) && n > 0) {
      if (n >= 80) return 'fast';
      if (n >= 35) return 'mid';
      if (n >= 15) return 'warn';
      return 'slow';
    }
    return 'fast';
  }

  function resolveOrbContextMetric() {
    const d = state.latest;
    const stale = state.requestError || (state.requestAt && Date.now() - state.requestAt > 20000);
    let pct = null;
    if (d?.exceeded) pct = 100;
    else if (d?.percent != null && !stale) pct = Math.min(100, Math.max(0, d.percent));
    else if (d?.actual != null && d?.budget && !stale) pct = Math.min(100, Math.max(0, (d.actual / d.budget) * 100));
    const text = d?.exceeded ? '100%' : (pct != null ? `${Math.round(pct)}%` : '--%');
    const occ = host.getAttribute?.('data-occupancy') || 'normal';
    const tone = occ === 'danger' ? 'danger' : (occ === 'warn' ? 'warn' : 'normal');
    return { text, pct: pct != null ? pct : 0, tone };
  }

  function resolveOrbPanelMetric(panelKey) {
    if (panelKey === 'quota') {
      const view = lastComputedQuotaView;
      const frac = view?.badge?.fraction;
      let text = '--%';
      let pct = 0;
      let tone = 'quota';
      if (view?.activeStatus === 'exhausted') {
        text = '0%';
        pct = 0;
        tone = 'danger';
      } else if (frac != null && Number.isFinite(Number(frac))) {
        const p = Math.max(0, Math.min(100, Math.round(Number(frac) * 100)));
        text = `${p}%`;
        pct = p;
        tone = p <= 15 ? 'danger' : (p <= 35 ? 'warn' : 'quota');
      } else {
        const qTxt = String(el('quota-badge-val')?.textContent || '').trim();
        const m = qTxt.match(/(\d+(?:\.\d+)?)%/);
        if (m) {
          const p = Math.max(0, Math.min(100, Math.round(Number(m[1]))));
          text = `${p}%`;
          pct = p;
          tone = p <= 15 ? 'danger' : (p <= 35 ? 'warn' : 'quota');
        }
      }
      return { text, pct, tone, subKind: 'quota' };
    }
    if (panelKey === 'tokens') {
      const sum = ANTIGRAVITY_TOKEN_DATA?.summary;
      const tot = sum?.grandTotalTokens ?? sum?.todayTokens;
      let text = '--';
      if (tot != null && Number.isFinite(Number(tot)) && Number(tot) >= 0) {
        text = formatOrbCompactNumber(Number(tot));
      } else {
        const bTxt = String(el('token-amount')?.textContent || '').trim();
        if (bTxt && bTxt !== '--') text = bTxt;
      }
      return { text, pct: text === '--' ? 0 : 72, tone: 'tokens', subKind: 'tokens' };
    }
    if (panelKey === 'speed') {
      const ev = state.lastSpeedEval;
      const avgSp = typeof getSessionAverageSpeed === 'function' ? getSessionAverageSpeed(ev) : null;
      const sp = avgSp?.avgTps ?? ev?.streamSpeed ?? ev?.overallTps ?? state.latest?.speed?.streamingTps ?? state.latest?.speed?.tps ?? null;
      let text = '--/s';
      let pct = 0;
      if (sp != null && Number.isFinite(Number(sp)) && Number(sp) > 0) {
        const rounded = Math.round(Number(sp));
        text = `${rounded}/s`;
        pct = Math.max(15, Math.min(100, (rounded / 150) * 100));
      }
      return { text, pct, tone: 'speed', subKind: 'speed' };
    }
    if (panelKey === 'requests') {
      const calls = typeof collectSessionCallsForSpeed === 'function' ? collectSessionCallsForSpeed() : [];
      const count = calls.length > 0 ? calls.length : (Array.isArray(state.sessionCalls) ? state.sessionCalls.length : 0);
      const hasLive = Boolean(calls.some(c => c?.status === 'streaming') || state.liveSpeed?.isActivelyStreaming);
      const text = count > 0 ? (count > 999 ? formatOrbCompactNumber(count) : String(count)) : (hasLive ? 'LIVE' : '0');
      return { text, pct: count > 0 || hasLive ? 78 : 0, tone: 'requests', subKind: 'requests' };
    }
    const ctx = resolveOrbContextMetric();
    return { text: ctx.text, pct: ctx.pct, tone: ctx.tone, subKind: 'context' };
  }

  /**
   * 同步悬浮圆球实时状态机：等待首字 TTFT > 流式输出速度 > 面板联动摘要 > 空闲上下文占比
   */
  function syncFloatingOrbState() {
    if (state.disposed || radialDisposed) return null;
    const orb = el('ctx-radial-orb');
    const orbRingFill = el('ctx-orb-ring-fill');
    const orbPctEl = el('ctx-orb-pct');
    const ov = (state.orbOverrideForTest && typeof state.orbOverrideForTest === 'object') ? state.orbOverrideForTest : null;
    const spEval = state.lastSpeedEval;

    let mode = 'idle';
    let subKind = 'context';
    let tone = 'normal';
    let text = '--%';
    let pct = 0;

    const isQueuedPending = Boolean(!ov && state.livePendingRequest && state.livePendingRequest.cascadeId === state.route && state.livePendingRequest.stage === 'queued');
    const isWaitOverride = ov?.phase === 'waiting';
    const isWaitLive = Boolean(!ov && !isQueuedPending && (spEval?.phase === 'waiting' || (state.livePendingRequest && state.livePendingRequest.cascadeId === state.route)));
    if (isQueuedPending && !isWaitOverride) {
      mode = 'idle';
      subKind = 'queued';
      tone = 'normal';
      text = '排队';
      pct = 0;
    } else if (isWaitOverride || isWaitLive) {
      mode = 'waiting';
      subKind = 'waiting';
      let elapsedSec = 0;
      if (isWaitOverride && ov.elapsedSec != null) elapsedSec = Number(ov.elapsedSec) || 0;
      else if (spEval?.phase === 'waiting' && spEval.elapsedSec != null) elapsedSec = Number(spEval.elapsedSec) || 0;
      else if (state.livePendingRequest?.dispatchedAtMs || state.livePendingRequest?.startedAtMs) {
        const refTs = Number(state.livePendingRequest.dispatchedAtMs || state.livePendingRequest.startedAtMs);
        elapsedSec = Math.max(0, (Date.now() - refTs) / 1000);
      }
      text = formatOrbWaitElapsed(elapsedSec);
      tone = resolveOrbToneFromWaitSec(elapsedSec);
      pct = 100;
    } else {
      const isStreamOverride = ov?.phase === 'streaming';
      const isStreamLive = Boolean(!ov && (spEval?.phase === 'streaming' || state.liveSpeed?.isActivelyStreaming));
      if (isStreamOverride || isStreamLive) {
        mode = 'streaming';
        subKind = 'streaming';
        const rawTps = isStreamOverride
          ? (ov.streamSpeed ?? ov.tps ?? 0)
          : (spEval?.streamSpeed ?? spEval?.overallTps ?? state.liveSpeed?.emaTps ?? state.latest?.speed?.streamingTps ?? state.latest?.speed?.tps ?? 0);
        const nTps = Number(rawTps);
        if (Number.isFinite(nTps) && nTps > 0) {
          const rounded = Math.round(nTps);
          text = `${rounded}/s`;
          pct = Math.max(18, Math.min(100, (rounded / 150) * 100));
        } else {
          text = '…';
          pct = 45;
        }
        tone = resolveOrbToneFromSpeed(nTps, spEval);
      } else {
        const activePanel = state.orbLinkedPanel ? getCurrentPickerTarget() : null;
        if (activePanel && state.orbLinkedPanel) {
          mode = 'panel';
          const pm = resolveOrbPanelMetric(activePanel);
          subKind = pm.subKind;
          tone = pm.tone;
          text = pm.text;
          pct = pm.pct;
        } else {
          if (!activePanel) state.orbLinkedPanel = null;
          mode = 'idle';
          subKind = 'context';
          const cm = resolveOrbContextMetric();
          tone = cm.tone;
          text = cm.text;
          pct = cm.pct;
        }
      }
    }

    const snapKey = `${mode}:${subKind}:${mode === 'waiting' ? 'tick' : text}`;
    const changedKind = Boolean(state.orbLastSnapshotKey && state.orbLastSnapshotKey !== snapKey);
    state.orbLastSnapshotKey = snapKey;

    if (orb) {
      orb.setAttribute?.('data-orb-mode', mode);
      orb.setAttribute?.('data-orb-tone', tone);
      orb.setAttribute?.('data-orb-panel', subKind);
    }
    if (orbRingFill) {
      const hasProgressArc = Number.isFinite(Number(pct)) && Number(pct) > 0 && text !== '--%';
      if (hasProgressArc) {
        const orbArc = pct >= 100
          ? ORB_RING_CIRCUMFERENCE
          : Math.max(4, (Math.min(100, pct) / 100) * ORB_RING_CIRCUMFERENCE);
        orbRingFill.removeAttribute?.('data-empty');
        orbRingFill.setAttribute('stroke-opacity', '1');
        if (orbRingFill.style) orbRingFill.style.opacity = '';
        orbRingFill.setAttribute('stroke-dasharray', `${orbArc.toFixed(2)} ${ORB_RING_CIRCUMFERENCE.toFixed(2)}`);
      } else {
        orbRingFill.setAttribute?.('data-empty', 'true');
        orbRingFill.setAttribute('stroke-opacity', '0');
        if (orbRingFill.style) orbRingFill.style.opacity = '0';
        orbRingFill.setAttribute('stroke-dasharray', `0 ${ORB_RING_CIRCUMFERENCE.toFixed(2)}`);
      }
    }
    if (orbPctEl) {
      orbPctEl.textContent = text;
      if (text.length >= 4 || text.includes('/')) orbPctEl.setAttribute?.('data-compact', 'true');
      else orbPctEl.removeAttribute?.('data-compact');
      if (changedKind && orbPctEl.classList) {
        orbPctEl.classList.remove('is-orb-swapping');
        void orbPctEl.offsetWidth;
        orbPctEl.classList.add('is-orb-swapping');
        if (state.orbSwapAnimTimer) clearTimeout(state.orbSwapAnimTimer);
        state.orbSwapAnimTimer = setTimeout(() => {
          state.orbSwapAnimTimer = null;
          orbPctEl.classList?.remove?.('is-orb-swapping');
        }, 180);
      }
    }
    return { mode, subKind, tone, text, pct };
  }

  function syncRadialOrbHiddenUi() {
    const chk = el('chk-hide-radial-orb');
    if (chk) {
      chk.checked = Boolean(radialOrbHidden);
      chk.disabled = false;
    }
    const orbSwitch = el('chk-radial-orb');
    if (orbSwitch) orbSwitch.checked = Boolean(radialOrbEnabled);
    const topSwitch = el('chk-radial-topbar');
    if (topSwitch) topSwitch.checked = Boolean(radialTopbarEnabled);
    const bottomSwitch = el('chk-radial-bottombar');
    if (bottomSwitch) bottomSwitch.checked = Boolean(radialBottombarEnabled);
    const showOrbMenuBtn = el('overflow-show-orb-btn');
    if (showOrbMenuBtn) {
      showOrbMenuBtn.hidden = !radialOrbHidden;
    }
    host.setAttribute?.('data-radial-orb-hidden', radialOrbHidden ? 'true' : 'false');
    host.setAttribute?.('data-radial-orb-enabled', radialOrbEnabled ? 'true' : 'false');
    host.setAttribute?.('data-radial-topbar-enabled', radialTopbarEnabled ? 'true' : 'false');
    host.setAttribute?.('data-radial-bottombar-enabled', radialBottombarEnabled ? 'true' : 'false');
  }

  function showRadialOrbHiddenToast() {
    // 悬浮球隐藏状态已同步至溢出菜单「显示悬浮球」入口
  }

  function setRadialOrbEnabled(enabled, opts = {}) {
    return !setRadialOrbHidden(!enabled, opts);
  }

  function setRadialOrbHidden(hidden, opts = {}) {
    const next = Boolean(hidden);
    radialOrbHidden = next;
    radialOrbEnabled = !next;
    if (opts.persist !== false) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('ag_radial_orb_hidden', next ? 'true' : 'false');
          localStorage.setItem('ag_radial_orb_enabled', next ? 'false' : 'true');
        }
      } catch { }
    }
    if (next && state.radialMenuOpen) {
      closeRadialMenu(true);
    }
    syncQuickMenuStyleUi({ skipVisibility: true });
    syncRadialOrbVisibility();
    if (next && opts.notify) {
      showRadialOrbHiddenToast();
    }
    persistRadialSwitches(opts);
    return radialOrbHidden;
  }

  function persistRadialSwitches(opts = {}) {
    if (opts.persist === false) return;
    if (!(typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) return;
    void saveSettingsPayloadBridge({
      radialOrbEnabled,
      radialTopbarEnabled,
      radialBottombarEnabled,
      quickMenuStyle,
      floatingOrbHidden: radialOrbHidden
    });
  }

  function setRadialTopbarEnabled(enabled, opts = {}) {
    const next = Boolean(enabled);
    const changed = next !== radialTopbarEnabled;
    radialTopbarEnabled = next;
    if (opts.persist !== false) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem('ag_radial_topbar_enabled', next ? 'true' : 'false');
      } catch { }
    }
    if (changed && state.radialMenuOpen && state.radialAnchorMode === 'topbar') closeRadialMenu(false);
    syncQuickMenuStyleUi();
    persistRadialSwitches(opts);
    return radialTopbarEnabled;
  }

  function setRadialBottombarEnabled(enabled, opts = {}) {
    const next = Boolean(enabled);
    const changed = next !== radialBottombarEnabled;
    radialBottombarEnabled = next;
    if (opts.persist !== false) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem('ag_radial_bottombar_enabled', next ? 'true' : 'false');
      } catch { }
    }
    if (changed && state.radialMenuOpen && state.radialAnchorMode === 'bottombar') closeRadialMenu(false);
    syncQuickMenuStyleUi();
    if (changed) ensureComposerStatusBarMounted();
    persistRadialSwitches(opts);
    return radialBottombarEnabled;
  }

  function syncRadialOrbVisibility() {
    if (state.disposed || radialDisposed) return;
    const orb = el('ctx-radial-orb');
    if (!orb) return;
    const marketplaceBlocked = host.getAttribute?.('data-marketplace-active') === 'true';
    const shouldShow = radialOrbEnabled && !marketplaceBlocked;
    orb.hidden = !shouldShow;
    if (orb.style) {
      orb.style.display = shouldShow ? '' : 'none';
      orb.style.pointerEvents = shouldShow ? 'auto' : 'none';
    }
    if (shouldShow) {
      ensureRadialHostAtBodyEnd();
      applyOrbPositionToDom();
      orb.setAttribute?.('aria-expanded', state.radialMenuOpen ? 'true' : 'false');
      syncFloatingOrbState();
    } else if (state.radialMenuOpen && state.radialAnchorMode === 'floating') {
      closeRadialMenu(true);
    }
    syncRadialOrbHiddenUi();
  }

  function syncQuickMenuStyleUi(opts = {}) {
    quickMenuStyle = deriveLegacyQuickMenuStyle();
    host.setAttribute?.('data-quick-menu-style', quickMenuStyle);
    // 三开关与顶栏/底栏入口的运行时互斥由 data-radial-modes 汇总，供样式与实机断言共用
    const combos = [
      radialOrbEnabled ? 'orb' : '',
      radialTopbarEnabled ? 'topbar' : '',
      radialBottombarEnabled ? 'bottombar' : ''
    ].filter(Boolean);
    host.setAttribute?.('data-radial-modes', combos.length ? combos.join(' ') : 'none');
    if (!opts.skipVisibility) syncRadialOrbVisibility();
    else syncRadialOrbHiddenUi();
  }

  /**
   * 旧 4 选 1 API 兼容桥：写入即等价于单独点亮对应开关，classic 关闭全部三个开关
   */
  function setQuickMenuStyle(mode, opts = {}) {
    const next = VALID_QUICK_MENU_STYLES.includes(mode) ? mode : 'floating';
    legacyQuickMenuStyle = next;
    radialTopbarEnabled = next === 'topbar';
    radialBottombarEnabled = next === 'bottombar';
    radialOrbHidden = next !== 'floating';
    radialOrbEnabled = next === 'floating';
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('ag_quick_menu_style', next);
        localStorage.setItem('ag_radial_topbar_enabled', radialTopbarEnabled ? 'true' : 'false');
        localStorage.setItem('ag_radial_bottombar_enabled', radialBottombarEnabled ? 'true' : 'false');
        localStorage.setItem('ag_radial_orb_enabled', radialOrbEnabled ? 'true' : 'false');
        localStorage.setItem('ag_radial_orb_hidden', radialOrbHidden ? 'true' : 'false');
      }
    } catch { }
    if (state.radialMenuOpen) closeRadialMenu(true);
    syncQuickMenuStyleUi();
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({
        quickMenuStyle: next,
        radialOrbEnabled,
        radialTopbarEnabled,
        radialBottombarEnabled,
        floatingOrbHidden: radialOrbHidden
      });
    }
    return quickMenuStyle;
  }

  /**
   * 等距生成扇区顺时针角度数组（12 点钟方向为 0deg，顺时针增大）
   */
  function distributeRadialAngles(startDeg, endDeg, count) {
    const res = [];
    const step = count > 1 ? (endDeg - startDeg) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      res.push(startDeg + step * i);
    }
    return res;
  }

  /**
   * 计算径向菜单几何位置；四周留白 >= 76px 时展开 360° 六瓣花环，贴边/靠角收束为原型极坐标安全扇区并保证 100% 不越界裁切。
   */
  function computeRadialGeometry(mode, anchorRect, viewportW = 1280, viewportH = 800) {
    const vw = Number.isFinite(Number(viewportW)) && viewportW > 0 ? Number(viewportW) : 1280;
    const vh = Number.isFinite(Number(viewportH)) && viewportH > 0 ? Number(viewportH) : 800;
    const rect = anchorRect || { left: vw - 64, top: vh * 0.62, width: 40, height: 40 };
    const cx = Number(rect.left || 0) + Number(rect.width || 40) / 2;
    const cy = Number(rect.top || 0) + Number(rect.height || 40) / 2;
    const count = RADIAL_TARGETS.length;

    let baseRestRadius = mode === 'floating' ? RADIAL_R_REST_360 : RADIAL_R_REST_180;
    let isFull360 = false;
    let angles = [];
    let defaultTipPos = 'top';

    const leftSpace = cx;
    const rightSpace = vw - cx;
    const topSpace = cy;
    const bottomSpace = vh - cy;

    if (mode === 'topbar') {
      baseRestRadius = RADIAL_R_REST_180;
      const edgePad = baseRestRadius + 22;
      let startDeg = 118;
      let endDeg = 242;
      if (rightSpace < edgePad) {
        baseRestRadius = 96;
        startDeg = 146;
        endDeg = 246;
      } else if (leftSpace < edgePad) {
        baseRestRadius = 96;
        startDeg = 114;
        endDeg = 214;
      }
      angles = distributeRadialAngles(startDeg, endDeg, count);
      defaultTipPos = 'bottom';
    } else if (mode === 'bottombar') {
      baseRestRadius = RADIAL_R_REST_180;
      const edgePad = baseRestRadius + 22;
      let startDeg = -62;
      let endDeg = 62;
      if (rightSpace < edgePad) {
        baseRestRadius = 96;
        startDeg = -66;
        endDeg = 34;
      } else if (leftSpace < edgePad) {
        baseRestRadius = 96;
        startDeg = -34;
        endDeg = 66;
      }
      angles = distributeRadialAngles(startDeg, endDeg, count);
      defaultTipPos = 'top';
    } else {
      const nearTop = topSpace < RADIAL_EDGE_MARGIN_PX;
      const nearBottom = bottomSpace < RADIAL_EDGE_MARGIN_PX;
      const nearLeft = leftSpace < RADIAL_EDGE_MARGIN_PX;
      const nearRight = rightSpace < RADIAL_EDGE_MARGIN_PX;

      if (!nearTop && !nearBottom && !nearLeft && !nearRight) {
        isFull360 = true;
        baseRestRadius = RADIAL_R_REST_360;
        angles = distributeRadialAngles(0, count > 1 ? 360 * (count - 1) / count : 0, count);
        defaultTipPos = 'top';
      } else if (nearTop && nearLeft) {
        baseRestRadius = 74;
        angles = distributeRadialAngles(86, 184, count);
        defaultTipPos = 'bottom';
      } else if (nearTop && nearRight) {
        baseRestRadius = 74;
        angles = distributeRadialAngles(176, 274, count);
        defaultTipPos = 'bottom';
      } else if (nearBottom && nearLeft) {
        baseRestRadius = 74;
        angles = distributeRadialAngles(-4, 94, count);
        defaultTipPos = 'top';
      } else if (nearBottom && nearRight) {
        baseRestRadius = 74;
        angles = distributeRadialAngles(266, 364, count);
        defaultTipPos = 'top';
      } else if (nearTop) {
        baseRestRadius = 68;
        angles = distributeRadialAngles(100, 260, count);
        defaultTipPos = 'bottom';
      } else if (nearBottom) {
        baseRestRadius = 68;
        angles = distributeRadialAngles(-80, 80, count);
        defaultTipPos = 'top';
      } else if (nearLeft) {
        baseRestRadius = 68;
        angles = distributeRadialAngles(10, 170, count);
        defaultTipPos = 'top';
      } else {
        baseRestRadius = 68;
        angles = distributeRadialAngles(190, 350, count);
        defaultTipPos = 'top';
      }
    }

    const farRadius = Number((baseRestRadius * RADIAL_R_FAR_MULTIPLIER).toFixed(2));
    const closeRadius = Number((baseRestRadius * RADIAL_R_CLOSE_MULTIPLIER).toFixed(2));
    const itemHalf = (mode === 'topbar' || mode === 'bottombar') ? 18 : 19;
    const safeMinX = itemHalf + 4;
    const safeMaxX = Math.max(safeMinX, vw - itemHalf - 4);
    let safeMinY = itemHalf + 4;
    let safeMaxY = Math.max(safeMinY, vh - itemHalf - 4);
    if (mode === 'topbar') {
      const anchorBottom = Number.isFinite(Number(rect.top)) ? Number(rect.top) + Number(rect.height || 28) : (cy + 14);
      safeMinY = Math.min(safeMaxY, Math.max(itemHalf + 4, anchorBottom + itemHalf + RADIAL_BAR_CLEARANCE_PX));
    } else if (mode === 'bottombar') {
      const anchorTop = Number.isFinite(Number(rect.top)) ? Number(rect.top) : (cy - 11);
      safeMaxY = Math.max(safeMinY, Math.min(vh - itemHalf - 4, anchorTop - itemHalf - RADIAL_BAR_CLEARANCE_PX));
    }

    const LABEL_SAFE_X = 112;
    const LABEL_SAFE_Y = 58;
    const items = RADIAL_TARGETS.map((target, idx) => {
      const deg = angles[idx] ?? 0;
      const rad = (deg * Math.PI) / 180;
      const rawDx = Math.sin(rad) * baseRestRadius;
      const rawDy = -Math.cos(rad) * baseRestRadius;
      const clampedAbsX = Math.max(safeMinX, Math.min(safeMaxX, cx + rawDx));
      const clampedAbsY = Math.max(safeMinY, Math.min(safeMaxY, cy + rawDy));
      const restX = Number((clampedAbsX - cx).toFixed(2));
      const restY = Number((clampedAbsY - cy).toFixed(2));
      // 从最终安全坐标反算极坐标角度与停靠半径，确保任何边缘夹紧后 CSS 极坐标依然 100% 对准安全坐标且不越界
      const itemRestRadius = Number(Math.hypot(restX, restY).toFixed(2));
      const effectiveDeg = itemRestRadius > 0.5
        ? Number(((Math.atan2(restX, -restY) * 180) / Math.PI).toFixed(1))
        : Number(deg.toFixed(1));
      const itemFarRadius = Number((baseRestRadius * RADIAL_R_FAR_MULTIPLIER).toFixed(2));
      const itemCloseRadius = Number((baseRestRadius * RADIAL_R_CLOSE_MULTIPLIER).toFixed(2));
      const farX = Number((Math.sin(rad) * itemFarRadius).toFixed(2));
      const farY = Number((-Math.cos(rad) * itemFarRadius).toFixed(2));
      const closeX = Number((Math.sin(rad) * itemCloseRadius).toFixed(2));
      const closeY = Number((-Math.cos(rad) * itemCloseRadius).toFixed(2));

      // 沿卫星相对圆心的最终向量朝径向外侧弹出 Tooltip（-180°~180°：-90° 为正上、0° 为正右、+90° 为正下）
      const vecLen = Math.hypot(restX, restY);
      const mathDeg = vecLen > 0.5
        ? (Math.atan2(restY, restX) * 180) / Math.PI
        : ((((deg - 90) % 360) + 540) % 360) - 180;
      let autoTipPos = defaultTipPos;
      if (mathDeg >= -120 && mathDeg <= -60) {
        autoTipPos = 'top';
      } else if (mathDeg >= 60 && mathDeg <= 120) {
        autoTipPos = 'bottom';
      } else if (mathDeg > -60 && mathDeg < 60) {
        autoTipPos = 'right';
      } else {
        autoTipPos = 'left';
      }

      // 贴近视口边缘时自动向安全方向翻转（优先正交外侧，避免向内盖住中心圆球）
      if (autoTipPos === 'top' && clampedAbsY < LABEL_SAFE_Y) {
        if (vh - clampedAbsY >= LABEL_SAFE_Y) autoTipPos = 'bottom';
        else autoTipPos = restX >= 0 ? 'right' : 'left';
      } else if (autoTipPos === 'bottom' && (vh - clampedAbsY) < LABEL_SAFE_Y) {
        if (clampedAbsY >= LABEL_SAFE_Y) autoTipPos = 'top';
        else autoTipPos = restX >= 0 ? 'right' : 'left';
      } else if (autoTipPos === 'right' && (vw - clampedAbsX) < LABEL_SAFE_X) {
        if (restY <= 0 && clampedAbsY >= LABEL_SAFE_Y) autoTipPos = 'top';
        else if (restY > 0 && (vh - clampedAbsY) >= LABEL_SAFE_Y) autoTipPos = 'bottom';
        else if (clampedAbsX >= LABEL_SAFE_X) autoTipPos = 'left';
        else autoTipPos = (vh - clampedAbsY) >= clampedAbsY ? 'bottom' : 'top';
      } else if (autoTipPos === 'left' && clampedAbsX < LABEL_SAFE_X) {
        if (restY <= 0 && clampedAbsY >= LABEL_SAFE_Y) autoTipPos = 'top';
        else if (restY > 0 && (vh - clampedAbsY) >= LABEL_SAFE_Y) autoTipPos = 'bottom';
        else if ((vw - clampedAbsX) >= LABEL_SAFE_X) autoTipPos = 'right';
        else autoTipPos = (vh - clampedAbsY) >= clampedAbsY ? 'bottom' : 'top';
      }
      return {
        target,
        index: idx,
        angleDeg: isFull360 ? Number(deg.toFixed(1)) : effectiveDeg,
        rawAngleDeg: Number(deg.toFixed(1)),
        rRest: itemRestRadius,
        rFar: itemFarRadius,
        rClose: itemCloseRadius,
        restX,
        restY,
        farX,
        farY,
        closeX,
        closeY,
        absX: Number(clampedAbsX.toFixed(2)),
        absY: Number(clampedAbsY.toFixed(2)),
        labelPos: autoTipPos
      };
    });

    return {
      mode,
      centerX: Number(cx.toFixed(2)),
      centerY: Number(cy.toFixed(2)),
      restRadius: baseRestRadius,
      farRadius,
      closeRadius,
      isFull360,
      items
    };
  }

  function applyRadialLayoutToDom(mode = quickMenuStyle, anchorNode = null) {
    if (state.disposed || radialDisposed) return null;
    const layer = el('ctx-radial-layer');
    if (!layer) return null;
    const effectiveMode = mode === 'classic' ? 'floating' : mode;
    let anchorEl = anchorNode;
    if (!anchorEl) {
      anchorEl = effectiveMode === 'topbar'
        ? el('badge')
        : (effectiveMode === 'bottombar' ? el('csb-group-context') : el('ctx-radial-orb'));
    }
    const { width: vw, height: vh } = getViewportSizeSafe();
    let rect = null;
    if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
      const r = anchorEl.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0 || r.left > 0 || r.top > 0)) {
        rect = r;
      }
    }
    if (!rect) {
      const orbPos = clampOrbPosition(radialOrbPos, vw, vh);
      rect = { left: orbPos.x, top: orbPos.y, width: 40, height: 40 };
    }

    const geom = computeRadialGeometry(effectiveMode, rect, vw, vh);
    layer.setAttribute?.('data-mode', effectiveMode);
    if (layer.style) {
      layer.style.left = `${geom.centerX}px`;
      layer.style.top = `${geom.centerY}px`;
    }
    const closeBtn = el('ctx-radial-center-close');
    const orbEl = el('ctx-radial-orb');
    if (closeBtn) {
      // 顶栏与底栏彻底移除假大圆盖子；悬浮球可见时也直接使用悬浮球自身
      closeBtn.hidden = effectiveMode !== 'floating' || Boolean(orbEl && !orbEl.hidden);
      if (closeBtn.style) {
        closeBtn.style.left = `${geom.centerX}px`;
        closeBtn.style.top = `${geom.centerY}px`;
      }
    }

    for (const itemGeom of geom.items) {
      const slotEl = el(`radial-slot-${itemGeom.target}`);
      const itemEl = el(`radial-item-${itemGeom.target}`);
      if (slotEl?.style) {
        slotEl.style.left = `${geom.centerX}px`;
        slotEl.style.top = `${geom.centerY}px`;
        slotEl.style.setProperty('--i', String(itemGeom.index));
        slotEl.style.setProperty('--angle', `${itemGeom.angleDeg}deg`);
        slotEl.style.setProperty('--r-rest', `${itemGeom.rRest}px`);
        slotEl.style.setProperty('--r-far', `${itemGeom.rFar}px`);
        slotEl.style.setProperty('--r-close', `${itemGeom.rClose}px`);
      }
      if (itemEl) {
        itemEl.setAttribute?.('data-label-pos', itemGeom.labelPos);
        if (itemEl.style) {
          itemEl.style.setProperty('--far-x', `${itemGeom.farX}px`);
          itemEl.style.setProperty('--far-y', `${itemGeom.farY}px`);
          itemEl.style.setProperty('--rest-x', `${itemGeom.restX}px`);
          itemEl.style.setProperty('--rest-y', `${itemGeom.restY}px`);
          itemEl.style.setProperty('--close-x', `${itemGeom.closeX}px`);
          itemEl.style.setProperty('--close-y', `${itemGeom.closeY}px`);
        }
      }
    }
    return geom;
  }

  function closeRadialMenu(immediate = false) {
    const layer = el('ctx-radial-layer');
    const orb = el('ctx-radial-orb');
    const bCtx = el('badge');
    const cCtx = el('csb-group-context');
    if (state.radialCloseTimer) {
      clearTimeout(state.radialCloseTimer);
      state.radialCloseTimer = null;
    }
    if (state.radialAlignTimer) {
      clearTimeout(state.radialAlignTimer);
      state.radialAlignTimer = null;
    }
    state.radialMenuOpen = false;
    if (orb) orb.setAttribute?.('aria-expanded', 'false');
    bCtx?.removeAttribute?.('data-radial-open');
    cCtx?.removeAttribute?.('data-radial-open');
    const panelEl = el('panel');
    const ctxPanelOpen = Boolean(panelEl && !panelEl.hidden);
    if (bCtx) bCtx.setAttribute?.('aria-expanded', String(ctxPanelOpen && activeContextAnchorId === 'badge'));
    if (cCtx) cCtx.setAttribute?.('aria-expanded', String(ctxPanelOpen && activeContextAnchorId === 'csb-group-context'));
    const syncRadialElevationOnClose = () => {
      syncHostStackingElevation(Boolean(isAnyPanelOpen() || (el('overflow-menu') && !el('overflow-menu').hidden) || state.radialMenuOpen));
    };
    if (!layer) {
      state.radialClosing = false;
      syncRadialElevationOnClose();
      return;
    }
    if (immediate) {
      state.radialClosing = false;
      layer.setAttribute?.('data-state', 'closed');
      layer.hidden = true;
      syncRadialElevationOnClose();
      return;
    }
    if (layer.hidden) {
      state.radialClosing = false;
      layer.setAttribute?.('data-state', 'closed');
      syncRadialElevationOnClose();
      return;
    }
    state.radialClosing = true;
    layer.setAttribute?.('data-state', 'closing');
    state.radialCloseTimer = setTimeout(() => {
      state.radialCloseTimer = null;
      state.radialClosing = false;
      layer.hidden = true;
      layer.setAttribute?.('data-state', 'closed');
      syncRadialElevationOnClose();
    }, 190);
  }

  function openRadialMenu(mode = quickMenuStyle, anchorNode = null) {
    if (state.disposed || radialDisposed) return false;
    if (enforceMarketplaceAvoidance()) return false;
    const layer = el('ctx-radial-layer');
    if (!layer) return false;
    if (state.radialCloseTimer) {
      clearTimeout(state.radialCloseTimer);
      state.radialCloseTimer = null;
    }
    if (state.radialAlignTimer) {
      clearTimeout(state.radialAlignTimer);
      state.radialAlignTimer = null;
    }
    state.radialClosing = false;
    suppressFocusPickerUntil = Date.now() + 450;
    hideContextTooltip();
    closePanelPicker();
    syncHostStackingElevation(true);
    hideUpdatePopover();
    hidePopover();
    const tfl = el('token-five-line-card');
    if (tfl && !tfl.hidden) {
      tfl.hidden = true;
      if (tfl.style) { tfl.style.display = 'none'; tfl.style.pointerEvents = 'none'; }
      tflCardPinned = false;
      el('csb-group-tokens')?.setAttribute?.('aria-expanded', 'false');
      el('csb-status-btn')?.setAttribute?.('aria-expanded', 'false');
      el('tfl-pin-badge')?.setAttribute?.('data-pinned', 'false');
    }

    ensureRadialHostAtBodyEnd();

    const effectiveMode = mode === 'classic' ? 'floating' : mode;
    state.radialAnchorMode = effectiveMode;
    const orb = el('ctx-radial-orb');
    const bCtx = el('badge');
    const cCtx = el('csb-group-context');
    if (orb) {
      orb.classList?.add?.('has-interacted');
      orb.setAttribute?.('aria-expanded', effectiveMode === 'floating' ? 'true' : 'false');
    }
    if (effectiveMode === 'topbar') {
      bCtx?.setAttribute?.('data-radial-open', 'true');
      bCtx?.setAttribute?.('aria-expanded', 'true');
      cCtx?.removeAttribute?.('data-radial-open');
    } else if (effectiveMode === 'bottombar') {
      cCtx?.setAttribute?.('data-radial-open', 'true');
      cCtx?.setAttribute?.('aria-expanded', 'true');
      bCtx?.removeAttribute?.('data-radial-open');
    } else {
      bCtx?.removeAttribute?.('data-radial-open');
      cCtx?.removeAttribute?.('data-radial-open');
    }

    applyRadialLayoutToDom(effectiveMode, anchorNode);

    layer.hidden = false;
    layer.setAttribute?.('data-state', 'entering');
    state.radialMenuOpen = true;

    const realignAnchor = () => {
      if (!state.disposed && state.radialMenuOpen && (effectiveMode === 'topbar' || effectiveMode === 'bottombar')) {
        applyRadialLayoutToDom(effectiveMode, anchorNode);
      }
    };

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (!state.disposed && state.radialMenuOpen) {
          realignAnchor();
          layer.setAttribute?.('data-state', 'open');
        }
      });
    } else {
      layer.setAttribute?.('data-state', 'open');
    }
    if (effectiveMode === 'topbar' || effectiveMode === 'bottombar') {
      state.radialAlignTimer = setTimeout(() => {
        state.radialAlignTimer = null;
        realignAnchor();
      }, 195);
    }
    return true;
  }

  function toggleRadialMenu(mode = quickMenuStyle, anchorNode = null) {
    const effective = mode === 'classic' ? 'floating' : mode;
    if (state.radialMenuOpen && state.radialAnchorMode === effective) {
      closeRadialMenu(false);
      return false;
    }
    // 三处入口共存，但屏幕任意时刻最多只展开一处：点新入口时先收起已展开的那一处
    if (state.radialMenuOpen || state.radialClosing) closeRadialMenu(true);
    return openRadialMenu(effective, anchorNode);
  }

  // 配置页快捷菜单样式切换、快捷隐藏开关与悬浮球拖拽绑定
  // 3 个独立径向开关：任意组合多选共存，全部关闭即退回经典列表与原位直开
  const radialSwitchHandlers = {
    orb: (next) => setRadialOrbEnabled(next, { persist: true }),
    topbar: (next) => setRadialTopbarEnabled(next, { persist: true }),
    bottombar: (next) => setRadialBottombarEnabled(next, { persist: true })
  };
  for (const switchId of ['chk-radial-orb', 'chk-radial-topbar', 'chk-radial-bottombar']) {
    const input = el(switchId);
    if (!input) continue;
    input.addEventListener('change', (e) => {
      const switchKey = input.getAttribute?.('data-radial-switch') || '';
      const handler = radialSwitchHandlers[switchKey];
      if (!handler) return;
      const next = e?.target ? Boolean(e.target.checked) : Boolean(input.checked);
      handler(next);
    });
  }

  el('chk-hide-radial-orb')?.addEventListener('change', (e) => {
    const chk = el('chk-hide-radial-orb');
    const next = e?.target ? Boolean(e.target.checked) : Boolean(chk?.checked);
    setRadialOrbHidden(next, { persist: true });
  });

  el('ctx-radial-center-close')?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    closeRadialMenu(false);
  });

  for (const rTarget of RADIAL_TARGETS) {
    const rBtn = el(`radial-item-${rTarget}`);
    if (!rBtn) continue;
    rBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      closeRadialMenu(false);
      state.orbLinkedPanel = rTarget;
      switchPanelFromPicker(rTarget);
      syncFloatingOrbState();
    });
  }

  (() => {
    const orb = el('ctx-radial-orb');
    if (!orb) return;
    let dragActive = false;
    let didMoveBeyondThreshold = false;
    let dragStartClientX = 0;
    let dragStartClientY = 0;
    let dragOrigX = 0;
    let dragOrigY = 0;

    const onOrbDragMove = (ev) => {
      if (!dragActive) return;
      const cx = Number(ev?.clientX ?? 0);
      const cy = Number(ev?.clientY ?? 0);
      const dx = cx - dragStartClientX;
      const dy = cy - dragStartClientY;
      if (!didMoveBeyondThreshold && Math.hypot(dx, dy) > RADIAL_DRAG_THRESHOLD_PX) {
        didMoveBeyondThreshold = true;
        orb.classList?.add?.('is-dragging');
        if (state.radialMenuOpen) closeRadialMenu(true);
      }
      if (didMoveBeyondThreshold) {
        const { width: vw, height: vh } = getViewportSizeSafe();
        radialOrbPos = clampOrbPosition({ x: dragOrigX + dx, y: dragOrigY + dy }, vw, vh);
        applyOrbPositionToDom();
      }
    };

    const onOrbDragEnd = () => {
      if (!dragActive) return;
      dragActive = false;
      orb.classList?.remove?.('is-pressing');
      orb.classList?.remove?.('is-dragging');
      if (didMoveBeyondThreshold && radialOrbPos) {
        try {
          if (typeof localStorage !== 'undefined') localStorage.setItem('ag_radial_orb_pos', JSON.stringify(radialOrbPos));
        } catch { }
        if (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge()) {
          void saveSettingsPayloadBridge({ radialOrbPos });
        }
      }
    };

    const onOrbDown = (ev) => {
      if (ev?.button && ev.button !== 0) return;
      if (enforceMarketplaceAvoidance()) return;
      dragActive = true;
      didMoveBeyondThreshold = false;
      dragStartClientX = Number(ev?.clientX ?? 0);
      dragStartClientY = Number(ev?.clientY ?? 0);
      const { width: vw, height: vh } = getViewportSizeSafe();
      const basePos = clampOrbPosition(radialOrbPos, vw, vh);
      dragOrigX = basePos.x;
      dragOrigY = basePos.y;
      orb.classList?.add?.('is-pressing');
    };

    orb.addEventListener('pointerdown', onOrbDown);
    orb.addEventListener('mousedown', (ev) => {
      if (!dragActive) onOrbDown(ev);
    });
    orb.addEventListener('click', (ev) => {
      ev?.stopPropagation?.();
      if (didMoveBeyondThreshold) {
        didMoveBeyondThreshold = false;
        return;
      }
      toggleRadialMenu('floating', orb);
    });
    orb.addEventListener('contextmenu', (ev) => {
      ev?.preventDefault?.();
      ev?.stopPropagation?.();
      setRadialOrbHidden(true, { persist: true, notify: true });
    });

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onRadialResize = () => {
        if (state.disposed) return;
        syncRadialOrbVisibility();
        if (state.radialMenuOpen) {
          applyRadialLayoutToDom(state.radialAnchorMode || quickMenuStyle);
        }
      };
      window.addEventListener('pointermove', onOrbDragMove);
      window.addEventListener('mousemove', onOrbDragMove);
      window.addEventListener('pointerup', onOrbDragEnd);
      window.addEventListener('mouseup', onOrbDragEnd);
      window.addEventListener('resize', onRadialResize);
      activeDisposers.add(() => {
        window?.removeEventListener?.('pointermove', onOrbDragMove);
        window?.removeEventListener?.('mousemove', onOrbDragMove);
        window?.removeEventListener?.('pointerup', onOrbDragEnd);
        window?.removeEventListener?.('mouseup', onOrbDragEnd);
        window?.removeEventListener?.('resize', onRadialResize);
      });
    }
  })();

  // 顶栏入口形态与面板显示位置正交设置监听
  el('topbar-mode-segmented')?.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-topbar-mode]');
    const mode = btn?.getAttribute?.('data-topbar-mode');
    if (mode) {
      setTopbarMode(mode, { persist: true });
    }
  });

  el('panel-dock-mode-segmented')?.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-panel-dock-mode]');
    const mode = btn?.getAttribute?.('data-panel-dock-mode');
    if (mode) {
      if (mode === 'aux') {
        void (async () => {
          await ensureAuxSidebarExpanded({ timeoutMs: 1000 });
          setPanelDockMode('aux', { persist: true });
        })();
        return;
      }
      setPanelDockMode(mode, { persist: true });
      if (mode === 'page') {
        showPanel('context');
      }
    }
  });

  el('chk-autohide-topbar-docked')?.addEventListener('change', e => {
    setAutoHideTopbarOnDockedPanel(Boolean(e.target?.checked), { persist: true });
  });

  el('dock-pos-segmented')?.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-dock-mode]');
    const mode = btn?.getAttribute?.('data-dock-mode');
    if (mode) {
      if (mode === 'aux') {
        void (async () => {
          await ensureAuxSidebarExpanded({ timeoutMs: 1000 });
          setDockPosition('aux', { persist: true });
        })();
        return;
      }
      setDockPosition(mode, { persist: true });
      if (mode === 'page') {
        showPanel('context');
      }
    }
  });
  el('btn-dock-page-back')?.addEventListener('click', () => {
    setPanelDockMode('popover', { persist: true });
    setDockPosition('flow', { persist: true });
  });
  el('btn-dock-aux-back')?.addEventListener('click', () => {
    restoreAuxHostSiblings();
    setPanelDockMode('popover', { persist: true });
    setDockPosition('flow', { persist: true });
    showPanel('none');
  });
  el('btn-dock-aux-view-plugin')?.addEventListener('click', () => {
    setAuxViewTab('plugin', { persist: true });
    syncAuxContextBar();
  });
  el('btn-dock-aux-view-browser')?.addEventListener('click', () => {
    setAuxViewTab('browser', { persist: true });
    syncAuxContextBar();
  });
  el('btn-dock-aux-collapse')?.addEventListener('click', () => {
    setAuxCollapsed(!auxCollapsed, { persist: true });
    syncAuxContextBar();
  });

  // 右侧辅助分栏宽度拖拽手柄（拖拽期间禁用 webview/iframe 指针拦截并保证结束/异常/销毁必还原）
  {
    const resizer = el('dock-aux-resizer');
    if (resizer) {
      let auxResizeDrag = null;
      const savedFramePe = new Map();
      const disableFramesPointerEvents = () => {
        try {
          const frames = Array.from(document?.querySelectorAll?.('webview, iframe') || []);
          for (const f of frames) {
            if (!f || !f.style) continue;
            if (!savedFramePe.has(f)) savedFramePe.set(f, f.style.pointerEvents || '');
            f.style.pointerEvents = 'none';
          }
        } catch { }
      };
      const restoreFramesPointerEvents = () => {
        for (const [f, prev] of savedFramePe.entries()) {
          try { if (f?.style) f.style.pointerEvents = prev; } catch { }
        }
        savedFramePe.clear();
      };
      const stopAuxResize = (commit = true) => {
        if (!auxResizeDrag) {
          restoreFramesPointerEvents();
          return;
        }
        resizer.classList?.remove?.('is-resizing');
        try { resizer.releasePointerCapture?.(auxResizeDrag.pointerId); } catch { }
        restoreFramesPointerEvents();
        const finalW = auxResizeDrag.lastWidth;
        auxResizeDrag = null;
        window.removeEventListener?.('pointermove', onAuxResizeMove);
        window.removeEventListener?.('pointerup', onAuxResizeEnd);
        window.removeEventListener?.('pointercancel', onAuxResizeCancel);
        window.removeEventListener?.('blur', onAuxResizeCancel);
        window.removeEventListener?.('keydown', onAuxResizeEsc, true);
        if (commit && finalW != null) applyAuxWidthPx(finalW, { persist: true });
      };
      const onAuxResizeMove = (ev) => {
        if (!auxResizeDrag) return;
        const delta = auxResizeDrag.startX - (Number(ev.clientX) || 0);
        const nextW = clampAuxWidthPx(auxResizeDrag.startWidth + delta);
        auxResizeDrag.lastWidth = nextW;
        applyAuxWidthPx(nextW, { persist: false });
      };
      const onAuxResizeEnd = () => stopAuxResize(true);
      const onAuxResizeCancel = () => {
        if (auxResizeDrag) applyAuxWidthPx(auxResizeDrag.startWidth, { persist: false });
        stopAuxResize(false);
      };
      const onAuxResizeEsc = (ev) => {
        if (ev.key === 'Escape' && auxResizeDrag) {
          ev.preventDefault?.();
          onAuxResizeCancel();
        }
      };
      resizer.addEventListener('pointerdown', (ev) => {
        if (ev.isPrimary === false || (ev.button != null && ev.button !== 0)) return;
        const auxEl = findAuxSidebarContainer();
        const target = resolveAuxSizingContainer(auxEl);
        const startW = (target?.getBoundingClientRect?.().width) || auxWidthPx || 420;
        auxResizeDrag = {
          pointerId: ev.pointerId,
          startX: Number(ev.clientX) || 0,
          startWidth: clampAuxWidthPx(startW),
          lastWidth: clampAuxWidthPx(startW)
        };
        resizer.classList?.add?.('is-resizing');
        try { resizer.setPointerCapture?.(ev.pointerId); } catch { }
        disableFramesPointerEvents();
        window.addEventListener?.('pointermove', onAuxResizeMove);
        window.addEventListener?.('pointerup', onAuxResizeEnd);
        window.addEventListener?.('pointercancel', onAuxResizeCancel);
        window.addEventListener?.('blur', onAuxResizeCancel);
        window.addEventListener?.('keydown', onAuxResizeEsc, true);
        ev.preventDefault?.();
      });
      earlyDisposeHooks.push(() => stopAuxResize(false));
    }
  }
  el('btn-dock-fb-page')?.addEventListener('click', () => {
    setDockPosition('page', { persist: true });
    showPanel('context');
  });
  const onHideTopbarToggle = (e) => {
    const chk = el('chk-hide-topbar');
    const next = e?.target ? Boolean(e.target.checked) : (chk ? Boolean(chk.checked) : !isTopbarHidden);
    setHideTopbar(next, { persist: true });
  };
  el('chk-hide-topbar')?.addEventListener('change', onHideTopbarToggle);
  el('chk-hide-topbar')?.addEventListener('click', onHideTopbarToggle);
  el('btn-quick-settings')?.addEventListener('click', () => {
    openContextSettings();
  });
  el('btn-settings-back')?.addEventListener('click', () => {
    closeContextSettings();
  });
  el('btn-settings-retry-host')?.addEventListener('click', () => {
    openContextSettings({ forceRetryHost: true });
  });
  el('badge-dock-wake')?.addEventListener('click', () => {
    toggleOverflowMenu();
  });
  el('btn-dock-open-right')?.addEventListener('click', () => {
    void openDashboardInRightPanel();
  });
  el('btn-open-right-panel')?.addEventListener('click', () => {
    void openDashboardInRightPanel();
  });
  function setToggleFeedbackUi(statusId, tone, text) {
    const node = el(statusId);
    if (!node) return;
    if (tone) node.setAttribute?.('data-tone', tone);
    else node.removeAttribute?.('data-tone');
    node.textContent = String(text || '');
  }
  const prefToggleTracker = new Map();
  const prefToggleFeedbackMap = new Map();
  async function persistBooleanPreferenceToggle({
    payloadKey,
    next,
    prev,
    checkboxEl,
    statusId,
    localStorageKey = '',
    onApplyState,
    onUiSync
  }) {
    const tracker = prefToggleTracker.get(payloadKey) || { seq: 0, inFlight: 0, lastConfirmed: Boolean(prev) };
    if (tracker.inFlight === 0) {
      tracker.lastConfirmed = Boolean(prev);
    }
    tracker.seq += 1;
    tracker.inFlight += 1;
    prefToggleTracker.set(payloadKey, tracker);
    const mySeq = tracker.seq;

    const targetVal = Boolean(next);
    onApplyState(targetVal);
    if (checkboxEl) {
      checkboxEl.checked = targetVal;
      checkboxEl.setAttribute?.('aria-busy', 'true');
    }
    if (localStorageKey) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(localStorageKey, targetVal ? 'true' : 'false');
      } catch { }
    }
    const savingText = t('prefs.saving');
    prefToggleFeedbackMap.set(payloadKey, { busy: true, tone: 'busy', text: savingText });
    setToggleFeedbackUi(statusId, 'busy', savingText);
    onUiSync();
    syncHostSettingsUi();
    const hasBridge = typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge();
    if (!hasBridge) {
      tracker.inFlight = Math.max(0, tracker.inFlight - 1);
      if (mySeq === tracker.seq) {
        tracker.lastConfirmed = targetVal;
        if (checkboxEl) checkboxEl.removeAttribute?.('aria-busy');
        const idleText = targetVal ? t('prefs.stateOn') : t('prefs.stateOff');
        prefToggleFeedbackMap.set(payloadKey, { busy: false, tone: 'idle', text: idleText });
        setToggleFeedbackUi(statusId, 'idle', idleText);
        onUiSync();
        syncHostSettingsUi();
      }
      return { ok: true, enabled: targetVal };
    }
    let res = { ok: false, error: t('msg.noHostBridge') };
    try {
      res = await saveSettingsPayloadBridge({ [payloadKey]: targetVal });
    } catch (err) {
      res = { ok: false, error: err?.message || t('msg.unknownErr') };
    } finally {
      tracker.inFlight = Math.max(0, tracker.inFlight - 1);
    }
    if (mySeq !== tracker.seq) {
      return { ok: true, stale: true, enabled: targetVal };
    }
    if (checkboxEl) {
      checkboxEl.removeAttribute?.('aria-busy');
    }
    if (!res?.ok) {
      const revertVal = Boolean(tracker.lastConfirmed);
      const reason = res?.error || t('msg.unknownErr');
      onApplyState(revertVal);
      if (checkboxEl) checkboxEl.checked = revertVal;
      if (localStorageKey) {
        try {
          if (typeof localStorage !== 'undefined') localStorage.setItem(localStorageKey, revertVal ? 'true' : 'false');
        } catch { }
      }
      const failText = t('prefs.toggleFailed', { reason });
      prefToggleFeedbackMap.set(payloadKey, { busy: false, tone: 'error', text: failText });
      setToggleFeedbackUi(statusId, 'error', failText);
      onUiSync();
      syncHostSettingsUi();
      return { ok: false, enabled: revertVal, error: reason };
    }
    tracker.lastConfirmed = targetVal;
    const okText = targetVal ? t('prefs.stateOn') : t('prefs.stateOff');
    prefToggleFeedbackMap.set(payloadKey, { busy: false, tone: 'idle', text: okText });
    setToggleFeedbackUi(statusId, 'idle', okText);
    onUiSync();
    syncHostSettingsUi();
    return { ok: true, enabled: targetVal };
  }
  const onShowTurnFooterToggle = (e) => {
    const chk = el('chk-show-turn-footer-stats');
    const prev = showTurnFooterStats;
    const next = e?.target ? Boolean(e.target.checked) : (chk ? Boolean(chk.checked) : prev);
    void persistBooleanPreferenceToggle({
      payloadKey: 'showTurnFooterStats',
      next,
      prev,
      checkboxEl: chk,
      statusId: 'status-turn-footer',
      localStorageKey: 'ag_show_turn_footer_stats',
      onApplyState: (val) => { showTurnFooterStats = val; },
      onUiSync: () => { renderTurnFooterStats(); }
    });
  };
  el('chk-show-turn-footer-stats')?.addEventListener('change', onShowTurnFooterToggle);
  const onShowComposerQuotaToggle = (e) => {
    const chk = el('chk-show-composer-quota');
    const prev = showComposerQuotaSummary;
    const next = e?.target ? Boolean(e.target.checked) : (chk ? Boolean(chk.checked) : prev);
    void persistBooleanPreferenceToggle({
      payloadKey: 'showComposerQuotaSummary',
      next,
      prev,
      checkboxEl: chk,
      statusId: 'status-composer-quota',
      localStorageKey: 'ag_show_composer_quota',
      onApplyState: (val) => { showComposerQuotaSummary = val; },
      onUiSync: () => {
        if (typeof renderComposerQuotaSummary === 'function') {
          renderComposerQuotaSummary(lastComputedQuotaView || null, Date.now());
        }
        ensureComposerStatusBarMounted();
      }
    });
  };
  el('chk-show-composer-quota')?.addEventListener('change', onShowComposerQuotaToggle);
  function cleanupLegacyModelPickerArtifacts() {
    try {
      document.getElementById?.('ag-model-picker-style')?.remove?.();
    } catch { }
    try {
      document.body?.classList?.remove?.('ag-mp-native-probing');
    } catch { }
    try {
      if (typeof document.querySelectorAll === 'function') {
        for (const trig of Array.from(document.querySelectorAll('.ag-mp-native-hidden') || [])) {
          trig?.classList?.remove?.('ag-mp-native-hidden');
        }
        for (const node of Array.from(document.querySelectorAll('[data-ag-model-picker="true"], .ag-mp-wrap, .ag-mp-popover') || [])) {
          node?.remove?.();
        }
      }
    } catch { }
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('ag_simplified_model_picker');
    } catch { }
  }
  el('dock-fallback-note')?.addEventListener('click', () => {
    void (async () => {
      try {
        await ensureAuxSidebarExpanded({ timeoutMs: 1000 });
        setDockPosition('aux', { persist: true });
        syncDockPositionUi();
      } catch { }
    })();
  });
  el('settings-quick-nav-group')?.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-nav-target]');
    const targetId = btn?.getAttribute?.('data-nav-target');
    if (targetId) {
      const mountedInHost = Boolean(hostSettingsCtrl?.isHostPageSelected?.());
      if (!mountedInHost && (activeContextTab !== 'settings' || isContextSettingsView !== true)) {
        openContextSettings();
      }
      focusSettingsCardSection(targetId);
      for (const b of Array.from(e.currentTarget.children || [])) {
        b.classList.toggle('active', b === btn);
      }
    }
  });
  el('quota-mode-segmented')?.addEventListener('click', e => {
    const btn = e.target?.closest?.('[data-quota-window-mode]');
    const mode = btn?.getAttribute?.('data-quota-window-mode');
    if (mode) setQuotaBadgeWindowMode(mode, { persist: true });
  });
  const onVersionBadgeActivate = () => {
    openContextSettings?.({ scrollToUpdate: true });
  };
  el('v')?.addEventListener('click', onVersionBadgeActivate);
  el('v')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onVersionBadgeActivate(); }
  });
  el('v-tokens')?.addEventListener('click', onVersionBadgeActivate);
  el('v-tokens')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onVersionBadgeActivate(); }
  });

  function hasClass(node, cls) {
    if (!node) return false;
    if (node.classList?.contains) return node.classList.contains(cls);
    return String(node.className || '').split(/\s+/).includes(cls);
  }
  function addClass(node, cls) {
    if (!node) return;
    if (node.classList?.add) { node.classList.add(cls); return; }
    const cur = String(node.className || '').trim();
    if (!cur.split(/\s+/).includes(cls)) node.className = cur ? `${cur} ${cls}` : cls;
  }
  function removeClass(node, cls) {
    if (!node) return;
    if (node.classList?.remove) { node.classList.remove(cls); return; }
    const parts = String(node.className || '').split(/\s+/).filter(c => c !== cls);
    node.className = parts.join(' ');
  }

  // 纯同步 UI 控件回填防护守卫（仅在纯同步赋值代码块内开启，严禁跨越 await）
  let isHydratingUiControls = false;
  function runWithUiHydration(fn) {
    const prev = isHydratingUiControls;
    isHydratingUiControls = true;
    try {
      return fn();
    } finally {
      isHydratingUiControls = prev;
    }
  }

  // 兼容老调用声明
  let isRestoringSettings = false;

  // 异步时序保护：用户主动修改序列号与恢复请求版本号
  let userActionSeq = 0;
  let restoreRequestSeq = 0;

  function setPillActive(node, active) {
    if (!node) return;
    node.classList?.toggle?.('active', active);
    const cur = node.getAttribute('class') || 'switch-pill-btn';
    if (active) {
      if (!cur.includes('active')) node.setAttribute('class', (cur + ' active').trim());
    } else {
      node.setAttribute('class', cur.replace(/\bactive\b/g, '').trim());
    }
  }

  function formatCompactTokenCount(v) {
    const n = Number(v) || 0;
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
    return String(n);
  }

  // 数据源切换（全部 / 桌面 / CLI）
  let activeTokenSource = 'all';
  function switchTokenSource(src) {
    activeTokenSource = src;
    try { localStorage?.setItem('ag_token_source_v1', src); } catch { }
    if (typeof resetCumSelectionState === 'function') resetCumSelectionState();
    setPillActive(el('src-tab-all'), src === 'all');
    setPillActive(el('src-tab-desktop'), src === 'desktop');
    setPillActive(el('src-tab-cli'), src === 'cli');

    if (ANTIGRAVITY_TOKEN_DATA.rawPayload) {
      applyTokenHistoryPayload(ANTIGRAVITY_TOKEN_DATA.rawPayload, { renderTokenSubview: true });
    } else {
      const bySrc = ANTIGRAVITY_TOKEN_DATA.dailyMapBySource || {};
      const srcMap = bySrc[src] || bySrc.all || ANTIGRAVITY_TOKEN_DATA.dailyMap;
      ANTIGRAVITY_TOKEN_DATA.dailyMap = srcMap;
      const mBySrc = ANTIGRAVITY_TOKEN_DATA.dailyModelMapBySource || {};
      ANTIGRAVITY_TOKEN_DATA.dailyModelMap = mBySrc[src] || mBySrc.all || ANTIGRAVITY_TOKEN_DATA.dailyModelMap || {};
      renderActiveHeatView(true);
      renderActiveCostEstimateView();
      renderModelUsageView();
    }
    if (activeTokenView === 'requests') {
      renderRequestsLiveView({ force: true });
    }
  }
  el('src-tab-all')?.addEventListener('click', () => switchTokenSource('all'));
  el('src-tab-desktop')?.addEventListener('click', () => switchTokenSource('desktop'));
  el('src-tab-cli')?.addEventListener('click', () => switchTokenSource('cli'));

  // 视图切换（Token 统计 / API 等值估算）
  activeTokenView = 'tokens';

  // 费用面板紧凑摘要与展开详情切换
  let costDetailsExpanded = false;
  function toggleCostDetails(expand) {
    if (expand === undefined) costDetailsExpanded = !costDetailsExpanded;
    else costDetailsExpanded = Boolean(expand);

    const pane = el('cost-details-pane');
    const btn = el('btn-cost-details-toggle');
    const pTokens = el('panel-tokens');

    if (pane) {
      pane.style.display = costDetailsExpanded ? 'block' : 'none';
      if (costDetailsExpanded) pane.style.animation = 'agFadeIn .2s cubic-bezier(0.16,1,0.3,1)';
    }
    if (btn) btn.textContent = costDetailsExpanded ? t('cost.btnCollapse') : t('cost.btnExpand');
    if (pTokens) {
      const isCompact = activeTokenView === 'cost' && !costDetailsExpanded;
      pTokens.classList?.toggle?.('cost-compact-view', isCompact);
      const curCls = pTokens.getAttribute?.('class') || '';
      if (isCompact) {
        if (!curCls.includes('cost-compact-view')) pTokens.setAttribute?.('class', (curCls + ' cost-compact-view').trim());
      } else {
        pTokens.setAttribute?.('class', curCls.replace(/\bcost-compact-view\b/g, '').trim());
      }
    }
    positionFloatingPanels();
  }
  el('cost-details-pane');
  el('cost-non-paid-badge');
  el('cost-scope-desc');
  el('tokens-main-view');
  el('btn-cost-details-toggle')?.addEventListener('click', () => toggleCostDetails());
  el('btn-cost-details-collapse')?.addEventListener('click', () => toggleCostDetails(false));
  toggleCostDetails(false);

  // 按模型 Token 统计状态与视图渲染
  let modelUsagePeriodDays = defaultViewPrefs.modelUsagePeriodDays;
  let modelUsageOffsetDays = 0;
  let modelUsageGroupBy = 'model';
  let modelUsageMetric = 'total';
  let modelUsageHideUnattr = false;
  let modelUsageScaleMode = 'mixed'; // 'mixed' | 'linear'
  let modelUsageLockedKey = null;
  let modelUsageHoveredKey = null;
  const OTHER_SERIES_KEY = '__other_series__';

  function formatModelDateShort(dateStr) {
    const parts = String(dateStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return dateStr || '';
    const [, m, d] = parts;
    return `${m}/${String(d).padStart(2, '0')}`;
  }

  function formatModelRangeLabel(startStr, endStr) {
    const sp = String(startStr || '').split('-').map(Number);
    const ep = String(endStr || '').split('-').map(Number);
    if (sp.length !== 3 || ep.length !== 3) return `${startStr} – ${endStr}`;
    return sp[0] === ep[0]
      ? `${startStr} – ${String(ep[1]).padStart(2, '0')}-${String(ep[2]).padStart(2, '0')}`
      : `${startStr} – ${endStr}`;
  }

  function setClassFlag(node, cls, active) {
    if (!node || !node.classList) return;
    if (active) node.classList.add(cls);
    else node.classList.remove(cls);
  }

  function applyModelSeriesFocusHighlight() {
    const focusKey = modelUsageHoveredKey || modelUsageLockedKey || null;
    const barsEl = el('model-usage-bars');
    const legendEl = el('model-usage-legend');
    if (barsEl && barsEl.children) {
      for (const col of Array.from(barsEl.children)) {
        for (const child of Array.from(col.children || [])) {
          if (String(child.className || '').includes('model-usage-stack')) {
            for (const seg of Array.from(child.children || [])) {
              const k = seg.getAttribute?.('data-series-key');
              setClassFlag(seg, 'is-dimmed', Boolean(focusKey && k !== focusKey));
            }
          }
        }
      }
    }
    if (legendEl && legendEl.children) {
      for (const card of Array.from(legendEl.children)) {
        const k = card.getAttribute?.('data-series-key');
        setClassFlag(card, 'is-dimmed', Boolean(focusKey && k !== focusKey));
        setClassFlag(card, 'is-locked', Boolean(modelUsageLockedKey && k === modelUsageLockedKey));
      }
    }
  }

  function renderModelUsageView() {
    const viewEl = el('model-usage-view');
    if (!viewEl) return;

    setPillActive(el('model-period-7d'), modelUsagePeriodDays === 7);
    setPillActive(el('model-period-30d'), modelUsagePeriodDays === 30);
    setPillActive(el('model-group-model'), modelUsageGroupBy === 'model');
    setPillActive(el('model-group-variant'), modelUsageGroupBy === 'variant');
    setPillActive(el('model-metric-total'), modelUsageMetric === 'total');
    setPillActive(el('model-metric-nocache'), modelUsageMetric === 'noCache');
    setPillActive(el('model-scale-mixed'), modelUsageScaleMode === 'mixed');
    setPillActive(el('model-scale-linear'), modelUsageScaleMode === 'linear');

    const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
    if (!core || typeof core.summarizeModelUsageWindow !== 'function') return;

    const todayStr = formatLocalYmd(new Date());
    const todayDate = new Date(todayStr + 'T00:00:00');
    const endDt = new Date(todayDate.getTime() - modelUsageOffsetDays * 86400000);
    const endDate = formatLocalYmd(endDt);

    const bySrcModel = ANTIGRAVITY_TOKEN_DATA.dailyModelMapBySource || {};
    const dailyModelMap = bySrcModel[activeTokenSource] || bySrcModel.all || ANTIGRAVITY_TOKEN_DATA.dailyModelMap || {};

    const isLightTone = host.getAttribute?.('data-theme') === 'light' || host.getAttribute?.('data-panel-tone') === 'light';
    const themeAccent = '';
    const summary = core.summarizeModelUsageWindow(dailyModelMap, {
      periodDays: modelUsagePeriodDays,
      endDate,
      groupBy: modelUsageGroupBy,
      metric: modelUsageMetric,
      hideUnattributed: modelUsageHideUnattr,
      theme: isLightTone ? 'light' : 'dark',
      accentColor: themeAccent || undefined,
      modelMetaByKey: ANTIGRAVITY_TOKEN_DATA.modelMetaByKey,
      unattributedLabel: t('modelsUsage.unattributed')
    });

    // 长尾折叠：图例大于 6 项时保留 Top 5 独立颜色 + 第 6 项「其他模型/档位」
    let effectiveLegend = Array.isArray(summary.legend) ? summary.legend.slice() : [];
    const foldedKeys = new Set();
    if (effectiveLegend.length > 6) {
      const top5 = effectiveLegend.slice(0, 5);
      const tail = effectiveLegend.slice(5);
      let otherTokens = 0;
      let otherSteps = 0;
      tail.forEach(item => {
        foldedKeys.add(item.key);
        otherTokens += Number(item.tokens) || 0;
        otherSteps += Number(item.steps) || 0;
      });
      const winTot = Math.max(1, Number(summary.windowTotalTokens) || 0);
      const otherPct = (otherTokens / winTot) * 100;
      top5.push({
        key: '__other_series__',
        label: t('modelsUsage.otherSeries'),
        color: '#71717a',
        tokens: otherTokens,
        steps: otherSteps,
        pct: otherPct,
        pctLabel: otherPct < 0.1 && otherTokens > 0 ? '<0.1%' : `${otherPct.toFixed(1)}%`
      });
      effectiveLegend = top5;
    }

    if (modelUsageLockedKey && !effectiveLegend.some(it => it.key === modelUsageLockedKey)) {
      modelUsageLockedKey = null;
    }

    const rangeLbl = el('model-usage-range-label');
    if (rangeLbl) rangeLbl.textContent = formatModelRangeLabel(summary.startDate, summary.endDate);
    const winTotEl = el('model-usage-window-total');
    if (winTotEl) winTotEl.textContent = `${formatCompactTokenCount(summary.windowTotalTokens)} Tokens`;

    const unattrBtn = el('model-toggle-unattr');
    if (unattrBtn) {
      const showBtn = summary.hasUnattributed || modelUsageHideUnattr;
      unattrBtn.style.display = showBtn ? 'inline-flex' : 'none';
      setPillActive(unattrBtn, modelUsageHideUnattr);
      unattrBtn.textContent = modelUsageHideUnattr ? t('modelsUsage.showUnattr') : t('modelsUsage.hideUnattr');
    }

    const firstUse = ANTIGRAVITY_TOKEN_DATA.firstUseDate || ANTIGRAVITY_TOKEN_DATA.summary?.firstUseDate || null;
    const allModelDates = Object.keys(dailyModelMap || {}).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    const earliestKnown = allModelDates[0] && (!firstUse || allModelDates[0] < firstUse) ? allModelDates[0] : firstUse;
    const prevBtn = el('btn-model-win-prev');
    const nextBtn = el('btn-model-win-next');
    if (prevBtn) prevBtn.disabled = Boolean(earliestKnown && summary.startDate <= earliestKnown);
    if (nextBtn) nextBtn.disabled = modelUsageOffsetDays <= 0;

    const chartPxHeight = 140;
    const env = typeof core.resolveScaleEnvelope === 'function'
      ? core.resolveScaleEnvelope(summary.maxDayTotal, 'dailyBar')
      : { tier: '500M', anchor: 500e6, hCap: 1.0, refTicks: [1e6, 10e6, 100e6, 500e6], overflowThreshold: 500e6 };

    const gridWrap = el('model-usage-gridlines');
    const maxLblEl = el('model-chart-max-lbl');
    if (gridWrap) {
      const childrenArr = Array.from(gridWrap.children || []);
      const baseLines = [];
      childrenArr.forEach(node => {
        const cls = String(node.className || '');
        if (cls.includes('model-usage-tick-line')) {
          node.remove?.();
        } else {
          baseLines.push(node);
        }
      });
      if (modelUsageScaleMode === 'mixed' && typeof core.mapBarHeightPx === 'function') {
        gridWrap.style.display = 'block';
        baseLines.forEach(gl => { gl.style.display = 'none'; });
        const ticks = Array.isArray(env.refTicks) ? env.refTicks : [];
        const lastTick = ticks.length ? ticks[ticks.length - 1] : 0;
        ticks.forEach(tVal => {
          if (!(tVal > 0)) return;
          const pos = core.mapBarHeightPx(tVal, env, chartPxHeight, { mode: 'mixed', scaleKind: 'dailyBar' });
          const tickLine = document.createElement('div');
          tickLine.className = 'model-usage-tick-line';
          tickLine.style.bottom = `${pos.height.toFixed(1)}px`;
          const tickLbl = document.createElement('span');
          tickLbl.className = 'model-usage-tick-lbl';
          const isOverflowTop = Boolean(env.overflow && tVal === lastTick);
          tickLbl.textContent = isOverflowTop ? `${formatCompactTokenCount(tVal)}+` : formatCompactTokenCount(tVal);
          tickLine.appendChild(tickLbl);
          gridWrap.appendChild(tickLine);
        });
        if (maxLblEl) {
          maxLblEl.textContent = (env.overflow && summary.maxDayTotal > 0)
            ? formatCompactTokenCount(summary.maxDayTotal)
            : '';
        }
      } else {
        gridWrap.style.display = 'flex';
        gridWrap.style.flexDirection = 'column';
        gridWrap.style.justifyContent = 'space-between';
        baseLines.forEach(gl => { gl.style.display = 'block'; });
        if (maxLblEl) {
          maxLblEl.textContent = summary.maxDayTotal > 0 ? formatCompactTokenCount(summary.maxDayTotal) : '';
        }
      }
    } else if (maxLblEl) {
      maxLblEl.textContent = summary.maxDayTotal > 0 ? formatCompactTokenCount(summary.maxDayTotal) : '';
    }

    const barsEl = el('model-usage-bars');
    const xaxisEl = el('model-usage-xaxis');
    const legendEl = el('model-usage-legend');
    const emptyEl = el('model-usage-empty');
    const chartWrap = el('model-usage-chart-wrap');

    const hasAnyData = summary.windowTotalTokens > 0;
    if (emptyEl) emptyEl.style.display = hasAnyData ? 'none' : 'block';
    if (chartWrap) chartWrap.style.display = hasAnyData ? 'block' : 'none';
    if (chartWrap) chartWrap.setAttribute('data-scale-mode', modelUsageScaleMode);
    if (chartWrap) chartWrap.setAttribute('data-scale-tier', env.tier || '');

    const isCompact30 = modelUsagePeriodDays === 30;
    if (barsEl) {
      if (isCompact30) barsEl.classList?.add('compact-30');
      else barsEl.classList?.remove('compact-30');
      barsEl.replaceChildren();
    }
    if (xaxisEl) {
      if (isCompact30) xaxisEl.classList?.add('compact-30');
      else xaxisEl.classList?.remove('compact-30');
      xaxisEl.replaceChildren();
    }

    const anchorIndices = isCompact30
      ? new Set([0, 7, 14, 21, 29])
      : new Set([0, 1, 2, 3, 4, 5, 6]);
    const focusKey = modelUsageHoveredKey || modelUsageLockedKey || null;

    summary.days.forEach((day, idx) => {
      if (barsEl) {
        const col = document.createElement('div');
        col.className = 'model-usage-col';
        col.setAttribute('data-date', day.date);
        col.setAttribute('data-tokens', String(day.total || 0));

        // 折叠长尾段并保持真实 Top 顺序（column-reverse 下 index 0 在零基线底部）
        const segList = [];
        let otherSegTok = 0;
        (day.segments || []).forEach(seg => {
          if (foldedKeys.has(seg.key)) {
            otherSegTok += Number(seg.tokens) || 0;
          } else {
            segList.push({ ...seg, value: Number(seg.tokens) || 0 });
          }
        });
        if (otherSegTok > 0) {
          segList.push({
            key: '__other_series__',
            label: t('modelsUsage.otherSeries'),
            color: '#71717a',
            tokens: otherSegTok,
            value: otherSegTok,
            pct: day.total > 0 ? (otherSegTok / day.total) * 100 : 0
          });
        }
        // 点击锁定单系列时将该系列移至 0 基线底部（数组首位）
        if (modelUsageLockedKey) {
          const lockIdx = segList.findIndex(s => s.key === modelUsageLockedKey);
          if (lockIdx > 0) {
            const [lockedSeg] = segList.splice(lockIdx, 1);
            segList.unshift(lockedSeg);
          }
        }

        if (day.total > 0 && summary.maxDayTotal > 0 && segList.length > 0) {
          const barInfo = typeof core.mapBarHeightPx === 'function'
            ? core.mapBarHeightPx(day.total, env, chartPxHeight, { mode: modelUsageScaleMode, linearMax: summary.maxDayTotal, scaleKind: 'dailyBar' })
            : { height: Math.max(4, (day.total / summary.maxDayTotal) * chartPxHeight), overflow: false };
          const totalH = barInfo.height;
          const stack = document.createElement('div');
          stack.className = `model-usage-stack${barInfo.overflow && modelUsageScaleMode === 'mixed' ? ' is-overflow' : ''}`;
          stack.style.height = `${totalH.toFixed(4)}px`;
          stack.setAttribute('data-total-height', totalH.toFixed(4));

          const alloc = typeof core.allocateStackedSegmentHeights === 'function'
            ? core.allocateStackedSegmentHeights(segList, totalH, 1.5)
            : segList.map(s => ({ ...s, heightPx: (s.value / Math.max(1, day.total)) * totalH, rawRatio: s.value / Math.max(1, day.total) }));

          alloc.forEach(seg => {
            const segEl = document.createElement('div');
            segEl.className = `model-usage-seg${focusKey && seg.key !== focusKey ? ' is-dimmed' : ''}`;
            segEl.setAttribute('data-series-key', seg.key);
            segEl.setAttribute('data-raw-pct', (seg.rawRatio * 100).toFixed(2));
            segEl.style.height = `${seg.heightPx.toFixed(4)}px`;
            segEl.style.background = seg.color;
            stack.appendChild(segEl);
          });
          col.appendChild(stack);
        } else {
          const emptyBar = document.createElement('div');
          emptyBar.className = 'model-usage-empty-bar';
          col.appendChild(emptyBar);
        }

        const showBarPop = () => {
          const hp = el('heat-pop');
          const hpDate = el('heat-pop-date');
          const hpVal = el('heat-pop-val');
          const hpDet = el('heat-pop-det');
          if (!hp || !hpDate || !hpVal || !hpDet) return;
          hpDate.textContent = day.date + (day.date === todayStr ? t('heat.today') : '');
          hpVal.textContent = day.total > 0 ? `${formatCompactTokenCount(day.total)} Tokens` : '0 Tokens';
          hpDet.replaceChildren();
          if (day.segments.length > 0) {
            hpDet.style.display = 'flex';
            hpDet.style.flexDirection = 'column';
            hpDet.style.gap = '3px';
            day.segments.slice(0, 6).forEach(seg => {
              const row = document.createElement('div');
              row.style.display = 'flex';
              row.style.justifyContent = 'space-between';
              row.style.alignItems = 'center';
              row.style.gap = '10px';
              row.style.fontSize = '10.5px';
              const left = document.createElement('span');
              left.style.display = 'inline-flex';
              left.style.alignItems = 'center';
              left.style.gap = '5px';
              const dot = document.createElement('span');
              dot.style.display = 'inline-block';
              dot.style.width = '6px';
              dot.style.height = '6px';
              dot.style.borderRadius = '999px';
              dot.style.background = seg.color;
              const nm = document.createElement('span');
              nm.textContent = seg.label;
              left.appendChild(dot);
              left.appendChild(nm);
              const right = document.createElement('span');
              right.textContent = `${formatCompactTokenCount(seg.tokens)} (${Math.round(seg.pct * 10) / 10}%)`;
              row.appendChild(left);
              row.appendChild(right);
              hpDet.appendChild(row);
            });
          } else {
            hpDet.style.display = 'none';
          }
          const r = col.getBoundingClientRect();
          hp.style.left = `${r.left + r.width / 2}px`;
          hp.style.top = `${r.top - 6}px`;
          hp.style.opacity = '1';
        };
        col.addEventListener('mouseenter', showBarPop);
        col.addEventListener('mouseleave', hidePopover);
        col.addEventListener('click', showBarPop);
        barsEl.appendChild(col);
      }

      if (xaxisEl) {
        const lbl = document.createElement('div');
        lbl.className = 'model-usage-xlabel';
        lbl.textContent = anchorIndices.has(idx) ? formatModelDateShort(day.date) : '';
        xaxisEl.appendChild(lbl);
      }
    });

    if (legendEl) {
      legendEl.replaceChildren();
      effectiveLegend.forEach(item => {
        const card = document.createElement('div');
        card.className = `model-legend-item${focusKey && item.key !== focusKey ? ' is-dimmed' : ''}${modelUsageLockedKey === item.key ? ' is-locked' : ''}`;
        card.setAttribute('data-series-key', item.key);
        const bar = document.createElement('div');
        bar.className = 'model-legend-bar';
        bar.style.background = item.color;

        const textWrap = document.createElement('div');
        textWrap.className = 'model-legend-text';

        const nameEl = document.createElement('div');
        nameEl.className = 'model-legend-name';
        nameEl.textContent = item.label;
        nameEl.title = item.label;

        const valRow = document.createElement('div');
        valRow.className = 'model-legend-val-row';

        const pctEl = document.createElement('span');
        pctEl.className = 'model-legend-pct';
        pctEl.textContent = item.pctLabel;

        const metaEl = document.createElement('span');
        metaEl.className = 'model-legend-meta';
        metaEl.textContent = `${formatCompactTokenCount(item.tokens)} · ${t('modelsUsage.stepsSuffix', { n: item.steps })}`;

        valRow.appendChild(pctEl);
        valRow.appendChild(metaEl);
        textWrap.appendChild(nameEl);
        textWrap.appendChild(valRow);
        card.appendChild(bar);
        card.appendChild(textWrap);

        card.addEventListener('mouseenter', () => {
          modelUsageHoveredKey = item.key;
          applyModelSeriesFocusHighlight();
        });
        card.addEventListener('mouseleave', () => {
          if (modelUsageHoveredKey === item.key) modelUsageHoveredKey = null;
          applyModelSeriesFocusHighlight();
        });
        card.addEventListener('click', () => {
          modelUsageLockedKey = (modelUsageLockedKey === item.key) ? null : item.key;
          renderModelUsageView();
        });
        legendEl.appendChild(card);
      });
    }
  }

  let reqLogStatusFilter = 'all'; // 'all' | 'success' | 'error'
  let reqLogSortBy = defaultViewPrefs.reqLogSortBy;
  let reqLogPageLimit = 50;
  let reqLogLastRenderedSig = '';
  let lastRequestsLiveSyncAt = 0;

  // Antigravity 彩色静态矢量图标（构建期由 assets/antigravity-color.svg 离线内嵌）
  const AG_METER_AGENT_SVG_DATA_URI = '__AG_ANTIGRAVITY_COLOR_SVG_DATA_URI__';

  function createAntigravityAgentIcon() {
    const wrap = document.createElement('span');
    wrap.className = 'req-agent-icon';
    wrap.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.src = AG_METER_AGENT_SVG_DATA_URI;
    img.width = 14;
    img.height = 14;
    img.alt = 'Antigravity';
    img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;background:transparent;';
    wrap.appendChild(img);
    return wrap;
  }

  function formatReqCompactTokens(val) {
    if (val == null || !Number.isFinite(Number(val))) return '—';
    const n = Math.max(0, Number(val));
    if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return String(Math.round(n));
  }

  function formatReqCacheHit(rec) {
    const inp = Math.max(0, Number(rec?.inputTokens || 0));
    const cache = Math.max(0, Number(rec?.cacheReadTokens || 0));
    const totalIn = inp + cache;
    if (totalIn <= 0) return '—';
    const rawPct = rec?.cacheReadPct != null && Number.isFinite(Number(rec.cacheReadPct))
      ? Number(rec.cacheReadPct)
      : ((cache / totalIn) * 100);
    if (rawPct <= 0) return '0%';
    const rounded1 = Math.round(rawPct * 10) / 10;
    if (rounded1 >= 100) return '100%';
    if (Math.abs(rounded1 - Math.round(rounded1)) < 0.05) return `${Math.round(rounded1)}%`;
    if (rounded1 >= 99) return `${rounded1.toFixed(1)}%`;
    return `${Math.round(rounded1)}%`;
  }

  function formatReqCost(rec) {
    let isPriced = Boolean(rec?.isPriced && rec.costUSD != null && Number.isFinite(Number(rec.costUSD)));
    let usd = isPriced ? Math.max(0, Number(rec.costUSD)) : null;
    if (!isPriced && rec && typeof calculateRequestApiCost === 'function') {
      const calc = calculateRequestApiCost(rec);
      if (calc?.isPriced && calc.costUSD != null && Number.isFinite(Number(calc.costUSD))) {
        isPriced = true;
        usd = Math.max(0, Number(calc.costUSD));
      }
    }
    if (!isPriced || usd == null) {
      return { text: '—', unpriced: true, tooltip: '' };
    }
    const text = usd >= 10 ? ('$' + usd.toFixed(2)) : ('$' + usd.toFixed(3));
    const tooltip = typeof formatUsdMetricTooltip === 'function' ? formatUsdMetricTooltip(usd) : text;
    return { text, unpriced: false, tooltip };
  }

  function formatReqDurationSec(sec) {
    if (sec == null || !Number.isFinite(Number(sec)) || Number(sec) <= 0) return '—';
    const s = Number(sec);
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const rem = Math.round(s % 60);
      return t('reqLog.unit.minSec', { m, s: rem });
    }
    const val = s < 10 ? String(Number(s.toFixed(1))) : String(Math.round(s));
    return t('reqLog.unit.sec', { val });
  }

  function getReqDurationToneClass(sec) {
    if (sec == null || !Number.isFinite(Number(sec)) || Number(sec) <= 0) return '';
    const s = Number(sec);
    if (s < 8) return 'req-dur-fast';
    if (s < 20) return 'req-dur-mid';
    return 'req-dur-slow';
  }

  function resolveReqSpeedDisplayInfo(rec) {
    if (!rec) return { text: '—', tooltip: '', calculable: false, rawSpeed: null, source: 'unavailable', reasonCode: 'missing_record', isShortStream: false };
    const info = typeof resolveRequestRowSpeed === 'function'
      ? resolveRequestRowSpeed(rec)
      : null;
    if (!info) return { text: '—', tooltip: '', calculable: false, rawSpeed: null, source: 'unavailable', reasonCode: 'missing_record', isShortStream: false };
    if (info.calculable && info.speed != null && Number.isFinite(info.speed) && info.speed > 0) {
      const displayVal = Number(info.speed.toFixed(1));
      let tooltip = '';
      if (info.isShortStream && info.streamingSec != null) {
        tooltip = t('reqLog.speedShortNote', { sec: Number(Number(info.streamingSec).toFixed(4)) });
      } else if (info.source === 'overall') {
        tooltip = t('reqLog.speedOverallNote');
      }
      return {
        text: t('reqLog.unit.tps', { val: displayVal }),
        tooltip,
        calculable: true,
        rawSpeed: info.rawSpeed ?? info.speed,
        source: info.source,
        reasonCode: null,
        isShortStream: Boolean(info.isShortStream)
      };
    }
    const reasonKey = info.reasonCode ? `reqLog.speedReason.${info.reasonCode}` : 'reqLog.speedReason.missing_duration';
    return {
      text: '—',
      tooltip: t(reasonKey),
      calculable: false,
      rawSpeed: null,
      source: info.source || 'unavailable',
      reasonCode: info.reasonCode || 'missing_duration',
      isShortStream: false
    };
  }

  function formatReqSpeed(rec) {
    return resolveReqSpeedDisplayInfo(rec).text;
  }

  function resolveReqStatusInfo(rec) {
    const out = String(rec?.outcomeStatus || '').toLowerCase();
    const isStreaming = rec?.status === 'streaming' || out === 'streaming';
    if (isStreaming) {
      return { cls: 'is-streaming', label: t('reqLog.status.streaming'), isError: false, isStreaming: true };
    }
    if (!rec?.error && (!out || out === 'success' || out === 'final')) {
      return { cls: 'is-ok', label: t('reqLog.status.success'), isError: false, isStreaming: false };
    }
    if (out === 'exceeded') return { cls: 'is-err', label: t('reqLog.status.exceeded'), isError: true, isStreaming: false };
    if (out === 'rate_limited') return { cls: 'is-err', label: t('reqLog.status.rateLimited'), isError: true, isStreaming: false };
    if (out === 'quota_exhausted') return { cls: 'is-err', label: t('reqLog.status.quotaExhausted'), isError: true, isStreaming: false };
    if (out === 'network' || out === 'service_unavailable') return { cls: 'is-err', label: t('reqLog.status.network'), isError: true, isStreaming: false };
    if (out === 'auth_error') return { cls: 'is-err', label: t('reqLog.status.authError'), isError: true, isStreaming: false };
    if (out === 'canceled') return { cls: 'is-err', label: t('reqLog.status.canceled'), isError: true, isStreaming: false };
    return { cls: 'is-err', label: t('reqLog.status.failed'), isError: true, isStreaming: false };
  }

  function formatReqRequestedModel(rec, actualInfo = null) {
    if (!rec) return { text: '—', tooltip: '' };
    const configs = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
    const avail = state.scan?.userStatus?.availableModels || null;
    const rawCand = rec.requestedModel || rec.requestedModelRaw || null;
    if (!rawCand) return { text: '—', tooltip: '' };
    const meta = typeof resolveRequestedModelDisplay === 'function'
      ? resolveRequestedModelDisplay(rawCand, configs, avail)
      : { text: String(rawCand), rawId: String(rawCand), stableId: null };
    const dispText = meta.text || '—';
    const tipParts = [];
    const rawOrigin = rec.requestedModelRaw || meta.rawId || '';
    if (rawOrigin && rawOrigin !== dispText) {
      tipParts.push(t('reqLog.requestedRawTip', { raw: rawOrigin }));
    }
    if (dispText !== '—' && actualInfo?.text && actualInfo.text !== '—') {
      const normReq = typeof normalizeModelId === 'function' ? (normalizeModelId(meta.stableId || dispText) || dispText.toLowerCase()) : dispText.toLowerCase();
      const normAct = typeof normalizeModelId === 'function' ? (normalizeModelId(actualInfo.text) || actualInfo.text.toLowerCase()) : actualInfo.text.toLowerCase();
      if (normReq && normAct && normReq !== normAct) {
        tipParts.push(t('reqLog.requestedDiffTip', { req: dispText, act: actualInfo.text }));
      }
    }
    return { text: dispText, tooltip: tipParts.join(' · ') };
  }

  function formatReqActualModel(rec) {
    if (!rec) return { text: '—', tooltip: '' };
    const cleanId = (v) => {
      const s = String(v || '').trim();
      if (!s || s === 'unattributed' || /^model_placeholder_/i.test(s) || /^unknown$/i.test(s)) return '';
      return s;
    };
    const key = cleanId(rec.modelKey);
    const exact = cleanId(rec.modelExactId);
    const rawM = cleanId(rec.model);
    const displayText = key || exact || rawM || (typeof formatCallModelTitle === 'function' ? formatCallModelTitle(rec) : '—');
    const tipParts = [];
    if (rec.modelLabel) tipParts.push(rec.modelLabel);
    if (rec.effort) tipParts.push(rec.effort);
    if (exact && exact !== displayText) tipParts.push(exact);
    else if (displayText && displayText !== '—' && !tipParts.length) tipParts.push(displayText);
    return { text: displayText || '—', tooltip: tipParts.join(' · ') };
  }

  function formatReqLocalYmd(d) {
    const dt = d instanceof Date ? d : new Date(d || Date.now());
    const pad2 = n => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function formatReqTimeParts(rec) {
    const rawTs = Number(rec?.timestamp) || (rec?.created_at ? Date.parse(rec.created_at) : NaN);
    if (!Number.isFinite(rawTs) || rawTs <= 0) return { text: '—', tooltip: '', dateKey: rec?.date || '' };
    const d = new Date(rawTs);
    const pad2 = n => String(n).padStart(2, '0');
    const hhmmss = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    const ymd = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    return { text: hhmmss, tooltip: `${ymd} ${hhmmss}`, dateKey: ymd };
  }

  function resolveReqProviderDisplay(rec) {
    const baseText = t('reqLog.provider.localSession');
    const tipParts = [baseText];
    if (rec?.cascadeId) tipParts.push(`#${String(rec.cascadeId).slice(0, 8)}`);
    return { text: baseText, tooltip: tipParts.join(' · ') };
  }

  function buildLiveCallOverlayRecord(rawCall, fallbackScopeKey) {
    if (!rawCall || typeof rawCall !== 'object') return null;
    const inp = Math.max(0, Number(rawCall.inputTokens ?? 0) || 0);
    const cache = Math.max(0, Number(rawCall.cacheReadTokens ?? rawCall.cacheTokens ?? 0) || 0);
    const outp = Math.max(0, Number(rawCall.outputTokens ?? 0) || 0);
    const tot = inp + cache + outp;
    const isStreaming = rawCall.status === 'streaming' || rawCall.outcomeStatus === 'streaming';
    if (tot <= 0 && !rawCall.error && !isStreaming) return null;
    const ts = Number(rawCall.timestamp) || (rawCall.created_at ? Date.parse(rawCall.created_at) : Date.now());
    const ttftSec = (rawCall.ttftSec != null && Number.isFinite(Number(rawCall.ttftSec)) && Number(rawCall.ttftSec) >= 0)
      ? Number(Number(rawCall.ttftSec).toFixed(4))
      : null;
    const streamingSec = (rawCall.streamingSec != null && Number.isFinite(Number(rawCall.streamingSec)) && Number(rawCall.streamingSec) >= 0)
      ? Number(Number(rawCall.streamingSec).toFixed(4))
      : null;
    let durationSec = (rawCall.durationSec != null && Number.isFinite(Number(rawCall.durationSec)) && Number(rawCall.durationSec) > 0)
      ? Number(Number(rawCall.durationSec).toFixed(4))
      : ((ttftSec !== null && streamingSec !== null) ? Number((ttftSec + streamingSec).toFixed(4)) : (streamingSec || ttftSec || null));
    if (isStreaming && durationSec == null && Number.isFinite(ts)) {
      const liveElapsed = (Date.now() - ts) / 1000;
      if (liveElapsed > 0 && liveElapsed < 3600) durationSec = Number(liveElapsed.toFixed(4));
    }
    const tps = (rawCall.tps != null && Number.isFinite(Number(rawCall.tps)) && Number(rawCall.tps) > 0)
      ? Number(Number(rawCall.tps).toFixed(1))
      : ((outp > 0 && durationSec > 0) ? Number((outp / durationSec).toFixed(1)) : null);
    const streamingTps = (rawCall.streamingTps != null && Number.isFinite(Number(rawCall.streamingTps)) && Number(rawCall.streamingTps) > 0)
      ? Number(Number(rawCall.streamingTps).toFixed(1))
      : ((outp > 0 && streamingSec != null && streamingSec > 0) ? Number((outp / streamingSec).toFixed(1)) : null);
    const configsList = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
    const availMap = state.scan?.userStatus?.availableModels || null;
    const reqMeta = typeof resolveRequestedModelDisplay === 'function'
      ? resolveRequestedModelDisplay(rawCall.requestedModel || rawCall.requestedModelRaw || null, configsList, availMap)
      : { text: rawCall.requestedModel ? String(rawCall.requestedModel) : null, rawId: rawCall.requestedModelRaw || null };
    const totalIn = inp + cache;
    const cacheReadPct = totalIn > 0 ? Number(((cache / totalIn) * 100).toFixed(1)) : null;
    let isPriced = Boolean(rawCall.isPriced);
    let costUSD = isPriced && Number.isFinite(Number(rawCall.costUSD)) ? Number(rawCall.costUSD) : null;
    let modelKey = rawCall.modelKey || null;
    if (!isPriced && typeof calculateRequestApiCost === 'function' && (rawCall.model || rawCall.modelExactId || modelKey) && tot > 0) {
      const calc = calculateRequestApiCost({
        ...rawCall,
        inputTokens: inp,
        cacheReadTokens: cache,
        cacheTokens: cache,
        outputTokens: outp,
        totalTokens: tot
      });
      if (calc?.isPriced) {
        isPriced = true;
        costUSD = Number(calc.costUSD || 0);
        if (!modelKey && calc.modelKey) modelKey = calc.modelKey;
      }
    }
    return {
      callId: rawCall.callId || null,
      cascadeId: rawCall.cascadeId || state.route || null,
      stepIndex: Number.isInteger(rawCall.stepIndex) ? rawCall.stepIndex : null,
      timestamp: Number.isFinite(ts) && ts > 0 ? ts : Date.now(),
      created_at: rawCall.created_at || new Date(Number.isFinite(ts) && ts > 0 ? ts : Date.now()).toISOString(),
      date: rawCall.date || formatReqLocalYmd(new Date(Number.isFinite(ts) && ts > 0 ? ts : Date.now())),
      source: rawCall.source === 'cli' ? 'cli' : (rawCall.source === 'ide' ? 'ide' : 'desktop'),
      agentRole: rawCall.agentRole || 'main',
      subagentType: rawCall.subagentType || null,
      requestedModel: reqMeta?.text || null,
      ...(reqMeta?.rawId && reqMeta.rawId !== reqMeta.text ? { requestedModelRaw: reqMeta.rawId } : (rawCall.requestedModelRaw ? { requestedModelRaw: rawCall.requestedModelRaw } : {})),
      model: rawCall.model || rawCall.modelExactId || modelKey || '',
      modelExactId: rawCall.modelExactId || null,
      modelKey: modelKey || (typeof normalizeModelId === 'function' ? normalizeModelId(rawCall.modelExactId || rawCall.model || '') : null),
      modelLabel: rawCall.modelLabel || null,
      effort: rawCall.effort || null,
      accountScopeKey: rawCall.accountScopeKey || fallbackScopeKey || null,
      inputTokens: inp,
      cacheReadTokens: cache,
      outputTokens: outp,
      thinkingTokens: Math.max(0, Number(rawCall.thinkingTokens || 0) || 0),
      totalTokens: tot,
      cacheReadPct,
      costUSD,
      isPriced,
      ttftSec,
      streamingSec,
      durationSec,
      tps,
      streamingTps,
      status: isStreaming ? 'streaming' : 'final',
      outcomeStatus: rawCall.outcomeStatus || (rawCall.error ? 'failed' : (isStreaming ? 'streaming' : 'success')),
      error: rawCall.error ? String(rawCall.error).slice(0, 200) : null
    };
  }

  function collectMergedRequestLogs() {
    const byId = new Map();
    const stepKeyToId = new Map();
    const makeStepLookupKey = (rec) => {
      if (!rec || !rec.cascadeId || !Number.isInteger(rec.stepIndex) || rec.stepIndex < 0) return '';
      return `${rec.source || 'desktop'}:${String(rec.cascadeId).toLowerCase()}#${rec.stepIndex}`;
    };
    const persisted = Array.isArray(ANTIGRAVITY_TOKEN_DATA.recentRequestLogs) ? ANTIGRAVITY_TOKEN_DATA.recentRequestLogs : [];
    for (const r of persisted) {
      if (!r || typeof r !== 'object') continue;
      const k = String(r.callId || `${r.source || 'desktop'}:${r.cascadeId || ''}:${r.stepIndex ?? ''}:${r.timestamp || 0}`);
      byId.set(k, r);
      const sk = makeStepLookupKey(r);
      if (sk && !stepKeyToId.has(sk)) stepKeyToId.set(sk, k);
    }

    const curAcctScope = ANTIGRAVITY_TOKEN_DATA.rawPayload?.accountScopeKey || null;
    if (Array.isArray(state.sessionCalls) && state.sessionCalls.length > 0) {
      for (const raw of state.sessionCalls) {
        const liveRec = buildLiveCallOverlayRecord(raw, curAcctScope);
        if (!liveRec) continue;
        let k = String(liveRec.callId || `${liveRec.source}:${liveRec.cascadeId || ''}:${liveRec.stepIndex ?? ''}:${liveRec.timestamp}`);
        let prev = byId.get(k);
        if (!prev) {
          const sk = makeStepLookupKey(liveRec);
          const mappedKey = sk ? stepKeyToId.get(sk) : null;
          if (mappedKey && byId.has(mappedKey)) {
            const cand = byId.get(mappedKey);
            const candIsFallback = String(cand?.callId || '').includes('#');
            const liveIsFallback = String(liveRec.callId || '').includes('#');
            const sameUsage = Number(cand?.inputTokens || 0) === Number(liveRec.inputTokens || 0)
              && Number(cand?.outputTokens || 0) === Number(liveRec.outputTokens || 0);
            if (candIsFallback || liveIsFallback || sameUsage) {
              prev = cand;
              if (candIsFallback && !liveIsFallback && liveRec.callId) {
                byId.delete(mappedKey);
                stepKeyToId.set(sk, k);
              } else {
                k = mappedKey;
              }
            }
          }
        }
        if (!prev) {
          byId.set(k, liveRec);
          const sk = makeStepLookupKey(liveRec);
          if (sk && !stepKeyToId.has(sk)) stepKeyToId.set(sk, k);
        } else {
          // 合并实时流式或更完整数据，不丢已有账号归属与计时
          byId.set(k, {
            ...prev,
            ...liveRec,
            callId: (!String(prev.callId || '').includes('#') && prev.callId) ? prev.callId : (liveRec.callId || prev.callId),
            accountScopeKey: prev.accountScopeKey || liveRec.accountScopeKey || null,
            ttftSec: liveRec.ttftSec ?? prev.ttftSec ?? null,
            streamingSec: liveRec.streamingSec ?? prev.streamingSec ?? null,
            durationSec: liveRec.durationSec ?? prev.durationSec ?? null,
            tps: liveRec.tps ?? prev.tps ?? null,
            streamingTps: liveRec.streamingTps ?? prev.streamingTps ?? null,
            requestedModel: liveRec.requestedModel || prev.requestedModel || null,
            requestedModelRaw: liveRec.requestedModelRaw || prev.requestedModelRaw || null,
            modelKey: liveRec.modelKey || prev.modelKey || null,
            modelExactId: liveRec.modelExactId || prev.modelExactId || null,
            modelLabel: liveRec.modelLabel || prev.modelLabel || null
          });
        }
      }
    }

    if (state.livePendingRequest && state.route && state.livePendingRequest.cascadeId === state.route) {
      const isQueuedWait = state.livePendingRequest.stage === 'queued';
      const refStartedAt = Number(state.livePendingRequest.dispatchedAtMs || state.livePendingRequest.startedAtMs || 0);
      const elapsedSec = (!isQueuedWait && refStartedAt > 0)
        ? Math.max(0.1, Number(((Date.now() - refStartedAt) / 1000).toFixed(4)))
        : null;
      const hasNewStreaming = Array.from(byId.values()).some(
        r => r.cascadeId === state.route && r.status === 'streaming' && r.callId !== state.livePendingRequest.baselineCallId
      );
      if (!hasNewStreaming && !isQueuedWait && refStartedAt > 0) {
        const activeModel = state.latest?.model || state.selectedModelId || '';
        const trackedReq = state.lastRequestedModelByCascade?.get?.(state.route)?.requestedModel || null;
        const pendingKey = `__live_pending_${state.route}_${refStartedAt}`;
        byId.set(pendingKey, {
          callId: pendingKey,
          cascadeId: state.route,
          stepIndex: null,
          timestamp: refStartedAt,
          created_at: new Date(refStartedAt).toISOString(),
          date: formatReqLocalYmd(new Date(refStartedAt)),
          source: 'desktop',
          agentRole: 'main',
          subagentType: null,
          requestedModel: trackedReq,
          model: activeModel,
          modelExactId: activeModel || null,
          modelKey: typeof normalizeModelId === 'function' ? normalizeModelId(activeModel) : (activeModel || null),
          modelLabel: null,
          effort: null,
          accountScopeKey: curAcctScope,
          inputTokens: null,
          cacheReadTokens: null,
          outputTokens: null,
          thinkingTokens: 0,
          totalTokens: 0,
          cacheReadPct: null,
          costUSD: null,
          isPriced: false,
          ttftSec: elapsedSec,
          streamingSec: null,
          durationSec: elapsedSec,
          tps: null,
          streamingTps: null,
          status: 'streaming',
          outcomeStatus: 'streaming',
          error: null
        });
      }
    }

    const resolveReqTotalTokens = (rec) => (Number(rec?.inputTokens) || 0) + (Number(rec?.cacheReadTokens) || 0) + (Number(rec?.outputTokens) || 0);
    const allRows = Array.from(byId.values()).sort((a, b) => {
      const aStream = a.status === 'streaming' ? 1 : 0;
      const bStream = b.status === 'streaming' ? 1 : 0;
      if (bStream !== aStream) return bStream - aStream;
      const ta = Number(a.timestamp) || 0;
      const tb = Number(b.timestamp) || 0;
      if (reqLogSortBy === 'tokens_desc') {
        const diff = resolveReqTotalTokens(b) - resolveReqTotalTokens(a);
        if (diff !== 0) return diff;
      } else if (reqLogSortBy === 'cost_desc') {
        const diff = (Number(b.costUSD) || 0) - (Number(a.costUSD) || 0);
        if (Math.abs(diff) > 1e-12) return diff > 0 ? 1 : -1;
      } else if (reqLogSortBy === 'duration_desc') {
        const diff = (Number(b.durationSec) || 0) - (Number(a.durationSec) || 0);
        if (Math.abs(diff) > 1e-9) return diff > 0 ? 1 : -1;
      } else if (reqLogSortBy === 'speed_desc') {
        const sa = resolveReqSpeedDisplayInfo(a);
        const sb = resolveReqSpeedDisplayInfo(b);
        if (sb.calculable !== sa.calculable) return sb.calculable ? 1 : -1;
        const diff = (Number(sb.rawSpeed) || 0) - (Number(sa.rawSpeed) || 0);
        if (Math.abs(diff) > 1e-9) return diff > 0 ? 1 : -1;
      }
      if (tb !== ta) return tb - ta;
      return String(b.callId || '').localeCompare(String(a.callId || ''));
    });

    const filteredByScope = allRows.filter((rec) => {
      if (activeTokenSource === 'desktop' && rec.source !== 'desktop') return false;
      if (activeTokenSource === 'cli' && rec.source !== 'cli') return false;
      return true;
    });

    const filtered = filteredByScope.filter((rec) => {
      if (reqLogStatusFilter === 'all') return true;
      const st = resolveReqStatusInfo(rec);
      if (reqLogStatusFilter === 'success') return !st.isError;
      if (reqLogStatusFilter === 'error') return st.isError;
      return true;
    });

    return { totalInScope: filteredByScope.length, rows: filtered };
  }

  function renderRequestsLiveView({ force = false } = {}) {
    const viewEl = el('requests-live-view');
    const tbody = el('req-live-tbody');
    const emptyEl = el('req-live-empty');
    const summaryEl = el('req-live-summary');
    const moreWrap = el('req-live-more-wrap');
    const moreBtn = el('btn-req-live-more');
    if (!viewEl || !tbody) return;

    setPillActive(el('req-filter-all'), reqLogStatusFilter === 'all');
    setPillActive(el('req-filter-success'), reqLogStatusFilter === 'success');
    setPillActive(el('req-filter-error'), reqLogStatusFilter === 'error');
    el('req-sort-bar')?.querySelectorAll?.('[data-req-sort]').forEach(btn => {
      const active = btn.getAttribute('data-req-sort') === reqLogSortBy;
      setPillActive(btn, active);
      btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
    });

    const { totalInScope, rows } = collectMergedRequestLogs();
    const oReqVal = el('overflow-requests-val');
    if (oReqVal) oReqVal.textContent = rows.length > 0 ? String(rows.length) : '--';
    const todayStr = formatReqLocalYmd(new Date());
    const todayCount = rows.reduce((acc, r) => acc + ((r.date === todayStr || formatReqTimeParts(r).dateKey === todayStr) ? 1 : 0), 0);
    const limit = Math.max(20, Number(reqLogPageLimit) || 50);
    const visible = rows.slice(0, limit);
    const remaining = Math.max(0, rows.length - visible.length);

    const pricingCat = typeof getDynamicPricingCatalog === 'function' ? getDynamicPricingCatalog() : null;
    const sig = [
      currentPanelLanguage,
      activeTokenSource,
      reqLogStatusFilter,
      reqLogSortBy,
      limit,
      totalInScope,
      rows.length,
      todayCount,
      pricingCat?.updatedAt || '',
      pricingCat?.modelCount || 0,
      pricingCat?.customCount || 0,
      visible.slice(0, 6).map(r => `${r.callId || ''}:${r.status}:${r.outcomeStatus}:${r.requestedModel || ''}:${r.inputTokens}:${r.outputTokens}:${r.streamingSec}:${r.streamingTps}:${r.durationSec}:${r.costUSD}`).join(',')
    ].join('|');

    if (!force && sig === reqLogLastRenderedSig) return;
    reqLogLastRenderedSig = sig;

    if (summaryEl) {
      summaryEl.textContent = reqLogStatusFilter === 'all'
        ? t('reqLog.summary', { total: rows.length, today: todayCount })
        : t('reqLog.summaryFiltered', { shown: rows.length, total: totalInScope });
    }

    tbody.replaceChildren();
    if (!visible.length) {
      if (emptyEl) emptyEl.style.display = 'block';
      if (moreWrap) moreWrap.style.display = 'none';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    for (const rec of visible) {
      const tr = document.createElement('tr');
      const statusInfo = resolveReqStatusInfo(rec);
      if (statusInfo.isStreaming) tr.className = 'is-streaming';

      // 1. 时间
      const timeInfo = formatReqTimeParts(rec);
      const tdTime = document.createElement('td');
      tdTime.className = 'req-td-time';
      tdTime.textContent = timeInfo.text;
      if (timeInfo.tooltip) tdTime.title = timeInfo.tooltip;
      tr.appendChild(tdTime);

      // 2. AGENT
      const tdAgent = document.createElement('td');
      const agentWrap = document.createElement('span');
      agentWrap.className = 'req-agent-cell';
      agentWrap.appendChild(createAntigravityAgentIcon());
      const agentLbl = document.createElement('span');
      agentLbl.textContent = rec.source === 'cli' ? 'Antigravity CLI' : (rec.source === 'ide' ? 'Antigravity IDE' : 'Antigravity');
      agentWrap.appendChild(agentLbl);
      if (rec.agentRole === 'subagent') {
        tdAgent.title = rec.subagentType ? `${t('reqLog.tipSubagent')} (${rec.subagentType})` : t('reqLog.tipSubagent');
      }
      tdAgent.appendChild(agentWrap);
      tr.appendChild(tdAgent);

      const modelInfo = formatReqActualModel(rec);

      // 3. 请求模型
      const reqModelInfo = formatReqRequestedModel(rec, modelInfo);
      const tdReqModel = document.createElement('td');
      tdReqModel.className = reqModelInfo.text !== '—' ? 'req-td-model' : 'req-td-muted';
      tdReqModel.textContent = reqModelInfo.text;
      if (reqModelInfo.tooltip) tdReqModel.title = reqModelInfo.tooltip;
      tr.appendChild(tdReqModel);

      // 4. 供应商 · 账号
      const provInfo = resolveReqProviderDisplay(rec);
      const tdProv = document.createElement('td');
      tdProv.className = 'req-td-provider';
      tdProv.textContent = provInfo.text;
      if (provInfo.tooltip) tdProv.title = provInfo.tooltip;
      tr.appendChild(tdProv);

      // 5. 实际模型
      const tdModel = document.createElement('td');
      tdModel.className = 'req-td-model';
      tdModel.textContent = modelInfo.text;
      if (modelInfo.tooltip) tdModel.title = modelInfo.tooltip;
      tr.appendChild(tdModel);

      // 6. 输入
      const tdIn = document.createElement('td');
      tdIn.className = 'req-td-num';
      tdIn.textContent = formatReqCompactTokens(rec.inputTokens);
      if (rec.inputTokens != null) {
        const cacheVal = Math.max(0, Number(rec.cacheReadTokens || 0));
        tdIn.title = t('reqLog.tipInputBreakdown', {
          inp: fmt(rec.inputTokens),
          cache: fmt(cacheVal),
          total: fmt(Number(rec.inputTokens) + cacheVal)
        });
      }
      tr.appendChild(tdIn);

      // 7. 输出
      const tdOut = document.createElement('td');
      tdOut.className = 'req-td-num';
      tdOut.textContent = formatReqCompactTokens(rec.outputTokens);
      if (rec.outputTokens != null && rec.thinkingTokens > 0) {
        tdOut.title = t('reqLog.tipOutputBreakdown', {
          out: fmt(rec.outputTokens),
          think: fmt(rec.thinkingTokens)
        });
      }
      tr.appendChild(tdOut);

      // 8. 缓存命中率
      const tdCache = document.createElement('td');
      tdCache.className = 'req-td-num';
      tdCache.textContent = formatReqCacheHit(rec);
      tr.appendChild(tdCache);

      // 9. 费用
      const costInfo = formatReqCost(rec);
      const tdCost = document.createElement('td');
      tdCost.className = `req-td-cost${costInfo.unpriced ? ' is-unpriced' : ''}`;
      tdCost.textContent = costInfo.text;
      if (costInfo.tooltip) tdCost.title = costInfo.tooltip;
      tr.appendChild(tdCost);

      // 10. 首字耗时
      const tdTtft = document.createElement('td');
      tdTtft.className = 'req-td-num';
      tdTtft.textContent = formatReqDurationSec(rec.ttftSec);
      tr.appendChild(tdTtft);

      // 11. 耗时
      const durTone = getReqDurationToneClass(rec.durationSec);
      const tdDur = document.createElement('td');
      tdDur.className = `req-td-num${durTone ? ` ${durTone}` : ''}`;
      tdDur.textContent = formatReqDurationSec(rec.durationSec);
      tr.appendChild(tdDur);

      // 12. 速度
      const tdSpd = document.createElement('td');
      const spdInfo = resolveReqSpeedDisplayInfo(rec);
      tdSpd.className = spdInfo.calculable ? 'req-td-num' : 'req-td-num req-td-muted';
      tdSpd.textContent = spdInfo.text;
      if (spdInfo.tooltip) tdSpd.title = spdInfo.tooltip;
      if (!spdInfo.calculable && spdInfo.reasonCode) tdSpd.setAttribute('data-speed-reason', spdInfo.reasonCode);
      tr.appendChild(tdSpd);

      // 13. 状态
      const tdStatus = document.createElement('td');
      const stWrap = document.createElement('span');
      stWrap.className = `req-status-cell ${statusInfo.cls}`;
      const stDot = document.createElement('span');
      stDot.className = 'req-status-dot';
      stDot.setAttribute('aria-hidden', 'true');
      const stTxt = document.createElement('span');
      stTxt.textContent = statusInfo.label;
      stWrap.appendChild(stDot);
      stWrap.appendChild(stTxt);
      if (rec.error) tdStatus.title = rec.error;
      tdStatus.appendChild(stWrap);
      tr.appendChild(tdStatus);

      tbody.appendChild(tr);
    }

    if (moreWrap && moreBtn) {
      if (remaining > 0) {
        moreWrap.style.display = 'flex';
        moreBtn.textContent = t('reqLog.loadMore', { n: remaining });
      } else {
        moreWrap.style.display = 'none';
      }
    }
  }


  // =========================================================================
  // 输入栏紧凑状态条 (Composer Status Bar) 与 5 行悬停卡
  // =========================================================================
  function computeSessionCacheHitSummarySafe(calls) {
    const cacheFn = typeof computeCacheHitSummary === 'function' ? computeCacheHitSummary : core?.computeCacheHitSummary;
    if (cacheFn) return cacheFn(calls);
    let u = 0, cr = 0, outp = 0, hasData = false, hasDenom = false;
    for (const c of (Array.isArray(calls) ? calls : [])) {
      if (!c || typeof c !== 'object') continue;
      const cc = Math.max(0, Number(c.cacheCreationInputTokens ?? c.cache_creation_input_tokens ?? 0) || 0);
      const inp = Math.max(0, Number(c.inputTokens ?? c.input_tokens ?? c.input ?? 0) || 0) + cc;
      const crv = Math.max(0, Number(c.cacheReadTokens ?? c.cacheTokens ?? c.cache_read_tokens ?? c.cached ?? 0) || 0);
      const ov = Math.max(0, Number(c.outputTokens ?? c.output_tokens ?? c.output ?? 0) || 0);
      if (inp > 0 || crv > 0 || ov > 0) hasData = true;
      if (inp + crv > 0) hasDenom = true;
      u += inp;
      cr += crv;
      outp += ov;
    }
    const ti = u + cr;
    const hitRatio = hasDenom && ti > 0 ? Math.max(0, Math.min(1, cr / ti)) : null;
    const hitPct = hitRatio !== null ? Math.round(hitRatio * 100) : null;
    return {
      hasRealUsageData: hasData,
      uncachedInput: u,
      cacheRead: cr,
      totalInput: ti,
      output: outp,
      grandTotal: ti + outp,
      hitRatio,
      hitPct,
      cacheHitPct: hitPct,
      cacheStatus: !hasData ? 'missing' : (ti <= 0 ? 'missing' : (cr > 0 ? 'hit' : 'zero'))
    };
  }

  function resolveSessionCacheHitDisplay(calls = state.sessionCalls) {
    const summary = computeSessionCacheHitSummarySafe(calls);
    if (summary?.hitRatio === null || summary?.hitRatio === undefined || !Number.isFinite(Number(summary.hitRatio))) {
      return '--';
    }
    const pctVal = Math.max(0, Math.min(100, Number(summary.hitRatio) * 100));
    if (pctVal <= 0) return '0%';
    if (pctVal >= 99.95) return '100%';
    return `${pctVal.toFixed(1)}%`;
  }

  function renderComposerStatusBar() {
    const csbBar = el('composer-status-bar');
    if (!csbBar) return;
    ensureComposerStatusBarMounted();
    syncComposerStatusBarWidth();

    // 1. 组 1: 轮次/步数与速度 (⏱ X 轮 Y 步 · Z tok/s)
    const speedTextEl = el('csb-speed-text');
    let detectedDomTurns = 0;
    try {
      if (typeof document?.querySelectorAll === 'function') {
        const userMsgEls = document.querySelectorAll(
          '[data-testid*="user-message"], [data-role="user"], .user-message, div.items-end > div.rounded-2xl, div.items-end > div[class*="rounded"]'
        );
        if (userMsgEls && userMsgEls.length > 0) detectedDomTurns = userMsgEls.length;
      }
    } catch { }

    let maxCallTurn = 0;
    let maxCallStep = 0;
    if (Array.isArray(state.sessionCalls)) {
      for (const c of state.sessionCalls) {
        if (!c) continue;
        const ti = Number(c.turnIndex ?? c.turn_index);
        const si = Number(c.stepIndex ?? c.step_index);
        if (Number.isInteger(ti) && ti >= 0) maxCallTurn = Math.max(maxCallTurn, ti + 1);
        if (Number.isInteger(si) && si >= 0) maxCallStep = Math.max(maxCallStep, si + 1);
      }
    }

    const turnsFromTimeline = Array.isArray(state.sessionTimeline?.turns) ? state.sessionTimeline.turns.length : 0;
    const turnsFromAll = Array.isArray(state.allTurns) ? state.allTurns.length : 0;
    const turnsFromScan = Number(state.scan?.session?.userMessages || 0);
    const turnsFromStats = Number(state.sessionStats?.turnCount || 0);
    const turnsCount = Math.max(turnsFromTimeline, turnsFromAll, turnsFromScan, maxCallTurn, detectedDomTurns, turnsFromStats);

    const stepsFromScan = Number(state.scan?.session?.steps || 0);
    const callsCount = Array.isArray(state.sessionCalls) ? state.sessionCalls.length : 0;
    const stepsFromStats = Number(state.sessionStats?.stepCount || 0);
    const stepsCount = Math.max(stepsFromScan, maxCallStep, callsCount, stepsFromStats);

    const hasTurnsData = Boolean(
      turnsFromTimeline > 0 || turnsFromAll > 0 || turnsFromScan > 0 || maxCallTurn > 0 || detectedDomTurns > 0 || state.sessionStats?.turnCount != null
    );
    const hasStepsData = Boolean(
      stepsFromScan > 0 || maxCallStep > 0 || callsCount > 0 || state.sessionStats?.stepCount != null
    );

    const speedCandidate = state.lastSpeedEval?.tps
      ?? state.lastSpeedEval?.streamingTps
      ?? state.liveSpeed?.tps
      ?? state.latest?.speed?.tps
      ?? state.speedOverrideForTest?.tps
      ?? null;
    const isPendingWait = Boolean(state.livePendingRequest && state.livePendingRequest.cascadeId === state.route);
    const isPendingQueued = Boolean(isPendingWait && state.livePendingRequest.stage === 'queued');
    const hasSpeedVal = speedCandidate !== null && speedCandidate !== undefined && Number.isFinite(Number(speedCandidate)) && Number(speedCandidate) >= 0;
    const isRemoteSpeedUnavailable = !hasSpeedVal && state.lastSpeedEval?.phase === 'remote_unavailable';
    const speedStr = hasSpeedVal
      ? `${Number(speedCandidate).toFixed(0)} tok/s`
      : (isRemoteSpeedUnavailable
        ? (state.lastSpeedEval?.badge?.text || '远程对话')
        : (isPendingQueued ? t('composer.speedQueued') : (isPendingWait ? t('composer.speedWaiting') : '—')));
    if (speedTextEl) {
      if (state.loading && turnsCount === 0 && stepsCount === 0) {
        speedTextEl.textContent = t('badge.reading');
      } else {
        speedTextEl.textContent = t('composer.speedTurns', {
          turns: hasTurnsData ? turnsCount : '—',
          steps: hasStepsData ? stepsCount : '—',
          speed: speedStr
        });
      }
    }
    const speedGroupEl = el('csb-group-speed');
    if (speedGroupEl) {
      const remoteComment = isRemoteSpeedUnavailable && state.lastSpeedEval?.comment ? ` · ${state.lastSpeedEval.comment}` : '';
      speedGroupEl.setAttribute('data-tooltip', `${speedTextEl?.textContent || '速度与轮步'}${remoteComment}`);
      speedGroupEl.title = '';
    }

    // 2. 组 2: 会话 Token 用量与缓存命中率 (口径统一由 computeSessionCacheHitSummarySafe 汇总，输出排除在分母外)
    const csSummary = computeSessionCacheHitSummarySafe(state.sessionCalls);

    let hasRealUsageData = csSummary.hasRealUsageData;
    let uncachedInput = csSummary.uncachedInput;
    const cacheRead = csSummary.cacheRead;
    const output = csSummary.output;
    let totalInput = csSummary.totalInput;
    let grandTotal = csSummary.grandTotal;
    let hitPct = csSummary.cacheHitPct;
    if (!hasRealUsageData && state.sessionStats) {
      const su = Number(state.sessionStats.usedTokens || 0);
      if (su > 0) {
        hasRealUsageData = true;
        uncachedInput = su;
        totalInput = su;
        grandTotal = su;
        hitPct = null;
      }
    }

    const hitPctStr = hitPct !== null ? `${hitPct}%` : '—';
    const compactTokensVal = hasRealUsageData ? formatReqCompactTokens(grandTotal) : '—';
    const tokensGroupEl = el('csb-group-tokens');
    if (tokensGroupEl) {
      const tipText = t('composer.tokenCacheTitle', {
        tokens: hasRealUsageData ? `${compactTokensVal} tok` : '—',
        hit: hitPctStr
      });
      tokensGroupEl.setAttribute('data-tooltip', tipText);
      tokensGroupEl.title = '';
    }
    const tokensTextEl = el('csb-tokens-text');
    if (tokensTextEl) {
      tokensTextEl.textContent = t('composer.tokenCache', {
        tokens: compactTokensVal,
        hit: hitPctStr
      });
    }

    // 5 行卡片数值
    const tflTotal = el('tfl-val-total');
    const tflHit = el('tfl-val-hit');
    const tflUncached = el('tfl-val-uncached');
    const tflCached = el('tfl-val-cached');
    const tflOutput = el('tfl-val-output');
    if (tflTotal) tflTotal.textContent = hasRealUsageData ? `${grandTotal.toLocaleString()} tok` : '—';
    if (tflHit) tflHit.textContent = hitPctStr;
    if (tflUncached) tflUncached.textContent = hasRealUsageData ? `${uncachedInput.toLocaleString()} tok` : '—';
    if (tflCached) tflCached.textContent = hasRealUsageData ? `${cacheRead.toLocaleString()} tok` : '—';
    if (tflOutput) tflOutput.textContent = hasRealUsageData ? `${output.toLocaleString()} tok` : '—';

    // 3. 组 3: 上下文小圆环与百分比 + 4 段细分条 & 4 态运行状态机
    const ctxTextEl = el('csb-context-text');
    const ctxBtn = el('csb-group-context');
    const ctxCircleEl = el('csb-context-circle');
    const rawUsed = state.latest?.actual ?? state.latest?.postCompactEstimate ?? state.latest?.estimate ?? state.sessionStats?.usedTokens ?? state.tokenUsage?.used ?? null;
    const usedTok = rawUsed !== null && rawUsed !== undefined && Number.isFinite(Number(rawUsed)) && Number(rawUsed) >= 0 ? Number(rawUsed) : null;
    const rawLimit = state.latest?.budget ?? state.sessionStats?.limitTokens ?? state.tokenUsage?.limit ?? null;
    const limitTok = rawLimit !== null && rawLimit !== undefined && Number.isFinite(Number(rawLimit)) && Number(rawLimit) > 0 ? Number(rawLimit) : null;
    const limitSource = state.customContextLimit ? '用户设置' : (limitTok !== null ? '设置' : '—');
    const pct = usedTok !== null && limitTok !== null ? Math.min(100, Math.max(0, Math.round((usedTok / limitTok) * 100))) : null;

    if (ctxTextEl) {
      ctxTextEl.textContent = pct !== null ? `${pct}%` : '--%';
    }
    if (ctxCircleEl) {
      const circumference = 53.4;
      const offset = pct !== null ? circumference * (1 - (pct / 100)) : circumference;
      ctxCircleEl.style.strokeDashoffset = String(Math.max(0, Number(offset.toFixed(1))));
    }
    if (ctxBtn) {
      const limitStr = limitTok !== null ? `${formatReqCompactTokens(limitTok)} · ${limitSource}` : '—';
      const ctxTip = pct !== null
        ? t('composer.card.contextTooltip', {
          used: formatReqCompactTokens(usedTok),
          limit: limitStr,
          remaining: formatReqCompactTokens(Math.max(0, limitTok - usedTok))
        })
        : `上下文 · ${usedTok !== null ? formatReqCompactTokens(usedTok) : '—'} / ${limitTok !== null ? formatReqCompactTokens(limitTok) : '—'}`;
      ctxBtn.setAttribute('data-tooltip', ctxTip);
      ctxBtn.title = '';
    }

    // 4. 分段上下文构成 (新增 / 写缓存 / 读缓存 / 剩余) 与 75%/90% 阈值着色
    const latestCallRec = Array.isArray(state.sessionCalls) && state.sessionCalls.length
      ? state.sessionCalls[state.sessionCalls.length - 1]
      : null;
    const segUsage = latestCallRec ? {
      inputTokens: latestCallRec.inputTokens ?? 0,
      cacheCreationInputTokens: latestCallRec.cacheCreationInputTokens ?? latestCallRec.cache_creation_input_tokens ?? null,
      cacheReadTokens: latestCallRec.cacheReadTokens ?? latestCallRec.cacheTokens ?? 0,
      outputTokens: latestCallRec.outputTokens ?? 0,
      actual: usedTok ?? latestCallRec.totalTokens ?? 0
    } : { actual: usedTok ?? 0 };
    const segInfo = typeof computeContextSegments === 'function'
      ? computeContextSegments(segUsage, limitTok || 0)
      : null;

    const applySegmentBar = (freshEl, writeEl, readEl, barEl, legendEl) => {
      if (!segInfo || segInfo.usedTokens <= 0) {
        if (barEl && barEl.id === 'key-seg-track') barEl.hidden = true;
        if (legendEl && legendEl.id === 'key-seg-legend') legendEl.hidden = true;
        return;
      }
      if (barEl && barEl.id === 'key-seg-track') barEl.hidden = false;
      if (legendEl && legendEl.id === 'key-seg-legend') legendEl.hidden = false;
      if (barEl) barEl.setAttribute('data-threshold', segInfo.thresholdLevel);
      if (freshEl) freshEl.style.width = `${segInfo.freshPct}%`;
      if (writeEl) writeEl.style.width = `${segInfo.cacheWritePct}%`;
      if (readEl) readEl.style.width = `${segInfo.cacheReadPct}%`;
      if (legendEl) {
        if (typeof legendEl.replaceChildren === 'function') legendEl.replaceChildren();
        else legendEl.textContent = '';
        const appendLegendItem = (colorHex, labelText) => {
          const item = document.createElement('span');
          item.className = 'key-seg-legend-item';
          if (colorHex) {
            const sw = document.createElement('i');
            sw.className = 'key-seg-swatch';
            if (sw.style) sw.style.background = colorHex;
            item.appendChild(sw);
          }
          const txt = document.createElement('span');
          txt.textContent = labelText;
          item.appendChild(txt);
          legendEl.appendChild(item);
        };
        appendLegendItem('#38bdf8', t('composer.card.segFresh', { val: formatReqCompactTokens(segInfo.freshInputTokens) }));
        if (segInfo.hasCacheWrite && segInfo.cacheWriteTokens > 0) {
          appendLegendItem('#f59e0b', t('composer.card.segWrite', { val: formatReqCompactTokens(segInfo.cacheWriteTokens) }));
        }
        if (segInfo.cacheReadTokens > 0) {
          appendLegendItem('#34d399', t('composer.card.segRead', { val: formatReqCompactTokens(segInfo.cacheReadTokens) }));
        }
        if (segInfo.limitTokens > 0) {
          appendLegendItem('', t('composer.card.segRemain', { val: formatReqCompactTokens(segInfo.remainingTokens) }));
        }
      }
    };
    applySegmentBar(el('tfl-seg-fresh'), el('tfl-seg-write'), el('tfl-seg-read'), el('tfl-seg-bar'), el('tfl-seg-legend'));
    // 若面板副轨处于「缓存结构」或未初始化状态，同步更新宽度；若处于「已用构成 100%」，严禁覆盖隐藏态
    const effSubModeNow = state.ctxSubtrackMode || ((segInfo && segInfo.usedPct < 25) ? 'comp' : 'cache');
    if (effSubModeNow === 'cache') {
      applySegmentBar(el('key-seg-fresh'), el('key-seg-cache-write'), el('key-seg-cache-read'), el('key-seg-track'), el('key-seg-legend'));
    }
    const tflSegPct = el('tfl-seg-pct');
    if (tflSegPct) {
      const threshKey = segInfo?.thresholdLevel === 'critical'
        ? 'composer.threshold.critical'
        : (segInfo?.thresholdLevel === 'warning' ? 'composer.threshold.warning' : 'composer.threshold.normal');
      tflSegPct.textContent = segInfo && segInfo.limitTokens > 0
        ? `${segInfo.usedPct}% · ${t(threshKey)}`
        : '--%';
    }

    // 5. 4 态会话运行状态机与等待/重试/跨模型压缩提示
    const isCompactingNow = Boolean(state.compacting && (!state.route || state.compacting.cascadeId === state.route));
    const curSelectedModel = state.selectedModelId || state.latest?.model || '';
    const lastCallModel = latestCallRec?.model || latestCallRec?.modelExactId || '';
    const detectFamily = (m) => {
      const s = String(m || '').toLowerCase();
      if (s.includes('claude')) return 'claude';
      if (s.includes('gemini')) return 'gemini';
      if (s.includes('gpt') || s.includes('o1') || s.includes('o3')) return 'openai';
      return s ? s.split(/[-_\s]/)[0] : '';
    };
    const compactCrossModel = Boolean(
      isCompactingNow && curSelectedModel && lastCallModel && detectFamily(curSelectedModel) && detectFamily(lastCallModel) && detectFamily(curSelectedModel) !== detectFamily(lastCallModel)
    );
    const isPendingRoute = Boolean(state.livePendingRequest && state.livePendingRequest.cascadeId === state.route);
    const isQueuedPending = Boolean(isPendingRoute && state.livePendingRequest.stage === 'queued');
    const refDispMs = Number(state.livePendingRequest?.dispatchedAtMs || state.livePendingRequest?.startedAtMs || 0);
    const waitSec = (!isQueuedPending && isPendingRoute && refDispMs > 0)
      ? Math.max(0, (Date.now() - refDispMs) / 1000)
      : 0;
    const isGeneratingNow = Boolean((isPendingRoute && !isQueuedPending) || (latestCallRec && String(latestCallRec.status || '').toLowerCase() === 'streaming'));
    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    const lastErrMsg = state.latest?.error ? String(state.latest.error) : (state.requestError ? String(state.requestError) : '');
    const isUserCancel = Boolean(state.latest?.canceled || /cancel|abort/i.test(lastErrMsg));

    const runtimeStatus = isQueuedPending
      ? { state: 'running', reasonCode: 'queued', label: t('composer.runtime.reason.queued'), detail: '' }
      : (typeof evaluateSessionRuntimeStatus === 'function'
        ? evaluateSessionRuntimeStatus({
          isGenerating: isGeneratingNow,
          waitSec,
          isCompacting: isCompactingNow,
          compactCrossModel,
          lastError: lastErrMsg,
          isUserCanceled: isUserCancel,
          isOffline: isOfflineNow
        })
        : { state: 'idle', reasonCode: 'ready', label: '就绪', detail: '' });

    const RUNTIME_REASON_I18N = {
      ready: 'composer.runtime.reason.ready',
      generating: 'composer.runtime.reason.generating',
      queued: 'composer.runtime.reason.queued',
      compacting: 'composer.runtime.reason.compacting',
      slow_wait: 'composer.runtime.reason.slow_wait',
      compact_kv_recompute: 'composer.runtime.reason.compact_kv_recompute',
      retrying: 'composer.runtime.reason.retrying',
      reconnecting: 'composer.runtime.reason.reconnecting',
      disconnected: 'composer.runtime.reason.disconnected',
      offline: 'composer.runtime.reason.offline',
      request_error: 'composer.runtime.reason.request_error'
    };
    const RUNTIME_STATE_I18N = {
      idle: 'composer.runtime.idle',
      running: 'composer.runtime.running',
      slow: 'composer.runtime.slow',
      error: 'composer.runtime.error'
    };
    const reasonKey = RUNTIME_REASON_I18N[runtimeStatus.reasonCode] || RUNTIME_STATE_I18N[runtimeStatus.state] || 'composer.runtime.idle';
    const runtimeLabel = t(reasonKey) || runtimeStatus.label;
    const csbStatusGroup = el('csb-group-status');
    const csbDot = el('csb-runtime-dot');
    const csbRuntimeText = el('csb-runtime-text');
    if (csbStatusGroup) {
      csbStatusGroup.setAttribute('data-runtime-state', runtimeStatus.state);
      csbStatusGroup.setAttribute('data-tooltip', `${t('composer.runtime.title')}: ${runtimeLabel} · ${t('composer.runtime.clickHint')}`);
      csbStatusGroup.setAttribute('aria-label', `${t('composer.runtime.title')}: ${runtimeLabel} · ${t('composer.runtime.clickHint')}`);
      csbStatusGroup.title = '';
    }
    if (csbDot) {
      csbDot.className = `csb-status-dot is-${runtimeStatus.state}`;
    }
    if (csbRuntimeText) {
      csbRuntimeText.textContent = runtimeLabel;
    }
    const tflRuntimeNote = el('tfl-runtime-note');
    if (tflRuntimeNote) {
      if (runtimeStatus.state === 'slow' || runtimeStatus.state === 'error' || compactCrossModel) {
        tflRuntimeNote.hidden = false;
        tflRuntimeNote.setAttribute('data-level', runtimeStatus.state);
        tflRuntimeNote.textContent = runtimeStatus.detail || runtimeLabel;
      } else {
        tflRuntimeNote.hidden = true;
        tflRuntimeNote.textContent = '';
      }
    }
    if (typeof renderComposerQuotaSummary === 'function') {
      renderComposerQuotaSummary(lastComputedQuotaView, Date.now());
    }
    const oCacheInline = el('overflow-cache-val');
    if (oCacheInline) {
      oCacheInline.textContent = resolveSessionCacheHitDisplay();
    }
  }

  /**
   * 渲染每条助手回复与 Side Question 尾部的单行统计微徽标（受 showTurnFooterStats 控制）
   */
  function syncOverflowMenuMetrics() {
    try {
      const d = state.latest;
      const stale = state.requestError || (state.requestAt && Date.now() - state.requestAt > 20000);
      let pct = null;
      if (d?.exceeded) pct = 100;
      else if (d?.percent != null && !stale) pct = Math.min(100, Math.max(0, d.percent));
      else if (d?.actual != null && d?.budget && !stale) pct = Math.min(100, Math.max(0, (d.actual / d.budget) * 100));
      const oCtx = el('overflow-context-val');
      if (oCtx) oCtx.textContent = pct != null ? `${Math.round(pct)}%` : '--%';
      const oDetail = el('overflow-context-detail-val');
      if (oDetail) {
        const tl = state.sessionTimeline;
        const turnN = Array.isArray(tl?.turns) ? tl.turns.length : 0;
        const callN = Array.isArray(state.sessionCalls) ? state.sessionCalls.length : 0;
        oDetail.textContent = turnN > 0 ? `${turnN}轮` : (callN > 0 ? `${callN}次` : '--');
      }
      const oCache = el('overflow-cache-val');
      if (oCache) {
        oCache.textContent = resolveSessionCacheHitDisplay();
      }
      const oReq = el('overflow-requests-val');
      if (oReq) {
        const callN = Array.isArray(state.sessionCalls) ? state.sessionCalls.length : 0;
        oReq.textContent = callN > 0 ? String(callN) : '--';
      }
    } catch { }
  }

  function buildAuthoritativeMainTurns() {
    const tl = state.sessionTimeline;
    const routeLower = state.route ? String(state.route).toLowerCase() : '';
    const timelineMatchesRoute = !routeLower || !tl?.cascadeId || String(tl.cascadeId).toLowerCase() === routeLower;
    if (timelineMatchesRoute && Array.isArray(tl?.turns) && tl.turns.length > 0) {
      const validTurns = [];
      for (const turn of tl.turns) {
        if (!turn) continue;
        const tCalls = Array.isArray(turn.calls) ? turn.calls.filter(c => c && c.agentRole !== 'subagent') : [];
        if (tCalls.length > 0) {
          validTurns.push({
            turnKey: `turn-${turn.turnIndex ?? turn.stepIndex ?? validTurns.length}`,
            turnIndex: turn.turnIndex,
            stepIndex: turn.stepIndex,
            calls: tCalls
          });
        }
      }
      if (validTurns.length > 0) {
        return { source: 'timeline', turns: validTurns };
      }
    }
    const calls = (Array.isArray(state.sessionCalls) ? state.sessionCalls : []).filter(c => c && c.agentRole !== 'subagent');
    if (calls.length === 0) return { source: 'empty', turns: [] };
    if (typeof groupSessionCallsByTurns === 'function') {
      const grouped = groupSessionCallsByTurns([], calls, { cascadeId: state.route || null });
      const turns = (Array.isArray(grouped?.turns) ? grouped.turns : [])
        .filter(tr => Array.isArray(tr?.calls) && tr.calls.length > 0)
        .map((tr, idx) => ({
          turnKey: `fallback-${tr.turnIndex ?? idx}`,
          turnIndex: tr.turnIndex ?? idx + 1,
          stepIndex: tr.stepIndex ?? null,
          calls: tr.calls
        }));
      if (turns.length > 0) return { source: 'fallback', turns };
    }
    return {
      source: 'fallback',
      turns: [{ turnKey: `call-${calls[calls.length - 1]?.callId || 'latest'}`, turnIndex: 1, stepIndex: null, calls }]
    };
  }

  function desensitizeTurnCallId(callId) {
    const raw = String(callId || '').trim();
    if (!raw || raw === 'unknown') return '—';
    if (raw.length <= 12) return raw;
    return `${raw.slice(0, 4)}…${raw.slice(-4)}`;
  }

  const turnFooterScopeState = new Map();

  function renderTurnFooterStats() {
    try {
      if (typeof document?.querySelectorAll !== 'function') return;
      const existing = document.querySelectorAll('.ag-cm-turn-footer');
      const rawCalls = Array.isArray(state.sessionCalls) ? state.sessionCalls : [];
      if (!showTurnFooterStats || rawCalls.length === 0) {
        existing.forEach(n => n.remove?.());
        return;
      }
      const rawToolbars = Array.from(document.querySelectorAll('[data-testid="cascade-system-message-toolbar"], [data-testid="side-question-tab-conversation"] [data-testid="cascade-system-message-toolbar"]'));
      const seenTb = new Set();
      const mainToolbars = [];
      const sideToolbars = [];
      for (const tb of rawToolbars) {
        if (!tb || seenTb.has(tb)) continue;
        seenTb.add(tb);
        const isSide = Boolean(
          tb.closest?.('[data-testid="side-question-tab-conversation"], [data-side-question], .side-question-container')
          || tb.getAttribute?.('data-side-question') === 'true'
        );
        if (isSide) sideToolbars.push(tb);
        else mainToolbars.push(tb);
      }
      if (mainToolbars.length === 0 && sideToolbars.length === 0) {
        existing.forEach(n => n.remove?.());
        return;
      }

      const { source, turns } = buildAuthoritativeMainTurns();
      // 若主区回复条数多于已分段轮次数（或尚无时间线），后台静默拉取时间线做精确归属，绝不把 turns[0] 复制到每条回复
      if (mainToolbars.length > turns.length && source !== 'timeline' && state.route && !state.timelineLoading && !state.timelineError && typeof fetchSessionTimeline === 'function') {
        void fetchSessionTimeline(state.route, { force: false });
      }

      const cacheFn = typeof computeCacheHitSummary === 'function' ? computeCacheHitSummary : core?.computeCacheHitSummary;
      const boundTurnKeys = new Set();
      // 读写分离：在修改任何 DOM 节点前一次性批量读取工具栏宽度，消除 M 轮历史回复上的强制同步回流 (Layout Thrashing)
      const toolbarWidths = new Map();
      for (let i = 0; i < mainToolbars.length; i++) {
        const tb = mainToolbars[i];
        const row = tb.firstElementChild || tb;
        toolbarWidths.set(tb, Number(row.clientWidth || tb.clientWidth || 0));
      }
      for (let s = 0; s < sideToolbars.length; s++) {
        const tb = sideToolbars[s];
        const row = tb.firstElementChild || tb;
        toolbarWidths.set(tb, Number(row.clientWidth || tb.clientWidth || 0));
      }
      const applyFooterToToolbar = (tb, turnObj, forceFallbackScope = false) => {
        const row = tb.firstElementChild || tb;
        const removeOld = () => {
          const old = row.querySelector?.('.ag-cm-turn-footer') || tb.querySelector?.('.ag-cm-turn-footer');
          if (old) old.remove?.();
        };
        if (!turnObj || !Array.isArray(turnObj.calls) || turnObj.calls.length === 0) {
          removeOld();
          return;
        }
        const turnCalls = turnObj.calls;
        const lastCall = turnCalls[turnCalls.length - 1];
        if (!lastCall) {
          removeOld();
          return;
        }
        const turnKey = String(turnObj.turnKey || '');
        const isMultiCall = !forceFallbackScope && turnCalls.length > 1;
        const requestedScope = isMultiCall ? (turnFooterScopeState.get(turnKey) || 'turn') : 'request';
        const isTurnAggregate = requestedScope === 'turn';
        const activeCalls = isTurnAggregate ? turnCalls : [lastCall];
        const cs = cacheFn
          ? cacheFn(activeCalls)
          : (() => {
            const inp = activeCalls.reduce((a, c) => a + Math.max(0, Number(c?.inputTokens || 0)) + Math.max(0, Number(c?.cacheCreationInputTokens ?? 0)), 0);
            const cr = activeCalls.reduce((a, c) => a + Math.max(0, Number(c?.cacheReadTokens ?? c?.cacheTokens ?? 0)), 0);
            const outp = activeCalls.reduce((a, c) => a + Math.max(0, Number(c?.outputTokens || 0)), 0);
            const ti = inp + cr;
            return {
              hasRealUsageData: ti > 0 || outp > 0,
              uncachedInput: inp,
              cacheRead: cr,
              totalInput: ti,
              output: outp,
              cacheHitPct: ti > 0 ? Math.round((cr / ti) * 100) : null
            };
          })();

        const hasCalcUsage = Boolean(cs.hasConfirmedUsage || cs.hasRealUsageData);
        const rawHitPct = cs.hitPct ?? cs.cacheHitPct ?? null;
        const scopeLabel = isTurnAggregate ? t('turnFooter.scopeTurn') : t('turnFooter.scopeReq');
        const hitStr = rawHitPct !== null ? `${rawHitPct}%` : '—';
        const mName = lastCall.attributedModelLabel || lastCall.modelLabel || lastCall.model || '';
        const tpsNum = lastCall.streamingTps ?? lastCall.tps;
        const tpsStr = (tpsNum != null && Number.isFinite(Number(tpsNum)) && Number(tpsNum) > 0) ? `${Number(tpsNum).toFixed(0)} tok/s` : '';
        const inCompact = hasCalcUsage ? `In ${formatReqCompactTokens(cs.totalInput)}` : 'In —';
        const outCompact = hasCalcUsage ? `Out ${formatReqCompactTokens(cs.output)}` : 'Out —';
        const cacheCompact = `${t('turnFooter.cache')} ${hitStr}`;

        const rowW = toolbarWidths.has(tb) ? toolbarWidths.get(tb) : Number(row.clientWidth || tb.clientWidth || 0);
        let footerParts;
        if (rowW <= 0 || rowW >= 460) {
          footerParts = [scopeLabel, mName, inCompact, outCompact, cacheCompact, tpsStr];
        } else if (rowW >= 320) {
          footerParts = [scopeLabel, inCompact, outCompact, cacheCompact, tpsStr];
        } else if (rowW >= 245) {
          footerParts = [inCompact, outCompact, cacheCompact, tpsStr];
        } else if (rowW >= 205) {
          footerParts = [inCompact, cacheCompact, tpsStr];
        } else if (rowW >= 150) {
          footerParts = [inCompact, hitStr, tpsStr];
        } else {
          footerParts = tpsStr ? [inCompact, tpsStr] : [inCompact, hitStr];
        }
        const text = footerParts.filter(Boolean).join(' · ');

        let badge = row.querySelector?.('.ag-cm-turn-footer') || null;
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'ag-cm-turn-footer';
          badge.setAttribute('data-ag-turn-footer', '1');
          badge.setAttribute('role', 'button');
          badge.tabIndex = 0;
          row.prepend ? row.prepend(badge) : row.appendChild?.(badge);
        }
        badge.__turnObj = turnObj;
        badge.__forceFallback = forceFallbackScope;
        badge.__tb = tb;
        if (!badge.__agClickBound) {
          badge.__agClickBound = true;
          badge.addEventListener('click', (ev) => {
            ev.stopPropagation?.();
            const curObj = badge.__turnObj;
            if (!curObj || !Array.isArray(curObj.calls)) return;
            if (curObj.calls.length > 1) {
              const curScope = badge.getAttribute('data-scope') || 'turn';
              const nextScope = curScope === 'turn' ? 'request' : 'turn';
              const k = String(curObj.turnKey || '');
              if (k) turnFooterScopeState.set(k, nextScope);
              applyFooterToToolbar(badge.__tb || tb, curObj, badge.__forceFallback);
            } else {
              if (typeof openDashboardInRightPanel === 'function') void openDashboardInRightPanel();
            }
          });
          badge.addEventListener('dblclick', (ev) => {
            ev.stopPropagation?.();
            if (typeof openDashboardInRightPanel === 'function') void openDashboardInRightPanel();
          });
          badge.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault?.();
              ev.stopPropagation?.();
              badge.click();
            }
          });
        }
        // 脏检查幂等写入：数值不变时不重复改写 textContent 与 aria-label，避免唤醒 MutationObserver
        if (badge.textContent !== text) badge.textContent = text;
        const nextScope = isTurnAggregate ? 'turn' : 'request';
        if (badge.getAttribute('data-scope') !== nextScope) badge.setAttribute('data-scope', nextScope);
        if (badge.getAttribute('data-turn-key') !== turnKey) badge.setAttribute('data-turn-key', turnKey);
        const nextCallId = String(lastCall.callId || '');
        if (badge.getAttribute('data-call-id') !== nextCallId) badge.setAttribute('data-call-id', nextCallId);
        if (badge.getAttribute('data-multi-call') !== (isMultiCall ? 'true' : 'false')) {
          badge.setAttribute('data-multi-call', isMultiCall ? 'true' : 'false');
        }

        const tp = lastCall.timestamp ? formatReqTimeParts(lastCall) : null;
        const reqTimeStr = tp?.tooltip || tp?.text || (lastCall.date || '—');
        const safeCallId = desensitizeTurnCallId(lastCall.callId);
        const tipAction = isMultiCall ? t('turnFooter.tipMulti') : t('turnFooter.tipSingle');
        const titleLines = [
          `${scopeLabel}${isTurnAggregate ? ` · ${turnCalls.length} 次请求` : ''} · 模型: ${mName || '未知'}`,
          `请求 ID: ${safeCallId} · 时间: ${reqTimeStr}`,
          `未缓存输入: ${cs.uncachedInput.toLocaleString()} · 缓存读取: ${cs.cacheRead.toLocaleString()} · 总输入: ${cs.totalInput.toLocaleString()} · 命中 ${hitStr}`,
          `输出: ${cs.output.toLocaleString()}${tpsStr ? ` · 速度: ${tpsStr}` : ''}`,
          tipAction
        ];
        const nextTitle = titleLines.join('\n');
        if (badge.title !== nextTitle) badge.title = nextTitle;
        const nextAria = `${text}。${titleLines.slice(1).join('；')}`;
        if (badge.getAttribute('aria-label') !== nextAria) badge.setAttribute('aria-label', nextAria);
      };

      const M = mainToolbars.length;
      const T = turns.length;
      if (M > 0) {
        if (M <= T) {
          // DOM 仅挂载末尾 M 条已生成回复时，从时间线尾部一对一精确对齐
          const offset = T - M;
          for (let i = 0; i < M; i++) {
            const tr = turns[offset + i];
            const k = tr?.turnKey;
            if (!tr || (k && boundTurnKeys.has(k))) {
              applyFooterToToolbar(mainToolbars[i], null);
              continue;
            }
            if (k) boundTurnKeys.add(k);
            applyFooterToToolbar(mainToolbars[i], tr);
          }
        } else {
          // 缺历史轮次边界时仅匹配最后 T 条，前置未匹配条目绝不复用 turns[0]
          const startToolbarIdx = M - T;
          for (let i = 0; i < M; i++) {
            if (i < startToolbarIdx) {
              applyFooterToToolbar(mainToolbars[i], null);
              continue;
            }
            const tr = turns[i - startToolbarIdx];
            const k = tr?.turnKey;
            if (!tr || (k && boundTurnKeys.has(k))) {
              applyFooterToToolbar(mainToolbars[i], null);
              continue;
            }
            if (k) boundTurnKeys.add(k);
            applyFooterToToolbar(mainToolbars[i], tr);
          }
        }
      }

      if (sideToolbars.length > 0) {
        const latestCall = rawCalls[rawCalls.length - 1] || null;
        for (let s = 0; s < sideToolbars.length; s++) {
          if (s === sideToolbars.length - 1 && latestCall) {
            applyFooterToToolbar(sideToolbars[s], {
              turnKey: `side-${latestCall.callId || 'latest'}`,
              calls: [latestCall]
            }, true);
          } else {
            applyFooterToToolbar(sideToolbars[s], null);
          }
        }
      }
    } catch { }
  }


  function switchTokenView(v) {
    activeTokenView = v;
    if (typeof hidePopover === 'function') hidePopover();

    setPillActive(el('tok-view-tokens'), v === 'tokens');
    setPillActive(el('tok-view-models'), v === 'models');
    setPillActive(el('tok-view-cost'), v === 'cost');
    setPillActive(el('tok-view-requests'), v === 'requests');
    const costCard = el('cost-estimate-card');
    const modelView = el('model-usage-view');
    const reqView = el('requests-live-view');
    const tokensMain = el('tokens-main-view');
    const statCards = el('token-stat-cards');
    const titleTokens = el('panel-tokens-title');
    const pTokens = el('panel-tokens');

    if (costCard) {
      costCard.style.display = v === 'cost' ? 'block' : 'none';
      if (v === 'cost') costCard.style.animation = 'agFadeIn .18s cubic-bezier(0.16,1,0.3,1)';
    }
    if (modelView) {
      modelView.style.display = v === 'models' ? 'block' : 'none';
      if (v === 'models') {
        modelView.style.animation = 'agFadeIn .18s cubic-bezier(0.16,1,0.3,1)';
        renderModelUsageView();
      }
    }
    if (reqView) {
      reqView.style.display = v === 'requests' ? 'flex' : 'none';
      if (v === 'requests') {
        reqView.style.animation = 'agFadeIn .18s cubic-bezier(0.16,1,0.3,1)';
        renderRequestsLiveView({ force: true });
        if (!lastHistorySync || (Date.now() - lastHistorySync) > 5000) {
          lastRequestsLiveSyncAt = Date.now();
          void syncTokenHistoryFromHost(false);
        }
      }
    }
    if (tokensMain) {
      tokensMain.style.display = v === 'tokens' ? 'block' : 'none';
      if (v === 'tokens') {
        tokensMain.style.animation = 'agFadeIn .18s cubic-bezier(0.16,1,0.3,1)';
        renderActiveHeatView();
      }
    }
    if (statCards) statCards.style.display = v === 'tokens' ? 'grid' : 'none';
    if (titleTokens) {
      titleTokens.textContent = v === 'cost'
        ? t('tokens.titleCost')
        : v === 'models'
          ? t('tokens.titleModels')
          : v === 'requests'
            ? t('tokens.titleRequests')
            : t('tokens.title');
    }

    if (pTokens) {
      const isCompact = v === 'cost' && !costDetailsExpanded;
      const isWideRequests = v === 'requests';
      pTokens.classList?.toggle?.('cost-compact-view', isCompact);
      pTokens.classList?.toggle?.('requests-wide-view', isWideRequests);
      let curCls = pTokens.getAttribute?.('class') || '';
      if (isCompact) {
        if (!curCls.includes('cost-compact-view')) curCls = (curCls + ' cost-compact-view').trim();
      } else {
        curCls = curCls.replace(/\bcost-compact-view\b/g, '').trim();
      }
      if (isWideRequests) {
        if (!curCls.includes('requests-wide-view')) curCls = (curCls + ' requests-wide-view').trim();
      } else {
        curCls = curCls.replace(/\brequests-wide-view\b/g, '').trim();
      }
      pTokens.setAttribute?.('class', curCls);
    }
    positionFloatingPanels();
    syncPanelPickerActiveState();
    if (state.orbLinkedPanel && typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
  }
  el('tok-view-tokens')?.addEventListener('click', () => switchTokenView('tokens'));
  el('tok-view-models')?.addEventListener('click', () => switchTokenView('models'));
  el('tok-view-cost')?.addEventListener('click', () => switchTokenView('cost'));
  el('tok-view-requests')?.addEventListener('click', () => switchTokenView('requests'));
  el('req-filter-all')?.addEventListener('click', () => { reqLogStatusFilter = 'all'; reqLogPageLimit = 50; renderRequestsLiveView({ force: true }); });
  el('req-filter-success')?.addEventListener('click', () => { reqLogStatusFilter = 'success'; reqLogPageLimit = 50; renderRequestsLiveView({ force: true }); });
  el('req-filter-error')?.addEventListener('click', () => { reqLogStatusFilter = 'error'; reqLogPageLimit = 50; renderRequestsLiveView({ force: true }); });
  el('req-sort-bar')?.addEventListener('click', (e) => {
    const btn = e?.target?.closest?.('[data-req-sort]') || (e?.target?.getAttribute?.('data-req-sort') ? e.target : null);
    const sortVal = btn?.getAttribute?.('data-req-sort');
    if (sortVal && ['time_desc', 'tokens_desc', 'cost_desc', 'duration_desc', 'speed_desc'].includes(sortVal)) {
      reqLogSortBy = sortVal;
      reqLogPageLimit = 50;
      renderRequestsLiveView({ force: true });
    }
  });
  el('btn-req-live-more')?.addEventListener('click', () => { reqLogPageLimit = (Number(reqLogPageLimit) || 50) + 50; renderRequestsLiveView({ force: true }); });
  el('btn-req-live-refresh')?.addEventListener('click', () => {
    lastRequestsLiveSyncAt = Date.now();
    renderRequestsLiveView({ force: true });
    void syncTokenHistoryFromHost(true);
  });
  el('model-period-7d')?.addEventListener('click', () => {
    modelUsagePeriodDays = 7;
    modelUsageOffsetDays = 0;
    renderModelUsageView();
  });
  el('model-period-30d')?.addEventListener('click', () => {
    modelUsagePeriodDays = 30;
    modelUsageOffsetDays = 0;
    renderModelUsageView();
  });
  el('model-group-model')?.addEventListener('click', () => {
    modelUsageGroupBy = 'model';
    renderModelUsageView();
  });
  el('model-group-variant')?.addEventListener('click', () => {
    modelUsageGroupBy = 'variant';
    renderModelUsageView();
  });
  el('model-metric-total')?.addEventListener('click', () => {
    modelUsageMetric = 'total';
    renderModelUsageView();
  });
  el('model-metric-nocache')?.addEventListener('click', () => {
    modelUsageMetric = 'noCache';
    renderModelUsageView();
  });
  el('model-scale-mixed')?.addEventListener('click', () => {
    modelUsageScaleMode = 'mixed';
    renderModelUsageView();
  });
  el('model-scale-linear')?.addEventListener('click', () => {
    modelUsageScaleMode = 'linear';
    renderModelUsageView();
  });
  el('model-toggle-unattr')?.addEventListener('click', () => {
    modelUsageHideUnattr = !modelUsageHideUnattr;
    renderModelUsageView();
  });
  el('btn-model-win-prev')?.addEventListener('click', () => {
    modelUsageOffsetDays += modelUsagePeriodDays;
    renderModelUsageView();
  });
  el('btn-model-win-next')?.addEventListener('click', () => {
    modelUsageOffsetDays = Math.max(0, modelUsageOffsetDays - modelUsagePeriodDays);
    renderModelUsageView();
  });

  function syncQuotaWindowModeUi() {
    const seg = el('quota-mode-segmented');
    if (seg) {
      for (const btn of Array.from(seg.children || [])) {
        const mode = btn.getAttribute?.('data-quota-window-mode');
        const active = mode === quotaBadgeWindowMode;
        btn.classList?.toggle?.('active', active);
        btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      }
    }
  }

  function setQuotaBadgeWindowMode(mode, opts = {}) {
    const next = VALID_QUOTA_WINDOW_MODES.includes(mode) ? mode : 'auto';
    quotaBadgeWindowMode = next;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ag_quota_badge_window_mode', next);
    } catch { }
    syncQuotaWindowModeUi();
    if (typeof renderQuotaBoard === 'function') {
      renderQuotaBoard(Date.now(), { animate: false });
    }
    if (opts.persist !== false && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({ quotaBadgeWindowMode: next });
    }
    return quotaBadgeWindowMode;
  }

  function cycleQuotaBadgeWindowMode() {
    const idx = VALID_QUOTA_WINDOW_MODES.indexOf(quotaBadgeWindowMode);
    const next = VALID_QUOTA_WINDOW_MODES[(idx + 1) % VALID_QUOTA_WINDOW_MODES.length];
    return setQuotaBadgeWindowMode(next, { persist: true });
  }

  el('badge-quota')?.addEventListener('click', e => {
    if (e?.altKey || e?.detail === 0) {
      e?.preventDefault?.();
      toggleQuota('badge-quota');
      return;
    }
    cycleQuotaBadgeWindowMode();
  });
  let badgeLongPressTimer = null;
  let badgeLongPressTriggered = false;
  const clearBadgeLongPress = () => {
    if (badgeLongPressTimer) {
      clearTimeout(badgeLongPressTimer);
      badgeLongPressTimer = null;
    }
  };
  el('badge').addEventListener('click', (e) => {
    if (badgeLongPressTriggered) {
      badgeLongPressTriggered = false;
      return;
    }
    if (radialTopbarEnabled) {
      e?.stopPropagation?.();
      toggleRadialMenu('topbar', el('badge'));
      return;
    }
    toggleContext('badge');
  });
  el('badge-speed')?.addEventListener('click', () => toggleContext('badge-speed'));
  el('badge-tokens').addEventListener('click', () => toggleTokens('badge-tokens'));
  el('badge-overflow')?.addEventListener('click', toggleOverflowMenu);

  // 紧凑面板切换选择器事件：点击切换当前面板不关闭右栏/重置会话；键盘方向键可导航
  el('overflow-quota-btn')?.addEventListener('click', () => switchPanelFromPicker('quota'));
  el('overflow-context-btn')?.addEventListener('click', () => switchPanelFromPicker('context'));
  el('overflow-context-detail-btn')?.addEventListener('click', () => switchPanelFromPicker('context_detail'));
  el('overflow-speed-btn')?.addEventListener('click', () => switchPanelFromPicker('speed'));
  el('overflow-tokens-btn')?.addEventListener('click', () => switchPanelFromPicker('tokens'));
  el('overflow-requests-btn')?.addEventListener('click', () => switchPanelFromPicker('requests'));
  el('overflow-cache-btn')?.addEventListener('click', () => switchPanelFromPicker('cache'));
  el('overflow-show-orb-btn')?.addEventListener('click', () => {
    setRadialOrbHidden(false, { persist: true });
    closePanelPicker();
  });

  const overflowMenuEl = el('overflow-menu');
  if (overflowMenuEl) {
    overflowMenuEl.addEventListener('mouseenter', () => {
      cancelClosePanelPicker();
      hideContextTooltip();
    });
    overflowMenuEl.addEventListener('mouseleave', () => scheduleClosePanelPicker());
    overflowMenuEl.addEventListener('focusin', () => cancelClosePanelPicker());
    overflowMenuEl.addEventListener('focusout', () => scheduleClosePanelPicker(120));
    overflowMenuEl.addEventListener('keydown', (e) => {
      const items = Array.from(overflowMenuEl.children || []).filter(n => !n.hidden);
      if (!items.length) return;
      const curIdx = items.findIndex(n => n === shadow.activeElement || n === document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault?.();
        const nextIdx = curIdx >= 0 ? (curIdx + 1) % items.length : 0;
        items[nextIdx]?.focus?.();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault?.();
        const prevIdx = curIdx > 0 ? curIdx - 1 : items.length - 1;
        items[prevIdx]?.focus?.();
      }
    });
  }

  for (const pickerTriggerId of ['badge-quota', 'badge-overflow', 'badge-dock-wake']) {
    const triggerEl = el(pickerTriggerId);
    if (!triggerEl) continue;
    triggerEl.addEventListener('mouseenter', () => {
      hideContextTooltip();
      openPanelPicker(pickerTriggerId, { viaHover: true });
    });
    triggerEl.addEventListener('mouseleave', () => scheduleClosePanelPicker());
    triggerEl.addEventListener('focus', () => {
      if (!canOpenPickerOnFocus(triggerEl)) return;
      hideContextTooltip();
      openPanelPicker(pickerTriggerId);
    });
    triggerEl.addEventListener('blur', () => scheduleClosePanelPicker(120));
  }
  el('close').addEventListener('click', () => showPanel('none'));
  el('close-tokens')?.addEventListener('click', () => showPanel('none'));
  el('close-quota')?.addEventListener('click', () => showPanel('none'));
  el('badge-quota')?.addEventListener('contextmenu', e => {
    e.preventDefault();
    e.stopPropagation();
    toggleQuota('badge-quota');
  });

  // 输入框紧凑状态条 (Composer Status Bar) 交互事件：四组全部恢复交互、点击首帧直达（二次点击关闭）与顶层居中悬停缩略卡
  const csbSpeedBtn = el('csb-group-speed');
  const csbTokensBtn = el('csb-group-tokens');
  const csbStatusBtn = el('csb-group-status');
  const csbContextBtn = el('csb-group-context');
  const csbQuotaBtn = el('csb-group-quota');
  const tflCard = el('token-five-line-card');

  const miniCardSpeed = el('csb-card-speed');
  const miniCardTokens = el('csb-card-tokens');
  const miniCardContext = el('csb-card-context');
  const miniCardQuota = el('csb-card-quota');

  const allCsbMiniCards = [miniCardSpeed, miniCardTokens, miniCardContext, miniCardQuota];

  const closeAllCsbMiniCards = () => {
    for (const mc of allCsbMiniCards) {
      if (!mc) continue;
      mc.hidden = true;
      mc.classList?.remove?.('is-active');
      if (mc.style) {
        mc.style.display = 'none';
        mc.style.pointerEvents = 'none';
      }
    }
    if (tflCard) {
      tflCard.hidden = true;
      if (tflCard.style) {
        tflCard.style.display = 'none';
        tflCard.style.pointerEvents = 'none';
      }
    }
    csbTokensBtn?.setAttribute?.('aria-expanded', 'false');
    csbStatusBtn?.setAttribute?.('aria-expanded', 'false');
    csbSpeedBtn?.setAttribute?.('aria-expanded', 'false');
    csbContextBtn?.setAttribute?.('aria-expanded', 'false');
    csbQuotaBtn?.setAttribute?.('aria-expanded', 'false');
    // 收起浮卡后恢复宿主层叠高度，避免长期顶在最上层挡住宿主弹层
    try {
      syncHostStackingElevation(Boolean(isAnyPanelOpen()
        || (el('overflow-menu') && !el('overflow-menu').hidden)
        || state.radialMenuOpen));
    } catch { }
  };

  const isSessionEmptyNow = () => {
    const turnsTxt = el('csb-speed-text')?.textContent || '';
    const tokensTxt = el('csb-tokens-text')?.textContent || '';
    const ctxTxt = el('csb-context-text')?.textContent || '';
    const hasRealUsage = Boolean(state.sessionCalls?.length || state.tokenUsage?.used || state.sessionStats?.usedTokens);
    const isBlank = (!turnsTxt || turnsTxt.includes('—')) && (!tokensTxt || tokensTxt.includes('—')) && (!ctxTxt || ctxTxt.includes('--%'));
    return !hasRealUsage && isBlank;
  };

  /**
   * 右侧辅助栏展开时的有效右边界：优先避开辅助栏真实左边界，宽度不足则回退到视口右缘
   */
  const resolveCsbAuxRightBound = () => {
    const screenW = (typeof window !== 'undefined' && window.innerWidth) || 1280;
    let bound = screenW - 8;
    try {
      const seen = new Set();
      const nodes = [];
      const q = document.querySelectorAll?.('[data-side-panel-open], [data-aux-pane-open], [data-side-panel-focus-scope]');
      for (const node of q || []) nodes.push(node);
      nodes.push(host);
      for (const node of nodes) {
        if (!node || seen.has(node)) continue;
        seen.add(node);
        const r = node.getBoundingClientRect?.();
        if (!r || !(r.width > 0) || !(r.height > 0)) continue;
        // 只有贴右缘且宽度不超过视口一半的窄列才视为右侧辅助栏
        if (r.width >= screenW * 0.55) continue;
        if (r.right < screenW - 24) continue;
        bound = Math.min(bound, Math.floor(r.left) - 8);
      }
    } catch { }
    return bound;
  };

  const positionCsbMiniCard = (card, anchor) => {
    if (!card || !anchor || typeof anchor.getBoundingClientRect !== 'function') return;
    try {
      const rect = anchor.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      // 顶层抬升：底栏浮卡必须永远高于右侧辅助栏与任何宿主面板
      syncHostStackingElevation(true);
      const anchorCenter = rect.left + rect.width / 2;
      const screenW = (typeof window !== 'undefined' && window.innerWidth) || 1280;
      const available = resolveCsbAuxRightBound();
      let rightBound = available;
      // 辅助栏左侧空间放不下整张浮卡时，回退到视口右缘，靠顶层 z-index 保证不被盖住
      if (rightBound - 8 < 120) rightBound = screenW - 8;
      const cardW = Math.min(228, Math.max(0, rightBound - 16));
      const idealX = anchorCenter - cardW / 2;
      const clampMin = 8;
      const clampMax = Math.max(clampMin, rightBound - cardW);
      const clampedX = Math.max(clampMin, Math.min(clampMax, idealX));
      const screenH = (typeof window !== 'undefined' && window.innerHeight) || 800;
      const bottomY = Math.max(8, screenH - rect.top + 8);
      card.style.left = `${Math.round(clampedX)}px`;
      card.style.bottom = `${Math.round(bottomY)}px`;
      card.style.right = 'auto';
      card.style.maxWidth = `${cardW}px`;
      // 记录夹紧偏移供实机与单测核对中心偏差
      card.setAttribute?.('data-csb-clamped', Math.abs(clampedX - idealX) > 0.5 ? 'true' : 'false');
      card.setAttribute?.('data-csb-right-bound', String(Math.round(rightBound)));
      card.hidden = false;
      card.classList?.add?.('is-active');
      if (card.style) {
        card.style.display = '';
        card.style.pointerEvents = 'none';
      }
    } catch { }
  };

  const updateAndShowCsbMiniCard = (type, anchor) => {
    if (enforceMarketplaceAvoidance()) return;
    closeAllCsbMiniCards();
    const isEmpty = isSessionEmptyNow();

    if (type === 'speed') {
      const card = miniCardSpeed;
      if (!card) return;
      const speedValEl = el('csb-card-speed-val');
      const speedTtftEl = el('csb-card-speed-ttft');
      const speedDurationEl = el('csb-card-speed-duration');
      const speedCandidate = state.lastSpeedEval?.tps
        ?? state.lastSpeedEval?.streamingTps
        ?? state.liveSpeed?.tps
        ?? state.latest?.speed?.tps
        ?? state.speedOverrideForTest?.tps
        ?? null;
      const hasSpeedVal = speedCandidate !== null && speedCandidate !== undefined && Number.isFinite(Number(speedCandidate)) && Number(speedCandidate) >= 0;
      const remoteSpeedText = !hasSpeedVal && state.lastSpeedEval?.phase === 'remote_unavailable'
        ? (state.lastSpeedEval?.badge?.text || '远程对话')
        : '—';
      if (speedValEl) speedValEl.textContent = hasSpeedVal ? `${Number(speedCandidate).toFixed(0)} tok/s` : remoteSpeedText;
      const ttftCandidate = state.lastSpeedEval?.ttftSec ?? state.liveSpeed?.ttftSec ?? state.latest?.speed?.ttftSec ?? null;
      if (speedTtftEl) speedTtftEl.textContent = (ttftCandidate != null && Number.isFinite(Number(ttftCandidate))) ? `${Number(ttftCandidate).toFixed(2)}s` : '—';
      const durationCandidate = state.lastSpeedEval?.durationSec ?? state.liveSpeed?.durationSec ?? state.latest?.speed?.durationSec ?? null;
      if (speedDurationEl) speedDurationEl.textContent = (durationCandidate != null && Number.isFinite(Number(durationCandidate))) ? `${Number(durationCandidate).toFixed(1)}s` : '—';
      positionCsbMiniCard(card, anchor);
      anchor.setAttribute?.('aria-expanded', 'true');
    } else if (type === 'tokens') {
      const card = miniCardTokens;
      if (!card) return;
      const csSummary = computeSessionCacheHitSummarySafe(state.sessionCalls);
      const tokensTotalEl = el('csb-card-tokens-total');
      const tokensHitEl = el('csb-card-tokens-hit');
      const tokensRwEl = el('csb-card-tokens-rw');
      if (tokensTotalEl) tokensTotalEl.textContent = csSummary.hasRealUsageData ? `${formatReqCompactTokens(csSummary.grandTotal)} tok` : '—';
      if (tokensHitEl) tokensHitEl.textContent = csSummary.cacheHitPct !== null ? `${csSummary.cacheHitPct}%` : '—';
      if (tokensRwEl) tokensRwEl.textContent = csSummary.hasRealUsageData
        ? [t('composer.card.segRead', { val: formatReqCompactTokens(csSummary.cacheRead) }),
          t('composer.card.segFresh', { val: formatReqCompactTokens(csSummary.uncachedInput) })].join(' · ')
        : (isEmpty ? t('composer.card.emptySessionHint') : '—');
      positionCsbMiniCard(card, anchor);
      anchor.setAttribute?.('aria-expanded', 'true');
    } else if (type === 'context') {
      const card = miniCardContext;
      if (!card) return;
      const rawUsed = state.latest?.actual ?? state.latest?.postCompactEstimate ?? state.latest?.estimate ?? state.sessionStats?.usedTokens ?? state.tokenUsage?.used ?? null;
      const usedTok = rawUsed !== null && rawUsed !== undefined && Number.isFinite(Number(rawUsed)) && Number(rawUsed) >= 0 ? Number(rawUsed) : null;
      const rawLimit = state.latest?.budget ?? state.sessionStats?.limitTokens ?? state.tokenUsage?.limit ?? null;
      const limitTok = rawLimit !== null && rawLimit !== undefined && Number.isFinite(Number(rawLimit)) && Number(rawLimit) > 0 ? Number(rawLimit) : null;
      const usageEl = el('csb-card-context-usage');
      const remainEl = el('csb-card-context-remain');
      if (usageEl) usageEl.textContent = `${usedTok !== null ? formatReqCompactTokens(usedTok) : '—'} / ${limitTok !== null ? formatReqCompactTokens(limitTok) : '—'}`;
      if (remainEl) remainEl.textContent = (usedTok !== null && limitTok !== null) ? `${formatReqCompactTokens(Math.max(0, limitTok - usedTok))}` : '—';
      positionCsbMiniCard(card, anchor);
      anchor.setAttribute?.('aria-expanded', 'true');
    } else if (type === 'quota') {
      const card = miniCardQuota;
      if (!card) return;
      const qMainEl = el('csb-card-quota-main');
      const qOthersEl = el('csb-card-quota-others');
      const view = lastComputedQuotaView;
      const coreLib = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : (globalThis.__AGContextMeterCore || null);
      const fmtPct = f => (coreLib?.formatQuotaPercentText ? coreLib.formatQuotaPercentText(f) : `${Math.round(Number(f) * 100)}%`);
      const pairFn = typeof resolveQuotaWindowBucketPair === 'function' ? resolveQuotaWindowBucketPair : coreLib?.resolveQuotaWindowBucketPair;
      const pools = Array.isArray(view?.pools) ? view.pools : [];
      // 与底栏 #csb-group-quota 完全复用同一套已解析池与窗口配对，杜绝取数分裂
      const mainPool = (view?.currentModel?.poolKey
        ? pools.find(p => p.poolKey === view.currentModel.poolKey)
        : null) || pools[0] || null;
      const nowMs = Date.now();
      const describeBucket = (label, bucket) => {
        if (!bucket) return '';
        const frac = Number(bucket.remainingFraction);
        const pctText = Number.isFinite(frac) ? fmtPct(frac) : '';
        const countdown = Number.isFinite(bucket.resetAtMs) ? formatCountdownMsCompact(bucket.resetAtMs - nowMs) : '';
        return [label, pctText, countdown].filter(Boolean).join(' ');
      };
      if (qMainEl) {
        if (!mainPool) {
          qMainEl.textContent = '—';
        } else if (mainPool.noPermission) {
          qMainEl.textContent = t('quota.short.no_permission');
        } else {
          const pair = pairFn ? pairFn(mainPool.buckets || []) : { bucket5h: null, bucket7d: null };
          const parts = [
            describeBucket('5h', pair.bucket5h),
            describeBucket('7d', pair.bucket7d)
          ].filter(Boolean);
          qMainEl.textContent = parts.length ? parts.join(' · ') : '—';
        }
      }
      if (qOthersEl) {
        const others = pools.filter(p => p && p !== mainPool);
        const summaries = others.slice(0, 3).map(p => {
          const name = String(p.label || p.displayName || p.poolLabel || p.poolKey || '').trim();
          if (p.noPermission) return [name, t('quota.short.no_permission')].filter(Boolean).join(' ');
          const pair = pairFn ? pairFn(p.buckets || []) : { bucket5h: null, bucket7d: null };
          const bucket = pair.bucket7d || pair.bucket5h;
          const frac = Number(bucket?.remainingFraction);
          return [name, Number.isFinite(frac) ? fmtPct(frac) : ''].filter(Boolean).join(' ');
        }).filter(Boolean);
        if (others.length > 3) summaries.push(`+${others.length - 3}`);
        qOthersEl.textContent = summaries.length ? summaries.join(' · ') : '—';
      }
      positionCsbMiniCard(card, anchor);
      anchor.setAttribute?.('aria-expanded', 'true');
    }
  };

  // 绑定四组悬停与点击直达
  if (csbSpeedBtn) {
    csbSpeedBtn.title = '';
    csbSpeedBtn.addEventListener('mouseenter', () => updateAndShowCsbMiniCard('speed', csbSpeedBtn));
    csbSpeedBtn.addEventListener('mouseleave', closeAllCsbMiniCards);
    csbSpeedBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      closeAllCsbMiniCards();
      const opened = openContextSessionPanel('csb-group-speed', { toggleWhenSameAnchor: true });
      if (opened && typeof revealAndScrollToCockpitWidget === 'function') {
        revealAndScrollToCockpitWidget('timing-speed', { flash: true });
      }
    });
  }

  if (csbTokensBtn) {
    csbTokensBtn.title = '';
    csbTokensBtn.addEventListener('mouseenter', () => updateAndShowCsbMiniCard('tokens', csbTokensBtn));
    csbTokensBtn.addEventListener('mouseleave', closeAllCsbMiniCards);
    csbTokensBtn.addEventListener('focus', () => updateAndShowCsbMiniCard('tokens', csbTokensBtn));
    csbTokensBtn.addEventListener('blur', closeAllCsbMiniCards);
    csbTokensBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      closeAllCsbMiniCards();
      openRequestsLivePanel('csb-group-tokens', { toggleWhenSameAnchor: true });
    });
  }

  if (csbStatusBtn) {
    csbStatusBtn.title = '';
    csbStatusBtn.addEventListener('mouseenter', () => updateAndShowCsbMiniCard('tokens', csbStatusBtn));
    csbStatusBtn.addEventListener('mouseleave', closeAllCsbMiniCards);
    csbStatusBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      closeAllCsbMiniCards();
      openRequestsLivePanel('csb-group-tokens', { toggleWhenSameAnchor: true });
    });
  }

  if (csbContextBtn) {
    csbContextBtn.title = '';
    csbContextBtn.addEventListener('mouseenter', () => updateAndShowCsbMiniCard('context', csbContextBtn));
    csbContextBtn.addEventListener('mouseleave', closeAllCsbMiniCards);
    csbContextBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      closeAllCsbMiniCards();
      if (radialBottombarEnabled) {
        toggleRadialMenu('bottombar', csbContextBtn);
      } else {
        openContextSessionPanel('csb-group-context', { toggleWhenSameAnchor: true });
      }
    });
  }

  if (csbQuotaBtn) {
    csbQuotaBtn.title = '';
    csbQuotaBtn.addEventListener('mouseenter', () => updateAndShowCsbMiniCard('quota', csbQuotaBtn));
    csbQuotaBtn.addEventListener('mouseleave', closeAllCsbMiniCards);
    csbQuotaBtn.addEventListener('click', (e) => {
      e?.stopPropagation?.();
      closeAllCsbMiniCards();
      const pQuota = el('panel-quota');
      const isCurrentQuota = pQuota && !pQuota.hidden;
      if (isCurrentQuota) {
        showPanel('none');
      } else {
        showPanel('quota');
      }
    });
  }

  // 全局收起监听
  const onCsbEscKey = (e) => {
    if (e?.key === 'Escape') closeAllCsbMiniCards();
  };
  const onCsbOutsideClick = (e) => {
    closeAllCsbMiniCards();
  };
  if (typeof shadow?.addEventListener === 'function') {
    shadow.addEventListener('click', onCsbOutsideClick);
    activeDisposers.add(() => shadow?.removeEventListener?.('click', onCsbOutsideClick));
  }
  if (typeof document?.addEventListener === 'function') {
    document.addEventListener('keydown', onCsbEscKey);
    document.addEventListener('click', onCsbOutsideClick);
    activeDisposers.add(() => {
      document?.removeEventListener?.('keydown', onCsbEscKey);
      document?.removeEventListener?.('click', onCsbOutsideClick);
    });
  }

  // 上下文圆环悬停/聚焦/长按：未开面板时兼顾三层气泡与面板选择器，长按 >= 420ms 直达上下文详情与历史
  el('badge').addEventListener('pointerdown', (e) => {
    if (e?.button && e.button !== 0) return;
    if (enforceMarketplaceAvoidance()) return;
    badgeLongPressTriggered = false;
    clearBadgeLongPress();
    if (state.radialMenuOpen || state.radialClosing) return;
    badgeLongPressTimer = setTimeout(() => {
      badgeLongPressTimer = null;
      if (enforceMarketplaceAvoidance() || state.radialMenuOpen || state.radialClosing) return;
      badgeLongPressTriggered = true;
      activePickerAnchorId = 'badge';
      switchPanelFromPicker('context_detail');
    }, 420);
  });
  for (const upEvt of ['pointerup', 'pointercancel', 'mouseleave']) {
    el('badge').addEventListener(upEvt, clearBadgeLongPress);
  }
  el('badge').addEventListener('mouseenter', () => {
    if (enforceMarketplaceAvoidance()) return;
    if (state.radialMenuOpen || state.radialClosing) return;
    if (radialTopbarEnabled) {
      if (!isAnyPanelOpen()) showContextTooltip();
      return;
    }
    openPanelPicker('badge', { viaHover: true });
    if (!isAnyPanelOpen()) {
      showContextTooltip();
    }
  });
  el('badge').addEventListener('mouseleave', () => {
    hideContextTooltip();
    scheduleClosePanelPicker();
  });
  el('badge').addEventListener('focus', () => {
    if (enforceMarketplaceAvoidance()) return;
    if (state.radialMenuOpen || state.radialClosing) return;
    if (Date.now() < suppressFocusPickerUntil) return;
    if (radialTopbarEnabled) {
      if (!isAnyPanelOpen()) showContextTooltip();
      return;
    }
    if (!canOpenPickerOnFocus(el('badge'))) return;
    openPanelPicker('badge');
    if (!isAnyPanelOpen()) showContextTooltip();
  });
  el('badge').addEventListener('blur', () => {
    hideContextTooltip();
    scheduleClosePanelPicker(120);
  });

  el('theme-toggle')?.addEventListener('click', cycleTheme);
  el('theme-toggle-tokens')?.addEventListener('click', cycleTheme);
  el('badge').addEventListener('contextmenu', e => { e.preventDefault(); cycleTheme(); });
  el('badge-tokens').addEventListener('contextmenu', e => { e.preventDefault(); cycleTheme(); });
  el('badge-speed')?.addEventListener('contextmenu', e => { e.preventDefault(); cycleTheme(); });

  // =========================================================================
  // 模块 3: 上下文面板视图、设置视图与重启确认
  // =========================================================================
  const paneSession = el('pane-ctx-session');
  const paneSettings = el('pane-ctx-settings');
  const btnCtxSettings = el('btn-ctx-settings');
  const btnCtxSettingsBack = el('btn-ctx-settings-back');

  const globalRestartModal = el('global-restart-modal');
  const modalRestartTitle = el('modal-restart-title');
  const modalRestartText = el('modal-restart-text');
  const modalRestartFeedback = el('modal-restart-feedback');
  const btnModalRestartCancel = el('btn-modal-restart-cancel');
  const btnModalRestartConfirm = el('btn-modal-restart-confirm');

  const CTX_ACTIVE_TAB_KEY = 'ag_ctx_active_tab';

  activeContextTab = 'session';
  try {
    const savedTab = localStorage?.getItem(CTX_ACTIVE_TAB_KEY);
    if (savedTab && savedTab !== 'session') {
      try { localStorage?.setItem(CTX_ACTIVE_TAB_KEY, 'session'); } catch { }
    }
  } catch { }
  isContextSettingsView = false;

  let activeSessionModelKey = null;
  let activeSessionProductKey = null;
  let activeSessionEffort = null;
  let activeSessionModelLabel = null;
  let activeSessionEffortUnknown = false;
  let activeSessionModelUnknown = false;
  let activeSessionModelRole = null;
  let activeSessionModelConfirmed = false;
  let needsRestartAfterApply = false;
  let pendingUpdateRestart = false;
  let restartTimeoutTimer = null;
  let hostSupportsRestart = true;

  function formatKShort(tokens) {
    const n = Number(tokens);
    if (!Number.isFinite(n) || n <= 0) return '—';
    if (typeof formatTokensK === 'function') return formatTokensK(n);
    return short(n);
  }

  function formatMonthDayTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  }

  function formatEffortZh(effort) {
    if (!effort) return '';
    if (typeof formatEffortLabel === 'function') return formatEffortLabel(effort, 'zh-CN');
    return String(effort);
  }

  /**
   * 合并模型产品名与档位后缀，严格剥离尾部重复档位括号，避免出现 "(High) (High)"。
   */
  function formatProductDisplayWithEffort(rawLabel, explicitEffort = null) {
    const text = String(rawLabel || '').trim();
    const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
    if (core && typeof core.splitModelDisplayAndEffort === 'function') {
      const split = core.splitModelDisplayAndEffort(text, explicitEffort || null);
      const base = split.baseLabel || text;
      const eff = explicitEffort || split.effort;
      if (!eff) return base;
      const effDisp = formatEffortZh(eff);
      if (!effDisp) return base;
      return `${base} (${effDisp})`;
    }
    if (!explicitEffort) return text;
    const effDisp = formatEffortZh(explicitEffort);
    if (!effDisp) return text;
    const low = text.toLowerCase();
    const rawEff = String(explicitEffort).trim().toLowerCase();
    if (low.endsWith(`(${rawEff})`) || low.endsWith(`(${effDisp.toLowerCase()})`)) {
      return text;
    }
    return `${text} (${effDisp})`;
  }

  function groupProductSafe(input) {
    if (typeof groupModelProduct === 'function') return groupModelProduct(input || {});
    const rawId = String(input?.modelId || input?.label || 'unknown').trim();
    const low = rawId.toLowerCase();
    const vendor = low.includes('claude') ? 'Anthropic' : (low.includes('gpt') || low.includes('o1') || low.includes('o3')) ? 'OpenAI' : (low.includes('gemini') ? 'Google' : '其他');
    return { productKey: low, productLabel: input?.label || rawId, vendor, effort: input?.effort || null };
  }

  function resolveStableModelKeyClient(rawOrLatest) {
    if (!rawOrLatest) return null;
    if (typeof resolveStableModelId === 'function') {
      const resolved = resolveStableModelId(rawOrLatest, state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || []);
      if (resolved) return resolved;
    }
    if (typeof rawOrLatest === 'string') {
      const s = rawOrLatest.trim().toLowerCase();
      return s || null;
    }
    const str = String(rawOrLatest.modelId || rawOrLatest.modelRaw || rawOrLatest.model || '').trim().toLowerCase();
    return str || null;
  }

  // =========================================================================
  // 官方模型选择器识别与多通道只读请求观察器（仅用于 /compact 与状态同步，不篡改请求）
  // =========================================================================
  let lastDecoratorDispatchHint = null;

  /**
   * 仅从宿主真实输入框选择器读取当前选中模型（严格排除插件自身 #ag-context-meter DOM）
   * 兼容多分屏焦点优先、角色/规划器前缀、M537/M667/M668/M669/M681、已知模型未知档位与完全未知模型
   */
  function extractHostSelectedModel() {
    if (typeof document === 'undefined') return null;
    const triggers = typeof document.querySelectorAll === 'function'
      ? Array.from(document.querySelectorAll('[data-testid="model-selector-trigger"]'))
      : (typeof document.querySelector === 'function' ? [document.querySelector('[data-testid="model-selector-trigger"]')].filter(Boolean) : []);
    if (!triggers.length) return null;

    const visibleTriggers = [];
    for (const candidate of triggers) {
      if (!candidate) continue;
      if (host && typeof host.contains === 'function' && host.contains(candidate)) continue;
      if (typeof candidate.closest === 'function' && candidate.closest('#ag-context-meter')) continue;
      if (typeof candidate.getBoundingClientRect === 'function') {
        const rect = candidate.getBoundingClientRect();
        if (rect && rect.width === 0 && rect.height === 0) continue;
      }
      visibleTriggers.push(candidate);
    }
    if (!visibleTriggers.length) return null;

    // 多分屏场景优先选取包含或最贴近当前宿主焦点的选择器
    let trigger = visibleTriggers[0];
    if (visibleTriggers.length > 1) {
      const activeEl = document.activeElement;
      const focusInsidePlugin = !activeEl
        || (host && (activeEl === host || host.contains?.(activeEl)))
        || Boolean(activeEl?.closest?.('#ag-context-meter'));
      if (!focusInsidePlugin) {
        const activeAncestors = new Set();
        let cur = activeEl;
        let guard = 0;
        while (cur && guard++ < 64) {
          activeAncestors.add(cur);
          cur = cur.parentElement || cur.parentNode || null;
        }
        let bestDist = Infinity;
        for (const cand of visibleTriggers) {
          let p = cand;
          let dist = 0;
          let found = false;
          while (p && dist < 64) {
            if (activeAncestors.has(p) || (typeof p.contains === 'function' && p.contains(activeEl))) {
              found = true;
              break;
            }
            p = p.parentElement || p.parentNode || null;
            dist++;
          }
          if (found && dist < bestDist) {
            bestDist = dist;
            trigger = cand;
          }
        }
      }
    }

    let rawEffortAttr = null;
    const effortEl = trigger.querySelector?.('[data-testid="model-selector-effort-option"]')
      || trigger.querySelector?.('[data-effort]');
    if (effortEl) {
      rawEffortAttr = effortEl.getAttribute?.('data-effort') || effortEl.textContent?.trim() || null;
    }

    const clone = trigger.cloneNode ? trigger.cloneNode(true) : trigger;
    const svgs = clone.querySelectorAll ? clone.querySelectorAll('svg, [aria-hidden="true"]') : [];
    if (svgs && svgs.forEach) svgs.forEach(s => s.remove());
    const rawText = (clone.textContent || '').trim();
    if (!rawText) return null;

    const effortCaseMap = {
      'extra high': 'Extra High',
      xhigh: 'XHigh',
      'x high': 'XHigh',
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      extra: 'Extra',
      minimal: 'Minimal',
      max: 'Max'
    };
    const MODEL_SERIES_PAREN_RE = /^(?:carbon|argon|neon|orchestrator|hydrogen|flash|pro|preview|thinking|beta)$/i;

    let baseText = rawText;
    let effortToken = rawEffortAttr;
    let hasExplicitUnknownEffort = false;

    if (effortToken) {
      const eLo = String(effortToken).trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').toLowerCase();
      if (!effortCaseMap[eLo]) {
        hasExplicitUnknownEffort = true;
        effortToken = null;
      }
    }

    const mParen = rawText.match(/^(.*?)\s*[（(](Extra High|XHigh|Low|Medium|High|Extra|Minimal|Max)[)）]\s*$/i);
    if (mParen) {
      baseText = mParen[1].trim() || rawText;
      if (!effortToken && !hasExplicitUnknownEffort) effortToken = mParen[2];
    } else {
      const mTrail = rawText.match(/^(.*?)\s+(Extra High|XHigh|Low|Medium|High|Minimal|Max)\s*$/i);
      if (mTrail) {
        baseText = mTrail[1].trim() || rawText;
        if (!effortToken && !hasExplicitUnknownEffort) effortToken = mTrail[2];
      } else {
        const mAnyParen = rawText.match(/^(.*?)\s*[（(]([^()]{1,24})[)）]\s*$/);
        if (mAnyParen && !MODEL_SERIES_PAREN_RE.test(mAnyParen[2].trim())) {
          baseText = mAnyParen[1].trim() || rawText;
          hasExplicitUnknownEffort = true;
        }
      }
    }
    const normEffort = effortToken
      ? (effortCaseMap[String(effortToken).trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').toLowerCase()] || effortToken)
      : null;
    const parenLabel = (normEffort && baseText && !/[（(][^()]+[)）]\s*$/.test(baseText)) ? `${baseText} (${normEffort})` : rawText;

    const configs = Array.isArray(state.cascadeModelConfigs)
      ? state.cascadeModelConfigs
      : (Array.isArray(state.scan?.cascadeModelConfigs) ? state.scan.cascadeModelConfigs : []);

    const knownIdSet = new Set();
    for (const c of configs) {
      const c1 = String(c?.modelId || '').trim().toLowerCase();
      const c2 = String(c?.modelOrAlias?.model || '').trim().toLowerCase();
      if (c1) knownIdSet.add(c1);
      if (c2) knownIdSet.add(c2);
    }
    const BUILTIN_MODEL_RE = /(?:^|[^a-z0-9])(?:(?:model_)?placeholder[_-]?m(?:40[0-5]|41[7-9]|427|437|438|52[5-8]|53[0-7]|578|66[7-9]|670|681)|m(?:40[0-5]|41[7-9]|427|437|438|52[5-8]|53[0-7]|578|66[7-9]|670|681)|gemini-flash-worker-agy|gemini[-.\s_]*(?:4|3\.8|3\.5|3\.1)[-\s_]*(?:neon|hydrogen|argon|carbon|flash|pro)|claude[-.\s_]*(?:opus|sonnet)[-\s_]*5[._-]5|gpt[-.\s_]*oss[-.\s_]*120b|orchestrator\s*[（(](?:neon|argon|carbon|hydrogen)[)）])(?=$|[^a-z0-9])/i;

    const resolveConfigMatchOnly = (cand) => {
      if (!cand) return null;
      const candLo = String(cand).trim().toLowerCase();
      if (!candLo) return null;
      const matchedCfg = configs.find(c =>
        String(c?.modelId || '').trim().toLowerCase() === candLo
        || String(c?.modelOrAlias?.model || '').trim().toLowerCase() === candLo
        || String(c?.label || '').trim().toLowerCase() === candLo
      );
      return matchedCfg
        ? (resolveStableModelKeyClient(matchedCfg) || String(matchedCfg.modelOrAlias?.model || matchedCfg.modelId || candLo).trim().toLowerCase())
        : null;
    };

    const rawCandidates = [parenLabel, rawText, baseText];
    // 带前缀标签拆解：例如 "Orchestrator · Gemini 4 Neon" / "Planning - Gemini 4 Argon" / "[Worker] Gemini 4 Hydrogen"
    for (const seg of baseText.split(/\s*(?:·|\||\/|:|—|–|->|»|\]|\s-\s)\s*/)) {
      const s = seg.trim();
      if (s && s !== baseText) {
        if (normEffort) rawCandidates.push(`${s} (${normEffort})`);
        rawCandidates.push(s);
      }
    }

    let stableId = null;
    for (const cand of rawCandidates) {
      const cfgHit = resolveConfigMatchOnly(cand);
      if (cfgHit) {
        stableId = cfgHit;
        break;
      }
    }
    if (!stableId) {
      for (const cand of rawCandidates) {
        if (BUILTIN_MODEL_RE.test(cand)) {
          stableId = typeof resolveStableModelId === 'function'
            ? (resolveStableModelId(cand, configs) || cand.toLowerCase())
            : cand.toLowerCase();
          break;
        }
      }
    }

    // 遍历宿主动态 configs（按标签长度降序，支持前缀修饰，且不误吞未知模型）
    let matchedProductConfigs = [];
    let matchedExactCfg = null;
    if (configs.length) {
      const hay = ` ${baseText.toLowerCase().replace(/\s+/g, ' ')} `;
      const hayWithEffort = ` ${parenLabel.toLowerCase().replace(/\s+/g, ' ')} `;
      const sortedCfgs = configs.slice().sort((a, b) => String(b?.label || b?.modelId || '').length - String(a?.label || a?.modelId || '').length);
      for (const c of sortedCfgs) {
        const cLabel = String(c?.label || '').trim().toLowerCase();
        const cId = String(c?.modelId || c?.modelOrAlias?.model || '').trim().toLowerCase();
        const gC = groupProductSafe({ modelId: c?.modelId || c?.modelOrAlias?.model || cLabel, label: c?.label });
        const prodBase = String(gC?.productLabel || '').trim().toLowerCase();
        const cEffort = gC?.effort ? String(gC.effort).trim().toLowerCase() : '';
        const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const labelHit = cLabel && new RegExp(`(?:^|[^a-z0-9])${esc(cLabel)}(?=$|[^a-z0-9])`).test(hayWithEffort);
        const prodHit = prodBase && new RegExp(`(?:^|[^a-z0-9])${esc(prodBase)}(?=$|[^a-z0-9])`).test(hay);
        const idHit = cId && new RegExp(`(?:^|[^a-z0-9])${esc(cId)}(?=$|[^a-z0-9])`).test(hay);
        if (labelHit || prodHit || idHit) {
          matchedProductConfigs.push({ cfg: c, group: gC, effortLo: cEffort });
          if (!matchedExactCfg) {
            if (normEffort && cEffort === normEffort.toLowerCase()) {
              matchedExactCfg = c;
            } else if (!normEffort && !cEffort && (labelHit || idHit)) {
              matchedExactCfg = c;
            }
          }
        }
      }
    }

    if (!stableId && matchedExactCfg) {
      stableId = resolveStableModelKeyClient(matchedExactCfg) || String(matchedExactCfg.modelOrAlias?.model || matchedExactCfg.modelId || '').trim().toLowerCase();
    } else if (!stableId && matchedProductConfigs.length > 0) {
      const firstHit = matchedProductConfigs[0].cfg;
      stableId = resolveStableModelKeyClient(firstHit) || String(firstHit.modelOrAlias?.model || firstHit.modelId || '').trim().toLowerCase();
    }

    const coreRef = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : (globalThis.__AGContextMeterCore || null);
    const poolKeyCandidate = coreRef?.getModelPoolKey ? coreRef.getModelPoolKey(stableId || baseText) : null;
    const isBuiltInMatch = BUILTIN_MODEL_RE.test(baseText) || (stableId && BUILTIN_MODEL_RE.test(stableId));
    const isKnownModel = Boolean(
      matchedExactCfg
      || matchedProductConfigs.length > 0
      || (stableId && knownIdSet.has(stableId.toLowerCase()))
      || isBuiltInMatch
      || (poolKeyCandidate && ['gemini-4-neon', 'gemini-4-hydrogen', 'gemini-4-argon', 'gemini-4-carbon', 'gemini-3.8-flash', 'claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-oss-120b'].includes(poolKeyCandidate))
    );

    const roleHint = `${rawText} ${stableId || ''}`.toLowerCase();
    const role = (/\bworker\b/.test(roleHint) || roleHint.includes('gemini-flash-worker'))
      ? 'worker'
      : ((/\borchestrator\b/.test(roleHint) || /\bplanner\b|\bplanning\b/.test(roleHint)) ? 'orchestrator' : 'execution');

    if (!isKnownModel) {
      const slug = (baseText || rawText).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'model';
      return {
        rawText,
        modelId: rawText,
        productKey: `unknown:${slug}`,
        productLabel: baseText || rawText,
        effort: normEffort || null,
        effortUnknown: hasExplicitUnknownEffort,
        isUnknownModel: true,
        role,
        source: 'dom_trigger'
      };
    }

    const canonicalBaseLabel = matchedExactCfg?.label
      || matchedProductConfigs[0]?.group?.productLabel
      || baseText;
    const g = groupProductSafe({
      modelId: matchedExactCfg?.modelId || matchedExactCfg?.modelOrAlias?.model || stableId || canonicalBaseLabel,
      label: matchedExactCfg?.label || (normEffort ? `${canonicalBaseLabel} (${normEffort})` : canonicalBaseLabel),
      effort: normEffort || undefined
    });

    // 多档位配置存在但 UI 未带任何档位标签时（或明确带未知括弧档位时），显示未知档位且禁止偷借任意成员的档位
    const productEfforts = new Set(
      matchedProductConfigs
        .filter(x => x.group?.productKey === g.productKey && x.group?.effort)
        .map(x => String(x.group.effort).toLowerCase())
    );
    const hasEffortlessMember = matchedProductConfigs.some(x => x.group?.productKey === g.productKey && !x.group?.effort);
    const missingExpectedEffort = !normEffort && productEfforts.size > 0 && !hasEffortlessMember && !/orchestrator\s*[（(]/i.test(baseText);
    const effortUnknown = Boolean(hasExplicitUnknownEffort || missingExpectedEffort);
    const resolvedEffort = effortUnknown ? null : (normEffort || g.effort || null);

    return {
      rawText,
      modelId: stableId || parenLabel,
      productKey: g.productKey,
      productLabel: g.productLabel || baseText,
      effort: resolvedEffort,
      effortUnknown,
      isUnknownModel: false,
      role,
      source: 'dom_trigger'
    };
  }

  let compactDispatchSeq = 0;
  let autoCompactEnabled = false;
  let autoCompactThreshold = 85;
  let compactPrefsEditInFlight = false;
  let compactSubmitInFlight = false;
  let autoCompactCheckInFlight = false;
  let lastAutoCompactCheckAt = 0;
  const autoCompactAttempted = new Map();

  function normalizeAutoCompactThreshold(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 50 && n <= 99 ? Math.round(n) : 85;
  }

  function syncCompactPreferencesControls() {
    const check = el('chk-auto-compact');
    const threshold = el('inp-auto-compact-threshold');
    if (check) check.checked = autoCompactEnabled;
    if (threshold) threshold.value = String(autoCompactThreshold);
  }

  function setCompactControlStatus(key) {
    const status = el('compact-settings-status');
    if (status) status.textContent = t(key);
  }

  async function saveCompactPreferences() {
    if (compactPrefsEditInFlight) return;
    const check = el('chk-auto-compact');
    const threshold = el('inp-auto-compact-threshold');
    const requestedThreshold = Number(threshold?.value);
    if (!Number.isInteger(requestedThreshold) || requestedThreshold < 50 || requestedThreshold > 99) {
      syncCompactPreferencesControls();
      setCompactControlStatus('compact.settings.invalid');
      return;
    }
    const next = { autoCompactEnabled: check?.checked === true, autoCompactThreshold: requestedThreshold };
    compactPrefsEditInFlight = true;
    userActionSeq++;
    if (check) check.disabled = true;
    if (threshold) threshold.disabled = true;
    try {
      const result = await saveSettingsPayloadBridge({ uiPreferences: next });
      if (result?.ok) {
        autoCompactEnabled = next.autoCompactEnabled;
        autoCompactThreshold = next.autoCompactThreshold;
      }
      setCompactControlStatus(result?.ok ? 'prefs.saved' : 'compact.settings.saveFailed');
    } finally {
      compactPrefsEditInFlight = false;
      if (check) check.disabled = false;
      if (threshold) threshold.disabled = false;
      syncCompactPreferencesControls();
    }
  }

  function hasActiveCompactionOrGeneration() {
    return Boolean(state.compacting || state.livePendingRequest || state.turnState?.streaming || state.lastDomCompactingActive
      || state.sessionCalls?.at(-1)?.status === 'streaming'
      || document.querySelector?.('.surface-composer button[data-testid="stop-button"], .surface-composer button[aria-label^="Stop"], .surface-composer button[aria-label^="停止"]'));
  }

  async function requestOfficialCompact(auto = false) {
    if (compactSubmitInFlight || hasActiveCompactionOrGeneration()) {
      if (!auto) setCompactControlStatus('compact.settings.busy');
      return false;
    }
    const route = state.route;
    if (!route || state.scan?.session?.isRemote === true || document.hidden) {
      if (!auto) setCompactControlStatus('compact.settings.unavailable');
      return false;
    }
    const editors = Array.from(document.querySelectorAll('.surface-composer [data-lexical-editor="true"][contenteditable="true"]'))
      .filter(node => node.getClientRects().length > 0);
    const editor = editors.length === 1 ? editors[0] : null;
    const composer = editor?.closest('.surface-composer');
    if (!editor || !composer || editor.textContent.trim() || editor.querySelector('[data-lexical-decorator]')
      || composer.querySelector('[data-testid*="attachment" i]')) {
      if (!auto) setCompactControlStatus('compact.settings.draft');
      return false;
    }
    const modelSelector = composer.querySelector('[data-testid="model-selector-trigger"]');
    if (!modelSelector || /no model selected|未选择模型|未選擇模型|未選取模型/i.test(modelSelector.textContent)) {
      if (!auto) setCompactControlStatus('compact.settings.noModel');
      return false;
    }
    compactSubmitInFlight = true;
    const focusBefore = document.activeElement;
    let sent = false;
    let inserted = false;
    try {
      if (auto) {
        autoCompactAttempted.set(route, Date.now());
        if (autoCompactAttempted.size > 128) autoCompactAttempted.delete(autoCompactAttempted.keys().next().value);
      }
      editor.focus({ preventScroll: true });
      await new Promise(resolve => setTimeout(resolve, 0));
      if (state.route !== route || document.activeElement !== editor || editor.textContent.trim()) return false;
      inserted = document.execCommand('insertText', false, '/compact');
      if (!inserted) return false;
      for (let attempt = 0; attempt < 12; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 45));
        if (state.disposed || state.route !== route || hasActiveCompactionOrGeneration() || editor.textContent.trim() !== '/compact') break;
        const menuId = editor.getAttribute('aria-controls');
        const menu = menuId ? document.getElementById(menuId) : null;
        const options = menu?.querySelectorAll('[role="option"]');
        const option = Array.from(options?.length ? options : document.querySelectorAll('[role="option"][id^="typeahead-item-"]'))
          .find(node => node.querySelector('[data-testid="menu-option-label"]')?.textContent.trim().toLowerCase() === 'compact');
        if (!option) continue;
        option.click();
        await new Promise(resolve => setTimeout(resolve, 45));
        const sendButton = composer.querySelector('button[data-testid="send-button"]');
        if (state.route !== route || hasActiveCompactionOrGeneration() || !editor.isConnected
          || editor.textContent.trim() !== '/compact' || !sendButton || sendButton.disabled) break;
        sendButton.click();
        for (let confirm = 0; confirm < 10 && state.route === route; confirm++) {
          if (!editor.textContent.trim() || state.compacting?.cascadeId === route) {
            sent = true;
            setCompactControlStatus('compact.settings.submitted');
            break;
          }
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        break;
      }
      return sent;
    } finally {
      if (!sent) {
        if (inserted && editor.isConnected && state.route === route && editor.textContent === '/compact') {
          editor.focus({ preventScroll: true });
          const range = document.createRange();
          range.selectNodeContents(editor);
          const selection = document.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          document.execCommand('delete');
        }
        setCompactControlStatus('compact.settings.unavailable');
      }
      if (focusBefore?.isConnected && focusBefore !== editor) focusBefore.focus?.({ preventScroll: true });
      compactSubmitInFlight = false;
    }
  }

  async function maybeAutoCompact() {
    if (!autoCompactEnabled || !state.route || state.restoredFromCache || document.hidden
      || autoCompactCheckInFlight || compactSubmitInFlight || hasActiveCompactionOrGeneration()) return;
    const { actual, budget } = state.latest || {};
    if (!Number.isFinite(actual) || !Number.isFinite(budget) || budget <= 0) return;
    const pct = actual / budget * 100;
    const lastAttempt = autoCompactAttempted.get(state.route);
    if (pct < autoCompactThreshold - 5 && lastAttempt && Date.now() - lastAttempt >= 120000) autoCompactAttempted.delete(state.route);
    if (pct < autoCompactThreshold || lastAttempt || !state.requestAt || Date.now() - state.requestAt >= 45000
      || Date.now() - lastAutoCompactCheckAt < 10000) return;
    const route = state.route;
    autoCompactCheckInFlight = true;
    lastAutoCompactCheckAt = Date.now();
    try {
      const ipcFn = window.contextMeterAPI?.getTurnState ? () => window.contextMeterAPI.getTurnState(route) : null;
      const { result } = await callBackendWithPriority({ ipcCall: ipcFn, liveRoute: '/turn-state', liveBody: { id: route } });
      const status = String(result?.data?.cascadeStatus || '');
      if (result?.ok && result.data.conversation === route && /(?:^|_)(?:IDLE|COMPLETED|DONE|FINISHED)$/i.test(status)
        && !state.disposed && state.route === route && autoCompactEnabled) await requestOfficialCompact(true);
    } catch { }
    finally { autoCompactCheckInFlight = false; }
  }

  el('btn-compact-now')?.addEventListener('click', () => void requestOfficialCompact());
  el('chk-auto-compact')?.addEventListener('change', () => void saveCompactPreferences());
  el('inp-auto-compact-threshold')?.addEventListener('change', () => void saveCompactPreferences());
  let activeScanSeq = 0;
  let activeScanController = null;
  let compactThrottleTimer = null;
  const compactDispatches = new Map();
  const hookedWebSockets = new Set();

  function clearCompactingTransition() {
    if (state.compactProbeTimer) {
      clearInterval(state.compactProbeTimer);
      state.compactProbeTimer = null;
    }
    if (compactThrottleTimer) {
      clearTimeout(compactThrottleTimer);
      compactThrottleTimer = null;
    }
    state.compacting = null;
  }
  earlyDisposeHooks.push(clearCompactingTransition);

  function triggerImmediateCompactScan(cascadeId = null, opts = {}) {
    if (state.disposed) return;
    const cid = cascadeId || state.route;
    if (!cid || cid !== state.route) return;
    const now = Date.now();
    const urgent = Boolean(opts && opts.urgent);
    if (urgent) {
      if (compactThrottleTimer) {
        clearTimeout(compactThrottleTimer);
        compactThrottleTimer = null;
      }
      if (activeScanController) {
        try { activeScanController.abort(); } catch { }
        activeScanController = null;
      }
      state.pendingCompactForceScan = false;
      state.lastCompactForceScanAt = now;
      void scan(state.generation, cid, true);
      return;
    }
    if (state.scanBusy) {
      state.pendingCompactForceScan = true;
      return;
    }
    if (now - (state.lastCompactForceScanAt || 0) < 250) {
      state.pendingCompactForceScan = true;
      if (!compactThrottleTimer) {
        compactThrottleTimer = setTimeout(() => {
          compactThrottleTimer = null;
          if (!state.disposed && state.pendingCompactForceScan && state.route === cid && !state.scanBusy) {
            state.pendingCompactForceScan = false;
            state.lastCompactForceScanAt = Date.now();
            void scan(state.generation, cid, true);
          }
        }, 260);
      }
      return;
    }
    state.pendingCompactForceScan = false;
    state.lastCompactForceScanAt = now;
    void scan(state.generation, cid, true);
  }

  function beginCompactingTransition(cascadeId = null) {
    if (state.disposed) return;
    const cid = cascadeId || state.route;
    if (!cid || cid !== state.route) return;
    clearLivePendingRequestWait();
    const nowMs = Date.now();
    if (state.compacting && state.compacting.cascadeId === cid) {
      if (state.lastDomCompactingActive) {
        state.compacting.domEndedAtMs = 0;
        state.compacting.postDomEndScans = 0;
      }
      render();
      return;
    }
    const hasBaselineScan = Boolean(state.scan?.session);
    const prevCpIdx = hasBaselineScan && Number.isInteger(state.scan.session.lastCheckpointIndex)
      ? state.scan.session.lastCheckpointIndex
      : -1;
    state.compacting = {
      cascadeId: cid,
      startedAtMs: nowMs,
      domEndedAtMs: 0,
      postDomEndScans: 0,
      baselineHydrated: hasBaselineScan,
      baselineCheckpointIndex: prevCpIdx
    };
    if (state.compactProbeTimer) clearInterval(state.compactProbeTimer);
    state.compactProbeTimer = setInterval(() => {
      if (state.disposed || !state.compacting || state.compacting.cascadeId !== state.route) {
        clearCompactingTransition();
        return;
      }
      checkHostDomCompactionSignals();
      if (!state.compacting) return;
      const now = Date.now();
      const backendCpRunning = Number.isInteger(state.scan?.session?.inProgressCheckpointIndex)
        && state.scan.session.inProgressCheckpointIndex >= 0;
      const hostActivelyCompacting = Boolean(state.lastDomCompactingActive || backendCpRunning);
      if (hostActivelyCompacting) {
        if (now - state.compacting.startedAtMs > 300000) {
          clearCompactingTransition();
          triggerImmediateCompactScan(state.route, { urgent: true });
          render();
          return;
        }
        if (!state.scanBusy && now - (state.lastCompactForceScanAt || 0) >= 3500) {
          triggerImmediateCompactScan(state.route);
        }
        return;
      }
      if (state.compacting.domEndedAtMs > 0) {
        if ((state.compacting.postDomEndScans || 0) >= 5 && now - state.compacting.domEndedAtMs > 25000) {
          clearCompactingTransition();
          render();
          return;
        }
      } else if (now - state.compacting.startedAtMs > 180000) {
        clearCompactingTransition();
        triggerImmediateCompactScan(state.route, { urgent: true });
        render();
        return;
      }
      if (!state.scanBusy) {
        triggerImmediateCompactScan(state.route);
      }
    }, 1500);
    render();
  }

  function isCompactCommandName(val) {
    if (typeof val !== 'string') return false;
    const clean = val.trim().toLowerCase();
    return clean === 'compact' || clean === '/compact';
  }

  function isSlashCompactTextString(str) {
    if (typeof str !== 'string') return false;
    const trimmed = str.trim();
    return Boolean(
      trimmed && (
        /^\/compact(?:\s|$)/i.test(trimmed) ||
        /^\[\/?compact\]\(slash_command:\/\/compact\)(?:\s|$)/i.test(trimmed) ||
        trimmed.toLowerCase() === 'slash_command://compact'
      )
    );
  }

  function hasNestedCompactSlashScopeItem(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 5) return false;
    const sc = node.slashCommand || node.slash_command || (node.case === 'slashCommand' ? node.value : null);
    if (sc && typeof sc === 'object') {
      const info = sc.info || sc;
      if ([info?.name, info?.displayName, info?.display_name, sc.name, sc.command].some(isCompactCommandName)) {
        return true;
      }
    }
    for (const subKey of ['item', 'chunk', 'value', 'scopeItem', 'scope_item']) {
      if (node[subKey] && typeof node[subKey] === 'object' && hasNestedCompactSlashScopeItem(node[subKey], depth + 1)) {
        return true;
      }
    }
    return false;
  }

  function extractSlashCompactFromObject(payload) {
    if (!payload || typeof payload !== 'object') return null;
    const cascadeId = payload.cascadeId || payload.cascade_id || state.route || null;
    if (hasNestedCompactSlashScopeItem(payload, 0)) return { isCompact: true, cascadeId };
    const parts = [];
    for (const k of ['userResponse', 'user_response', 'messageText', 'message_text', 'text']) {
      if (typeof payload[k] === 'string' && payload[k].trim()) {
        if (isSlashCompactTextString(payload[k])) return { isCompact: true, cascadeId };
        parts.push(payload[k]);
      }
    }
    if (Array.isArray(payload.items)) {
      for (const it of payload.items) {
        if (!it || typeof it !== 'object') continue;
        if (hasNestedCompactSlashScopeItem(it, 0)) return { isCompact: true, cascadeId };
        const txt = typeof it.text === 'string'
          ? it.text
          : (typeof it.chunk?.text === 'string'
            ? it.chunk.text
            : (it.chunk?.case === 'text' && typeof it.chunk.value === 'string' ? it.chunk.value : it.item?.text));
        if (typeof txt === 'string') parts.push(txt);
      }
    }
    return isSlashCompactTextString(parts.join('\n')) ? { isCompact: true, cascadeId } : null;
  }

  function containsAsciiCompactWord(bytes) {
    if (!bytes || bytes.length < 7) return false;
    for (let i = 0; i <= bytes.length - 7; i++) {
      if (
        (bytes[i] | 0x20) === 0x63 && (bytes[i + 1] | 0x20) === 0x6f &&
        (bytes[i + 2] | 0x20) === 0x6d && (bytes[i + 3] | 0x20) === 0x70 &&
        (bytes[i + 4] | 0x20) === 0x61 && (bytes[i + 5] | 0x20) === 0x63 &&
        (bytes[i + 6] | 0x20) === 0x74
      ) return true;
    }
    return false;
  }

  function isSendUserCascadeRpc(str) {
    const s = String(str || '');
    if (!s) return false;
    return /SendUserCascadeMessage\b/i.test(s) && !/StartCascade\b/i.test(s);
  }

  function parseProtoFieldsReadOnly(bytes) {
    const out = [];
    if (!bytes || !bytes.length) return out;
    let i = 0;
    const len = bytes.length;
    const readVarint = () => {
      let val = 0;
      let shift = 0;
      while (i < len) {
        const b = bytes[i++];
        if (shift < 53) val += (b & 0x7f) * Math.pow(2, shift);
        shift += 7;
        if ((b & 0x80) === 0) return val;
        if (shift > 70) return -1;
      }
      return -1;
    };
    while (i < len) {
      const tag = readVarint();
      if (tag <= 0) break;
      const fieldNumber = Math.floor(tag / 8);
      const wireType = tag & 7;
      if (wireType === 0) {
        const v = readVarint();
        if (v < 0) break;
        out.push({ fieldNumber, wireType, varintValue: v });
      } else if (wireType === 1) {
        if (i + 8 > len) break;
        i += 8;
      } else if (wireType === 2) {
        const l = readVarint();
        if (l < 0 || i + l > len) break;
        out.push({ fieldNumber, wireType, bytesValue: bytes.subarray(i, i + l) });
        i += l;
      } else if (wireType === 5) {
        if (i + 4 > len) break;
        i += 4;
      } else {
        break;
      }
    }
    return out;
  }

  function extractProtoCascadeIdReadOnly(bytes) {
    if (!bytes || !bytes.length || typeof TextDecoder !== 'function') return null;
    try {
      const dec = new TextDecoder('utf-8', { fatal: false });
      for (const f of parseProtoFieldsReadOnly(bytes)) {
        if (f.fieldNumber === 1 && f.wireType === 2 && f.bytesValue?.length >= 8 && f.bytesValue.length <= 128) {
          const s = dec.decode(f.bytesValue).trim();
          if (/^[0-9a-zA-Z_-]{8,128}$/.test(s)) return s;
        }
      }
    } catch { }
    return null;
  }

  function unpackSendPayloadReadOnly(rawInput, { channel = 'http', urlOrProcedure = '', contentType = '' } = {}) {
    if (!rawInput) return null;
    if (channel === 'client_object' && typeof rawInput === 'object') {
      return { format: 'object', procedure: urlOrProcedure || 'SendUserCascadeMessage', payload: rawInput };
    }
    if (typeof rawInput === 'string') {
      try {
        const parsed = JSON.parse(rawInput);
        if (!parsed || typeof parsed !== 'object') return null;
        if (channel === 'ws_frame') {
          const procedure = parsed.procedure || parsed.method || parsed.path || urlOrProcedure || '';
          let payload = parsed.payload ?? parsed.message ?? parsed.body ?? parsed.data ?? parsed;
          if (typeof payload === 'string') {
            try { payload = JSON.parse(payload); } catch { }
          }
          return { format: 'ws_json', procedure, payload: (payload && typeof payload === 'object') ? payload : null };
        }
        return { format: 'json', procedure: urlOrProcedure, payload: parsed };
      } catch {
        return null;
      }
    }
    const bytes = rawInput instanceof Uint8Array
      ? rawInput
      : (rawInput instanceof ArrayBuffer
        ? new Uint8Array(rawInput)
        : (ArrayBuffer.isView?.(rawInput) ? new Uint8Array(rawInput.buffer, rawInput.byteOffset, rawInput.byteLength) : null));
    if (!bytes || !bytes.length) return null;
    const tryDecodeJson = (slice) => {
      if (typeof TextDecoder !== 'function') return null;
      try {
        const text = new TextDecoder('utf-8', { fatal: false }).decode(slice).trim();
        if (!text.startsWith('{')) return null;
        const parsed = JSON.parse(text);
        return (parsed && typeof parsed === 'object') ? parsed : null;
      } catch {
        return null;
      }
    };
    if (bytes.length >= 5 && bytes[0] === 0) {
      const msgLen = ((bytes[1] << 24) >>> 0) + (bytes[2] << 16) + (bytes[3] << 8) + bytes[4];
      if (msgLen > 0 && 5 + msgLen <= bytes.length) {
        const inner = bytes.subarray(5, 5 + msgLen);
        if (/json/i.test(contentType) || inner[0] === 0x7b) {
          const payload = tryDecodeJson(inner);
          if (payload) return { format: 'connect_json_envelope', procedure: urlOrProcedure, payload };
        }
        return {
          format: 'connect_proto_envelope',
          procedure: urlOrProcedure,
          rawInner: inner,
          protoMeta: { cascadeId: extractProtoCascadeIdReadOnly(inner) }
        };
      }
    }
    if (/json/i.test(contentType) || bytes[0] === 0x7b) {
      const payload = tryDecodeJson(bytes);
      if (payload) return { format: 'json', procedure: urlOrProcedure, payload };
    }
    return {
      format: 'raw_binary_proto',
      procedure: urlOrProcedure,
      rawBytes: bytes,
      protoMeta: { cascadeId: extractProtoCascadeIdReadOnly(bytes) }
    };
  }

  function extractObservedSendMeta(unpacked) {
    if (!unpacked) return null;
    const p = unpacked.payload && typeof unpacked.payload === 'object' ? unpacked.payload : null;
    const cascadeId = p?.cascadeId || p?.cascade_id || p?.conversationId || p?.conversation_id || unpacked.protoMeta?.cascadeId || null;
    const rawModel = p?.cascadeConfig?.plannerConfig?.requestedModel
      || p?.cascade_config?.planner_config?.requested_model
      || p?.requestedModel
      || p?.requested_model
      || p?.model
      || null;
    const modelId = typeof rawModel === 'string'
      ? rawModel.trim()
      : String(rawModel?.model || rawModel?.modelId || rawModel?.alias || '').trim();
    if (!cascadeId && !modelId) return null;
    const grouped = modelId ? groupProductSafe({ modelId, label: modelId }) : null;
    return {
      cascadeId: cascadeId || null,
      modelId: modelId || null,
      productLabel: grouped?.productLabel || modelId || null
    };
  }

  function hasProtoCompactPayload(bytes, decoder, depth = 0) {
    if (!bytes || !bytes.length || depth > 5) return false;
    try {
      for (const f of parseProtoFieldsReadOnly(bytes)) {
        if (f.wireType !== 2 || !f.bytesValue?.length) continue;
        if (depth === 0) {
          if (f.fieldNumber === 2 && isSlashCompactTextString(decoder.decode(f.bytesValue))) return true;
          if (f.fieldNumber === 3 && containsAsciiCompactWord(f.bytesValue) && hasProtoCompactPayload(f.bytesValue, decoder, 1)) return true;
        } else {
          if (f.fieldNumber === 1) {
            const s = decoder.decode(f.bytesValue).trim();
            if (depth === 1 ? isSlashCompactTextString(s) : (f.bytesValue.length <= 16 && isCompactCommandName(s))) return true;
          }
          if (containsAsciiCompactWord(f.bytesValue) && hasProtoCompactPayload(f.bytesValue, decoder, depth + 1)) return true;
        }
      }
    } catch { }
    return false;
  }

  function detectOutgoingCompactCommand(rawInput, channel = 'http', urlOrProcedure = '', contentType = '') {
    try {
      if (!rawInput) return null;
      if (channel === 'client_object') return extractSlashCompactFromObject(rawInput);
      if (typeof rawInput === 'string') {
        if (!rawInput.toLowerCase().includes('compact')) return null;
      } else {
        const view = rawInput instanceof Uint8Array
          ? rawInput
          : (rawInput instanceof ArrayBuffer
            ? new Uint8Array(rawInput)
            : (ArrayBuffer.isView?.(rawInput) ? new Uint8Array(rawInput.buffer, rawInput.byteOffset, rawInput.byteLength) : null));
        if (!view || !containsAsciiCompactWord(view)) return null;
      }
      const unpacked = unpackSendPayloadReadOnly(rawInput, { channel, urlOrProcedure, contentType });
      if (!unpacked) return null;
      if (channel === 'ws_frame' && (!unpacked.procedure || !isSendUserCascadeRpc(unpacked.procedure))) return null;
      if (unpacked.payload) return extractSlashCompactFromObject(unpacked.payload);
      if ((unpacked.format === 'connect_proto_envelope' || unpacked.format === 'raw_binary_proto') && typeof TextDecoder === 'function') {
        const protoBytes = unpacked.format === 'connect_proto_envelope' ? unpacked.rawInner : unpacked.rawBytes;
        const decoder = new TextDecoder('utf-8', { fatal: false });
        if (hasProtoCompactPayload(protoBytes, decoder, 0)) {
          return { isCompact: true, cascadeId: unpacked.protoMeta?.cascadeId || state.route || null };
        }
      }
    } catch { }
    return null;
  }

  function registerCompactDispatch(compactInfo) {
    const cid = compactInfo?.cascadeId || state.route || null;
    beginCompactingTransition(cid);
    const dispatchId = `compact_${++compactDispatchSeq}`;
    compactDispatches.set(dispatchId, { cascadeId: cid, at: Date.now() });
    if (compactDispatches.size > 32) {
      const firstKey = compactDispatches.keys().next().value;
      if (firstKey) compactDispatches.delete(firstKey);
    }
    return { dispatchId, isCompact: true, cascadeId: cid };
  }

  function handlePassiveHostWsMessage(ev) {
    if (state.disposed || !state.route || typeof ev?.data !== 'string') return;
    const raw = ev.data;
    const hasCwu = raw.includes('contextWindowUsage') || raw.includes('context_window_usage');
    const hasCheckpoint = raw.includes('"checkpoint"');
    if (!hasCwu && !hasCheckpoint) return;
    try {
      const parsed = JSON.parse(raw);
      const envelopePayload = (parsed && typeof parsed === 'object' && parsed.payload && typeof parsed.payload === 'object')
        ? parsed.payload
        : parsed;
      const update = (envelopePayload && typeof envelopePayload === 'object' && envelopePayload.update && typeof envelopePayload.update === 'object')
        ? envelopePayload.update
        : envelopePayload;
      if (!update || typeof update !== 'object') return;
      const convId = update.conversationId || update.conversation_id || update.cascadeId || update.cascade_id || state.route;
      if (!convId || String(convId).toLowerCase() !== String(state.route).toLowerCase()) return;

      const cwu = update.contextWindowUsage || update.context_window_usage;
      if (cwu && typeof cwu === 'object') {
        const estUsed = Number(cwu.estimatedTokensUsed ?? cwu.estimated_tokens_used);
        const maxCtx = Number(cwu.maxContextTokens ?? cwu.max_context_tokens);
        const lastStep = Number(cwu.lastStepIndex ?? cwu.last_step_index);
        const genIdx = Number(cwu.generatorMetadataIndex ?? cwu.generator_metadata_index);
        const afterCompact = Boolean(cwu.estimatedAfterCompaction ?? cwu.estimated_after_compaction);
        state.hostContextWindowUsage = {
          cascadeId: state.route,
          estimatedTokensUsed: Number.isFinite(estUsed) && estUsed >= 0 ? estUsed : null,
          maxContextTokens: Number.isFinite(maxCtx) && maxCtx > 0 ? maxCtx : null,
          lastStepIndex: Number.isInteger(lastStep) && lastStep >= 0 ? lastStep : -1,
          generatorMetadataIndex: Number.isInteger(genIdx) && genIdx >= 0 ? genIdx : -1,
          estimatedAfterCompaction: afterCompact,
          at: Date.now()
        };
        if (afterCompact) {
          clearCompactingTransition();
          state.latest = resolveEffectiveLatestWithCompaction(state.latest);
          state.requestAt = Date.now();
          state.requestError = '';
          render();
          triggerImmediateCompactScan(state.route);
          return;
        }
      }
      if (hasCheckpoint) {
        triggerImmediateCompactScan(state.route, { urgent: true });
      }
    } catch { }
  }

  function finishDispatchOutcome(dispatchId, ok) {
    if (dispatchId && compactDispatches.has(dispatchId)) {
      const info = compactDispatches.get(dispatchId);
      compactDispatches.delete(dispatchId);
      if (!ok) {
        clearCompactingTransition();
        render();
      } else {
        triggerImmediateCompactScan(info?.cascadeId || state.route);
      }
      return;
    }
    if (!ok) {
      clearLivePendingRequestWait();
    }
  }

  function installRequestInterceptor() {
    if (typeof window === 'undefined') return;
    if (window.__agRequestInterceptorInstalled) return;

    const recordPassiveSendMeta = (meta) => {
      if (!meta) return;
      const targetCid = meta.cascadeId || state.route;
      if (targetCid && (meta.productLabel || meta.modelId)) {
        state.lastRequestedModelByCascade?.set?.(targetCid, {
          requestedModel: meta.productLabel || meta.modelId,
          requestedModelRaw: meta.modelId || meta.productLabel || null,
          modelId: meta.modelId || null,
          ts: Date.now()
        });
      }
      if (state.route && (!meta.cascadeId || meta.cascadeId === state.route)) {
        startLivePendingRequestWait(targetCid);
      }
    };

    const isCoveredByRecentDecorator = (cascadeId) => {
      if (!lastDecoratorDispatchHint) return false;
      const age = Date.now() - lastDecoratorDispatchHint.ts;
      if (age < 0 || age > 400) return false;
      return !cascadeId || !lastDecoratorDispatchHint.cascadeId || lastDecoratorDispatchHint.cascadeId === cascadeId;
    };

    // 0. 绑定主世界只读发送观察器（用于检测 /compact 与启动等待状态；不修改请求体）
    globalThis.__AG_METER_ON_SEND_MESSAGE__ = function (req, channel = 'client_object') {
      try {
        if (!req || typeof req !== 'object') return null;
        const compactCmd = detectOutgoingCompactCommand(req, 'client_object', 'SendUserCascadeMessage');
        const meta = extractObservedSendMeta(unpackSendPayloadReadOnly(req, { channel, urlOrProcedure: 'SendUserCascadeMessage' }));
        if (compactCmd?.isCompact) {
          const cRec = registerCompactDispatch(compactCmd);
          lastDecoratorDispatchHint = { ts: Date.now(), cascadeId: cRec.cascadeId || meta?.cascadeId || null, dispatchId: cRec.dispatchId, isCompact: true };
          return { dispatchId: cRec.dispatchId };
        }
        if (meta) {
          recordPassiveSendMeta(meta);
          const dispatchId = `obs_${++compactDispatchSeq}`;
          lastDecoratorDispatchHint = { ts: Date.now(), cascadeId: meta.cascadeId || state.route || null, dispatchId, isCompact: false };
          return { dispatchId };
        }
        return null;
      } catch (err) {
        console.warn('[ContextMeter] Client send observer error:', err);
        return null;
      }
    };
    globalThis.__AG_METER_ON_SEND_RESULT__ = function (dispatchId, ok, err) {
      finishDispatchOutcome(dispatchId, ok, err);
    };

    const observeOutgoingBody = (rawBody, channel, urlOrProc, contentType = '') => {
      if (urlOrProc && /CancelCascade|DeleteQueued|RemoveQueued|AbortCascade/i.test(String(urlOrProc))) {
        cancelOrEditQueuedPendingRequest('rpc_cancel');
      }
      const unpacked = unpackSendPayloadReadOnly(rawBody, { channel, urlOrProcedure: urlOrProc, contentType });
      if (channel === 'ws_frame' && unpacked && (!unpacked.procedure || !isSendUserCascadeRpc(unpacked.procedure))) {
        return null;
      }
      const compactCmd = detectOutgoingCompactCommand(rawBody, channel, urlOrProc, contentType);
      const meta = extractObservedSendMeta(unpacked);
      if (compactCmd?.isCompact) {
        if (!isCoveredByRecentDecorator(compactCmd.cascadeId)) {
          return registerCompactDispatch(compactCmd);
        }
        return null;
      }
      if (meta && !isCoveredByRecentDecorator(meta.cascadeId)) {
        recordPassiveSendMeta(meta);
        return { dispatchId: `obs_${++compactDispatchSeq}`, isCompact: false, cascadeId: meta.cascadeId || state.route || null };
      }
      return null;
    };

    // 1. WebSocket.prototype.send 被动观察器（附加服务端状态推送监听 + /compact 识别，不篡改帧）
    if (typeof window.WebSocket === 'function' && window.WebSocket.prototype && typeof window.WebSocket.prototype.send === 'function') {
      const origWsSend = window.WebSocket.prototype.send;
      window.__agOrigWsSend = origWsSend;
      window.WebSocket.prototype.send = function (data) {
        let rec = null;
        try {
          if (this && !this.__agMeterWsMessageHooked && typeof this.addEventListener === 'function') {
            this.__agMeterWsMessageHooked = true;
            this.addEventListener('message', handlePassiveHostWsMessage);
            hookedWebSockets.add(this);
          }
          rec = observeOutgoingBody(data, 'ws_frame', this?.url || '');
        } catch (err) {
          console.warn('[ContextMeter] WebSocket observer error:', err);
        }
        try {
          return origWsSend.call(this, data);
        } catch (wsErr) {
          if (rec) finishDispatchOutcome(rec.dispatchId, false, wsErr);
          throw wsErr;
        }
      };
    }

    // 1.5 Request 构造器只读旁路监听（覆盖 live 热注入模式下检测 /compact）
    if (typeof window.Request === 'function' && !window.__agOrigRequest) {
      const OrigRequest = window.Request;
      window.__agOrigRequest = OrigRequest;
      const WrappedRequest = function (input, init) {
        const reqObj = new.target
          ? Reflect.construct(OrigRequest, [input, init], new.target)
          : new OrigRequest(input, init);
        try {
          const urlStr = typeof input === 'string' ? input : (reqObj?.url || '');
          if (urlStr && isSendUserCascadeRpc(urlStr)) {
            const ct = reqObj?.headers?.get?.('content-type') || init?.headers?.['content-type'] || init?.headers?.['Content-Type'] || '';
            const reqSignal = init?.signal || reqObj?.signal;
            const onCompactDetected = (cmd) => {
              const targetCid = cmd.cascadeId || state.route;
              try { Object.defineProperty(reqObj, '__agCompactCmd', { value: cmd, configurable: true }); } catch { }
              if (!state.compacting) beginCompactingTransition(targetCid);
              if (reqSignal && typeof reqSignal.addEventListener === 'function') {
                const onAbort = () => {
                  if (!state.disposed && state.compacting && state.compacting.cascadeId === (targetCid || state.route)) {
                    clearCompactingTransition();
                    render();
                  }
                };
                if (reqSignal.aborted) onAbort();
                else reqSignal.addEventListener('abort', onAbort, { once: true });
              }
            };
            const directBody = init?.body;
            if (typeof directBody === 'string' || directBody instanceof Uint8Array || directBody instanceof ArrayBuffer || ArrayBuffer.isView?.(directBody)) {
              const syncCmd = detectOutgoingCompactCommand(directBody, 'fetch', urlStr, ct);
              if (syncCmd?.isCompact) onCompactDetected(syncCmd);
            } else if (typeof reqObj?.clone === 'function') {
              const cloned = reqObj.clone();
              if (typeof cloned?.arrayBuffer === 'function') {
                cloned.arrayBuffer().then((ab) => {
                  if (state.disposed || !ab || !ab.byteLength) return;
                  const asyncCmd = detectOutgoingCompactCommand(new Uint8Array(ab), 'fetch', urlStr, ct);
                  if (asyncCmd?.isCompact) onCompactDetected(asyncCmd);
                }).catch(() => { });
              }
            }
          }
        } catch { }
        return reqObj;
      };
      try {
        WrappedRequest.prototype = OrigRequest.prototype;
        Object.setPrototypeOf(WrappedRequest, OrigRequest);
        window.Request = WrappedRequest;
      } catch { }
    }

    // 2. window.fetch 只读观察器（检测 CancelCascade 与 SendUserCascadeMessage /compact，不修改请求）
    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.__agOrigFetch = origFetch;
      window.fetch = async function (resource, init) {
        let rec = null;
        try {
          const urlStr = typeof resource === 'string'
            ? resource
            : (resource && resource.url ? resource.url : String(resource || ''));
          if (urlStr && /CancelCascade|DeleteQueued|RemoveQueued|AbortCascade/i.test(urlStr)) {
            cancelOrEditQueuedPendingRequest('rpc_cancel');
          }
          if (isSendUserCascadeRpc(urlStr)) {
            const headersObj = init?.headers || resource?.headers;
            let contentType = '';
            if (headersObj) {
              contentType = typeof headersObj.get === 'function'
                ? (headersObj.get('content-type') || headersObj.get('Content-Type') || '')
                : (headersObj['content-type'] || headersObj['Content-Type'] || '');
            }
            if (init?.body) {
              rec = observeOutgoingBody(init.body, 'fetch', urlStr, contentType);
            } else if (resource?.__agCompactCmd?.isCompact && !isCoveredByRecentDecorator(resource.__agCompactCmd.cascadeId)) {
              rec = registerCompactDispatch(resource.__agCompactCmd);
            }
          }
        } catch (err) {
          console.warn('[ContextMeter] Fetch request observer error:', err);
        }
        try {
          const response = await origFetch.call(this, resource, init);
          if (rec) {
            if (response && response.ok === false) {
              finishDispatchOutcome(rec.dispatchId, false, new Error(`HTTP ${response.status || 'error'}`));
            } else if (rec.isCompact) {
              finishDispatchOutcome(rec.dispatchId, true, null);
            }
          }
          return response;
        } catch (fetchErr) {
          if (rec) finishDispatchOutcome(rec.dispatchId, false, fetchErr);
          throw fetchErr;
        }
      };
    }

    // 3. window.XMLHttpRequest 只读观察器
    if (typeof window.XMLHttpRequest === 'function') {
      const origOpen = window.XMLHttpRequest.prototype.open;
      const origSetHdr = window.XMLHttpRequest.prototype.setRequestHeader;
      const origSend = window.XMLHttpRequest.prototype.send;
      window.__agOrigXhrOpen = origOpen;
      window.__agOrigXhrSetHdr = origSetHdr;
      window.__agOrigXhrSend = origSend;

      window.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        try {
          this.__agRequestUrl = typeof url === 'string' ? url : String(url || '');
          this.__agRequestHeaders = {};
        } catch { }
        return origOpen.call(this, method, url, ...rest);
      };

      if (typeof origSetHdr === 'function') {
        window.XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
          try {
            if (this.__agRequestHeaders && typeof name === 'string') {
              this.__agRequestHeaders[name.toLowerCase()] = String(value || '');
            }
          } catch { }
          return origSetHdr.call(this, name, value);
        };
      }

      window.XMLHttpRequest.prototype.send = function (body) {
        let rec = null;
        try {
          const urlStr = this.__agRequestUrl || '';
          if (body && isSendUserCascadeRpc(urlStr)) {
            rec = observeOutgoingBody(body, 'xhr', urlStr, this.__agRequestHeaders?.['content-type'] || '');
          }
        } catch (err) {
          console.warn('[ContextMeter] XHR request observer error:', err);
        }
        if (rec && typeof this.addEventListener === 'function') {
          const dId = rec.dispatchId;
          const isCompactRec = Boolean(rec.isCompact);
          this.addEventListener('error', () => finishDispatchOutcome(dId, false, new Error('XHR network error')), { once: true });
          this.addEventListener('abort', () => finishDispatchOutcome(dId, false, Object.assign(new Error('XHR aborted'), { name: 'AbortError' })), { once: true });
          this.addEventListener('load', () => {
            if (typeof this.status === 'number' && this.status >= 400) {
              finishDispatchOutcome(dId, false, new Error(`HTTP ${this.status}`));
            } else if (isCompactRec) {
              finishDispatchOutcome(dId, true, null);
            }
          }, { once: true });
        }
        try {
          return origSend.call(this, body);
        } catch (xhrErr) {
          if (rec) finishDispatchOutcome(rec.dispatchId, false, xhrErr);
          throw xhrErr;
        }
      };
    }

    window.__agRequestInterceptorInstalled = true;
  }

  function uninstallRequestInterceptor() {
    if (typeof window === 'undefined') return;
    delete globalThis.__AG_METER_ON_SEND_MESSAGE__;
    delete globalThis.__AG_METER_ON_SEND_RESULT__;
    compactDispatches.clear();
    for (const ws of hookedWebSockets) {
      try {
        ws.removeEventListener?.('message', handlePassiveHostWsMessage);
        delete ws.__agMeterWsMessageHooked;
      } catch { }
    }
    hookedWebSockets.clear();
    if (window.__agOrigWsSend && window.WebSocket?.prototype) {
      window.WebSocket.prototype.send = window.__agOrigWsSend;
      delete window.__agOrigWsSend;
    }
    if (window.__agOrigRequest) {
      window.Request = window.__agOrigRequest;
      delete window.__agOrigRequest;
    }
    if (window.__agOrigFetch) {
      window.fetch = window.__agOrigFetch;
      delete window.__agOrigFetch;
    }
    if (window.__agOrigXhrOpen && window.XMLHttpRequest?.prototype) {
      window.XMLHttpRequest.prototype.open = window.__agOrigXhrOpen;
      delete window.__agOrigXhrOpen;
    }
    if (window.__agOrigXhrSetHdr && window.XMLHttpRequest?.prototype) {
      window.XMLHttpRequest.prototype.setRequestHeader = window.__agOrigXhrSetHdr;
      delete window.__agOrigXhrSetHdr;
    }
    if (window.__agOrigXhrSend && window.XMLHttpRequest?.prototype) {
      window.XMLHttpRequest.prototype.send = window.__agOrigXhrSend;
      delete window.__agOrigXhrSend;
    }
    window.__agRequestInterceptorInstalled = false;
  }

  function buildFriendlyWriteError(rawErr) {
    const msg = String(rawErr || '');
    if (/EBUSY|EPERM|EACCES|占用|lock|locked|in use/i.test(msg)) {
      return t('msg.writeBusy');
    }
    return t('msg.writeFail', { err: translateBackendText(msg) || t('msg.unknownErr') });
  }

  function applyContextViewVisibility() {
    const setPaneVis = (pane, active) => {
      if (!pane) return;
      pane.hidden = !active;
      if (pane.style) pane.style.display = active ? '' : 'none';
    };
    setPaneVis(paneSettings, activeContextTab === 'settings');
    setPaneVis(paneSession, activeContextTab === 'session');
  }

  let prevTabBeforeSettings = 'session';
  let settingsRouteState = {
    mode: 'unopened',
    reason: null,
    section: null,
    updatedAtMs: 0
  };

  function switchContextTab(tabName) {
    const normTab = tabName === 'settings' ? 'settings' : (['session', 'models', 'accounts', 'speed'].includes(tabName) ? 'session' : tabName);
    if (normTab !== 'session' && normTab !== 'settings') return;
    if (normTab !== 'session') closeCockpitWidgetManager();
    if (activeContextTab !== 'settings' && normTab === 'settings') {
      prevTabBeforeSettings = activeContextTab;
    } else if (normTab !== 'settings') {
      prevTabBeforeSettings = normTab;
    }
    activeContextTab = normTab;
    isContextSettingsView = normTab === 'settings';
    try {
      if (normTab !== 'settings') {
        localStorage?.setItem(CTX_ACTIVE_TAB_KEY, normTab);
      }
    } catch { }
    applyContextViewVisibility();
    if (normTab === 'session') {
      if (dockPosition === 'aux' && !dockFallbackReason && !state.historyDrawerOpen && state.route && state.ctxAutoExpandedAuxRoute !== state.route) {
        state.historyDrawerOpen = true;
        state.ctxAutoExpandedAuxRoute = state.route;
      }
      if (typeof syncContextPanelContainerWidthTier === 'function') syncContextPanelContainerWidthTier();
      if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
      if (typeof renderSessionBentoSections === 'function') renderSessionBentoSections();
      // 切入当前会话视图时立刻让 2D Skyline 接管（面板宽度此时才真实可用）
      if (typeof applyCockpitLayoutToDom === 'function') {
        try { requestAnimationFrame(() => { try { applyCockpitLayoutToDom({ renderManager: false }); } catch { } }); } catch { }
      }
      if (state.route && !state.sessionTimeline && !state.timelineLoading && typeof fetchSessionTimeline === 'function') {
        void fetchSessionTimeline(state.route, { force: false });
      }
      if (state.historyDrawerOpen && typeof renderSessionTimeline === 'function') renderSessionTimeline();
    } else if (normTab === 'settings') {
      if (typeof refreshRehydrateStatus === 'function') void refreshRehydrateStatus();
    }
    positionFloatingPanels();
    syncPanelPickerActiveState();
    if (state.orbLinkedPanel && typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
  }

  function focusSettingsCardSection(targetId) {
    if (!targetId) return;
    const navGroup = el('settings-quick-nav-group');
    if (navGroup) {
      for (const b of Array.from(navGroup.children || [])) {
        b.classList?.toggle?.('active', b.getAttribute?.('data-nav-target') === targetId);
      }
    }
    const targetEl = el(targetId);
    if (!targetEl) return;
    try {
      setTimeout(() => {
        targetEl.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        if (targetEl.style) {
          targetEl.style.transition = 'box-shadow 0.3s ease';
          targetEl.style.boxShadow = '0 0 0 2px var(--ag-accent, #6366f1)';
          setTimeout(() => { if (targetEl.style) targetEl.style.boxShadow = ''; }, 1400);
        }
      }, 60);
    } catch { }
  }

  function resolveSettingsSectionTarget(opts = {}) {
    if (opts.scrollToUpdate) return 'settings-about-update-card';
    if (typeof opts.section === 'string' && opts.section) return opts.section;
    return null;
  }

  function renderSettingsFallbackBanner(visible, reasonCode = '') {
    const banner = el('settings-fallback-banner');
    const reasonEl = el('settings-fallback-reason-text');
    if (!banner) return;
    banner.hidden = !visible;
    if (visible && reasonEl) {
      const isStandalone = reasonCode === 'standalone_browser';
      reasonEl.textContent = isStandalone
        ? t('settings.fallback.standaloneBrowser')
        : t('settings.fallback.noHostModal');
    }
  }

  let settingsOpenReqSeq = 0;

  function openContextSettings(opts = {}) {
    const reqSeq = ++settingsOpenReqSeq;
    const targetSectionId = resolveSettingsSectionTarget(opts);
    const hasDesktopBridge = typeof window !== 'undefined' && typeof window.contextMeterAPI === 'object' && window.contextMeterAPI !== null;
    const isStandaloneBrowser = Boolean(typeof window !== 'undefined' && window.__AG_CM_STANDALONE_BROWSER__)
      || (!hasDesktopBridge && typeof location !== 'undefined' && /^https?:/i.test(String(location.protocol || '')) && !document.querySelector?.('[data-testid="settings-sidebar"], .settings-modal-container'));

    const applyHostOpenedSuccess = (mountRes) => {
      renderSettingsFallbackBanner(false);
      settingsRouteState = {
        mode: 'host',
        reason: mountRes?.reason || 'matched_host_settings',
        section: targetSectionId,
        updatedAtMs: Date.now()
      };
      if (isContextSettingsView || activeContextTab === 'settings') {
        switchContextTab(prevTabBeforeSettings || 'session');
      }
      if (targetSectionId) {
        hostSettingsCtrl?.scrollToSection?.(targetSectionId);
      }
      return { ...settingsRouteState };
    };

    const applyFallbackPane = (reasonText) => {
      settingsRouteState = {
        mode: 'fallback',
        reason: reasonText || 'host_settings_unavailable',
        section: targetSectionId,
        updatedAtMs: Date.now()
      };
      // 降级路径：若此时存在未挂载成功的宿主空弹窗挡在前方，尝试先触发原生关闭按钮以免遮挡备用表单
      try {
        const blockingModal = typeof document?.querySelector === 'function'
          ? document.querySelector('.settings-modal-container, [role="dialog"]')
          : null;
        if (blockingModal && !blockingModal.closest?.('#ag-context-meter, #ag-context-meter-radial-host')) {
          const closeBtn = blockingModal.querySelector?.('button[aria-label*="close" i], button[aria-label*="关闭" i], button[aria-label*="關閉" i], button[data-testid*="close" i]');
          if (closeBtn && typeof closeBtn.click === 'function') closeBtn.click();
        }
      } catch { }
      if (hostSettingsCtrl && hostSettingsCtrl.isHostPageSelected?.()) {
        hostSettingsCtrl.deactivateHostPage?.();
      }
      const wsNode = el('ag-cm-settings-workspace');
      if (wsNode && paneSettings && wsNode.parentElement !== paneSettings) {
        try {
          paneSettings.appendChild(wsNode);
          wsNode.classList?.remove?.('is-host-mounted');
        } catch { }
      }
      renderSettingsFallbackBanner(true, settingsRouteState.reason);

      if (el('panel')?.hidden) {
        if (activeContextTab !== 'settings') {
          prevTabBeforeSettings = activeContextTab;
        }
        activeContextTab = 'settings';
        isContextSettingsView = true;
        applyContextViewVisibility();
        showPanel('context');
        if (typeof refreshRehydrateStatus === 'function') void refreshRehydrateStatus();
      } else {
        switchContextTab('settings');
      }
      focusSettingsCardSection(targetSectionId);
      positionFloatingPanels();
      return { ...settingsRouteState };
    };

    if (!opts.forceFallbackPane && !isStandaloneBrowser && hostSettingsCtrl && typeof hostSettingsCtrl.openHostSettingsPage === 'function') {
      const mountRes = hostSettingsCtrl.openHostSettingsPage({
        section: targetSectionId,
        autoOpenHost: opts.autoOpenHost !== false,
        onResolved: (finalRes) => {
          if (state.disposed || reqSeq !== settingsOpenReqSeq) return;
          if (finalRes?.ok) {
            applyHostOpenedSuccess(finalRes);
          } else {
            applyFallbackPane(finalRes?.reason || 'host_settings_unavailable');
          }
        }
      });
      if (mountRes?.ok) {
        return applyHostOpenedSuccess(mountRes);
      }
      if (mountRes?.pending) {
        settingsRouteState = {
          mode: 'host_opening',
          reason: mountRes.reason || 'awaiting_host_modal_mount',
          section: targetSectionId,
          updatedAtMs: Date.now()
        };
        return { ...settingsRouteState };
      }
      return applyFallbackPane(mountRes?.reason || 'host_settings_unavailable');
    }

    return applyFallbackPane(opts.forceFallbackPane ? 'forced_fallback_pane' : (isStandaloneBrowser ? 'standalone_browser' : 'host_controller_unavailable'));
  }

  function closeContextSettings() {
    renderSettingsFallbackBanner(false);
    const backTab = (prevTabBeforeSettings && prevTabBeforeSettings !== 'settings') ? prevTabBeforeSettings : 'session';
    switchContextTab(backTab);
    positionFloatingPanels();
  }

  btnCtxSettings?.addEventListener('click', () => openContextSettings());
  btnCtxSettingsBack?.addEventListener('click', () => closeContextSettings());

  let quotaStateInitialized = false;

  /**
   * 兼容浏览器与精简测试环境的 SVG 节点创建函数。
   */
  function createQuotaSvgEl(tag) {
    if (typeof document === 'undefined') return null;
    if (typeof document.createElementNS === 'function') {
      return document.createElementNS('http://www.w3.org/2000/svg', tag);
    }
    return typeof document.createElement === 'function' ? document.createElement(tag) : null;
  }

  function syncContextModelSelectionFromState() {
    const activeConvId = state.activeConversationId || state.conversationId || state.route || null;

    // 1. 最高优先级：宿主输入框旁真实选中的模型（排除插件自身 DOM）
    const hostSelected = extractHostSelectedModel();
    let exactId = null;
    let detectedProduct = null;
    let detectedEffort = null;
    let isConfirmed = false;

    if (hostSelected && hostSelected.productKey) {
      exactId = hostSelected.modelId;
      detectedProduct = hostSelected.productKey;
      detectedEffort = hostSelected.effort || null;
      isConfirmed = true;
    } else if (state.latest && activeConvId) {
      // 2. 次优先级：检查 state.latest 是否属于当前活跃会话且非历史归档模型
      const candidateId = resolveStableModelKeyClient(state.latest);
      if (candidateId) {
        const configs = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
        const matchedCfg = Array.isArray(configs) && configs.length > 0
          ? configs.find(c => (resolveStableModelKeyClient(c) || c.modelId) === candidateId)
          : null;
        const isAllowedInCatalog = Array.isArray(configs) && configs.length > 0
          ? Boolean(matchedCfg && !matchedCfg.isHistorical)
          : true;
        if (isAllowedInCatalog) {
          const g = groupProductSafe({
            modelId: candidateId,
            label: state.latest?.model || candidateId,
            modelOrAlias: state.latest?.modelOrAlias,
            effort: state.latest?.effort
          });
          exactId = candidateId;
          detectedProduct = g.productKey;
          detectedEffort = g.effort || state.latest?.effort || null;
          isConfirmed = true;
        }
      }
    }

    if (isConfirmed && exactId && detectedProduct) {
      activeSessionModelKey = exactId;
      activeSessionProductKey = detectedProduct;
      activeSessionEffort = detectedEffort;
      activeSessionModelLabel = hostSelected?.productLabel || hostSelected?.rawText || state.latest?.model || null;
      activeSessionEffortUnknown = Boolean(hostSelected?.effortUnknown);
      activeSessionModelUnknown = Boolean(hostSelected?.isUnknownModel);
      activeSessionModelRole = hostSelected?.role || null;
      activeSessionModelConfirmed = true;
    } else {
      activeSessionModelConfirmed = false;
      activeSessionModelKey = null;
      activeSessionProductKey = null;
      activeSessionEffort = null;
      activeSessionModelLabel = null;
      activeSessionEffortUnknown = false;
      activeSessionModelUnknown = false;
      activeSessionModelRole = null;
    }

    if (typeof renderQuotaBoard === 'function') renderQuotaBoard();
  }

  async function saveSettingsPayloadBridge(payload = {}) {
    const ipcFn = window.contextMeterAPI?.saveSettings
      ? () => window.contextMeterAPI.saveSettings(payload)
      : null;
    if (!ipcFn && !hasLiveHttpBridge()) {
      return reportSettingsSave({ ok: false, error: t('msg.noHostBridge') });
    }
    try {
      const out = await callBackendWithPriority({
        ipcCall: ipcFn,
        liveRoute: '/save-settings',
        liveBody: payload
      });
      return reportSettingsSave(out.result || { ok: false, error: t('msg.noHostBridge') });
    } catch (e) {
      return reportSettingsSave({ ok: false, error: e?.message || t('msg.noHostBridge') });
    }
  }

  function reportSettingsSave(result) {
    const status = el('prefs-save-status');
    if (status) status.textContent = result?.ok === true ? t('prefs.saved') : t('prefs.saveError', { reason: result?.error || t('msg.unknownErr') });
    return result;
  }

  async function invokeRestartHostApi() {
    if (typeof window !== 'undefined' && typeof window.contextMeterAPI?.restartHost === 'function') {
      return await window.contextMeterAPI.restartHost();
    }
    if (hasLiveHttpBridge()) {
      try {
        return await postLiveHttpEndpoint('/restart-host', {});
      } catch {
        return { ok: true, supported: false };
      }
    }
    return { ok: true, supported: false };
  }

  async function invokeRehydrateApi(endpoint, payload = {}) {
    const ipcMap = {
      status: window.contextMeterAPI?.getRehydrateStatus,
      apply: window.contextMeterAPI?.applyRehydrate,
      disable: window.contextMeterAPI?.disableRehydrate,
      restore: window.contextMeterAPI?.restoreRehydrate,
      installPython: window.contextMeterAPI?.installRehydratePython
    };
    const routeMap = {
      status: '/rehydrate-status',
      apply: '/rehydrate-apply',
      disable: '/rehydrate-disable',
      restore: '/rehydrate-restore',
      installPython: '/rehydrate-install-python'
    };
    const ipcFn = typeof ipcMap[endpoint] === 'function' ? () => ipcMap[endpoint](payload) : null;
    const liveRoute = routeMap[endpoint] || '';
    if ((!ipcFn && !hasLiveRouteCapability(liveRoute)) || !liveRoute) {
      return { ok: false, errorKey: 'rehydrate.result.noBridge', error: t('rehydrate.result.noBridge'), unavailable: true };
    }
    try {
      const out = await callBackendWithPriority({
        ipcCall: ipcFn,
        liveRoute,
        liveBody: payload
      });
      return out.result || { ok: false, errorKey: 'rehydrate.result.noBridge', error: t('rehydrate.result.noBridge'), unavailable: true };
    } catch (e) {
      return { ok: false, error: e?.message || t('rehydrate.result.noBridge') };
    }
  }


  function yieldForSettingsPaint() {
    if (typeof requestAnimationFrame === 'function') {
      return new Promise((resolve) => requestAnimationFrame(resolve));
    }
    if (typeof MessageChannel === 'function') {
      return new Promise((resolve) => {
        const mc = new MessageChannel();
        mc.port1.onmessage = () => resolve();
        mc.port2.postMessage(null);
      });
    }
    return Promise.resolve();
  }

  let isRestartInProgress = false;

  async function executeClientRestart() {
    if (isRestartInProgress) return;
    isRestartInProgress = true;
    if (btnModalRestartConfirm) btnModalRestartConfirm.disabled = true;

    const feedbackEl = modalRestartFeedback;
    if (feedbackEl) {
      feedbackEl.textContent = t('client.restart.triggering');
      feedbackEl.hidden = false;
    }

    const res = await invokeRestartHostApi();
    if (!res || res.supported === false) {
      hostSupportsRestart = false;
      if (feedbackEl) {
        feedbackEl.textContent = t('client.restart.hostNotSupported');
        feedbackEl.hidden = false;
      }
      isRestartInProgress = false;
      if (btnModalRestartConfirm) btnModalRestartConfirm.disabled = false;
      return;
    }
    if (res.ok === false) {
      if (feedbackEl) {
        feedbackEl.textContent = t('client.restart.failed', { err: translateBackendText(res.error) || t('msg.unknownErr') });
        feedbackEl.hidden = false;
      }
      isRestartInProgress = false;
      if (btnModalRestartConfirm) btnModalRestartConfirm.disabled = false;
      return;
    }

    if (feedbackEl) {
      feedbackEl.textContent = t('models.restart.restarting');
      feedbackEl.hidden = false;
    }
    if (restartTimeoutTimer) clearTimeout(restartTimeoutTimer);
    restartTimeoutTimer = setTimeout(() => {
      if (!state.disposed && feedbackEl) {
        feedbackEl.textContent = t('models.restart.notExited');
        feedbackEl.hidden = false;
      }
      isRestartInProgress = false;
      if (btnModalRestartConfirm) btnModalRestartConfirm.disabled = false;
    }, 15000);
  }

  function disposeModalTopHost() {
    try {
      if (modalTopHost) {
        modalTopHost.remove?.();
      }
    } catch { }
    modalTopHost = null;
    modalTopShadow = null;
  }

  function ensureGlobalRestartModalTopLayer() {
    if (!globalRestartModal || typeof document === 'undefined' || !document.body) return;
    if (typeof document.createElement !== 'function') return;
    try {
      const activePortal = typeof document.querySelector === 'function'
        ? (document.querySelector('[data-base-ui-portal] .settings-modal-container')?.closest?.('[data-base-ui-portal]')
          || document.querySelector('.settings-modal-backdrop')?.closest?.('[data-base-ui-portal]')
          || null)
        : null;
      const targetParent = activePortal || document.body;
      if (!modalTopHost || !modalTopShadow) {
        const candidate = document.createElement('div');
        if (!candidate || typeof candidate.attachShadow !== 'function') return;
        const cShadow = candidate.attachShadow({ mode: 'open' });
        if (!cShadow || cShadow === shadow) return;
        candidate.id = MODAL_TOP_HOST_ID;
        candidate.setAttribute?.('data-ag-modal-top-layer', 'true');
        if (candidate.style) {
          candidate.style.cssText = 'position:fixed!important;inset:0!important;width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:visible!important;pointer-events:none!important;z-index:2147483647!important;';
        }
        const srcStyle = shadow.querySelector?.('style')?.textContent || '';
        const stEl = document.createElement('style');
        if (stEl) {
          stEl.textContent = srcStyle;
          cShadow.appendChild?.(stEl);
        }
        cShadow.appendChild?.(globalRestartModal);
        modalTopHost = candidate;
        modalTopShadow = cShadow;
        earlyDisposeHooks.push(disposeModalTopHost);
      }
      if (modalTopHost.parentElement !== targetParent) {
        targetParent.appendChild?.(modalTopHost);
      }
      try {
        modalTopHost.inert = false;
        modalTopHost.removeAttribute?.('inert');
        modalTopHost.removeAttribute?.('aria-hidden');
        syncHostSettingsThemeAttrs(modalTopHost);
      } catch { }
    } catch { }
  }

  function openClientRestartConfirmFlow() {
    if (isRestartInProgress || globalRestartModal?.open) return;
    if (!hostSupportsRestart) {
      const upStatusEl = el('up-pop-status');
      const upPop = el('update-popover');
      if (upStatusEl && upPop && upPop.style.display === 'block') {
        upStatusEl.style.display = 'block';
        upStatusEl.textContent = t('client.restart.hostNotSupported');
      }
      renderQuotaBoard?.();
      return;
    }
    if (globalRestartModal) {
      ensureGlobalRestartModalTopLayer();
      const titleEl = el('modal-restart-title');
      const textEl = el('modal-restart-text');
      if (titleEl) titleEl.textContent = t('models.restartConfirm.title');
      if (textEl) textEl.textContent = t('models.restartConfirm.text');
      if (btnModalRestartCancel) btnModalRestartCancel.textContent = t('models.restartConfirm.cancel');
      if (btnModalRestartConfirm) {
        btnModalRestartConfirm.textContent = t('models.restartConfirm.go');
        btnModalRestartConfirm.disabled = false;
      }
      if (modalRestartFeedback) {
        modalRestartFeedback.textContent = '';
        modalRestartFeedback.hidden = true;
      }
      globalRestartModal.hidden = false;
      try {
        if (typeof globalRestartModal.showModal === 'function' && !globalRestartModal.open) {
          globalRestartModal.showModal();
        }
      } catch { }
      try {
        btnModalRestartConfirm?.focus?.();
        setTimeout(() => {
          if (!state.disposed && globalRestartModal && !globalRestartModal.hidden) {
            try { btnModalRestartConfirm?.focus?.(); } catch { }
          }
        }, 0);
      } catch { }
    }
  }

  function closeClientRestartConfirm() {
    if (!globalRestartModal) return;
    try {
      if (globalRestartModal.open && typeof globalRestartModal.close === 'function') {
        globalRestartModal.close();
      }
    } catch { }
    globalRestartModal.hidden = true;
  }

  btnModalRestartCancel?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    closeClientRestartConfirm();
  });
  globalRestartModal?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    if (e.target === globalRestartModal) closeClientRestartConfirm();
  });
  globalRestartModal?.addEventListener('cancel', (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    closeClientRestartConfirm();
  });
  earlyDisposeHooks.push(closeClientRestartConfirm);

  btnModalRestartConfirm?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    void executeClientRestart();
  });

  // -----------------------------------------------------------------------
  // 速度对比分页与纯 SVG 图表渲染
  // -----------------------------------------------------------------------
  function createSvgEl(tag, attrs = {}) {
    const doc = typeof document !== 'undefined' ? document : null;
    if (!doc) return null;
    const node = typeof doc.createElementNS === 'function'
      ? doc.createElementNS('http://www.w3.org/2000/svg', tag)
      : (typeof doc.createElement === 'function' ? doc.createElement(tag) : null);
    if (!node) return null;
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null && typeof node.setAttribute === 'function') node.setAttribute(k, String(v));
    }
    return node;
  }

  applyContextViewVisibility();

  // -------------------------------------------------------------
  // 模块 3.5: 系统增强、提示词档位与推荐配置控制器
  // -------------------------------------------------------------
  const rehydrateBadge = el('rehydrate-badge');
  const rehydrateStatHook = el('rehydrate-stat-hook');
  const rehydrateStatScript = el('rehydrate-stat-script');
  const rehydrateStatPython = el('rehydrate-stat-python');
  const rehydrateStatSiblings = el('rehydrate-stat-siblings');
  const btnRehydrateSwitch = el('btn-rehydrate-switch');
  const btnRehydrateInstallPython = el('btn-rehydrate-install-python');
  const btnRehydrateRefresh = el('btn-rehydrate-refresh');
  const btnRehydrateRemove = el('btn-rehydrate-remove');
  const rehydrateResultBox = el('rehydrate-result-box');
  const rehydrateResultText = el('rehydrate-result-text');
  const btnToggleRehydrateDetails = el('btn-toggle-rehydrate-details');
  const rehydrateDetailsBody = el('rehydrate-details-body');
  const rehydrateDetailsArrow = el('rehydrate-details-arrow');
  const rehydratePathsMeta = el('rehydrate-paths-meta');
  const linkRehydrateAuthor = el('link-rehydrate-author');
  const btnCopyRehydrateLink = el('btn-copy-rehydrate-link');
  const rehydrateLinkToast = el('rehydrate-link-toast');
  const REHYDRATE_AUTHOR_URL = 'https://agy-rehydrate.pages.dev/';
  let currentRehydrateStatus = null;
  let rehydrateStatusReqSeq = 0;
  let isRehydrateBusy = false;
  let rehydrateResultState = null;     // { ok, resolveMessage, isConfirmHint }
  let rehydrateToastTimer = null;
  let rehydrateRemoveArmed = false;
  let rehydrateRemoveArmTimer = null;

  function copyUrlWithToast(targetUrl, showToastFn, fromFailedOpen = false) {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(targetUrl);
        copied = true;
      }
    } catch { }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = targetUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copied = true;
      } catch { }
    }
    showToastFn(fromFailedOpen ? t('models.linkCopyFallback') : t('models.copyOk'));
  }

  async function openExternalWithFallback(targetUrl, showToastFn, openedMsgKey = 'models.linkOpened') {
    let opened = false;
    try {
      if (window.contextMeterAPI?.openExternal) {
        const res = await window.contextMeterAPI.openExternal(targetUrl);
        if (res && res.ok) opened = true;
      }
    } catch { }

    if (!opened) {
      try {
        const w = window.open(targetUrl, '_blank');
        if (w) opened = true;
      } catch { }
    }

    if (opened) {
      showToastFn(t(openedMsgKey));
    } else {
      copyUrlWithToast(targetUrl, showToastFn, true);
    }
  }
  /** 解析后端或增强桥接返回错误，兼容 errorKey 与后端原文翻译 */
  function resolveSettingsErrorText(rawOrRes, fallbackKey = 'msg.unknownErr') {
    if (rawOrRes && typeof rawOrRes === 'object') {
      if (rawOrRes.errorKey) return t(rawOrRes.errorKey);
      return translateBackendText(rawOrRes.error ?? rawOrRes.message) || t(fallbackKey);
    }
    return translateBackendText(rawOrRes) || t(fallbackKey);
  }

  function showRehydrateToast(msg) {
    if (!rehydrateLinkToast) return;
    if (rehydrateToastTimer) clearTimeout(rehydrateToastTimer);
    rehydrateLinkToast.textContent = msg;
    rehydrateLinkToast.style.display = 'block';
    rehydrateToastTimer = setTimeout(() => {
      rehydrateLinkToast.style.display = 'none';
    }, 4500);
  }

  function showRehydrateResult(ok, messageOrResolver, opts = {}) {
    if (!rehydrateResultBox || !rehydrateResultText) return;
    const resolveMessage = typeof messageOrResolver === 'function'
      ? messageOrResolver
      : () => String(messageOrResolver ?? '');
    rehydrateResultState = { ok, resolveMessage, isConfirmHint: Boolean(opts?.isConfirmHint) };
    rehydrateResultBox.style.display = 'block';
    rehydrateResultBox.className = `unlock-result-box ${ok ? 'result-success' : 'result-error'}`;
    rehydrateResultText.textContent = resolveMessage();
  }

  function disarmRehydrateRemove({ restoreText = true, clearConfirmHint = true } = {}) {
    if (rehydrateRemoveArmTimer) {
      clearTimeout(rehydrateRemoveArmTimer);
      rehydrateRemoveArmTimer = null;
    }
    const wasArmed = rehydrateRemoveArmed;
    rehydrateRemoveArmed = false;
    if (restoreText && btnRehydrateRemove && !isRehydrateBusy) {
      btnRehydrateRemove.textContent = t('rehydrate.btn.remove');
    }
    if (clearConfirmHint && rehydrateResultState?.isConfirmHint && rehydrateResultBox) {
      rehydrateResultBox.style.display = 'none';
      rehydrateResultState = null;
    }
    return wasArmed;
  }

  function syncRehydrateInteractiveState() {
    const d = currentRehydrateStatus;
    const busy = Boolean(isRehydrateBusy);
    const unavailable = Boolean(d && d.supported === false);
    const corrupt = Boolean(d && d.hooksFileValid === false);
    const modCfgCorrupt = Boolean(d && d.modulesConfigValid === false);
    const pyBlocked = Boolean(d && d.supported !== false && !d.pythonReady);
    if (btnRehydrateInstallPython) {
      btnRehydrateInstallPython.hidden = !pyBlocked;
      btnRehydrateInstallPython.disabled = busy || unavailable;
    }
    if (btnRehydrateSwitch) {
      const enabled = Boolean(d?.hookRegistered && d?.hookEnabled);
      btnRehydrateSwitch.setAttribute('aria-checked', String(enabled));
      btnRehydrateSwitch.disabled = !d || busy || unavailable || corrupt || modCfgCorrupt || (!enabled && pyBlocked);
    }
    if (btnRehydrateRemove) btnRehydrateRemove.disabled = busy || unavailable || corrupt || (!d?.hookRegistered && !d?.scriptInstalled);
    if (rehydrateRemoveArmed && btnRehydrateRemove?.disabled) {
      disarmRehydrateRemove();
    }
    if (btnRehydrateRefresh) btnRehydrateRefresh.disabled = busy;
  }

  function renderRehydrateSectionUI() {
    syncRehydrateInteractiveState();
    const d = currentRehydrateStatus;
    const unread = !d || d.supported === false;
    if (rehydrateBadge) {
      if (unread) {
        rehydrateBadge.textContent = t('rehydrate.status.unread');
        rehydrateBadge.className = 'key-pill pill-muted';
      } else if (d.status === 'enabled') {
        rehydrateBadge.textContent = t('rehydrate.status.enabled');
        rehydrateBadge.className = 'key-pill pill-ok';
      } else if (d.status === 'disabled') {
        rehydrateBadge.textContent = t('rehydrate.status.disabled');
        rehydrateBadge.className = 'key-pill pill-muted';
      } else if (d.status === 'broken') {
        rehydrateBadge.textContent = t('rehydrate.status.broken');
        rehydrateBadge.className = 'key-pill pill-warn';
      } else if (d.status === 'corrupt_hooks_json') {
        rehydrateBadge.textContent = t('rehydrate.status.corrupt');
        rehydrateBadge.className = 'key-pill pill-warn';
      } else {
        rehydrateBadge.textContent = t('rehydrate.status.notInstalled');
        rehydrateBadge.className = 'key-pill pill-muted';
      }
    }
    if (rehydrateStatHook) {
      rehydrateStatHook.textContent = unread
        ? t('rehydrate.status.unread')
        : (d.hookRegistered ? (d.hookEnabled ? t('rehydrate.state.hookEnabled') : t('rehydrate.state.hookDisabled')) : t('rehydrate.state.hookNone'));
    }
    if (rehydrateStatScript) {
      rehydrateStatScript.textContent = unread
        ? t('rehydrate.status.unread')
        : (d.scriptInstalled ? (d.scriptMatchesBundled ? t('rehydrate.state.scriptSynced') : t('rehydrate.state.scriptCustom')) : t('rehydrate.state.scriptMissing'));
    }
    if (rehydrateStatPython) {
      rehydrateStatPython.textContent = unread
        ? t('rehydrate.status.unread')
        : (d.pythonReady ? t('rehydrate.state.pythonOk', { ver: d.pythonVersion || '3.10+' }) : (d.pythonVersion ? t('rehydrate.state.pythonOld', { ver: d.pythonVersion }) : t('rehydrate.state.pythonMissing')));
    }
    if (rehydrateStatSiblings) {
      if (unread) {
        rehydrateStatSiblings.textContent = t('rehydrate.status.unread');
      } else if (d.hooksFileValid === false) {
        rehydrateStatSiblings.textContent = t('rehydrate.state.siblingsBlocked');
      } else if (Array.isArray(d.otherHookNames) && d.otherHookNames.length > 0) {
        rehydrateStatSiblings.textContent = t('rehydrate.state.siblingsList', { names: d.otherHookNames.join(', ') });
      } else {
        rehydrateStatSiblings.textContent = t('rehydrate.state.siblingsNone');
      }
    }
    if (rehydratePathsMeta && d && (d.hooksJsonPath || d.deployedScriptPath)) {
      rehydratePathsMeta.textContent = t('rehydrate.paths.summary', {
        hooksJson: d.hooksJsonPath || '~/.gemini/config/hooks.json',
        script: d.deployedScriptPath || '~/.gemini/config/hooks/rehydrate_after_compact.py'
      });
    }
    if (rehydrateDetailsArrow && rehydrateDetailsBody) {
      const open = rehydrateDetailsBody.style.display === 'block';
      rehydrateDetailsArrow.textContent = open ? t('drawer.shortCollapse') : t('drawer.shortExpand');
    }
    syncHostSettingsUi();
  }

  function applyRehydrateStatusPayload(statusData) {
    currentRehydrateStatus = statusData;
    renderRehydrateSectionUI();
    if (statusData && (statusData.status === 'corrupt_hooks_json' || statusData.status === 'broken' || statusData.modulesConfigValid === false) && statusData.errorKey) {
      showRehydrateResult(false, () => t(statusData.errorKey));
    }
  }

  async function refreshRehydrateStatus() {
    const seq = ++rehydrateStatusReqSeq;
    try {
      const res = await invokeRehydrateApi('status', {});
      if (seq !== rehydrateStatusReqSeq) return;
      if (res && res.ok && res.data) {
        applyRehydrateStatusPayload(res.data);
      } else if (res && res.unavailable) {
        currentRehydrateStatus = { supported: false };
        renderRehydrateSectionUI();
      } else {
        renderRehydrateSectionUI();
      }
    } catch {
      if (seq !== rehydrateStatusReqSeq) return;
      currentRehydrateStatus = null;
      renderRehydrateSectionUI();
    }
  }

  async function runRehydrateAction(endpoint, btnEl, busyKey, idleKey, onSuccess, payload = {}) {
    if (isRehydrateBusy) return;
    isRehydrateBusy = true;
    syncRehydrateInteractiveState();
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = t(busyKey);
    }
    showRehydrateResult(true, () => t(busyKey));
    try {
      await yieldForSettingsPaint();
      const res = await invokeRehydrateApi(endpoint, payload);
      if (!res || !res.ok) {
        if (res?.status) applyRehydrateStatusPayload(res.status);
        showRehydrateResult(false, () => t('rehydrate.result.fail', { err: resolveSettingsErrorText(res, 'msg.unknownErr') }));
      } else {
        if (res.status) applyRehydrateStatusPayload(res.status);
        else await refreshRehydrateStatus();
        showRehydrateResult(true, onSuccess(res));
      }
    } catch (e) {
      const rawErr = e?.message;
      showRehydrateResult(false, () => t('rehydrate.result.fail', { err: translateBackendText(rawErr) || t('msg.unknownErr') }));
    } finally {
      isRehydrateBusy = false;
      if (btnEl) btnEl.textContent = t(idleKey);
      syncRehydrateInteractiveState();
    }
  }

  btnRehydrateInstallPython?.addEventListener('click', () => {
    disarmRehydrateRemove();
    void runRehydrateAction('installPython', btnRehydrateInstallPython, 'rehydrate.btn.installPythonBusy', 'rehydrate.btn.installPython', (res) => {
      const ver = res?.python?.version || res?.status?.pythonVersion || '3.12';
      if (res?.alreadyInstalled) return () => t('rehydrate.result.pythonAlreadyReady', { ver });
      return () => t('rehydrate.result.pythonInstalled', { ver });
    });
  });

  btnRehydrateSwitch?.addEventListener('click', () => {
    disarmRehydrateRemove();
    if (currentRehydrateStatus?.hookRegistered && currentRehydrateStatus?.hookEnabled) {
      void runRehydrateAction('disable', null, 'rehydrate.btn.disableBusy', null, () => () => t('rehydrate.result.disabled'));
      return;
    }
    void runRehydrateAction('apply', null, 'rehydrate.btn.enableBusy', null, (res) => {
      if (res.changed === false) return () => t('rehydrate.result.alreadyEnabled');
      const p = res.status?.hooksJsonPath || '~/.gemini/config/hooks.json';
      return () => t('rehydrate.result.enabled', { path: p });
    });
  });

  btnRehydrateRemove?.addEventListener('click', () => {
    if (isRehydrateBusy) return;
    if (!rehydrateRemoveArmed) {
      rehydrateRemoveArmed = true;
      if (rehydrateRemoveArmTimer) clearTimeout(rehydrateRemoveArmTimer);
      if (btnRehydrateRemove) btnRehydrateRemove.textContent = t('rehydrate.btn.removeConfirm');
      showRehydrateResult(true, () => t('rehydrate.result.confirmRemoveHint'), { isConfirmHint: true });
      rehydrateRemoveArmTimer = setTimeout(() => {
        rehydrateRemoveArmTimer = null;
        disarmRehydrateRemove({ restoreText: true, clearConfirmHint: true });
      }, 4500);
      return;
    }
    disarmRehydrateRemove({ restoreText: false, clearConfirmHint: false });
    void runRehydrateAction('restore', btnRehydrateRemove, 'rehydrate.btn.removeBusy', 'rehydrate.btn.remove', () => () => t('rehydrate.result.removed'), { force: true });
  });

  btnRehydrateRefresh?.addEventListener('click', () => {
    if (isRehydrateBusy) return;
    disarmRehydrateRemove();
    void refreshRehydrateStatus();
  });

  btnToggleRehydrateDetails?.addEventListener('click', () => {
    if (!rehydrateDetailsBody) return;
    const isHidden = rehydrateDetailsBody.style.display === 'none' || !rehydrateDetailsBody.style.display;
    rehydrateDetailsBody.style.display = isHidden ? 'block' : 'none';
    btnToggleRehydrateDetails.setAttribute('aria-expanded', String(isHidden));
    renderRehydrateSectionUI();
  });

  linkRehydrateAuthor?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void openExternalWithFallback(REHYDRATE_AUTHOR_URL, showRehydrateToast, 'rehydrate.credit.linkOpened');
  });

  linkRehydrateAuthor?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      void openExternalWithFallback(REHYDRATE_AUTHOR_URL, showRehydrateToast, 'rehydrate.credit.linkOpened');
    }
  });

  btnCopyRehydrateLink?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    copyUrlWithToast(REHYDRATE_AUTHOR_URL, showRehydrateToast, false);
  });

  // 热力图视图切换（每天 / 每周 / 累计总量）

  // 费用估算范围（默认本期：自然月）与估值模式（默认参考模型折算，首屏展示真实用量价值）
  let activeCostScope = defaultViewPrefs.costScope; // 'period' | 'all'
  let costModelMode = 'ref'; // 'ref' | 'hybrid' | 'identified'
  let activeRefMode = 'all'; // 兼容旧接口 'all' | 'hybrid'

  function switchCostScope(scope) {
    activeCostScope = scope;
    setPillActive(el('cost-btn-scope-period'), scope === 'period');
    setPillActive(el('cost-btn-scope-all'), scope === 'all');
    renderActiveCostEstimateView();
  }
  el('cost-btn-scope-period')?.addEventListener('click', () => switchCostScope('period'));
  el('cost-btn-scope-all')?.addEventListener('click', () => switchCostScope('all'));

  function switchCostModelMode(mode) {
    costModelMode = mode;
    setPillActive(el('cost-btn-mode-ref'), mode === 'ref');
    setPillActive(el('cost-btn-mode-hybrid'), mode === 'hybrid');
    setPillActive(el('cost-btn-mode-identified'), mode === 'identified');
    renderActiveCostEstimateView();
  }
  el('cost-btn-mode-ref')?.addEventListener('click', () => switchCostModelMode('ref'));
  el('cost-btn-mode-hybrid')?.addEventListener('click', () => switchCostModelMode('hybrid'));
  el('cost-btn-mode-identified')?.addEventListener('click', () => switchCostModelMode('identified'));

  function toggleRefCostDrawer(forceOpen) {
    const body = el('ref-cost-drawer-body');
    const btn = el('btn-toggle-ref-cost-drawer');
    if (!body) return;
    const curHidden = body.style.display === 'none' || !body.style.display;
    const next = typeof forceOpen === 'boolean' ? forceOpen : curHidden;
    body.style.display = next ? 'block' : 'none';
    if (btn) btn.textContent = next ? t('cost.btnCollapse') : t('cost.btnExpand');
  }
  el('btn-toggle-ref-cost-drawer')?.addEventListener('click', () => toggleRefCostDrawer());

  function switchRefMode(mode) {
    activeRefMode = mode;
    costModelMode = mode === 'hybrid' ? 'hybrid' : 'ref';
    setPillActive(el('btn-ref-mode-all'), mode === 'all');
    setPillActive(el('btn-ref-mode-hybrid'), mode === 'hybrid');
    renderActiveCostEstimateView();
  }
  el('btn-ref-mode-all')?.addEventListener('click', () => switchRefMode('all'));
  el('btn-ref-mode-hybrid')?.addEventListener('click', () => switchRefMode('hybrid'));

  function renderActiveCostEstimateView() {
    const isPeriod = activeCostScope === 'period';
    const titleEl = el('cost-card-title');
    const periodTag = el('cost-period-tag');
    const grandVal = el('cost-grand-val');
    const grandSub = el('cost-grand-sub');
    const covPill = el('cost-coverage-pill');
    const usageSummary = el('cost-usage-summary');
    const breakdown = el('cost-breakdown-info');

    // 分类卡片 DOM
    const inVal = el('ref-cost-input-val');
    const inTok = el('ref-cost-input-tok');
    const caVal = el('ref-cost-cache-val');
    const caTok = el('ref-cost-cache-tok');
    const outVal = el('ref-cost-output-val');
    const outTok = el('ref-cost-output-tok');

    if (titleEl) titleEl.textContent = isPeriod ? t('cost.title') : t('cost.titleAll');
    if (periodTag) {
      const pKey = formatPeriodCalendarLabel(ANTIGRAVITY_TOKEN_DATA.currentPeriod);
      periodTag.textContent = isPeriod ? pKey : t('cost.allHistory');
    }

    // 1. 提取当前范围真实用量与折算数据
    const curIn = isPeriod
      ? Number(ANTIGRAVITY_TOKEN_DATA.summary?.currentMonthInput || 0)
      : Number(ANTIGRAVITY_TOKEN_DATA.summary?.totalInputTokens || 0);
    const curCa = isPeriod
      ? Number(ANTIGRAVITY_TOKEN_DATA.summary?.currentMonthCache || 0)
      : Number(ANTIGRAVITY_TOKEN_DATA.summary?.totalCacheTokens || 0);
    const curOut = isPeriod
      ? Number(ANTIGRAVITY_TOKEN_DATA.summary?.currentMonthOutput || 0)
      : Number(ANTIGRAVITY_TOKEN_DATA.summary?.totalOutputTokens || 0);
    const curTotal = isPeriod
      ? Number(ANTIGRAVITY_TOKEN_DATA.summary?.monthTokens || (curIn + curCa + curOut))
      : Number(ANTIGRAVITY_TOKEN_DATA.summary?.grandTotalTokens || (curIn + curCa + curOut));

    const refAll = ANTIGRAVITY_TOKEN_DATA.referenceCost?.all || {};
    const refMonth = ANTIGRAVITY_TOKEN_DATA.referenceCost?.currentMonth || {};
    const refHybridAll = ANTIGRAVITY_TOKEN_DATA.referenceCost?.hybrid || {};
    const refHybridMonth = ANTIGRAVITY_TOKEN_DATA.referenceCost?.currentMonthHybrid || refHybridAll;

    const curRef = isPeriod ? refMonth : refAll;
    const curHybrid = isPeriod ? refHybridMonth : refHybridAll;

    const ceSourceMap = ANTIGRAVITY_TOKEN_DATA.costEstimateBySource || {};
    const ceAll = ceSourceMap[activeTokenSource] || ceSourceMap.all || ANTIGRAVITY_TOKEN_DATA.costEstimate || {};
    const cePeriod = ANTIGRAVITY_TOKEN_DATA.costEstimateCurrentMonth || ceAll;
    const curIdentified = isPeriod ? cePeriod : ceAll;

    let apiCost = 0;
    let pillText = t('cost.covFull');
    let pillClass = 'key-pill pill-good';

    const inShare = el('ref-cost-input-share');
    const inBar = el('ref-cost-input-bar');
    const caShare = el('ref-cost-cache-share');
    const caBar = el('ref-cost-cache-bar');
    const outShare = el('ref-cost-output-share');
    const outBar = el('ref-cost-output-bar');
    let cInUSD = 0, cCaUSD = 0, cOutUSD = 0;

    // 2. 估值模式计算
    let effectiveRef = curRef;
    if ((effectiveRef.totalCostUSD === undefined || effectiveRef.totalCostUSD === null) && curTotal > 0) {
      const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
      if (core && core.calculateReferenceModelCost) {
        effectiveRef = core.calculateReferenceModelCost({
          inputTokens: curIn,
          outputTokens: curOut,
          cacheTokens: curCa,
          totalTokens: curTotal
        }, 'gemini-3.8-flash', { pricingDate: '2026-11-09', mode: 'all' });
      }
    }

    const rateIn = Number(effectiveRef.matchedTier?.inputPerMillion ?? 0.75);
    const rateCa = Number(effectiveRef.matchedTier?.cacheReadPerMillion ?? 0.075);
    const rateOut = Number(effectiveRef.matchedTier?.outputPerMillion ?? 3.75);

    // 更新小摘要来源与时间描述行及非实付常驻标识
    const scopeDescEl = el('cost-scope-desc');
    if (scopeDescEl) {
      const srcName = activeTokenSource === 'desktop' ? t('tokens.srcDesktopLabel') : activeTokenSource === 'cli' ? 'CLI' : t('tokens.srcAllLabel');
      const pLabel = isPeriod ? formatPeriodCalendarLabel(ANTIGRAVITY_TOKEN_DATA.currentPeriod) : t('cost.allHistory');
      scopeDescEl.textContent = `${srcName} · ${pLabel}`;
    }
    const nonPaidBadge = el('cost-non-paid-badge');
    if (nonPaidBadge) nonPaidBadge.textContent = t('cost.nonPaidBadge');

    if (costModelMode === 'ref') {
      apiCost = Number(effectiveRef.totalCostUSD || 0);
      if (grandVal) {
        if (apiCost > 0) {
          grandVal.textContent = t('cost.approx', { val: apiCost.toFixed(2) });
          grandVal.title = formatUsdMetricTooltip(apiCost);
        } else if (curTotal > 0 && curIn === 0 && curCa === 0 && curOut === 0) {
          grandVal.textContent = t('cost.notReady');
          grandVal.title = t('cost.notReady');
        } else {
          grandVal.textContent = '$0.00';
          grandVal.title = t('cost.noRecords');
        }
      }
      if (grandSub) {
        grandSub.textContent = t('cost.refSub', {
          model: effectiveRef.modelDisplayName || 'Gemini 3.8 Flash',
          in: rateIn.toFixed(2),
          ca: rateCa.toFixed(3),
          out: rateOut.toFixed(2)
        });
      }
      pillText = t('cost.modeRef');
      pillClass = 'key-pill pill-muted';

      cInUSD = Number(effectiveRef.inputCostUSD || (curIn * rateIn / 1e6));
      cCaUSD = Number(effectiveRef.cacheCostUSD || (curCa * rateCa / 1e6));
      cOutUSD = Number(effectiveRef.outputCostUSD || (curOut * rateOut / 1e6));
      if (inVal) inVal.textContent = `$${cInUSD.toFixed(2)}`;
      if (inTok) inTok.textContent = `${fmtYi(curIn)} tok`;
      if (caVal) caVal.textContent = `$${cCaUSD.toFixed(2)}`;
      if (caTok) caTok.textContent = t('cost.tokCacheDiscount', { tok: fmtYi(curCa) });
      if (outVal) outVal.textContent = `$${cOutUSD.toFixed(2)}`;
      if (outTok) outTok.textContent = `${fmtYi(curOut)} tok`;
    } else if (costModelMode === 'hybrid') {
      const h = curHybrid.hybrid || {};
      apiCost = Number(h.combinedTotalUSD || effectiveRef.totalCostUSD || 0);
      if (grandVal) {
        grandVal.textContent = t('cost.approx', { val: apiCost.toFixed(2) });
        grandVal.title = `${t('cost.hybridSub', { known: Number(h.knownCostUSD || 0).toFixed(2), res: Number(h.unpricedResidualCostUSD || 0).toFixed(2) })} | ${formatUsdMetricTooltip(apiCost)}`;
      }
      if (grandSub) {
        grandSub.textContent = t('cost.hybridSub', {
          known: Number(h.knownCostUSD || 0).toFixed(2),
          res: Number(h.unpricedResidualCostUSD || 0).toFixed(2)
        });
      }
      pillText = t('cost.hybridBadge');
      pillClass = 'key-pill pill-muted';

      const rb = h.residualTokensBreakdown || {};
      cInUSD = Number(rb.inputCostUSD || (Number(rb.input || 0) * rateIn / 1e6));
      cCaUSD = Number(rb.cacheCostUSD || (Number(rb.cache || 0) * rateCa / 1e6));
      cOutUSD = Number(rb.outputCostUSD || (Number(rb.output || 0) * rateOut / 1e6));
      if (inVal) inVal.textContent = `$${cInUSD.toFixed(2)}`;
      if (inTok) inTok.textContent = t('cost.tokResidual', { tok: fmtYi(rb.input || 0) });
      if (caVal) caVal.textContent = `$${cCaUSD.toFixed(2)}`;
      if (caTok) caTok.textContent = t('cost.tokResidual', { tok: fmtYi(rb.cache || 0) });
      if (outVal) outVal.textContent = `$${cOutUSD.toFixed(2)}`;
      if (outTok) outTok.textContent = t('cost.tokResidual', { tok: fmtYi(rb.output || 0) });
    } else {
      // 仅已识别真实模型
      const pricedCount = Number(curIdentified.pricedRequestsCount || 0);
      const unpricedCount = Number(curIdentified.unpricedRequestsCount || 0);
      const totalCount = pricedCount + unpricedCount;
      apiCost = Number(curIdentified.pricedCostUSD || 0);

      if (grandVal) {
        if (totalCount === 0) {
          grandVal.textContent = t('cost.noRecords');
        } else if (pricedCount === 0) {
          grandVal.textContent = t('cost.unpriced');
          grandVal.title = t('cost.identSubNone');
        } else if (apiCost < 0.01 && apiCost > 0) {
          grandVal.textContent = '<$0.01';
          grandVal.title = `$${apiCost.toFixed(6)}`;
        } else {
          grandVal.textContent = `$${apiCost.toFixed(2)}`;
          grandVal.title = formatUsdMetricTooltip(apiCost);
        }
      }
      if (grandSub) {
        grandSub.textContent = pricedCount > 0
          ? t('cost.identSub', { n: pricedCount })
          : t('cost.identSubNone');
      }
      if (pricedCount === 0) {
        pillText = t('cost.covPct', { pct: 0 });
        pillClass = 'key-pill pill-warn';
      } else {
        const pct = curIdentified.coveragePercent != null ? curIdentified.coveragePercent : 0;
        pillText = t('cost.covPct', { pct });
        pillClass = `key-pill ${pct >= 100 ? 'pill-good' : 'pill-warn'}`;
      }

      cInUSD = (curIdentified.byCategory?.inputTokens || 0) * rateIn / 1e6;
      cCaUSD = (curIdentified.byCategory?.cacheTokens || 0) * rateCa / 1e6;
      cOutUSD = (curIdentified.byCategory?.outputTokens || 0) * rateOut / 1e6;
      if (inVal) inVal.textContent = `$${cInUSD.toFixed(2)}`;
      if (inTok) inTok.textContent = `${fmtYi(curIdentified.byCategory?.inputTokens || 0)} tok`;
      if (caVal) caVal.textContent = `$${cCaUSD.toFixed(2)}`;
      if (caTok) caTok.textContent = `${fmtYi(curIdentified.byCategory?.cacheTokens || 0)} tok`;
      if (outVal) outVal.textContent = `$${cOutUSD.toFixed(2)}`;
      if (outTok) outTok.textContent = `${fmtYi(curIdentified.byCategory?.outputTokens || 0)} tok`;
    }

    const cSumUSD = cInUSD + cCaUSD + cOutUSD;
    const pctIn = cSumUSD > 0 ? Math.max(0, Math.min(100, (cInUSD / cSumUSD) * 100)) : 0;
    const pctCa = cSumUSD > 0 ? Math.max(0, Math.min(100, (cCaUSD / cSumUSD) * 100)) : 0;
    const pctOut = cSumUSD > 0 ? Math.max(0, Math.min(100, (cOutUSD / cSumUSD) * 100)) : 0;
    if (inShare) inShare.textContent = `${pctIn.toFixed(1)}%`;
    if (inBar) inBar.style.width = `${pctIn.toFixed(1)}%`;
    if (caShare) caShare.textContent = `${pctCa.toFixed(1)}%`;
    if (caBar) caBar.style.width = `${pctCa.toFixed(1)}%`;
    if (outShare) outShare.textContent = `${pctOut.toFixed(1)}%`;
    if (outBar) outBar.style.width = `${pctOut.toFixed(1)}%`;

    if (covPill) {
      covPill.textContent = pillText;
      covPill.className = pillClass;
      covPill.setAttribute?.('class', pillClass);
    }

    // 3. 用量摘要条（注明累计处理 Token，含缓存读取）
    if (usageSummary) {
      usageSummary.textContent = t('cost.usageSummary', { total: fmtYi(curTotal), cache: fmtYi(curCa) });
    }

    // 5. 详细未计价原因说明
    if (breakdown) {
      const modelKeys = Object.keys(curIdentified.byModel || {});
      const modelDetails = modelKeys.map(k => `${k}: $${curIdentified.byModel[k].costUSD} (${fmt(curIdentified.byModel[k].tokens)} tok)`).join('; ');
      breakdown.textContent = t('cost.breakdownPrefix', {
        details: modelDetails || t('cost.breakdownNone'),
        note: ''
      });
    }

    // 6. 兼容性辅助隐藏层同步
    const refGrand = el('ref-cost-grand-val');
    if (refGrand) {
      const refNum = Number(curRef.totalCostUSD || 0);
      refGrand.textContent = t('cost.refApprox', { val: refNum.toFixed(2) });
    }
  }

  const heatPop = el('heat-pop');
  const heatPopDate = el('heat-pop-date');
  const heatPopVal = el('heat-pop-val');
  const heatPopDet = el('heat-pop-det');

  function hidePopover() {
    if (heatPop) heatPop.style.opacity = '0';
  }

  function updateHeatTabThumb() {
    const thumb = el('heat-tab-thumb');
    const tabsBar = el('heat-tabs-bar');
    const activeBtn = el(`h-tab-${activeHeatView}`);
    if (!thumb || !tabsBar || !activeBtn) return;

    const offsetLeft = activeBtn.offsetLeft || 0;
    const offsetWidth = activeBtn.offsetWidth || 0;
    thumb.style.transform = `translateX(${offsetLeft}px)`;
    thumb.style.width = `${offsetWidth}px`;

    const thumbColor = typeof getEffectiveHeatmapScale === 'function' ? getEffectiveHeatmapScale()[4] : '#a78bfa';
    thumb.style.setProperty('--ag-tab-thumb-bg', thumbColor);
  }

  function renderActiveHeatView(forceRebuild = false) {
    if (activeHeatView === 'weekly') {
      renderHeatmapWeekly();
    } else if (activeHeatView === 'monthly') {
      renderHeatmapMonthly();
    } else if (activeHeatView === 'yearly') {
      renderHeatmapYearly();
    } else if (activeHeatView === 'cum') {
      renderHeatmapCum();
    } else {
      renderHeatmapGrid(forceRebuild);
    }
    computeTimelineWindow();
    updateHeatTabThumb();
  }

  function switchHeatView(view, save = true) {
    if (!['daily', 'weekly', 'monthly', 'yearly', 'cum'].includes(view)) view = 'daily';
    activeHeatView = view;

    const views = ['daily', 'weekly', 'monthly', 'yearly', 'cum'];
    views.forEach(v => {
      const tabBtn = el(`h-tab-${v}`);
      const box = el(`h-${v}-box`);
      const isActive = (v === view);
      if (tabBtn) {
        if (tabBtn.classList) {
          if (isActive) tabBtn.classList.add('active');
          else tabBtn.classList.remove('active');
        } else {
          const cls = (tabBtn.className || '').split(/\s+/).filter(c => c && c !== 'active');
          if (isActive) cls.push('active');
          tabBtn.className = cls.join(' ');
        }
        tabBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        tabBtn.setAttribute('tabindex', isActive ? '0' : '-1');
      }
      if (box) {
        if (isActive) {
          box.style.display = (v === 'weekly' || v === 'monthly' || v === 'yearly') ? 'flex' : 'block';
        } else {
          box.style.display = 'none';
        }
      }
    });

    setClassFlag(el('h-scroll-box'), 'is-cum-active', view === 'cum');

    hidePopover();
    renderActiveHeatView(true);
    updateHeatTabThumb();

    if (save && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
      void saveSettingsPayloadBridge({ savedHeatView: view });
    }
  }

  ['daily', 'weekly', 'monthly', 'yearly', 'cum'].forEach(v => {
    el(`h-tab-${v}`)?.addEventListener('click', () => switchHeatView(v));
  });

  const tabsBarEl = el('heat-tabs-bar');
  tabsBarEl?.addEventListener('keydown', e => {
    const views = ['daily', 'weekly', 'monthly', 'yearly', 'cum'];
    const curIdx = views.indexOf(activeHeatView);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (curIdx + 1) % views.length;
      switchHeatView(views[nextIdx]);
      el(`h-tab-${views[nextIdx]}`)?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (curIdx - 1 + views.length) % views.length;
      switchHeatView(views[prevIdx]);
      el(`h-tab-${views[prevIdx]}`)?.focus();
    }
  });

  // 初始化默认热力图视图状态与药丸滑块
  switchHeatView('daily', false);

  /**
   * 仅在累计页可见宽度跨过 460px 窄窗阈值时重绘，自动切换 .is-narrow
   */
  function syncCumResponsiveNarrowState() {
    if (state.disposed || activeHeatView !== 'cum') return false;
    const cumBox = el('h-cum-box');
    const scrollBox = el('h-scroll-box') || cumBox?.parentElement;
    const panelTokens = el('panel-tokens');
    const rect = scrollBox && typeof scrollBox.getBoundingClientRect === 'function' ? scrollBox.getBoundingClientRect() : null;
    const panelRect = panelTokens && typeof panelTokens.getBoundingClientRect === 'function' ? panelTokens.getBoundingClientRect() : null;
    let width = (rect && rect.width > 120) ? rect.width : 0;
    if (!width && panelRect && panelRect.width > 120) {
      width = Math.max(121, panelRect.width - 56);
    }
    if (!width) return false;
    const nextNarrow = width < 460;
    const cumRoot = cumBox?.querySelector?.('.cum-root') || (cumBox?.children?.[0] || null);
    if (!cumRoot) return false;
    const curNarrow = hasClass(cumRoot, 'is-narrow');
    if (curNarrow === nextNarrow) return false;
    renderActiveHeatView(true);
    return true;
  }

  let panelTokensResizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    const pTokensObsTarget = el('panel-tokens');
    const hScrollObsTarget = el('h-scroll-box');
    if (pTokensObsTarget) {
      panelTokensResizeObserver = new ResizeObserver(() => {
        syncCumResponsiveNarrowState();
      });
      panelTokensResizeObserver.observe(pTokensObsTarget);
      if (hScrollObsTarget) panelTokensResizeObserver.observe(hScrollObsTarget);
      earlyDisposeHooks.push(() => {
        try { panelTokensResizeObserver?.disconnect?.(); } catch { }
        panelTokensResizeObserver = null;
      });
    }
  }

  el('h-page-prev')?.addEventListener('click', () => {
    if (activeHeatView === 'monthly') {
      heatMonthOffset -= 1;
    } else if (activeHeatView === 'yearly') {
      heatYearOffset -= 1;
    } else {
      heatPageOffset -= 1;
    }
    renderActiveHeatView(true);
  });
  el('h-page-next')?.addEventListener('click', () => {
    if (activeHeatView === 'monthly') {
      if (heatMonthOffset < 0) heatMonthOffset += 1;
    } else if (activeHeatView === 'yearly') {
      if (heatYearOffset < 0) heatYearOffset += 1;
    } else {
      if (heatPageOffset < 0) heatPageOffset += 1;
    }
    renderActiveHeatView(true);
  });

  el('refresh')?.addEventListener('click', () => { if (state.route && !state.scanBusy) void scan(state.generation, state.route, true); });
  const closePanelPickerIfOutside = (e) => {
    const om = el('overflow-menu');
    if (!om || om.hidden) return;
    const path = typeof e?.composedPath === 'function' ? e.composedPath() : [];
    const hitTriggerOrMenu = ['overflow-menu', 'badge', 'badge-quota', 'badge-overflow', 'badge-dock-wake'].some((id) => {
      const node = el(id);
      return Boolean(node && (path.includes(node) || (e?.target && node.contains?.(e.target))));
    });
    if (!hitTriggerOrMenu) {
      closePanelPicker();
    }
  };
  const closeRadialIfOutside = (e) => {
    if (!state.radialMenuOpen && !state.radialClosing) return;
    const path = typeof e?.composedPath === 'function' ? e.composedPath() : [];
    const hitRadial = ['ctx-radial-layer', 'ctx-radial-orb', 'badge', 'csb-group-context'].some((id) => {
      const node = el(id);
      return Boolean(node && (path.includes(node) || (e?.target && node.contains?.(e.target))));
    });
    if (!hitRadial) closeRadialMenu(false);
  };
  if (typeof shadow?.addEventListener === 'function') {
    const onShadowOutsideUiClick = (e) => {
      closePanelPickerIfOutside(e);
      closeRadialIfOutside(e);
    };
    shadow.addEventListener('click', onShadowOutsideUiClick);
    activeDisposers.add(() => { shadow?.removeEventListener?.('click', onShadowOutsideUiClick); });
  }
  const outside = e => {
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    const hsHost = hostSettingsCtrl?.getPageHost?.();
    const hsRoot = hostSettingsCtrl?.getPageRoot?.();
    const insideHostSettings = Boolean(
      (hsHost && (path.includes(hsHost) || e?.target === hsHost || hsHost.contains?.(e?.target)))
      || (hsRoot && (path.includes(hsRoot) || hsRoot.contains?.(e?.target)))
    );
    const insideHost = path.includes(host)
      || Boolean(radialHost && path.includes(radialHost))
      || Boolean(modalTopHost && (path.includes(modalTopHost) || path.includes(modalTopShadow)))
      || insideHostSettings;
    if (!insideHost) {
      const isPersistentDocked = (dockPosition === 'aux' || dockPosition === 'page') && !dockFallbackReason;
      if (!isPersistentDocked) {
        toggle(false);
        syncHostStackingElevation(false);
      }
      hideContextTooltip();
      closePanelPicker();
      closeRadialMenu(false);
      return;
    }
    closePanelPickerIfOutside(e);
    closeRadialIfOutside(e);
  };
  const isFocusInsidePlugin = () => {
    const hsHost = hostSettingsCtrl?.getPageHost?.();
    const hsRoot = hostSettingsCtrl?.getPageRoot?.();
    return typeof document !== 'undefined'
      && (document.activeElement === host
        || Boolean(shadow?.activeElement)
        || Boolean(radialHost && document.activeElement === radialHost)
        || Boolean(radialShadow?.activeElement)
        || Boolean(modalTopHost && document.activeElement === modalTopHost)
        || Boolean(modalTopShadow?.activeElement)
        || Boolean(hsHost && document.activeElement === hsHost)
        || Boolean(hsRoot && hsRoot.activeElement));
  };
  const escape = e => {
    if (e.key === 'Escape') {
      if (globalRestartModal?.open) return;
      if (state.radialMenuOpen) {
        suppressFocusPickerUntil = Date.now() + 300;
        closeRadialMenu(false);
        if (isFocusInsidePlugin()) {
          const rAnchor = state.radialAnchorMode === 'topbar'
            ? el('badge')
            : (state.radialAnchorMode === 'bottombar' ? el('csb-group-context') : el('ctx-radial-orb'));
          rAnchor?.focus?.();
        }
        return;
      }
      if (activeHeatView === 'cum' && typeof hasActiveCumLock === 'function' && hasActiveCumLock()) {
        if (typeof clearCumLockAndRefresh === 'function') clearCumLockAndRefresh();
        return;
      }
      const om = el('overflow-menu');
      if (om && !om.hidden) {
        const returnTrigger = el(activePickerAnchorId || 'badge-overflow') || el('badge-overflow');
        suppressFocusPickerUntil = Date.now() + 300;
        closePanelPicker();
        if (isFocusInsidePlugin()) returnTrigger?.focus?.();
        return;
      }
      toggle(false);
      hideContextTooltip();
      closePanelPicker();
      syncHostStackingElevation(false);
      if (isFocusInsidePlugin()) el('badge')?.focus?.();
    }
  };
  document.addEventListener('click', outside);
  document.addEventListener('keydown', escape, true);

  // =========================================================================
  // 模块 4: 数据渲染、完整本地 Token 历史读取与首次使用日起算时间轴
  // =========================================================================
  function renderFiles(session) {
    const parent = el('files');
    if (!parent) return;
    if (!session) {
      const sig = `none|${currentPanelLanguage}`;
      if (parent._lastRenderSig === sig) return;
      parent._lastRenderSig = sig;
      const item = document.createElement('p');
      item.textContent = t('files.reading');
      parent.replaceChildren(item);
      return;
    }
    if (!Array.isArray(session.attachments) || !session.attachments.length) {
      const sig = `empty|${currentPanelLanguage}`;
      if (parent._lastRenderSig === sig) return;
      parent._lastRenderSig = sig;
      const item = document.createElement('p');
      item.textContent = t('files.empty');
      parent.replaceChildren(item);
      return;
    }
    const filesSig = `${currentPanelLanguage}|` + session.attachments.map(file =>
      `${file.name}|${file.references}|${file.width || 0}x${file.height || 0}|${file.chars || 0}|${file.sheets ?? ''}|${file.cells || 0}|${file.hiddenSheets || 0}|${file.source || ''}|${range(file) || ''}|${(file.unknownParts || []).join(',')}`
    ).join(';');
    if (parent._lastRenderSig === filesSig) return;
    parent._lastRenderSig = filesSig;

    const nodes = [];
    for (const file of session.attachments) {
      const item = document.createElement('div'); item.className = 'file';
      const name = document.createElement('div'); name.className = 'file-name'; name.textContent = `${file.name} ${file.references > 1 ? t('files.refs', { n: file.references }) : ''}`;
      const detail = document.createElement('div'); detail.className = 'file-detail';
      const sizeInfo = file.width && file.height
        ? t('files.px', { w: file.width, h: file.height })
        : (typeof file.chars === 'number' && file.chars > 0 ? t('files.chars', { n: fmt(file.chars) }) : '');
      const tokenInfo = range(file) ? `${range(file)} token` : t('files.tokUnknown');
      const sheetsPart = file.sheets != null ? t('files.sheets', { sheets: file.sheets, cells: fmt(file.cells) }) : '';
      const hiddenPart = file.hiddenSheets ? t('files.hiddenSheets', { n: file.hiddenSheets }) : '';
      detail.textContent = `${file.source === 'assistant' ? t('files.assistantPrefix') : ''}${tokenInfo}${sizeInfo ? ` · ${sizeInfo}` : ''}${sheetsPart}${hiddenPart}`;
      item.appendChild(name); item.appendChild(detail);
      if (file.unknownParts?.length) { const unknown = document.createElement('div'); unknown.className = 'file-unknown'; unknown.textContent = t('files.unknownPrefix', { parts: file.unknownParts.join('；') }); item.appendChild(unknown); }
      nodes.push(item);
    }
    const outerPanel = el('panel');
    const prevPanelScrollTop = (outerPanel && typeof outerPanel.scrollTop === 'number') ? outerPanel.scrollTop : 0;
    parent.replaceChildren();
    for (const n of nodes) parent.appendChild(n);
    if (outerPanel && prevPanelScrollTop > 0 && Math.abs((outerPanel.scrollTop || 0) - prevPanelScrollTop) > 1) {
      outerPanel.scrollTop = prevPanelScrollTop;
    }
  }

  function setHoverExtra(text) {
    const extra = el('hover-extra');
    if (extra && extra.textContent !== text) {
      extra.textContent = text;
    }
  }

  function fmtYi(n) {
    if (!n || n <= 0) return '0';
    if (n >= 1e9) return `${parseFloat((n / 1e9).toFixed(2))}B`;
    if (n >= 1e6) return `${parseFloat((n / 1e6).toFixed(2))}M`;
    if (n >= 1e3) return `${parseFloat((n / 1e3).toFixed(1))}K`;
    return n.toLocaleString('en-US');
  }

  function getLvl(t) {
    if (!t || t <= 0) return 0;
    if (t < 3e6) return 1;
    if (t < 15e6) return 2;
    if (t < 60e6) return 3;
    return 4;
  }

  function parseLocalYmd(ymd) {
    if (!ymd || typeof ymd !== 'string') return null;
    const m = ymd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function formatLocalYmd(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDotYmd(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}.${m}.${day}`;
  }

  function formatZhYmd(ymd) {
    const d = parseLocalYmd(ymd);
    if (!d) return ymd || '—';
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function addDays(baseDate, deltaDays) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    d.setDate(d.getDate() + deltaDays);
    return d;
  }

  function getFirstUseDateStr() {
    const map = ANTIGRAVITY_TOKEN_DATA.dailyMap || {};
    const keys = Object.keys(map).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && (map[k]?.total > 0)).sort();
    const isScopedView = activeTokenSource !== 'all';
    if (isScopedView) {
      return keys.length ? keys[0] : null;
    }
    const declared = ANTIGRAVITY_TOKEN_DATA.firstUseDate;
    if (declared && /^\d{4}-\d{2}-\d{2}$/.test(declared)) {
      if (keys.length && keys[0] < declared) return keys[0];
      return declared;
    }
    if (keys.length) return keys[0];
    return null;
  }

  // 计算从「实际首次使用日」起算的 12 个月（52 周 = 364 天）展示窗口，绝不展示首次使用日之前的日期
  function computeTimelineWindow() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const firstStr = getFirstUseDateStr();
    const firstDate = firstStr ? (parseLocalYmd(firstStr) || today) : today;
    const totalDays = 52 * 7; // 364 天（12 个月 / 52 周）
    const elapsedDays = Math.max(0, Math.floor((today.getTime() - firstDate.getTime()) / 86400000)) + 1;

    let winStart;
    let winEnd;
    let canPrev = false;
    let canNext = false;

    if (elapsedDays <= totalDays) {
      // 使用未满一年：起点固定为实际首次使用日，向后铺满 12 个月（前置空白为 0）
      heatPageOffset = 0;
      winStart = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate());
      winEnd = addDays(winStart, totalDays - 1);
    } else {
      // 使用满一年后：默认窗口滚动为「以今天结尾的最近 12 个月」，且起点永不早于首次使用日；支持 ‹ / › 翻页回看更早归档
      const latestStart = addDays(today, -(totalDays - 1));
      const stepDays = 26 * 7; // 每次翻页半年度（26 周）
      let candidateStart = addDays(latestStart, heatPageOffset * stepDays);
      if (candidateStart.getTime() <= firstDate.getTime()) {
        candidateStart = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate());
        const maxBackSteps = -Math.ceil((latestStart.getTime() - firstDate.getTime()) / (stepDays * 86400000));
        if (heatPageOffset < maxBackSteps) heatPageOffset = maxBackSteps;
      }
      winStart = candidateStart;
      winEnd = addDays(winStart, totalDays - 1);
      canPrev = winStart.getTime() > firstDate.getTime();
      canNext = heatPageOffset < 0;
    }

    const firstBadge = el('first-use-badge');
    if (firstBadge) firstBadge.textContent = firstStr ? t('tokens.firstUse', { date: formatZhYmd(firstStr) }) : t('tokens.firstUseNone');
    const rangeEl = el('h-win-range');
    const prevBtn = el('h-page-prev');
    const nextBtn = el('h-page-next');

    if (activeHeatView === 'monthly') {
      const targetMonthDate = new Date(today.getFullYear(), today.getMonth() + heatMonthOffset, 1);
      const targetY = targetMonthDate.getFullYear();
      const targetM = targetMonthDate.getMonth();
      const firstY = firstDate.getFullYear();
      const firstM = firstDate.getMonth();
      const targetMonthKey = targetY * 12 + targetM;
      const firstMonthKey = firstY * 12 + firstM;
      canPrev = targetMonthKey > firstMonthKey;
      canNext = heatMonthOffset < 0;
      if (rangeEl) rangeEl.textContent = t('tokens.range.month', { y: targetY, m: targetM + 1 });
    } else if (activeHeatView === 'yearly') {
      const thisY = today.getFullYear();
      const targetY = thisY + heatYearOffset;
      const firstY = firstDate.getFullYear();
      canPrev = targetY > firstY;
      canNext = heatYearOffset < 0;
      if (rangeEl) {
        rangeEl.textContent = (targetY === thisY) ? t('tokens.range.yearToToday', { y: targetY }) : t('tokens.range.year', { y: targetY });
      }
    } else {
      if (rangeEl) rangeEl.textContent = `${formatDotYmd(winStart)} – ${formatDotYmd(winEnd)}`;
    }

    if (prevBtn) prevBtn.disabled = !canPrev;
    if (nextBtn) nextBtn.disabled = !canNext;

    return { firstStr, firstDate, today, winStart, winEnd, totalDays, canPrev, canNext };
  }

  function applyTokenHistoryPayload(payload, { renderTokenSubview = false } = {}) {
    if (!payload || typeof payload !== 'object') return false;
    const incomingScope = payload.accountScopeKey || (payload.planStatus?.email ? String(payload.planStatus.email).trim().toLowerCase() : null);
    if (payload.isAccountSwitched || (incomingScope && typeof handleQuotaAccountSwitch === 'function' && handleQuotaAccountSwitch(incomingScope))) {
      if (typeof handleQuotaAccountSwitch === 'function') handleQuotaAccountSwitch(incomingScope || null, { forceRefresh: true });
    }
    if (payload.loading) {
      if (Number(ANTIGRAVITY_TOKEN_DATA.summary?.grandTotalTokens) > 0) return false;
    }

    if (payload.isAccountSwitched) {
      ANTIGRAVITY_TOKEN_DATA.recentModelUsage = [];
      ANTIGRAVITY_TOKEN_DATA.quotaUsageCoverageStartMs = null;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'quotaUsageCoverageStartMs')) {
      ANTIGRAVITY_TOKEN_DATA.quotaUsageCoverageStartMs = payload.quotaUsageCoverageStartMs ?? null;
    }
    if (Array.isArray(payload.recentModelUsage)) {
      ANTIGRAVITY_TOKEN_DATA.recentModelUsage = payload.recentModelUsage;
      if (typeof refreshQuotaTokenEstimates === 'function') {
        refreshQuotaTokenEstimates();
      }
    }
    if (Array.isArray(payload.recentRequestLogs)) {
      ANTIGRAVITY_TOKEN_DATA.recentRequestLogs = payload.recentRequestLogs;
    }
    if (Array.isArray(payload.speedRecords)) {
      ANTIGRAVITY_TOKEN_DATA.speedRecords = payload.speedRecords;
    }
    if (Array.isArray(payload.cascadeModelConfigs) && payload.cascadeModelConfigs.length > 0) {
      const hasExisting = Array.isArray(state.cascadeModelConfigs) && state.cascadeModelConfigs.length > 0;
      const incomingHasCaps = payload.cascadeModelConfigs.some(c => Number.isFinite(c?.maxTokens) && c.maxTokens > 0);
      const existingHasCaps = hasExisting && state.cascadeModelConfigs.some(c => Number.isFinite(c?.maxTokens) && c.maxTokens > 0);
      if (!hasExisting || (incomingHasCaps && !existingHasCaps)) {
        state.cascadeModelConfigs = payload.cascadeModelConfigs;
      }
    }

    const hasExistingData = Number(ANTIGRAVITY_TOKEN_DATA.summary?.grandTotalTokens) > 0;
    const incomingAllMap = payload.dailyMapBySource?.[activeTokenSource] || payload.dailyMapBySource?.all || payload.dailyMap || {};
    const incomingKeys = Object.keys(incomingAllMap);
    const incomingTotal = Number(payload.summary?.grandTotalTokens) || incomingKeys.reduce((acc, k) => acc + (Number(incomingAllMap[k]?.total) || 0), 0);
    const hasIncomingBySourceData = Boolean(
      payload.dailyMapBySource &&
      typeof payload.dailyMapBySource === 'object' &&
      Object.values(payload.dailyMapBySource).some(m => m && typeof m === 'object' && Object.keys(m).length > 0)
    );
    const hasIncomingRefCost = Boolean(payload.referenceCost?.currentMonth?.totalCostUSD || payload.referenceCost?.all?.totalCostUSD);
    const hasIncomingPayloadContent = incomingKeys.length > 0 || hasIncomingBySourceData || incomingTotal > 0 || hasIncomingRefCost;
    if (hasExistingData && !hasIncomingPayloadContent && !payload.isAccountSwitched && !payload.forceReset) {
      return false;
    }

    ANTIGRAVITY_TOKEN_DATA.rawPayload = payload;
    ANTIGRAVITY_TOKEN_DATA.crossSessionInsights = payload.crossSessionInsights || null;
    const viewPayload = payload;

    const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
    const todayStr = formatLocalYmd(new Date());
    const normalized = core && typeof core.normalizeTokenHistoryPayload === 'function'
      ? core.normalizeTokenHistoryPayload(viewPayload, { source: activeTokenSource, todayStr, scopedAccountView: false })
      : null;

    if (normalized) {
      ANTIGRAVITY_TOKEN_DATA.dailyMap = normalized.dailyMap;
      ANTIGRAVITY_TOKEN_DATA.dailyMapBySource = normalized.dailyMapBySource;
      ANTIGRAVITY_TOKEN_DATA.dailyModelMap = normalized.dailyModelMap || {};
      ANTIGRAVITY_TOKEN_DATA.dailyModelMapBySource = normalized.dailyModelMapBySource || payload.dailyModelMapBySource || null;
      ANTIGRAVITY_TOKEN_DATA.modelMetaByKey = normalized.modelMetaByKey || payload.modelMetaByKey || null;
      ANTIGRAVITY_TOKEN_DATA.summary = normalized.summary;
      ANTIGRAVITY_TOKEN_DATA.referenceCost = normalized.referenceCost;
      ANTIGRAVITY_TOKEN_DATA.currentPeriod = normalized.currentPeriod;
      if (normalized.firstUseDate) ANTIGRAVITY_TOKEN_DATA.firstUseDate = normalized.firstUseDate;
      if (normalized.updatedAt) ANTIGRAVITY_TOKEN_DATA.updatedAt = normalized.updatedAt;
    } else {
      const newMap = {};
      if (payload.dailyMap && typeof payload.dailyMap === 'object') {
        for (const [dKey, rec] of Object.entries(payload.dailyMap)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dKey) || !rec) continue;
          newMap[dKey] = {
            total: Number(rec.total) || 0,
            input: Number(rec.input) || 0,
            output: Number(rec.output) || 0,
            cache: Number(rec.cache) || 0,
            steps: Number(rec.steps) || 0
          };
        }
      }
      ANTIGRAVITY_TOKEN_DATA.dailyMap = newMap;
      if (payload.dailyMapBySource) ANTIGRAVITY_TOKEN_DATA.dailyMapBySource = payload.dailyMapBySource;
      if (payload.dailyModelMapBySource) {
        ANTIGRAVITY_TOKEN_DATA.dailyModelMapBySource = payload.dailyModelMapBySource;
        ANTIGRAVITY_TOKEN_DATA.dailyModelMap = payload.dailyModelMapBySource[activeTokenSource] || payload.dailyModelMapBySource.all || {};
      } else if (payload.dailyModelMap) {
        ANTIGRAVITY_TOKEN_DATA.dailyModelMap = payload.dailyModelMap;
      }
      if (payload.modelMetaByKey) ANTIGRAVITY_TOKEN_DATA.modelMetaByKey = payload.modelMetaByKey;
      if (payload.firstUseDate) ANTIGRAVITY_TOKEN_DATA.firstUseDate = payload.firstUseDate;
      if (payload.updatedAt) ANTIGRAVITY_TOKEN_DATA.updatedAt = payload.updatedAt;
      if (payload.currentPeriod) ANTIGRAVITY_TOKEN_DATA.currentPeriod = payload.currentPeriod;
      if (payload.referenceCost) ANTIGRAVITY_TOKEN_DATA.referenceCost = payload.referenceCost;

      const keys = Object.keys(newMap).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && newMap[k]?.total > 0).sort();
      const monthPrefix = todayStr.slice(0, 7);
      const yearPrefix = todayStr.slice(0, 4);
      let totalTokens = 0, todayTokens = 0, monthTokens = 0, yearTokens = 0, monthDays = 0;
      let totalInput = 0, totalOutput = 0, totalCache = 0;
      let curMonthInput = 0, curMonthOutput = 0, curMonthCache = 0;
      for (const k of keys) {
        const r = newMap[k];
        const t = Number(r.total) || 0;
        totalTokens += t;
        totalInput += Number(r.input) || 0;
        totalOutput += Number(r.output) || 0;
        totalCache += Number(r.cache) || 0;
        if (k === todayStr) todayTokens += t;
        if (k.startsWith(monthPrefix)) {
          monthTokens += t;
          curMonthInput += Number(r.input) || 0;
          curMonthOutput += Number(r.output) || 0;
          curMonthCache += Number(r.cache) || 0;
          monthDays += 1;
        }
        if (k.startsWith(yearPrefix)) yearTokens += t;
      }
      const rawSum = payload.summary || {};
      ANTIGRAVITY_TOKEN_DATA.summary = {
        grandTotalTokens: Math.max(totalTokens, Number(rawSum.grandTotalTokens) || 0),
        totalTokens: Math.max(totalTokens, Number(rawSum.grandTotalTokens) || 0),
        todayTokens: todayTokens > 0 ? todayTokens : (Number(rawSum.todayTokens) || 0),
        monthTokens: Math.max(monthTokens, Number(rawSum.monthTokens) || 0),
        yearTokens: Math.max(yearTokens, Number(rawSum.yearTokens) || 0),
        totalInputTokens: Math.max(totalInput, Number(rawSum.totalInputTokens) || 0),
        totalOutputTokens: Math.max(totalOutput, Number(rawSum.totalOutputTokens) || 0),
        totalCacheTokens: Math.max(totalCache, Number(rawSum.totalCacheTokens) || 0),
        currentMonthInput: Math.max(curMonthInput, Number(rawSum.currentMonthInput) || 0),
        currentMonthOutput: Math.max(curMonthOutput, Number(rawSum.currentMonthOutput) || 0),
        currentMonthCache: Math.max(curMonthCache, Number(rawSum.currentMonthCache) || 0),
        totalDays: keys.length,
        totalConversations: Number(rawSum.totalConversations) || keys.length,
        firstUseDate: payload.firstUseDate || rawSum.firstUseDate || null
      };
    }

    if (payload.planStatus) {
      ANTIGRAVITY_TOKEN_DATA.planStatus = payload.planStatus;
      ANTIGRAVITY_TOKEN_DATA.rawPlanStatus = payload.rawPlanStatus || payload.planStatus;
      const tierPill = el('quota-plan-tier-pill');
      if (tierPill) {
        const tierTxt = payload.planStatus?.tierName || '';
        tierPill.hidden = !(tierTxt && tierTxt !== '未知');
        if (tierTxt && tierTxt !== '未知') tierPill.textContent = tierTxt;
      }
    }

    if (payload.costEstimate) {
      ANTIGRAVITY_TOKEN_DATA.costEstimate = payload.costEstimate;
    }
    if (payload.costEstimateCurrentMonth) {
      ANTIGRAVITY_TOKEN_DATA.costEstimateCurrentMonth = payload.costEstimateCurrentMonth;
    }
    if (payload.costEstimateBySource) {
      ANTIGRAVITY_TOKEN_DATA.costEstimateBySource = payload.costEstimateBySource;
    } else if (payload.costEstimate) {
      ANTIGRAVITY_TOKEN_DATA.costEstimateBySource = {
        all: payload.costEstimate,
        desktop: payload.costEstimate,
        cli: { pricedCostUSD: 0, pricedRequestsCount: 0, unpricedRequestsCount: 0, coveragePercent: null, byModel: {} }
      };
    }

    // 重新汇总卡片统计与顶栏
    const sum = ANTIGRAVITY_TOKEN_DATA.summary;
    const totalTokens = sum.grandTotalTokens;
    const shownToday = sum.todayTokens;
    const monthTokens = sum.monthTokens;
    const yearTokens = sum.yearTokens;
    const convCount = sum.totalConversations;
    const totalDays = sum.totalDays || Object.keys(ANTIGRAVITY_TOKEN_DATA.dailyMap).length;
    const avgMonth = Math.round(monthTokens / Math.max(1, totalDays));

    const fmtCardM = v => {
      const n = Number(v) || 0;
      if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
      if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
      if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
      return String(n);
    };
    const badgeAmt = el('token-amount');
    const badgeExtra = el('token-hover-extra');
    const overAmt = el('overflow-tokens-val');
    if (badgeAmt) badgeAmt.textContent = fmtCardM(totalTokens);
    if (badgeExtra) badgeExtra.textContent = t('tokens.badge.today', { val: fmtCardM(shownToday) });
    if (overAmt) overAmt.textContent = fmtCardM(totalTokens);
    if (typeof syncFloatingOrbState === 'function') syncFloatingOrbState();

    const tTotalVal = el('t-total-val');
    const tTotalSub = el('t-total-sub');
    const tTodayVal = el('t-today-val');
    const tTodaySub = el('t-today-sub');
    const tMonthVal = el('t-month-val');
    const tMonthSub = el('t-month-sub');
    const tYearVal = el('t-year-val');
    const tYearSub = el('t-year-sub');

    if (tTotalVal) tTotalVal.textContent = fmtCardM(totalTokens);
    if (tTotalSub) tTotalSub.textContent = `${totalTokens.toLocaleString('en-US')} Tokens`;
    if (tTodayVal) tTodayVal.textContent = fmtCardM(shownToday);
    if (tTodaySub) tTodaySub.textContent = t('tokens.card.todaySub', { n: convCount });
    if (tMonthVal) tMonthVal.textContent = fmtCardM(monthTokens);
    if (tMonthSub) tMonthSub.textContent = t('tokens.card.monthSub', { val: fmtCardM(avgMonth) });
    if (tYearVal) tYearVal.textContent = fmtCardM(yearTokens);
    if (tYearSub) tYearSub.textContent = t('tokens.card.yearSub', { n: totalDays });

    const cs = sum.cacheReadStats || {
      cacheStatus: (sum.totalInputTokens > 0 || sum.totalCacheTokens > 0) ? 'hit' : 'missing',
      totalUncachedInput: Number(sum.totalInputTokens) || 0,
      totalCacheRead: Number(sum.totalCacheTokens) || 0,
      totalInput: (Number(sum.totalInputTokens) || 0) + (Number(sum.totalCacheTokens) || 0),
      totalOutput: Number(sum.totalOutputTokens) || 0,
      cacheReadPct: ((Number(sum.totalInputTokens) || 0) + (Number(sum.totalCacheTokens) || 0)) > 0
        ? Number(((Number(sum.totalCacheTokens || 0) / ((Number(sum.totalInputTokens) || 0) + (Number(sum.totalCacheTokens) || 0))) * 100).toFixed(1))
        : null,
      missingCount: 0
    };
    const tcbInp = el('tcb-input-val');
    const tcbCache = el('tcb-cache-val');
    const tcbTotInp = el('tcb-total-input-val');
    const tcbOut = el('tcb-output-val');
    const tcbRatio = el('tcb-ratio-val');
    const tcbRatioFill = el('tcb-ratio-bar-fill');
    const tcbNote = el('tcb-note');
    const unknownText = t('tokens.cache.unknown');
    if (tcbInp) tcbInp.textContent = cs.cacheStatus === 'missing' ? unknownText : fmtCardM(cs.totalUncachedInput);
    if (tcbCache) tcbCache.textContent = cs.cacheStatus === 'missing' ? unknownText : fmtCardM(cs.totalCacheRead);
    if (tcbTotInp) tcbTotInp.textContent = cs.cacheStatus === 'missing' ? unknownText : fmtCardM(cs.totalInput);
    if (tcbOut) tcbOut.textContent = fmtCardM(sum.totalOutputTokens || cs.totalOutput || 0);
    if (tcbRatio) {
      if (cs.cacheStatus === 'missing') tcbRatio.textContent = unknownText;
      else if (cs.cacheStatus === 'zero_input') tcbRatio.textContent = t('tokens.cache.na');
      else tcbRatio.textContent = cs.cacheReadPct !== null ? `${cs.cacheReadPct}%` : unknownText;
    }
    if (tcbRatioFill) {
      const pctNum = (cs.cacheStatus === 'missing' || cs.cacheStatus === 'zero_input' || cs.cacheReadPct === null)
        ? 0
        : Math.max(0, Math.min(100, Number(cs.cacheReadPct) || 0));
      tcbRatioFill.style.width = `${pctNum.toFixed(1)}%`;
    }
    if (tcbNote) {
      tcbNote.hidden = false;
      if (cs.cacheStatus === 'missing') {
        tcbNote.textContent = t('tokens.cache.missingNote');
      } else if (cs.cacheStatus === 'zero_input') {
        tcbNote.textContent = t('tokens.cache.zeroInputNote');
      } else if (cs.missingCount > 0) {
        tcbNote.textContent = t('tokens.cache.partialNote', { n: cs.missingCount });
      } else {
        tcbNote.textContent = t('tokens.cache.weightedNote');
      }
    }

    // 聚合全周期各区间预估费用
    const allDateKeys = Object.keys(ANTIGRAVITY_TOKEN_DATA.dailyMap || {});
    const nowYmd = todayStr;
    const thisMonthPrefix = nowYmd.slice(0, 7);
    const thisYearPrefix = nowYmd.slice(0, 4);

    const todayCostInfo = getDailyModelCost(ANTIGRAVITY_TOKEN_DATA.dailyMap[nowYmd], nowYmd, activeCostModel, { mode: activeCostMode });
    const todayCostCny = convertToCNY(todayCostInfo.costUSD, 'USD');

    const totalCostAgg = calculateIntervalCost(ANTIGRAVITY_TOKEN_DATA.dailyMap, allDateKeys, activeCostModel, { mode: activeCostMode, todayStr: nowYmd });
    const totalCostCny = convertToCNY(totalCostAgg.totalCostUSD, 'USD');

    const monthKeys = allDateKeys.filter(k => k.startsWith(thisMonthPrefix) && k <= nowYmd);
    const monthCostAgg = calculateIntervalCost(ANTIGRAVITY_TOKEN_DATA.dailyMap, monthKeys, activeCostModel, { mode: activeCostMode, todayStr: nowYmd });
    const monthCostCny = convertToCNY(monthCostAgg.totalCostUSD, 'USD');

    const yearKeys = allDateKeys.filter(k => k.startsWith(thisYearPrefix) && k <= nowYmd);
    const yearCostAgg = calculateIntervalCost(ANTIGRAVITY_TOKEN_DATA.dailyMap, yearKeys, activeCostModel, { mode: activeCostMode, todayStr: nowYmd });
    const yearCostCny = convertToCNY(yearCostAgg.totalCostUSD, 'USD');

    const tTotalCost = el('t-total-cost');
    const tTodayCost = el('t-today-cost');
    const tMonthCost = el('t-month-cost');
    const tYearCost = el('t-year-cost');

    if (tTotalCost) {
      tTotalCost.textContent = `${formatUsdMetricDisplay(totalCostAgg.totalCostUSD)}${t('tokens.dailyAvg', { val: totalCostAgg.dailyAverageUSD.toFixed(2) })}`;
      tTotalCost.title = formatUsdMetricTooltip(totalCostAgg.totalCostUSD);
    }
    if (tTodayCost) {
      tTodayCost.textContent = formatUsdMetricDisplay(todayCostInfo.costUSD);
      tTodayCost.title = formatUsdMetricTooltip(todayCostInfo.costUSD);
    }
    if (tMonthCost) {
      tMonthCost.textContent = `${formatUsdMetricDisplay(monthCostAgg.totalCostUSD)}${t('tokens.dailyAvg', { val: monthCostAgg.dailyAverageUSD.toFixed(2) })}`;
      tMonthCost.title = formatUsdMetricTooltip(monthCostAgg.totalCostUSD);
    }
    if (tYearCost) {
      tYearCost.textContent = `${formatUsdMetricDisplay(yearCostAgg.totalCostUSD)}${t('tokens.dailyAvg', { val: yearCostAgg.dailyAverageUSD.toFixed(2) })}`;
      tYearCost.title = formatUsdMetricTooltip(yearCostAgg.totalCostUSD);
    }

    // 规范化已完整保留输入/缓存/输出分类，执行费用视图渲染
    renderActiveCostEstimateView();
    const tokenPanelVisible = renderTokenSubview || !el('panel-tokens')?.hidden;
    if (tokenPanelVisible && activeTokenView === 'models') renderModelUsageView();

    computeTimelineWindow();
    if (tokenPanelVisible && activeTokenView === 'tokens') renderActiveHeatView();
    if (typeof renderCrossSessionInsightsSection === 'function') renderCrossSessionInsightsSection();
    if (tokenPanelVisible && activeTokenView === 'requests') {
      renderRequestsLiveView({ force: true });
    }
    return true;
  }


  async function recordModelCallsRemote(calls) {
    if (!calls || !calls.length) return { ok: false, changed: false };
    try {
      const ipcFn = (typeof window !== 'undefined' && typeof window.contextMeterAPI?.recordCalls === 'function')
        ? () => window.contextMeterAPI.recordCalls(calls)
        : null;
      if (!ipcFn && !hasLiveHttpBridge()) {
        return { ok: false, changed: false };
      }
      const out = await callBackendWithPriority({
        ipcCall: ipcFn,
        liveRoute: '/record-calls',
        liveBody: { calls }
      });
      const res = out.result;
      if (res && res.ok === false) {
        console.warn('Context Meter: 记录调用入账失败', res.error);
      }
      return res || { ok: false, changed: false };
    } catch (err) {
      if (err?.httpStatus) {
        console.warn(`Context Meter: 实时通道 record-calls 响应异常 HTTP ${err.httpStatus}`);
        return {
          ok: false,
          changed: false,
          status: err.httpStatus,
          ...(err.responseData?.error ? { error: err.responseData.error } : {}),
          ...(err.responseData?.phase ? { phase: err.responseData.phase } : {}),
          ...(err.responseData?.code ? { code: err.responseData.code } : {})
        };
      }
      console.warn('Context Meter: 调用入账发生异常', err);
      return { ok: false, changed: false, error: err?.message || String(err || '') };
    }
  }

  function collectCurrentViewPrefs() {
    return normalizeDefaultViewPrefs({
      heatView: activeHeatView,
      modelUsagePeriodDays,
      costScope: activeCostScope,
      contextTrendMode: state.contextTrendMode,
      contextTrendGranularity: state.contextTrendGranularity,
      timelineDeltaOnly: Boolean(state.timelineDeltaOnly),
      timelineSortOrder: state.timelineSortOrder,
      reqLogSortBy
    });
  }

  function syncAllViewPrefControlsUi() {
    setPillActive(el('model-period-7d'), modelUsagePeriodDays === 7);
    setPillActive(el('model-period-30d'), modelUsagePeriodDays === 30);
    setPillActive(el('cost-btn-scope-period'), activeCostScope === 'period');
    setPillActive(el('cost-btn-scope-all'), activeCostScope === 'all');
    if (typeof syncTrendControlButtons === 'function') syncTrendControlButtons();
    if (typeof syncTimelineSortAndDeltaUi === 'function') syncTimelineSortAndDeltaUi();
    el('req-sort-bar')?.querySelectorAll?.('[data-req-sort]').forEach(btn => {
      const act = btn.getAttribute('data-req-sort') === reqLogSortBy;
      setPillActive(btn, act);
      btn.setAttribute?.('aria-pressed', act ? 'true' : 'false');
    });
  }

  function applyDefaultViewPrefs(rawPrefs, { rerender = true, persistLocal = false } = {}) {
    const prefs = normalizeDefaultViewPrefs(rawPrefs, defaultViewPrefs?.heatView);
    defaultViewPrefs = prefs;
    if (persistLocal) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(DEFAULT_VIEW_PREFS_KEY, JSON.stringify(prefs));
      } catch { }
    }
    modelUsagePeriodDays = prefs.modelUsagePeriodDays;
    activeCostScope = prefs.costScope;
    state.contextTrendMode = prefs.contextTrendMode;
    state.contextTrendGranularity = prefs.contextTrendGranularity;
    state.timelineDeltaOnly = prefs.timelineDeltaOnly;
    state.timelineSortOrder = prefs.timelineSortOrder;
    reqLogSortBy = prefs.reqLogSortBy;

    if (rerender) {
      switchHeatView(prefs.heatView, false);
      switchCostScope(prefs.costScope);
      renderModelUsageView();
      if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
      if (state.historyDrawerOpen) renderSessionTimeline();
      renderRequestsLiveView({ force: true });
    } else {
      activeHeatView = prefs.heatView;
      ['daily', 'weekly', 'monthly', 'yearly', 'cum'].forEach(v => {
        const tabBtn = el(`h-tab-${v}`);
        const box = el(`h-${v}-box`);
        const isActive = v === prefs.heatView;
        if (tabBtn) {
          tabBtn.classList?.toggle?.('active', isActive);
          tabBtn.setAttribute?.('aria-selected', isActive ? 'true' : 'false');
          tabBtn.setAttribute?.('tabindex', isActive ? '0' : '-1');
        }
        if (box) {
          box.style.display = isActive ? ((v === 'weekly' || v === 'monthly' || v === 'yearly') ? 'flex' : 'block') : 'none';
        }
      });
    }
    syncAllViewPrefControlsUi();
    return prefs;
  }

  let saveDefaultFeedbackTimers = new Map();
  async function saveCurrentViewAsDefault(triggerBtnId = null) {
    const prefs = collectCurrentViewPrefs();
    defaultViewPrefs = prefs;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(DEFAULT_VIEW_PREFS_KEY, JSON.stringify(prefs));
      }
    } catch { }
    if (typeof window !== 'undefined' && window.__AGContextMeterSettings?.ok) {
      window.__AGContextMeterSettings = {
        ...window.__AGContextMeterSettings,
        savedHeatView: prefs.heatView,
        defaultViewPrefs: { ...prefs },
        uiPreferences: {
          ...(window.__AGContextMeterSettings.uiPreferences || {}),
          savedHeatView: prefs.heatView,
          defaultViewPrefs: { ...prefs }
        }
      };
    }
    const targetBtns = ['btn-save-default-view-ctx', 'btn-save-default-view-tokens']
      .map(id => el(id))
      .filter(Boolean);
    for (const btn of targetBtns) {
      const btnKey = btn.id || triggerBtnId || 'default';
      if (saveDefaultFeedbackTimers.has(btnKey)) {
        clearTimeout(saveDefaultFeedbackTimers.get(btnKey));
      }
      if (!triggerBtnId || btn.id === triggerBtnId) {
        btn.classList?.add?.('is-saved');
        btn.textContent = t('prefs.savedFeedback');
        const tm = setTimeout(() => {
          btn.classList?.remove?.('is-saved');
          btn.textContent = t('prefs.saveDefault');
          saveDefaultFeedbackTimers.delete(btnKey);
        }, 2000);
        saveDefaultFeedbackTimers.set(btnKey, tm);
      }
    }
    if (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge()) {
      await saveSettingsPayloadBridge({ defaultViewPrefs: prefs, savedHeatView: prefs.heatView });
    }
    return prefs;
  }

  async function restoreSettingsFromHost(opts = {}) {
    if (state.disposed) return;
    const preserveSessionView = Boolean(opts?.preserveSessionView);
    const thisSeq = ++restoreRequestSeq;
    const startActionSeq = userActionSeq;
    try {
      let settingsRes = null;
      const currentEmail = ANTIGRAVITY_TOKEN_DATA.planStatus?.email || 'default';

      // 权威配置同步：宿主通信桥接可用时，以宿主最新持久化配置为准，避免启动快照覆盖最新状态
      const ipcFn = (typeof window !== 'undefined' && typeof window.contextMeterAPI?.getSettings === 'function')
        ? () => window.contextMeterAPI.getSettings({ email: currentEmail })
        : null;
      if (ipcFn || hasLiveHttpBridge()) {
        try {
          const out = await callBackendWithPriority({
            ipcCall: ipcFn,
            liveRoute: '/get-settings',
            liveBody: { email: currentEmail }
          });
          settingsRes = out.result;
        } catch { }
      }
      if (!settingsRes?.ok && typeof window !== 'undefined' && window.__AGContextMeterSettings?.ok) {
        settingsRes = window.__AGContextMeterSettings;
      }

      // 若在网络等待期间有更新的恢复请求完成或用户发生了最新主动修改，丢弃旧回包！
      if (thisSeq < restoreRequestSeq || userActionSeq > startActionSeq) {
        return;
      }

      if (settingsRes?.ok) {
        restoreAppearancePreferences(settingsRes.uiPreferences || {});
        if (!compactPrefsEditInFlight) {
          const p = settingsRes.uiPreferences || {};
          autoCompactEnabled = p.autoCompactEnabled === true;
          autoCompactThreshold = normalizeAutoCompactThreshold(p.autoCompactThreshold);
          syncCompactPreferencesControls();
        }
        if (typeof window !== 'undefined') {
          window.__AGContextMeterSettings = {
            ...(window.__AGContextMeterSettings || {}),
            ok: true,
            uiPreferences: { ...(settingsRes.uiPreferences || {}) }
          };
        }
        const explicitDefaults = (settingsRes.uiPreferences?.defaultViewPrefs && typeof settingsRes.uiPreferences.defaultViewPrefs === 'object')
          ? settingsRes.uiPreferences.defaultViewPrefs
          : null;
        if (preserveSessionView) {
          if (explicitDefaults) {
            defaultViewPrefs = normalizeDefaultViewPrefs(settingsRes.defaultViewPrefs || explicitDefaults, defaultViewPrefs?.heatView);
          }
        } else if (explicitDefaults) {
          applyDefaultViewPrefs(settingsRes.defaultViewPrefs || explicitDefaults, { rerender: true, persistLocal: true });
        } else {
          const savedView = settingsRes.savedHeatView || settingsRes.uiPreferences?.savedHeatView;
          if (savedView && ['daily', 'weekly', 'monthly', 'yearly', 'cum'].includes(savedView)) {
            switchHeatView(savedView, false);
          }
          syncAllViewPrefControlsUi();
        }
        const savedAutoUpdate = settingsRes.autoCheckUpdate !== undefined
          ? settingsRes.autoCheckUpdate
          : settingsRes.uiPreferences?.autoCheckUpdate;
        if (savedAutoUpdate !== undefined) {
          autoCheckUpdate = savedAutoUpdate !== false;
          const chk = el('check-auto-update');
          if (chk) chk.checked = autoCheckUpdate;
        }
        const savedAllowBeta = settingsRes.allowBetaUpdates !== undefined
          ? settingsRes.allowBetaUpdates
          : settingsRes.uiPreferences?.allowBetaUpdates;
        if (savedAllowBeta !== undefined) {
          setAllowBetaUpdatesState(savedAllowBeta === true, { persist: false });
        }
        const savedTopbarMode = settingsRes.topbarMode || settingsRes.uiPreferences?.topbarMode;
        const savedPanelDockMode = settingsRes.panelDockMode || settingsRes.uiPreferences?.panelDockMode;
        const savedAutoHideCol = settingsRes.autoHideTopbarOnDockedPanel ?? settingsRes.uiPreferences?.autoHideTopbarOnDockedPanel;
        if (savedAutoHideCol !== undefined) {
          autoHideTopbarOnDockedPanel = savedAutoHideCol !== false;
        }
        const savedAuxViewTab = settingsRes.auxViewTab || settingsRes.uiPreferences?.auxViewTab;
        if (savedAuxViewTab === 'browser' || savedAuxViewTab === 'plugin') {
          setAuxViewTab(savedAuxViewTab, { persist: false });
        }
        const savedAuxCollapsed = settingsRes.auxCollapsed ?? settingsRes.uiPreferences?.auxCollapsed;
        if (typeof savedAuxCollapsed === 'boolean') {
          setAuxCollapsed(savedAuxCollapsed, { persist: false });
        }
        const savedAuxWidth = settingsRes.auxWidthPx ?? settingsRes.uiPreferences?.auxWidthPx;
        if (Number.isFinite(Number(savedAuxWidth)) && Number(savedAuxWidth) >= 260) {
          auxWidthPx = clampAuxWidthPx(savedAuxWidth);
        }
        if (savedTopbarMode && VALID_TOPBAR_MODES.includes(savedTopbarMode)) {
          setTopbarMode(savedTopbarMode, { persist: false });
        }
        if (savedPanelDockMode && VALID_PANEL_DOCK_MODES.includes(savedPanelDockMode)) {
          setPanelDockMode(savedPanelDockMode, { persist: false });
        }

        const savedDock = settingsRes.dockPosition || settingsRes.uiPreferences?.dockPosition;
        const savedHideTopbar = settingsRes.hideTopbar ?? settingsRes.uiPreferences?.hideTopbar;
        if (!savedTopbarMode && savedHideTopbar !== undefined) {
          setHideTopbar(savedHideTopbar === true, { persist: false });
        }
        const normalizedSavedDock = savedDock === 'page' ? 'flow' : savedDock;
        if (savedDock === 'page' && (typeof window?.contextMeterAPI?.saveSettings === 'function' || hasLiveHttpBridge())) {
          void saveSettingsPayloadBridge({ dockPosition: 'flow', hideTopbar: isTopbarHidden });
        }
        if (preserveSessionView && (panelDockMode === 'page' || dockPosition === 'page')) {
          syncDockPositionUi();
        } else if (!savedPanelDockMode && normalizedSavedDock && VALID_DOCK_POSITIONS.includes(normalizedSavedDock) && normalizedSavedDock !== dockPosition) {
          setDockPosition(normalizedSavedDock, { persist: false });
        } else {
          syncDockPositionUi();
        }
        const savedQuotaMode = settingsRes.quotaBadgeWindowMode || settingsRes.uiPreferences?.quotaBadgeWindowMode;
        if (savedQuotaMode && VALID_QUOTA_WINDOW_MODES.includes(savedQuotaMode) && savedQuotaMode !== quotaBadgeWindowMode) {
          setQuotaBadgeWindowMode(savedQuotaMode, { persist: false });
        } else {
          syncQuotaWindowModeUi();
        }
        const savedQuickMenuStyle = settingsRes.quickMenuStyle || settingsRes.uiPreferences?.quickMenuStyle;
        const savedOrbPos = settingsRes.radialOrbPos !== undefined ? settingsRes.radialOrbPos : settingsRes.uiPreferences?.radialOrbPos;
        if (savedOrbPos && typeof savedOrbPos === 'object' && Number.isFinite(Number(savedOrbPos.x)) && Number.isFinite(Number(savedOrbPos.y))) {
          radialOrbPos = { x: Math.round(Number(savedOrbPos.x)), y: Math.round(Number(savedOrbPos.y)) };
        }
        // 无损迁移：优先读三开关新字段，缺失时回退旧 quickMenuStyle 单选与 floatingOrbHidden
        const readSwitchPref = (topKey, nestedKey) => {
          const top = settingsRes[topKey];
          if (typeof top === 'boolean') return top;
          const nested = settingsRes.uiPreferences?.[nestedKey || topKey];
          if (typeof nested === 'boolean') return nested;
          return null;
        };
        const savedOrbEnabled = readSwitchPref('radialOrbEnabled');
        const savedTopbarEnabled = readSwitchPref('radialTopbarEnabled');
        const savedBottombarEnabled = readSwitchPref('radialBottombarEnabled');
        const savedFloatingOrbHidden = (() => {
          const fromNested = settingsRes.uiPreferences?.floatingOrbHidden;
          if (typeof fromNested === 'boolean') return fromNested;
          if (typeof settingsRes.floatingOrbHidden === 'boolean') return settingsRes.floatingOrbHidden;
          if (typeof settingsRes.radialOrbHidden === 'boolean') return settingsRes.radialOrbHidden;
          return null;
        })();
        const legacyStyle = VALID_QUICK_MENU_STYLES.includes(savedQuickMenuStyle) ? savedQuickMenuStyle : null;
        radialTopbarEnabled = savedTopbarEnabled !== null ? savedTopbarEnabled : legacyStyle === 'topbar';
        radialBottombarEnabled = savedBottombarEnabled !== null ? savedBottombarEnabled : legacyStyle === 'bottombar';
        const orbEnabledResolved = (() => {
          if (savedOrbEnabled !== null) return savedOrbEnabled;
          if (savedFloatingOrbHidden !== null) return !savedFloatingOrbHidden;
          if (legacyStyle) return legacyStyle === 'floating';
          return radialOrbEnabled;
        })();
        radialOrbEnabled = orbEnabledResolved;
        radialOrbHidden = !orbEnabledResolved;
        if (legacyStyle) legacyQuickMenuStyle = legacyStyle;
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('ag_radial_topbar_enabled', radialTopbarEnabled ? 'true' : 'false');
            localStorage.setItem('ag_radial_bottombar_enabled', radialBottombarEnabled ? 'true' : 'false');
            localStorage.setItem('ag_radial_orb_enabled', radialOrbEnabled ? 'true' : 'false');
            localStorage.setItem('ag_radial_orb_hidden', radialOrbHidden ? 'true' : 'false');
          }
        } catch { }
        syncQuickMenuStyleUi();
        syncRadialOrbVisibility();
        const savedTurnFooter = settingsRes.showTurnFooterStats ?? settingsRes.uiPreferences?.showTurnFooterStats;
        if (savedTurnFooter !== undefined) {
          showTurnFooterStats = savedTurnFooter !== false;
          const chkTurnFooter = el('chk-show-turn-footer-stats');
          if (chkTurnFooter) chkTurnFooter.checked = showTurnFooterStats;
          setToggleFeedbackUi('status-turn-footer', 'idle', showTurnFooterStats ? t('prefs.stateOn') : t('prefs.stateOff'));
          renderTurnFooterStats();
        }
        const savedComposerQuota = settingsRes.showComposerQuotaSummary ?? settingsRes.uiPreferences?.showComposerQuotaSummary;
        if (savedComposerQuota !== undefined) {
          showComposerQuotaSummary = savedComposerQuota !== false;
          const chkCompQuota = el('chk-show-composer-quota');
          if (chkCompQuota) chkCompQuota.checked = showComposerQuotaSummary;
          setToggleFeedbackUi('status-composer-quota', 'idle', showComposerQuotaSummary ? t('prefs.stateOn') : t('prefs.stateOff'));
          if (typeof renderComposerQuotaSummary === 'function') {
            renderComposerQuotaSummary(lastComputedQuotaView || null, Date.now());
          }
          ensureComposerStatusBarMounted();
        }
        cleanupLegacyModelPickerArtifacts();
        const savedCockpitLayout = settingsRes.sessionCockpitLayout || settingsRes.uiPreferences?.sessionCockpitLayout;
        if (savedCockpitLayout && typeof persistCockpitLayout === 'function') {
          persistCockpitLayout(savedCockpitLayout, { persistHost: false });
          if (typeof applyCockpitLayoutToDom === 'function') applyCockpitLayoutToDom();
        }
        hasCompletedStartupRestore = true;
      }
    } catch { }
  }

  let lastHistorySync = 0;
  let historySyncBusy = false;
  let historySyncPending = false;
  let historySyncPendingForce = false;
  const AUTOMATIC_HISTORY_SYNC_INTERVAL_MS = 5000;
  let automaticHistorySyncPending = false;
  let lastAutomaticHistorySync = null;
  let hasScheduledInitialUpdateCheck = false;
  let startupRestorePromise = null;
  let hasCompletedStartupRestore = false;

  function syncPendingAutomaticHistory() {
    if (!automaticHistorySyncPending || historySyncBusy || state.disposed) return;
    const now = Date.now();
    if (lastAutomaticHistorySync !== null && now - lastAutomaticHistorySync < AUTOMATIC_HISTORY_SYNC_INTERVAL_MS) return;
    lastAutomaticHistorySync = now;
    void syncTokenHistoryFromHost(true);
  }

  async function syncTokenHistoryFromHost(force = false) {
    if (state.disposed) return;
    if (historySyncBusy) {
      historySyncPending = true;
      if (force) historySyncPendingForce = true;
      return;
    }
    const forceFlag = Boolean(force);
    if (forceFlag) automaticHistorySyncPending = false;
    historySyncBusy = true;
    lastHistorySync = Date.now();
    try {
      const fetchHistoryAsync = async () => {
        const knownRevision = forceFlag ? null : ANTIGRAVITY_TOKEN_DATA.rawPayload?.revision || null;
        const knownAccountKey = knownRevision ? ANTIGRAVITY_TOKEN_DATA.rawPayload?.accountKey || null : null;
        const ipcFn = (typeof window !== 'undefined' && typeof window.contextMeterAPI?.getTokenHistory === 'function')
          ? () => window.contextMeterAPI.getTokenHistory(forceFlag, knownRevision, knownAccountKey)
          : null;
        if (!ipcFn && !hasLiveHttpBridge()) return null;
        try {
          const out = await callBackendWithPriority({
            ipcCall: ipcFn,
            liveRoute: '/token-history',
            liveBody: { force: forceFlag, knownRevision, knownAccountKey }
          });
          return out.result || null;
        } catch {
          return null;
        }
      };
      const restoreStep = startupRestorePromise || (!hasCompletedStartupRestore ? restoreSettingsFromHost() : null);
      const [, res] = await Promise.all([restoreStep, fetchHistoryAsync()]);
      if (state.disposed) return;
      if (typeof window !== 'undefined' && window.__AGContextMeterHistory) {
        if (!ANTIGRAVITY_TOKEN_DATA.updatedAt && !ANTIGRAVITY_TOKEN_DATA.summary?.grandTotalTokens) {
          applyTokenHistoryPayload(window.__AGContextMeterHistory);
        }
      }
      if (res?.ok && res.data) {
        if (typeof window !== 'undefined') window.__AGContextMeterHistory = res.data;
        applyTokenHistoryPayload(res.data);
      }
    } catch { }
    finally {
      historySyncBusy = false;
      lastHistorySync = Date.now();
      if (!hasScheduledInitialUpdateCheck && autoCheckUpdate && !state.disposed) {
        hasScheduledInitialUpdateCheck = true;
        setTimeout(() => { if (!state.disposed) void checkAppUpdate(false); }, 4500);
      }
      if (historySyncPending && !state.disposed) {
        const nextForce = historySyncPendingForce;
        historySyncPending = false;
        historySyncPendingForce = false;
        void syncTokenHistoryFromHost(nextForce);
      } else {
        syncPendingAutomaticHistory();
      }
    }
  }

  function openGithubRepo(pathSuffix = '') {
    const url = 'https://github.com/elviscjn-cjn/antigravity-context-viewer' + pathSuffix;
    if (typeof window !== 'undefined' && typeof window.contextMeterAPI?.openExternal === 'function') {
      window.contextMeterAPI.openExternal(url);
    } else {
      window.open?.(url, '_blank');
    }
  }

  let currentUpdateTrigger = 'tokens';

  function positionUpdatePopover(trigger = currentUpdateTrigger) {
    const pop = el('update-popover');
    if (!pop) return;
    const triggerBtn = trigger === 'ctx'
      ? (el('btn-check-update-ctx') || el('v') || el('btn-check-update'))
      : (el('btn-check-update') || el('v'));
    if (!triggerBtn || typeof triggerBtn.getBoundingClientRect !== 'function') return;
    const rect = triggerBtn.getBoundingClientRect();
    const winW = typeof window !== 'undefined' ? (window.innerWidth || 1024) : 1024;
    const winH = typeof window !== 'undefined' ? (window.innerHeight || 768) : 768;
    let right = Math.max(14, winW - rect.right);
    let top = rect.bottom + 8;
    if (top + 220 > winH) {
      top = Math.max(10, rect.top - 230);
    }
    pop.style.position = 'fixed';
    pop.style.top = `${snapToDevicePixel(top)}px`;
    pop.style.right = `${snapToDevicePixel(right)}px`;
    pop.style.left = 'auto';
  }

  function showUpdatePopover(trigger = currentUpdateTrigger) {
    const pop = el('update-popover');
    if (!pop) return;
    currentUpdateTrigger = trigger;
    positionUpdatePopover(trigger);
    pop.style.display = 'block';
  }

  function hideUpdatePopover() {
    const pop = el('update-popover');
    if (pop) pop.style.display = 'none';
  }

  const onUpdatePopoverResize = () => {
    const pop = el('update-popover');
    if (pop && pop.style.display === 'block') {
      positionUpdatePopover();
    }
  };
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onUpdatePopoverResize);
    earlyDisposeHooks.push(() => {
      try { window.removeEventListener?.('resize', onUpdatePopoverResize); } catch { }
    });
  }

  function hasUpdateBridgeAvailable() {
    const hasIpcUpdateBridge = typeof window !== 'undefined' && (
      typeof window.contextMeterAPI?.checkUpdate === 'function' ||
      typeof window.contextMeterAPI?.applyUpdate === 'function'
    );
    const hasLiveBridge = hasLiveHttpBridge() && (
      hasLiveRouteCapability('/check-update') ||
      hasLiveRouteCapability('/apply-update')
    );
    return Boolean(hasIpcUpdateBridge || hasLiveBridge);
  }

  function recomputeStrictUpdateState() {
    const core = typeof __AGContextMeterCore !== 'undefined'
      ? __AGContextMeterCore
      : (typeof globalThis !== 'undefined' ? globalThis.__AGContextMeterCore : null);
    const input = {
      hasBridge: hasUpdateBridgeAvailable(),
      rendererVersion: METER_RENDERER_VERSION,
      backendVersion: backendStatus.backendVersion,
      ipcBackendVersion: backendStatus.ipcBackendVersion,
      liveHostVersion: backendStatus.liveHostVersion,
      backendSource: backendStatus.backendSource,
      backendVersionMismatch: backendStatus.backendVersionMismatch,
      pendingUpdateRestart,
      targetVersion: updateTargetVersion,
      updateActivatedTarget,
      actionPhase: updateActionPhase,
      checkResult: lastCheckUpdateResult,
      applyResult: lastApplyUpdateResult,
      lastError: lastUpdateError
    };
    if (core && typeof core.computeStrictUpdateState === 'function') {
      cachedStrictUpdateState = core.computeStrictUpdateState(input);
    } else {
      const stage = !input.hasBridge
        ? 'unavailable'
        : (updateActionPhase === 'checking'
          ? 'checking'
          : (updateActionPhase === 'downloading'
            ? 'downloading'
            : (updateActionPhase === 'error'
              ? 'error'
              : (lastApplyUpdateResult?.ok && (lastApplyUpdateResult.liveStaged || lastApplyUpdateResult.diskInstalled === false) && !lastApplyUpdateResult.liveInjected
                ? 'downloaded'
                : (pendingUpdateRestart || backendStatus.backendVersionMismatch ? 'pending_restart' : (updateActivatedTarget ? 'active' : 'idle'))))));
      cachedStrictUpdateState = {
        stage,
        hasBridge: input.hasBridge,
        rendererVersion: METER_RENDERER_VERSION,
        backendVersion: backendStatus.backendVersion,
        backendSource: backendStatus.backendSource,
        backendMismatch: Boolean(backendStatus.backendVersionMismatch),
        pendingRestart: Boolean(pendingUpdateRestart),
        targetVersion: updateTargetVersion,
        downloaded: stage === 'downloaded',
        activeConfirmed: stage === 'active',
        error: lastUpdateError
      };
    }
    return cachedStrictUpdateState;
  }

  function syncHostSettingsUi() {
    if (hostSettingsCtrl && typeof hostSettingsCtrl.renderPage === 'function') {
      hostSettingsCtrl.renderPage();
    }
  }

  function setAllowBetaUpdatesState(enabled, { persist = true } = {}) {
    const prev = allowBetaUpdates;
    const next = Boolean(enabled);
    const chkBeta = el('check-allow-beta-updates');
    if (!persist) {
      allowBetaUpdates = next;
      if (chkBeta) chkBeta.checked = allowBetaUpdates;
      syncHostSettingsUi();
      return allowBetaUpdates;
    }
    return persistBooleanPreferenceToggle({
      payloadKey: 'allowBetaUpdates',
      next,
      prev,
      checkboxEl: chkBeta,
      statusId: '',
      onApplyState: (val) => { allowBetaUpdates = val; },
      onUiSync: () => { syncHostSettingsUi(); }
    });
  }

  function syncPopoverByStrictStage(strictState, opts = {}) {
    const titleEl = el('up-pop-title');
    const bodyEl = el('up-pop-body');
    const verEl = el('up-pop-ver');
    const statusEl = el('up-pop-status');
    const applyBtn = el('btn-apply-update');
    const restartBtn = el('btn-update-restart');
    const dot = el('update-badge-dot');
    const dotCtx = el('update-badge-dot-ctx');
    const stage = strictState?.stage || 'idle';
    const currentVer = typeof METER_VERSION !== 'undefined' ? METER_VERSION : METER_RENDERER_VERSION;
    const targetVer = strictState?.targetVersion || opts.nextVer || currentVer;
    const targetDisp = formatDisplayVersion(targetVer);
    const showRestart = Boolean(stage === 'pending_restart' && hostSupportsRestart);
    if (restartBtn) {
      restartBtn.hidden = !showRestart;
      if (restartBtn.style) restartBtn.style.display = showRestart ? 'inline-block' : 'none';
    }
    if (stage === 'downloaded') {
      if (dot) dot.style.display = 'none';
      if (dotCtx) dotCtx.style.display = 'none';
      if (titleEl) titleEl.textContent = t('hostSettings.stage.downloaded');
      if (verEl) verEl.textContent = targetDisp;
      if (bodyEl) bodyEl.textContent = t('update.doneLiveSynced', { ver: targetDisp });
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = t('update.doneLiveSynced', { ver: targetDisp });
      }
      if (applyBtn) applyBtn.style.display = 'none';
    } else if (stage === 'active') {
      if (dot) dot.style.display = 'none';
      if (dotCtx) dotCtx.style.display = 'none';
      if (titleEl) titleEl.textContent = t('update.doneTitle');
      if (verEl) verEl.textContent = t('update.doneVer', { ver: targetDisp });
      if (bodyEl) bodyEl.textContent = t('update.doneHotFull', { ver: targetDisp });
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = t('update.doneHotFull', { ver: targetDisp });
      }
      if (applyBtn) {
        applyBtn.textContent = t('update.btnUpdated');
        applyBtn.disabled = false;
      }
    } else if (stage === 'pending_restart') {
      if (dot) dot.style.display = 'none';
      if (dotCtx) dotCtx.style.display = 'none';
      if (titleEl) titleEl.textContent = t('hostSettings.stage.pendingRestart');
      if (verEl) verEl.textContent = targetDisp;
      const msg = opts.liveInjected
        ? t('update.doneHot', { ver: targetDisp })
        : (hostSupportsRestart ? t('update.doneDisk', { ver: targetDisp }) : `${t('update.doneDisk', { ver: targetDisp })} ${t('client.restart.hostNotSupported')}`);
      if (bodyEl) bodyEl.textContent = msg;
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = msg;
      }
      if (applyBtn) {
        applyBtn.textContent = t('update.btnUpdated');
        applyBtn.disabled = false;
      }
    }
  }

  async function checkAppUpdate(manual = false, trigger = currentUpdateTrigger) {
    const dot = el('update-badge-dot');
    const dotCtx = el('update-badge-dot-ctx');
    const pop = el('update-popover');
    const titleEl = el('up-pop-title');
    const bodyEl = el('up-pop-body');
    const verEl = el('up-pop-ver');
    const statusEl = el('up-pop-status');
    const applyBtn = el('btn-apply-update');
    const restartBtn = el('btn-update-restart');
    const usePopover = trigger !== 'host-settings';
    const setUpdateRestartVisible = (visible) => {
      if (!restartBtn) return;
      const show = Boolean(visible && hostSupportsRestart);
      restartBtn.hidden = !show;
      if (restartBtn.style) restartBtn.style.display = show ? 'inline-block' : 'none';
    };

    // 检查桥接是否存在；若缺失则直接判定为更新功能不可用，严禁显示“最新”
    const currentVer = typeof METER_VERSION !== 'undefined' ? METER_VERSION : '0.8.8';
    const currentDisplayVer = formatDisplayVersion(currentVer);
    const hasIpcUpdateBridge = typeof window !== 'undefined' && typeof window.contextMeterAPI?.checkUpdate === 'function';
    const hasBridge = hasIpcUpdateBridge || (hasLiveHttpBridge() && hasLiveRouteCapability('/check-update'));
    if (!hasBridge) {
      cachedLatestRelease = null;
      lastCheckUpdateResult = null;
      updateActionPhase = 'idle';
      lastUpdateError = null;
      recomputeStrictUpdateState();
      syncHostSettingsUi();
      if (dot) dot.style.display = 'none';
      if (dotCtx) dotCtx.style.display = 'none';
      if (titleEl) titleEl.textContent = t('update.unavailableTitle');
      if (verEl) verEl.textContent = t('update.unavailableVer', { ver: currentDisplayVer });
      if (bodyEl) bodyEl.textContent = t('update.unavailableBody');
      if (statusEl) { statusEl.style.display = 'none'; statusEl.textContent = ''; }
      if (applyBtn) { applyBtn.style.display = 'none'; applyBtn.disabled = true; }
      setUpdateRestartVisible(false);
      if (manual && usePopover) showUpdatePopover(trigger);
      return;
    }

    updateActionPhase = 'checking';
    lastUpdateError = null;
    recomputeStrictUpdateState();
    syncHostSettingsUi();

    if (manual) {
      cachedLatestRelease = null;
      if (usePopover) showUpdatePopover(trigger);
      if (titleEl) titleEl.textContent = t('update.checkingTitle');
      if (verEl) verEl.textContent = t('update.checkingVer', { ver: currentDisplayVer });
      if (bodyEl) bodyEl.textContent = t('update.connecting');
      if (statusEl) { statusEl.style.display = 'none'; statusEl.textContent = ''; }
      if (applyBtn) { applyBtn.style.display = 'none'; applyBtn.disabled = true; }
      setUpdateRestartVisible(false);
    }

    try {
      const checkReq = { force: manual, currentVersion: currentVer, allowBetaUpdates };
      const out = await callBackendWithPriority({
        ipcCall: hasIpcUpdateBridge ? () => window.contextMeterAPI.checkUpdate(checkReq) : null,
        liveRoute: '/check-update',
        liveBody: checkReq
      });
      const res = out.result;

      // 返回 null、非对象或 ok: false 均为检查失败，严禁显示“最新”
      if (!res || res.ok === false) {
        cachedLatestRelease = null;
        lastCheckUpdateResult = res || null;
        updateActionPhase = 'error';
        const errMsg = res?.error ? translateBackendText(res.error) : t('update.failedFetch');
        lastUpdateError = errMsg;
        recomputeStrictUpdateState();
        syncHostSettingsUi();
        if (dot) dot.style.display = 'none';
        if (dotCtx) dotCtx.style.display = 'none';
        if (titleEl) titleEl.textContent = t('update.failedTitle');
        if (verEl) verEl.textContent = t('update.failedVer', { ver: currentDisplayVer });
        if (bodyEl) bodyEl.textContent = t('update.failedBody', { err: errMsg });
        if (applyBtn) { applyBtn.style.display = 'none'; applyBtn.disabled = true; }
        setUpdateRestartVisible(false);
        if (manual && usePopover) showUpdatePopover(trigger);
        return;
      }

      lastCheckUpdateResult = res;
      updateActionPhase = 'idle';
      lastUpdateError = null;
      if (res.hasUpdate && res.latestVersion) {
        cachedLatestRelease = res;
        updateTargetVersion = res.latestVersion;
        updateActivatedTarget = false;
        recomputeStrictUpdateState();
        syncHostSettingsUi();
        const nextDisplayVer = formatDisplayVersion(res.latestVersion);
        if (dot) dot.style.display = 'block';
        if (dotCtx) dotCtx.style.display = 'block';
        if (titleEl) titleEl.textContent = t('update.foundTitle');
        if (verEl) verEl.textContent = `${formatDisplayVersion(res.currentVersion || currentVer)} → ${nextDisplayVer}`;
        if (bodyEl) {
          bodyEl.textContent = t('update.foundBody', { ver: nextDisplayVer, notes: res.releaseNotes || t('update.defaultNotes') });
        }
        if (applyBtn) {
          applyBtn.disabled = false;
          applyBtn.textContent = t('update.applyNow');
          applyBtn.style.display = 'inline-block';
        }
        setUpdateRestartVisible(false);
        if (manual && usePopover) showUpdatePopover(trigger);
      } else {
        cachedLatestRelease = null;
        if (dot) dot.style.display = 'none';
        if (dotCtx) dotCtx.style.display = 'none';
        const effectiveCurrent = res.installedVersion || res.currentVersion || currentVer;
        const effectiveDisplayVer = formatDisplayVersion(effectiveCurrent);
        const needsDiskRestart = Boolean(res.diskPendingRestart);
        if (needsDiskRestart) {
          pendingUpdateRestart = true;
          updateTargetVersion = effectiveCurrent;
        } else if (res.livePendingReload) {
          updateTargetVersion = res.stagedVersion || res.latestVersion || effectiveCurrent;
        }
        const strictState = recomputeStrictUpdateState();
        syncHostSettingsUi();
        if (titleEl) {
          titleEl.textContent = strictState.stage === 'downloaded'
            ? t('hostSettings.stage.downloaded')
            : (strictState.stage === 'pending_restart' ? t('hostSettings.stage.pendingRestart') : t('update.latestTitle'));
        }
        if (verEl) verEl.textContent = t('update.latestVer', { ver: effectiveDisplayVer });
        const updateStatusText = needsDiskRestart
          ? t('update.diskPending', { ver: effectiveDisplayVer })
          : t(res.livePendingReload ? 'update.liveStaged' : 'update.latestBody', { ver: effectiveDisplayVer });
        if (bodyEl) bodyEl.textContent = updateStatusText;
        if (applyBtn) { applyBtn.style.display = 'none'; applyBtn.disabled = true; }
        setUpdateRestartVisible(needsDiskRestart);
        if (needsDiskRestart && !hostSupportsRestart && statusEl) {
          statusEl.style.display = 'block';
          statusEl.textContent = t('client.restart.hostNotSupported');
        }
        if (manual && usePopover) showUpdatePopover(trigger);
      }
    } catch (err) {
      cachedLatestRelease = null;
      updateActionPhase = 'error';
      lastUpdateError = translateBackendText(err.message);
      recomputeStrictUpdateState();
      syncHostSettingsUi();
      if (dot) dot.style.display = 'none';
      if (dotCtx) dotCtx.style.display = 'none';
      if (titleEl) titleEl.textContent = t('update.failedTitle');
      if (verEl) verEl.textContent = t('update.failedVer', { ver: currentDisplayVer });
      if (bodyEl) bodyEl.textContent = t('update.failedNetBody', { err: lastUpdateError });
      if (applyBtn) { applyBtn.style.display = 'none'; applyBtn.disabled = true; }
      setUpdateRestartVisible(false);
      if (manual && usePopover) showUpdatePopover(trigger);
    }
  }

  async function applyAppUpdate() {
    const pop = el('update-popover');
    const applyBtn = el('btn-apply-update');
    const restartBtn = el('btn-update-restart');
    const statusEl = el('up-pop-status');
    const titleEl = el('up-pop-title');
    const bodyEl = el('up-pop-body');
    const verEl = el('up-pop-ver');
    const dot = el('update-badge-dot');
    const dotCtx = el('update-badge-dot-ctx');
    if (!cachedLatestRelease) return;

    updateActionPhase = 'downloading';
    lastUpdateError = null;
    updateTargetVersion = cachedLatestRelease.latestVersion || updateTargetVersion;
    recomputeStrictUpdateState();
    syncHostSettingsUi();

    if (restartBtn) {
      restartBtn.hidden = true;
      if (restartBtn.style) restartBtn.style.display = 'none';
    }
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.textContent = t('update.updatingBtn');
    }
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.textContent = t('update.downloading');
    }

    try {
      let res = null;
      const hasIpcApply = typeof window !== 'undefined' && typeof window.contextMeterAPI?.applyUpdate === 'function';
      const hasLiveApply = hasLiveHttpBridge() && hasLiveRouteCapability('/apply-update');
      if (hasIpcApply || hasLiveApply) {
        const updateRequest = {
          version: cachedLatestRelease.latestVersion,
          allowBetaUpdates: Boolean(allowBetaUpdates || cachedLatestRelease.prerelease === true),
          prerelease: cachedLatestRelease.prerelease === true
        };
        const out = await callBackendWithPriority({
          ipcCall: hasIpcApply ? () => window.contextMeterAPI.applyUpdate(updateRequest) : null,
          liveRoute: '/apply-update',
          liveBody: updateRequest
        });
        res = out.result;
      } else {
        throw new Error(t('update.noApi'));
      }
      if (state.disposed) return;
      if (res && res.ok) {
        const fallbackVer = typeof METER_VERSION !== 'undefined' ? METER_VERSION : '0.8.8';
        const nextVer = res.version || res.targetVersion || res.installedVersion || cachedLatestRelease?.latestVersion || fallbackVer;
        const nextDisplayVer = formatDisplayVersion(nextVer);
        lastApplyUpdateResult = res;
        updateActionPhase = 'idle';
        lastUpdateError = null;
        updateTargetVersion = nextVer;

        const isLiveOnlyUpdate = Boolean(
          (res.liveStaged === true || res.diskInstalled === false || res.mode === 'live') &&
          !res.liveInjected
        );
        if (isLiveOnlyUpdate) {
          cachedLatestRelease = null;
          pendingUpdateRestart = false;
          updateActivatedTarget = false;
          const strictState = recomputeStrictUpdateState();
          syncPopoverByStrictStage(strictState, { nextVer, liveInjected: false });
          syncHostSettingsUi();
          return;
        }
        const vEl = el('v');
        if (vEl && res.liveInjected) vEl.textContent = nextDisplayVer;

        if (dot) dot.style.display = 'none';
        if (dotCtx) dotCtx.style.display = 'none';

        updateActivatedTarget = Boolean(res.liveInjected || res.diskInstalled);
        if (res.backendVersion) {
          backendStatus.backendVersion = String(res.backendVersion);
          backendStatus.backendVersionMismatch = Boolean(backendStatus.backendVersion !== METER_RENDERER_VERSION);
        }
        const tentativeStrict = recomputeStrictUpdateState();
        pendingUpdateRestart = tentativeStrict.stage !== 'active';
        const finalStrict = recomputeStrictUpdateState();
        syncPopoverByStrictStage(finalStrict, { nextVer, liveInjected: Boolean(res.liveInjected) });
        syncHostSettingsUi();
        if (typeof renderQuotaBoard === 'function') {
          renderQuotaBoard(Date.now(), { animate: false });
        }
      } else {
        updateActionPhase = 'error';
        lastApplyUpdateResult = res || null;
        lastUpdateError = translateBackendText(res?.error) || t('models.meta.archUnknown');
        recomputeStrictUpdateState();
        syncHostSettingsUi();
        if (statusEl) statusEl.textContent = t('update.failStatus', { err: lastUpdateError });
        if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = t('update.btnRetry'); }
      }
    } catch (err) {
      updateActionPhase = 'error';
      lastUpdateError = translateBackendText(err.message);
      recomputeStrictUpdateState();
      syncHostSettingsUi();
      if (statusEl) statusEl.textContent = t('update.errStatus', { err: lastUpdateError });
      if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = t('update.btnRetry'); }
    }
  }

  el('btn-github-repo')?.addEventListener('click', () => openGithubRepo());
  el('btn-github-repo-ctx')?.addEventListener('click', () => openGithubRepo());
  el('btn-check-update')?.addEventListener('click', () => {
    const pop = el('update-popover');
    if (pop && pop.style.display === 'block' && currentUpdateTrigger === 'tokens') {
      pop.style.display = 'none';
    } else {
      void checkAppUpdate(true, 'tokens');
    }
  });
  el('btn-check-update-ctx')?.addEventListener('click', () => {
    const pop = el('update-popover');
    if (pop && pop.style.display === 'block' && currentUpdateTrigger === 'ctx') {
      pop.style.display = 'none';
    } else {
      void checkAppUpdate(true, 'ctx');
    }
  });
  el('btn-close-update-pop')?.addEventListener('click', () => {
    const pop = el('update-popover');
    if (pop) pop.style.display = 'none';
  });
  el('btn-update-later')?.addEventListener('click', () => {
    const pop = el('update-popover');
    if (pop) pop.style.display = 'none';
  });
  el('btn-view-release-page')?.addEventListener('click', () => {
    openGithubRepo(cachedLatestRelease?.tagName ? `/releases/tag/${cachedLatestRelease.tagName}` : '/releases');
  });
  el('btn-apply-update')?.addEventListener('click', () => void applyAppUpdate());
  const btnUpdateRestartInit = el('btn-update-restart');
  if (btnUpdateRestartInit) {
    btnUpdateRestartInit.hidden = true;
    if (btnUpdateRestartInit.style) btnUpdateRestartInit.style.display = 'none';
    btnUpdateRestartInit.addEventListener('click', () => {
      hideUpdatePopover();
      openClientRestartConfirmFlow();
    });
  }

  el('check-auto-update')?.addEventListener('change', e => {
    const chk = el('check-auto-update');
    const prev = autoCheckUpdate;
    const next = Boolean(e?.target?.checked);
    void persistBooleanPreferenceToggle({
      payloadKey: 'autoCheckUpdate',
      next,
      prev,
      checkboxEl: chk,
      statusId: '',
      onApplyState: (val) => { autoCheckUpdate = val; },
      onUiSync: () => { }
    });
  });

  const chkBetaInit = el('check-allow-beta-updates');
  if (chkBetaInit) {
    chkBetaInit.checked = allowBetaUpdates;
    chkBetaInit.addEventListener('change', e => {
      void setAllowBetaUpdatesState(e.target.checked === true, { persist: true });
    });
  }

  /* @INSERT_HEATMAP_MODULE */
  /* @INSERT_DASHBOARD_GRID_MODULE */
  /* @INSERT_CONTEXT_SETTINGS_UI_MODULE */
  /* @INSERT_HOST_SETTINGS_MODULE */
  let nsHostToastText = '';
  let nsHostToastTimer = null;
  function showNativeSettingsToast(msg) {
    nsHostToastText = String(msg || '');
    if (nsHostToastTimer) clearTimeout(nsHostToastTimer);
    syncHostSettingsUi();
    if (nsHostToastText) {
      nsHostToastTimer = setTimeout(() => {
        nsHostToastText = '';
        nsHostToastTimer = null;
        if (!state.disposed && hostSettingsCtrl?.isHostPageSelected?.()) syncHostSettingsUi();
      }, 2400);
    }
  }
  function estimateLocalCacheSizeKb() {
    let totalBytes = 0;
    try {
      if (typeof localStorage !== 'undefined' && typeof localStorage.length === 'number') {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && /^(ag_token_history_cache|ag_usage_cache|ag_speed_cache|ag_timeline_cache)/i.test(k)) {
            totalBytes += (localStorage.getItem(k) || '').length * 2;
          }
        }
      }
      totalBytes += (sessionSnapshotCache?.size || 0) * 1024;
    } catch { }
    return Math.max(0, Math.round(totalBytes / 1024));
  }
  if (typeof createHostSettingsController === 'function') {
    hostSettingsCtrl = createHostSettingsController({
      t,
      getSnapshot: () => {
        const strict = recomputeStrictUpdateState();
        return {
          strictUpdateState: strict,
          rendererVersion: METER_RENDERER_VERSION,
          rendererDisplayVersion: formatDisplayVersion(METER_RENDERER_VERSION),
          backendVersion: backendStatus.backendVersion || null,
          backendDisplayVersion: backendStatus.backendVersion ? formatDisplayVersion(backendStatus.backendVersion) : null,
          backendSource: backendStatus.backendSource || null,
          backendPid: backendStatus.backendPid || null,
          backendMismatch: Boolean(backendStatus.backendVersionMismatch),
          allowBetaUpdates: Boolean(allowBetaUpdates),
          hostSupportsRestart: Boolean(hostSupportsRestart),
          hasCachedRelease: Boolean(cachedLatestRelease),
          releaseNotes: cachedLatestRelease?.releaseNotes || '',
          errorText: strict.error || lastUpdateError || null,
          activeRoute: state.route || null,
          lastQuotaDurationMs: backendStatus.lastQuotaDurationMs,
          diagError: backendStatus.lastError || quotaState.error || null,
          formatVersion: formatDisplayVersion
        };
      },
      getNativeSettingsSnapshot: () => {
        const buildSwFb = (key, curBool, fallbackDisabled = false) => {
          const item = prefToggleFeedbackMap.get(key);
          if (item) return { ...item, disabled: Boolean(fallbackDisabled) };
          return { busy: false, tone: 'idle', text: curBool ? t('prefs.stateOn') : t('prefs.stateOff'), disabled: Boolean(fallbackDisabled) };
        };
        const rh = currentRehydrateStatus;
        const rhUnread = !rh || rh.supported === false;
        const rhStatus = rh?.status || '';
        const rhEnabled = Boolean(rh?.hookRegistered && rh?.hookEnabled);
        const rhPyBlocked = Boolean(rh && rh.supported !== false && !rh.pythonReady);
        const rhBadgeText = rhUnread ? t('rehydrate.status.unread') : (rhStatus === 'enabled' ? t('rehydrate.status.enabled') : (rhStatus === 'disabled' ? t('rehydrate.status.disabled') : (rhStatus === 'broken' ? t('rehydrate.status.broken') : t('rehydrate.status.notInstalled'))));
        const rhBadgeClass = rhStatus === 'enabled' ? 'is-accent' : (rhStatus === 'broken' ? 'is-warn' : '');
        const rhHookText = rhUnread ? t('rehydrate.status.unread') : (rh.hookRegistered ? (rh.hookEnabled ? t('rehydrate.state.hookEnabled') : t('rehydrate.state.hookDisabled')) : t('rehydrate.state.hookNone'));
        const rhPythonText = rhUnread ? t('rehydrate.status.unread') : (rh.pythonReady ? t('rehydrate.state.pythonOk', { ver: rh.pythonVersion || '3.10+' }) : (rh.pythonVersion ? t('rehydrate.state.pythonOld', { ver: rh.pythonVersion }) : t('rehydrate.state.pythonMissing')));

        const strictUpd = recomputeStrictUpdateState();

        return {
          settings: {
            themeMode: typeof currentThemeMode !== 'undefined' ? currentThemeMode : 'auto',
            topbarMode,
            panelDockMode,
            quotaWindowMode: quotaBadgeWindowMode,
            autoHideTopbarOnDock: Boolean(autoHideTopbarOnDockedPanel),
            radialOrb: Boolean(!radialOrbHidden && radialOrbEnabled),
            radialTopbar: Boolean(radialTopbarEnabled),
            radialBottombar: Boolean(radialBottombarEnabled),
            showComposerBar: Boolean(showComposerQuotaSummary),
            showTurnFooter: Boolean(showTurnFooterStats),
            autoCheckUpdate: Boolean(autoCheckUpdate),
            betaChannel: Boolean(allowBetaUpdates)
          },
          status: {
            switchFeedback: {
              autoHideTopbarOnDock: buildSwFb('autoHideTopbarOnDockedPanel', autoHideTopbarOnDockedPanel),
              radialOrb: buildSwFb('radialOrbEnabled', !radialOrbHidden && radialOrbEnabled),
              radialTopbar: buildSwFb('radialTopbarEnabled', radialTopbarEnabled),
              radialBottombar: buildSwFb('radialBottombarEnabled', radialBottombarEnabled),
              showComposerBar: buildSwFb('showComposerQuotaSummary', showComposerQuotaSummary),
              showTurnFooter: buildSwFb('showTurnFooterStats', showTurnFooterStats),
              autoCheckUpdate: buildSwFb('autoCheckUpdate', autoCheckUpdate),
              betaChannel: buildSwFb('allowBetaUpdates', allowBetaUpdates)
            },
            rehydrateBadgeText: rhBadgeText,
            rehydrateBadgeClass: rhBadgeClass,
            rehydrateHookText: rhHookText,
            rehydratePythonText: rhPythonText,
            rehydrateShowInstallPy: rhPyBlocked,
            rehydrateBusy: Boolean(isRehydrateBusy),
            rehydrateDisableEnable: rhUnread || rhEnabled || rhPyBlocked || rh?.hooksFileValid === false,
            rehydrateDisableDisable: rhUnread || !rhEnabled,
            version: formatDisplayVersion(METER_RENDERER_VERSION),
            checkingUpdate: strictUpd.stage === 'checking' || strictUpd.stage === 'downloading',
            cacheDescText: t('ns.clearCache.desc', { kb: estimateLocalCacheSizeKb() })
          },
          toastMessage: nsHostToastText || ''
        };
      },
      onNativeSettingChange: (key, value) => {
        if (key === 'themeMode') {
          if (['auto', 'light', 'dark'].includes(value)) {
            currentThemeMode = value;
            try { if (typeof localStorage !== 'undefined') localStorage.setItem('ag_theme_mode', value); } catch { }
            if (typeof applyTheme === 'function') applyTheme();
            void saveSettingsPayloadBridge?.({ themeMode: value });
            syncHostSettingsUi();
          }
          return;
        }
        if (key === 'topbarMode') { setTopbarMode(value, { persist: true }); syncHostSettingsUi(); return; }
        if (key === 'panelDockMode') { setPanelDockMode(value, { persist: true }); syncHostSettingsUi(); return; }
        if (key === 'quotaWindowMode') { setQuotaBadgeWindowMode(value, { persist: true }); syncHostSettingsUi(); return; }
        if (key === 'autoHideTopbarOnDock') {
          const prev = autoHideTopbarOnDockedPanel;
          void persistBooleanPreferenceToggle({
            payloadKey: 'autoHideTopbarOnDockedPanel',
            next: Boolean(value),
            prev,
            checkboxEl: el('chk-autohide-topbar-docked'),
            statusId: '',
            localStorageKey: 'ag_autohide_topbar_docked',
            onApplyState: (val) => { setAutoHideTopbarOnDockedPanel(val, { persist: false }); },
            onUiSync: () => { syncHostSettingsUi(); }
          });
          return;
        }
        if (key === 'radialOrb') {
          const prev = !radialOrbHidden && radialOrbEnabled;
          void persistBooleanPreferenceToggle({
            payloadKey: 'radialOrbEnabled',
            next: Boolean(value),
            prev,
            checkboxEl: el('chk-radial-orb-enabled'),
            statusId: '',
            onApplyState: (val) => { setRadialOrbHidden(!val, { persist: false }); },
            onUiSync: () => { syncHostSettingsUi(); }
          });
          return;
        }
        if (key === 'radialTopbar') {
          const prev = radialTopbarEnabled;
          void persistBooleanPreferenceToggle({
            payloadKey: 'radialTopbarEnabled',
            next: Boolean(value),
            prev,
            checkboxEl: el('chk-radial-topbar-enabled'),
            statusId: '',
            onApplyState: (val) => { setRadialTopbarEnabled(val, { persist: false }); },
            onUiSync: () => { syncHostSettingsUi(); }
          });
          return;
        }
        if (key === 'radialBottombar') {
          const prev = radialBottombarEnabled;
          void persistBooleanPreferenceToggle({
            payloadKey: 'radialBottombarEnabled',
            next: Boolean(value),
            prev,
            checkboxEl: el('chk-radial-bottombar-enabled'),
            statusId: '',
            onApplyState: (val) => { setRadialBottombarEnabled(val, { persist: false }); },
            onUiSync: () => { syncHostSettingsUi(); }
          });
          return;
        }
        if (key === 'showComposerBar') { onShowComposerQuotaToggle({ target: { checked: Boolean(value) } }); return; }
        if (key === 'showTurnFooter') { onShowTurnFooterToggle({ target: { checked: Boolean(value) } }); return; }
        if (key === 'autoCheckUpdate') {
          const prev = autoCheckUpdate;
          void persistBooleanPreferenceToggle({
            payloadKey: 'autoCheckUpdate',
            next: Boolean(value),
            prev,
            checkboxEl: el('check-auto-update'),
            statusId: '',
            onApplyState: (val) => { autoCheckUpdate = val; },
            onUiSync: () => { syncHostSettingsUi(); }
          });
          return;
        }
        if (key === 'betaChannel') { void setAllowBetaUpdatesState(Boolean(value), { persist: true }); return; }
      },
      onNativeAction: (actionName) => {
        if (actionName === 'checkUpdate') void checkAppUpdate(true, 'host-settings');
        else if (actionName === 'applyUpdate') void applyAppUpdate();
        else if (actionName === 'restartHost') openClientRestartConfirmFlow();
        else if (actionName === 'verifyRuntime') void verifyHotReloadAndRefreshQuota();
        else if (actionName === 'openReleasePage') openGithubRepo(cachedLatestRelease?.tagName ? `/releases/tag/${cachedLatestRelease.tagName}` : '/releases');
        else if (actionName === 'openQuotaBoard') showPanel('quota');
        else if (actionName === 'openTokensBoard') showPanel('tokens');
        else if (actionName === 'openRight') void openDashboardInRightPanel();
        else if (actionName === 'openPage') { setPanelDockMode('page', { persist: true }); syncHostSettingsUi(); }
        else if (actionName === 'rehydrateInstallPython') {
          void runRehydrateAction('installPython', null, 'rehydrate.btn.installPythonBusy', 'rehydrate.btn.installPython', (res) => () => t(res?.alreadyInstalled ? 'rehydrate.result.pythonAlreadyReady' : 'rehydrate.result.pythonInstalled', { ver: res?.python?.version || '3.12' }));
        } else if (actionName === 'rehydrateEnable') {
          void runRehydrateAction('apply', null, 'rehydrate.btn.enableBusy', 'rehydrate.btn.enable', (res) => () => res?.changed === false ? t('rehydrate.result.alreadyEnabled') : t('rehydrate.result.enabled', { path: res?.status?.hooksJsonPath || '~/.gemini/config/hooks.json' }));
        } else if (actionName === 'rehydrateDisable') {
          void runRehydrateAction('disable', null, 'rehydrate.btn.disableBusy', 'rehydrate.btn.disable', () => () => t('rehydrate.result.disabled'));
        } else if (actionName === 'rehydrateRefresh') {
          void refreshRehydrateStatus();
        } else if (actionName === 'copyDiag') {
          const strict = recomputeStrictUpdateState();
          const diagPayload = JSON.stringify({
            rendererVersion: METER_RENDERER_VERSION,
            backendVersion: backendStatus.backendVersion,
            backendSource: backendStatus.backendSource,
            backendMismatch: backendStatus.backendVersionMismatch,
            strictStage: strict.stage,
            route: state.route || null,
            lastQuotaDurationMs: backendStatus.lastQuotaDurationMs
          }, null, 2);
          void Promise.resolve(copyTextToClipboardSafe?.(diagPayload)).then(() => {
            showNativeSettingsToast(t('ns.exportDiag.copied'));
          });
        } else if (actionName === 'exportDiag') {
          const strict = recomputeStrictUpdateState();
          const diagObj = {
            exportedAt: new Date().toISOString(),
            rendererVersion: METER_RENDERER_VERSION,
            backendVersion: backendStatus.backendVersion,
            backendSource: backendStatus.backendSource,
            backendMismatch: backendStatus.backendVersionMismatch,
            strictUpdateState: strict,
            route: state.route || null,
            lastQuotaDurationMs: backendStatus.lastQuotaDurationMs,
            diagError: backendStatus.lastError || quotaState.error || null,
            hostModalDiag: hostSettingsCtrl?.getLastMountDiagnostic?.() || null
          };
          const jsonText = JSON.stringify(diagObj, null, 2);
          let downloaded = false;
          try {
            if (typeof Blob === 'function' && typeof URL?.createObjectURL === 'function' && typeof document?.createElement === 'function') {
              const blob = new Blob([jsonText], { type: 'application/json' });
              const href = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = href;
              a.download = `context-meter-diagnostics-${Date.now()}.json`;
              document.body?.appendChild?.(a);
              a.click?.();
              a.remove?.();
              setTimeout(() => { try { URL.revokeObjectURL(href); } catch { } }, 1000);
              downloaded = true;
            }
          } catch { }
          void Promise.resolve(copyTextToClipboardSafe?.(jsonText)).then(() => {
            showNativeSettingsToast(t(downloaded ? 'ns.exportDiag.done' : 'ns.exportDiag.copied'));
          });
        } else if (actionName === 'clearCache') {
          let cleared = 0;
          try {
            cleared += sessionSnapshotCache?.size || 0;
            sessionSnapshotCache?.clear?.();
            if (typeof localStorage !== 'undefined' && typeof localStorage.length === 'number') {
              const rmKeys = [];
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k && /^(ag_token_history_cache|ag_usage_cache|ag_speed_cache|ag_timeline_cache)/i.test(k)) {
                  rmKeys.push(k);
                }
              }
              for (const k of rmKeys) {
                localStorage.removeItem(k);
                cleared += 1;
              }
            }
          } catch { }
          showNativeSettingsToast(t('ns.clearCache.done', { count: cleared }));
        }
      },
      applyStaticTranslations: (root) => applyStaticPanelTranslations(root),
      syncThemeTarget: (targetNode) => syncHostSettingsThemeAttrs(targetNode),
      onHostPageActivated: ({ section } = {}) => {
        renderSettingsFallbackBanner(false);
        syncHostAccentCssVar?.();
        syncHostSettingsThemeAttrs();
        if (typeof refreshRehydrateStatus === 'function') void refreshRehydrateStatus();
        if (section) hostSettingsCtrl?.scrollToSection?.(section);
      },
      onCheckUpdate: (trigger) => checkAppUpdate(true, trigger || 'host-settings'),
      onApplyUpdate: () => applyAppUpdate(),
      onRestartHost: () => openClientRestartConfirmFlow(),
      onVerifyRuntime: () => verifyHotReloadAndRefreshQuota(),
      onOpenPluginPanel: (target) => {
        if (target === 'settings') {
          openContextSettings();
        } else if (target === 'quota') {
          showPanel('quota');
        } else if (target === 'tokens') {
          showPanel('tokens');
        }
      },
      onOpenReleasePage: () => {
        openGithubRepo(cachedLatestRelease?.tagName ? `/releases/tag/${cachedLatestRelease.tagName}` : '/releases');
      },
      onCopyDiagnostics: () => {
        const strict = recomputeStrictUpdateState();
        const payload = JSON.stringify({
          rendererVersion: METER_RENDERER_VERSION,
          backendVersion: backendStatus.backendVersion,
          backendSource: backendStatus.backendSource,
          backendMismatch: backendStatus.backendVersionMismatch,
          strictStage: strict.stage,
          route: state.route || null,
          lastQuotaDurationMs: backendStatus.lastQuotaDurationMs
        }, null, 2);
        return copyTextToClipboardSafe?.(payload);
      }
    });
    activeDisposers.add(() => hostSettingsCtrl?.dispose?.());
    earlyDisposeHooks.push(() => hostSettingsCtrl?.dispose?.());
  }
  /* @INSERT_TREND_PULSE_MODULE */
  /**
   * 渲染 Token 构成环形图与缓存命中成本摘要。
   */
  function renderTokenBreakdownWidget(tl, activeCall) {
    const donutSvg = el('ctx-token-donut-svg');
    const listEl = el('ctx-token-breakdown-list');
    const stripEl = el('ctx-token-cache-cost-strip');
    if (!donutSvg || !listEl || !stripEl) return;

    const totals = tl?.sessionTokenTotals || null;
    const freshIn = activeCall ? Math.max(0, Number(activeCall.inputTokens || 0)) : Math.max(0, Number(totals?.freshInputTokens || totals?.inputTokens || 0));
    const cacheRead = activeCall ? Math.max(0, Number(activeCall.cacheReadTokens || 0)) : Math.max(0, Number(totals?.cacheReadTokens || 0));
    const output = activeCall ? Math.max(0, Number(activeCall.outputTokens || 0)) : Math.max(0, Number(totals?.outputTokens || 0));
    const thinking = activeCall ? Math.max(0, Number(activeCall.thinkingTokens || 0)) : Math.max(0, Number(totals?.thinkingTokens || 0));

    const parts = [
      { key: 'fresh', label: t('session.dual.cacheFresh'), color: '#10B981', val: freshIn },
      { key: 'cache', label: t('session.dual.cacheRead'), color: '#FB923C', val: cacheRead },
      { key: 'output', label: t('heat.output'), color: '#C084FC', val: output },
      ...(thinking > 0 ? [{ key: 'thinking', label: t('session.comp.cat.thinking'), color: '#8B5CF6', val: thinking }] : [])
    ];
    const sum = parts.reduce((acc, p) => acc + p.val, 0);

    const r = 30;
    const circ = 2 * Math.PI * r;
    const svgNodes = [];
    const track = createSvgEl('circle', {
      cx: '44', cy: '44', r: String(r), fill: 'none',
      stroke: 'rgba(148,163,184,0.20)', 'stroke-width': '10'
    });
    if (track) svgNodes.push(track);

    if (sum > 0) {
      let offset = 0;
      for (const p of parts) {
        if (p.val <= 0) continue;
        const ratio = p.val / sum;
        const len = ratio * circ;
        const arc = createSvgEl('circle', {
          cx: '44', cy: '44', r: String(r), fill: 'none',
          stroke: p.color, 'stroke-width': '10',
          'stroke-dasharray': `${len.toFixed(2)} ${circ.toFixed(2)}`,
          'stroke-dashoffset': (-offset).toFixed(2),
          transform: 'rotate(-90 44 44)'
        });
        if (arc) svgNodes.push(arc);
        offset += len;
      }
    }
    const cTxt = createSvgEl('text', {
      x: '44', y: '48', 'text-anchor': 'middle',
      fill: 'var(--ctx-ck-text, #ececef)', 'font-size': '11', 'font-weight': '700'
    });
    if (cTxt) {
      cTxt.textContent = sum > 0 ? short(sum) : '—';
      svgNodes.push(cTxt);
    }
    if (typeof donutSvg.replaceChildren === 'function') donutSvg.replaceChildren(...svgNodes);
    else {
      donutSvg.innerHTML = '';
      svgNodes.forEach(n => donutSvg.appendChild?.(n));
    }

    listEl.replaceChildren();
    const sortedParts = parts.slice().sort((a, b) => b.val - a.val);
    for (const p of sortedParts) {
      const pct = sum > 0 ? Math.round((p.val / sum) * 1000) / 10 : 0;
      const row = document.createElement('div');
      row.className = 'ctx-token-bk-row';
      const lbl = document.createElement('span');
      lbl.className = 'ctx-token-bk-lbl';
      const dot = document.createElement('i');
      dot.className = 'key-seg-swatch';
      dot.style.background = p.color;
      const txt = document.createElement('span');
      txt.textContent = p.label;
      lbl.appendChild(dot);
      lbl.appendChild(txt);
      const valEl = document.createElement('span');
      valEl.style.fontVariantNumeric = 'tabular-nums';
      valEl.textContent = `${short(p.val)} · ${pct}%`;
      row.appendChild(lbl);
      row.appendChild(valEl);
      listEl.appendChild(row);
    }

    stripEl.replaceChildren();
    const cacheHitPct = (freshIn + cacheRead) > 0 ? Math.round((cacheRead / (freshIn + cacheRead)) * 1000) / 10 : null;
    const costVal = tl?.sessionCostSummary?.totalCostUSD ?? activeCall?.costUSD ?? null;
    const stripParts = [];
    if (cacheHitPct != null) stripParts.push(`${t('session.ov.cacheHitLabel')} ${cacheHitPct}%`);
    if (costVal != null && Number.isFinite(Number(costVal)) && Number(costVal) > 0) {
      stripParts.push(`${t('session.ov.costLabel')} ${formatUsdMetricDisplay(Number(costVal), { detail: true })}`);
    }
    stripEl.textContent = stripParts.join(' · ') || '—';
  }
  /* @INSERT_CROSS_SESSION_INSIGHTS_MODULE */
  function updateRingAndBubble(d, session, pct, danger, stale, incomplete, dispArg, isCompactingNow) {
    const ringFill = el('ring-fill');
    const tipTitle = el('ctx-tip-title');
    const tipPct = el('ctx-tip-pct');
    const tipDetail = el('ctx-tip-detail');

    // 区分常态颜色与高占用告警状态
    let occupancy = 'normal';
    if (danger || (pct != null && pct >= 90)) {
      occupancy = 'danger';
    } else if ((pct != null && pct >= 75) || stale) {
      occupancy = 'warn';
    }
    host.setAttribute('data-occupancy', occupancy);

    // 1. 圆环进度与未知容量状态表达（未知容量绝不画成 0% 或 100%）
    if (ringFill) {
      if (d?.exceeded) {
        ringFill.setAttribute('data-ring-state', 'exceeded');
        ringFill.setAttribute('stroke-dasharray', `${RING_CIRCUMFERENCE.toFixed(2)} ${RING_CIRCUMFERENCE.toFixed(2)}`);
        ringFill.style.opacity = '1';
      } else if (pct != null) {
        ringFill.setAttribute('data-ring-state', 'determinate');
        if (pct <= 0) {
          ringFill.setAttribute('stroke-dasharray', `0 ${RING_CIRCUMFERENCE.toFixed(2)}`);
          ringFill.style.opacity = '0';
        } else {
          const arcLen = Math.max(1.8, (Math.min(100, pct) / 100) * RING_CIRCUMFERENCE);
          ringFill.setAttribute('stroke-dasharray', `${arcLen.toFixed(2)} ${RING_CIRCUMFERENCE.toFixed(2)}`);
          ringFill.style.opacity = '1';
        }
      } else {
        // 容量未知 / 仅估算 / 尚未就绪：使用均匀虚线环段表示非确定比例，不画成 0% 空环或 100% 满环
        ringFill.setAttribute('data-ring-state', d?.estimated ? 'estimated' : 'unknown');
        ringFill.setAttribute('stroke-dasharray', '3.2 4.97');
        ringFill.style.opacity = '0.55';
      }
    }

    // 同步悬浮圆球实时状态机与进度环
    if (typeof syncFloatingOrbState === 'function') syncFloatingOrbState();

    // 2. 悬停信息气泡三层文案（标题 — 使用比例 — 用量与容量）
    if (!tipTitle || !tipPct || !tipDetail) return;

    const disp = dispArg || resolveDisplayStatus(d, session);
    if (disp.isError || disp.kind === 'canceled') {
      tipTitle.textContent = disp.tipTitle;
      tipPct.textContent = disp.tipPct;
      tipDetail.textContent = disp.tipDetail;
    } else if (isCompactingNow) {
      tipTitle.textContent = t('tip.title.compacting');
      tipPct.textContent = t('tip.pct.compacting');
      if (d?.actual != null && d?.budget) {
        tipDetail.textContent = t('tip.detail.usedOfBudget', { used: fmtBubbleToken(d.actual), budget: fmtBubbleToken(d.budget), inc: '' });
      } else if (d?.compacted && d?.postCompactEstimate != null && d?.budget) {
        tipDetail.textContent = t('tip.detail.compacted', { used: fmtBubbleToken(d.postCompactEstimate), budget: fmtBubbleToken(d.budget) });
      } else {
        tipDetail.textContent = t('tip.detail.waitBg');
      }
    } else if (stale && d?.actual != null && d?.budget) {
      const usedRound = Math.min(100, Math.max(0, Math.round((d.actual / d.budget) * 100)));
      const remRound = Math.max(0, 100 - usedRound);
      tipTitle.textContent = t('tip.title.stale');
      tipPct.textContent = t('tip.pct.staleVal', { used: usedRound, rem: remRound });
      tipDetail.textContent = t('tip.detail.usedOfBudget', { used: fmtBubbleToken(d.actual), budget: fmtBubbleToken(d.budget), inc: '' });
    } else if (stale) {
      tipTitle.textContent = t('tip.title.stale');
      tipPct.textContent = t('tip.pct.staleUnknown');
      tipDetail.textContent = session?.total
        ? t('tip.detail.sessionEst', { low: fmtBubbleToken(session.total.low), high: fmtBubbleToken(session.total.high) })
        : t('tip.detail.waitBg');
    } else if (d?.compacted && d?.postCompactEstimate != null && d?.budget) {
      const rawPct = pct != null ? pct : (d.postCompactEstimate / d.budget) * 100;
      const usedRound = rawPct > 0 && rawPct < 1 ? 1 : Math.min(100, Math.max(0, Math.round(rawPct)));
      const remRound = Math.max(0, 100 - usedRound);
      tipTitle.textContent = t('tip.title.compacted');
      tipPct.textContent = t('tip.pct.compacted', { used: usedRound, rem: remRound });
      tipDetail.textContent = t('tip.detail.compacted', {
        used: fmtBubbleToken(d.postCompactEstimate),
        budget: fmtBubbleToken(d.budget)
      });
    } else if (d?.compacted && d?.postCompactEstimate != null && !d?.budget) {
      tipTitle.textContent = t('tip.title.compacted');
      tipPct.textContent = t('tip.pct.noBudget');
      tipDetail.textContent = t('tip.detail.compactedNoBudget', { used: fmtBubbleToken(d.postCompactEstimate) });
    } else if (d?.actual != null && d?.budget) {
      const rawPct = pct != null ? pct : (d.actual / d.budget) * 100;
      const usedRound = rawPct > 0 && rawPct < 1 ? 1 : Math.min(100, Math.max(0, Math.round(rawPct)));
      const remRound = Math.max(0, 100 - usedRound);
      if (rawPct >= 90) {
        tipTitle.textContent = t('tip.title.high90');
        tipPct.textContent = t('tip.pct.high90', { used: usedRound, rem: remRound });
      } else if (rawPct >= 75) {
        tipTitle.textContent = t('tip.title.high75');
        tipPct.textContent = t('tip.pct.high75', { used: usedRound, rem: remRound });
      } else {
        tipTitle.textContent = t('tip.title.normal');
        tipPct.textContent = t('tip.pct.normal', { used: usedRound, rem: remRound });
      }
      tipDetail.textContent = t('tip.detail.usedOfBudget', {
        used: fmtBubbleToken(d.actual),
        budget: fmtBubbleToken(d.budget),
        inc: incomplete ? t('tip.detail.incSuffix') : ''
      });
    } else if (d?.actual != null && !d?.budget) {
      tipTitle.textContent = t('tip.title.normal');
      tipPct.textContent = t('tip.pct.noBudget');
      tipDetail.textContent = t('tip.detail.usedNoBudget', { used: fmtBubbleToken(d.actual) });
    } else if (d?.estimated || d?.estimate != null) {
      tipTitle.textContent = t('tip.title.est');
      tipPct.textContent = t('tip.pct.estOnly');
      const budgetPart = d.budget ? t('tip.detail.estBudgetPart', { budget: fmtBubbleToken(d.budget) }) : t('tip.detail.estNoBudgetPart');
      tipDetail.textContent = t('tip.detail.estUsed', { used: fmtBubbleToken(d.estimate), budget: budgetPart });
    } else if (session?.total) {
      tipTitle.textContent = t('tip.title.est');
      tipPct.textContent = t('tip.pct.waitStats');
      tipDetail.textContent = t('tip.detail.sessionCum', { low: fmtBubbleToken(session.total.low), high: fmtBubbleToken(session.total.high) });
    } else {
      tipTitle.textContent = t('tip.title.normal');
      tipPct.textContent = t('tip.pct.notReady');
      tipDetail.textContent = t('tip.detail.readingSession');
    }

    if (state.tooltipOpen) positionContextTooltip();
  }

  function stopLiveWaitTickTimer() {
    if (state.liveWaitTickTimer) {
      clearInterval(state.liveWaitTickTimer);
      state.liveWaitTickTimer = null;
    }
  }

  function clearLivePendingRequestWait() {
    state.livePendingRequest = null;
    stopLiveWaitTickTimer();
    if (!state.disposed && typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
  }
  earlyDisposeHooks.push(clearLivePendingRequestWait);

  function resolveSpeedEvaluationInput() {
    if (state.speedOverrideForTest && typeof state.speedOverrideForTest === 'object') {
      return state.speedOverrideForTest;
    }
    const isRemoteSession = Boolean(
      state.scan?.session?.isRemote === true ||
      state.latest?.isRemote === true ||
      state.latest?.status === 'remote_unavailable' ||
      /remote|cloud/i.test(String(state.scan?.session?.locationKind || ''))
    );
    const hasLocalSpeedData = Boolean(
      state.latest?.speed?.ttft != null ||
      state.latest?.speed?.duration != null ||
      state.latest?.speed?.streamingTps != null ||
      state.latest?.speed?.tps != null ||
      (resolveLatestSessionCallRecord() && (
        resolveLatestSessionCallRecord().ttftSec != null ||
        resolveLatestSessionCallRecord().durationSec != null ||
        resolveLatestSessionCallRecord().outputTokens > 0
      ))
    );
    if (isRemoteSession && !hasLocalSpeedData) {
      if (state.livePendingRequest && state.route && state.livePendingRequest.cascadeId === state.route) {
        state.livePendingRequest = null;
        stopLiveWaitTickTimer();
      }
      return {
        phase: 'remote_unavailable',
        status: 'remote_unavailable',
        outcomeStatus: 'remote_unavailable',
        isRemote: true
      };
    }
    if (state.livePendingRequest && state.route && state.livePendingRequest.cascadeId === state.route) {
      if (state.livePendingRequest.stage === 'queued') {
        return {
          phase: 'queued',
          status: 'queued',
          outcomeStatus: 'queued',
          elapsedSec: null
        };
      }
      const refDisp = Number(state.livePendingRequest.dispatchedAtMs || state.livePendingRequest.startedAtMs || 0);
      const elapsedSec = refDisp > 0 ? Math.max(0, (Date.now() - refDisp) / 1000) : 0;
      return {
        phase: 'waiting',
        status: 'waiting',
        elapsedSec
      };
    }
    const d = state.latest;
    if (!d) return { phase: 'idle', status: 'idle' };
    const latestRec = resolveLatestSessionCallRecord();
    const sameActiveCall = latestRec && (!d.speed || !latestRec.outputTokens || Math.abs(Number(latestRec.outputTokens) - Number(d.speed?.outputTokens || 0)) <= 50 || latestRec.status === 'streaming');
    const trackedSamples = (latestRec && state.streamSampleTracker?.byCallId?.get?.(latestRec.callId)) || null;

    if (d.status === 'canceled' || d.errorClassification?.kind === 'canceled') {
      return {
        phase: 'canceled',
        status: 'canceled',
        outcomeStatus: 'canceled',
        ttftSec: d.speed?.ttft ?? null,
        totalDurationSec: d.speed?.duration ?? null,
        outputTokens: d.speed?.outputTokens ?? null,
        error: d.error || ''
      };
    }
    if (d.exceeded || d.network || d.error || ['failed', 'quota_exhausted', 'rate_limited', 'auth_error', 'service_unavailable'].includes(d.status)) {
      return {
        phase: 'failed',
        status: d.status || 'failed',
        outcomeStatus: d.status || 'failed',
        ttftSec: d.speed?.ttft ?? null,
        totalDurationSec: d.speed?.duration ?? null,
        outputTokens: d.speed?.outputTokens ?? null,
        error: d.error || ''
      };
    }
    if (latestRec && latestRec.status === 'streaming' && latestRec.outputTokens > 0) {
      return {
        phase: 'streaming',
        status: 'streaming',
        ttftSec: latestRec.ttftSec ?? d.speed?.ttft ?? null,
        streamingSec: latestRec.streamingSec ?? d.speed?.streamingSec ?? trackedSamples?.elapsedStreamSec ?? null,
        totalDurationSec: latestRec.durationSec ?? d.speed?.duration ?? null,
        streamSpeed: latestRec.streamingTps ?? d.speed?.streamingTps ?? null,
        overallTps: latestRec.tps ?? d.speed?.tps ?? null,
        outputTokens: latestRec.outputTokens ?? d.speed?.outputTokens ?? 0,
        totalInputTokens: latestRec.totalInputTokens ?? d.input ?? null,
        chunkCount: trackedSamples?.chunks ?? latestRec.chunkCount ?? null,
        chunkIntervalsMs: trackedSamples?.intervalsMs ?? latestRec.chunkIntervalsMs ?? null
      };
    }
    if (d.speed) {
      return {
        phase: 'final',
        status: 'final',
        ttftSec: d.speed.ttft ?? null,
        streamingSec: d.speed.streamingSec ?? null,
        totalDurationSec: d.speed.duration ?? null,
        streamSpeed: d.speed.streamingTps ?? d.speed.streamSpeed ?? null,
        overallTps: d.speed.tps ?? null,
        outputTokens: d.speed.outputTokens ?? null,
        totalInputTokens: d.speed.totalInputTokens ?? d.input ?? null,
        chunkCount: (sameActiveCall && trackedSamples?.chunks) || (sameActiveCall && latestRec?.chunkCount) || null,
        chunkIntervalsMs: (sameActiveCall && trackedSamples?.intervalsMs) || (sameActiveCall && latestRec?.chunkIntervalsMs) || null
      };
    }
    if (latestRec && (latestRec.ttftSec != null || latestRec.durationSec != null || latestRec.outputTokens > 0)) {
      return {
        phase: latestRec.status === 'streaming' ? 'streaming' : 'final',
        status: latestRec.status,
        ttftSec: latestRec.ttftSec ?? null,
        streamingSec: latestRec.streamingSec ?? null,
        totalDurationSec: latestRec.durationSec ?? null,
        streamSpeed: latestRec.streamingTps ?? null,
        overallTps: latestRec.tps ?? null,
        outputTokens: latestRec.outputTokens ?? null,
        totalInputTokens: latestRec.totalInputTokens ?? null,
        chunkCount: trackedSamples?.chunks ?? latestRec.chunkCount ?? null,
        chunkIntervalsMs: trackedSamples?.intervalsMs ?? latestRec.chunkIntervalsMs ?? null
      };
    }
    return { phase: 'idle', status: 'idle' };
  }

  function updateLiveSpeedTracker(routeId, row, summary, callInfo) {
    if (!routeId || !row || !summary?.speed) {
      state.liveSpeed = null;
      return { isActivelyStreaming: false };
    }
    const cm = row.chatModel || {};
    const sp = summary.speed;
    const callKey = callInfo?.callId || cm.usage?.responseId || String(row.stepIndices?.[0] ?? row.stepIndex ?? 'latest');
    const curOut = Number(sp.outputTokens || 0);
    const curStreamSec = sp.streamingSec != null ? Number(sp.streamingSec) : null;
    const explicitStreaming = Boolean(row.isStreaming === true || row.status === 'streaming');
    const explicitFinal = Boolean(row.status === 'final' || row.status === 'completed' || cm.finishReason || row.finishReason || row.done === true);

    const prev = state.liveSpeed && state.liveSpeed.routeId === routeId && state.liveSpeed.callKey === callKey
      ? state.liveSpeed
      : null;
    const dOut = prev ? (curOut - prev.prevOut) : 0;
    const dStream = (prev && curStreamSec != null && prev.prevStreamSec != null) ? (curStreamSec - prev.prevStreamSec) : 0;
    const isGrowing = dOut > 0 || dStream > 0;

    let emaTps = prev ? prev.emaTps : null;
    if (sp.phase === 'warming') {
      emaTps = null;
    } else if (!explicitFinal && isGrowing && dStream >= 0.25 && dOut >= 4) {
      const instTps = dOut / dStream;
      const anchor = sp.streamingTps || emaTps || instTps;
      const clamped = anchor > 0 ? Math.min(Math.max(instTps, anchor * 0.35), anchor * 2.5) : instTps;
      const base = emaTps ?? sp.streamingTps ?? clamped;
      emaTps = Number((base * 0.55 + clamped * 0.45).toFixed(1));
    } else if (explicitFinal || (!explicitStreaming && prev && !isGrowing)) {
      emaTps = null;
    }

    const isActivelyStreaming = Boolean(
      !explicitFinal && (explicitStreaming || sp.phase === 'warming' || isGrowing)
    );
    state.liveSpeed = {
      routeId,
      callKey,
      prevOut: curOut,
      prevStreamSec: curStreamSec,
      emaTps,
      isActivelyStreaming
    };
    return { isActivelyStreaming };
  }

  function applyElv91PillTone(badgeEl, evalRes) {
    if (!badgeEl || !evalRes?.badge) return;
    const sev = evalRes.badge.severity || 'neutral';
    const cls = (sev === 'good' || sev === 'fast' || sev === 'rapid' || sev === 'epic')
      ? 'pill-good'
      : (sev === 'warn' ? 'pill-warn' : ((sev === 'danger' || sev === 'critical') ? 'pill-danger' : 'pill-muted'));
    badgeEl.className = `key-pill ${cls}`;
    badgeEl.style.color = evalRes.badge.color || '';
    badgeEl.textContent = `${evalRes.badge.glyph ? evalRes.badge.glyph + ' ' : ''}${evalRes.badge.text}`;
  }

  function collectSessionCallsForSpeed() {
    const merged = new Map();
    const addList = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const c of arr) {
        if (!c || typeof c !== 'object') continue;
        const k = c.callId || `__anon_${merged.size}`;
        const prev = merged.get(k);
        merged.set(k, prev ? { ...prev, ...c } : c);
      }
    };
    addList(state.scan?.recentGeneratorCalls);
    if (state.scan?.latestCallRecord) addList([state.scan.latestCallRecord]);
    addList(state.sessionCalls);
    return Array.from(merged.values());
  }

  function getSessionAverageSpeed(evalRes = null) {
    if (typeof summarizeSessionSpeed !== 'function') return null;
    const isMock = Boolean(state.speedOverrideForTest && typeof state.speedOverrideForTest === 'object');
    const sp = state.latest?.speed || null;
    const fb = evalRes && (evalRes.streamSpeed != null || evalRes.overallTps != null)
      ? {
        streamSpeed: evalRes.streamSpeed,
        overallTps: evalRes.overallTps,
        outputTokens: evalRes.outputTokens,
        totalDurationSec: sp?.duration ?? null,
        streamingSec: sp?.streamingSec ?? null,
        isSampleSparse: Boolean(evalRes.isSampleSparse)
      }
      : sp;
    const calls = isMock ? [] : collectSessionCallsForSpeed();
    return summarizeSessionSpeed(calls, fb);
  }

  function updateSpeedBadgeHoverTitle(evalRes, avgSp) {
    const speedBadge = el('badge-speed');
    if (!speedBadge) return;
    const sp = state.latest?.speed || null;
    if (avgSp?.avgTps != null) {
      const latestStream = evalRes?.streamSpeed ?? sp?.streamingTps ?? null;
      const latestOverall = evalRes?.overallTps ?? sp?.tps ?? null;
      const latestPrimary = latestStream ?? latestOverall;
      const latestPart = latestPrimary != null
        ? t('badge.speedLatestPart', {
          tps: latestOverall ?? latestPrimary,
          streaming: latestStream ? t('badge.speedStreamingPart', { tps: latestStream }) : '',
          duration: sp?.duration || evalRes?.durationFormatted || '—',
          ttft: sp?.ttft || evalRes?.ttftFormatted || '—',
          streamSec: sp?.streamingSec || '—',
          output: fmt(evalRes?.outputTokens ?? sp?.outputTokens ?? 0)
        })
        : '';
      speedBadge.title = t('badge.speedTitleDetail', {
        avgTps: avgSp.avgTps,
        count: avgSp.count,
        totalOut: fmt(avgSp.totalOutputTokens),
        totalDur: avgSp.totalDurationSec ?? '—',
        latestPart
      });
    } else if (evalRes?.phase === 'waiting' || state.requestBusy) {
      speedBadge.title = t('badge.speedTitleWait');
    } else {
      speedBadge.title = t('badge.speedTitleIdle');
    }
  }

  function syncTimingDiagFoldUi() {
    const fold = el('ctx-timing-diag-fold');
    const btn = el('btn-ctx-timing-diag-toggle');
    const open = Boolean(state.timingDiagExpanded);
    state.speedBreakdownOpen = open;
    if (fold) fold.hidden = !open;
    if (btn) {
      btn.setAttribute?.('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? t('session.timing.diagToggleClose') : t('session.timing.diagToggleOpen');
    }
  }

  function renderSpeedExperienceInPlace(evalRes) {
    if (!evalRes) return;
    syncTimingDiagFoldUi();
    const activeColor = evalRes.badge?.color || '';
    const avgSp = getSessionAverageSpeed(evalRes);

    const bSpeed = el('badge-speed');
    const speedAmount = el('speed-amount');
    const waitSvgWrap = el('badge-speed-wait-svg');
    const overflowSpeedVal = el('overflow-speed-val');
    const topBolt = el('badge-speed-icon');
    const cardBolt = el('speed-summary-bolt');
    if (topBolt) topBolt.style.color = activeColor;
    if (cardBolt) cardBolt.style.color = activeColor;
    if (topBolt && evalRes.badge?.glyph) topBolt.textContent = evalRes.badge.glyph;
    if (cardBolt && evalRes.badge?.glyph) cardBolt.textContent = evalRes.badge.glyph;

    const isCompact = state.layoutMode === 'compact';
    const shortSampleText = t('session.speed.shortSampleBadge');
    if (evalRes.phase === 'queued') {
      bSpeed?.setAttribute?.('data-speed-phase', 'queued');
      if (waitSvgWrap) waitSvgWrap.hidden = true;
      if (speedAmount) speedAmount.textContent = isCompact ? '…' : t('composer.runtime.reason.queued');
      if (overflowSpeedVal) overflowSpeedVal.textContent = t('composer.runtime.reason.queued');
      if (bSpeed) {
        bSpeed.title = evalRes.comment;
        bSpeed.setAttribute?.('aria-label', evalRes.comment);
      }
    } else if (evalRes.phase === 'waiting') {
      // ELV-93: 等待态顶栏纯 SVG 沙漏动效，去除每秒文字变化导致的横向抖动
      bSpeed?.setAttribute?.('data-speed-phase', 'waiting');
      if (waitSvgWrap) waitSvgWrap.hidden = false;
      if (speedAmount) speedAmount.textContent = '';
      if (overflowSpeedVal) overflowSpeedVal.textContent = `${evalRes.elapsedFormatted || '0s'}`;
      if (bSpeed) {
        const waitTip = t('badge.speedWaitTitle', { elapsed: evalRes.elapsedFormatted || '0s' });
        bSpeed.title = waitTip;
        bSpeed.setAttribute?.('aria-label', waitTip);
      }
    } else if (evalRes.phase === 'remote_unavailable') {
      bSpeed?.setAttribute?.('data-speed-phase', 'remote_unavailable');
      if (waitSvgWrap) waitSvgWrap.hidden = true;
      if (speedAmount) speedAmount.textContent = isCompact ? '—' : '— tok/s';
      if (overflowSpeedVal) overflowSpeedVal.textContent = '— tok/s';
      if (bSpeed) {
        bSpeed.title = evalRes.comment;
        bSpeed.setAttribute?.('aria-label', evalRes.comment);
      }
    } else {
      bSpeed?.removeAttribute?.('data-speed-phase');
      if (waitSvgWrap) waitSvgWrap.hidden = true;
      bSpeed?.setAttribute?.('aria-label', t('badge.speed.aria'));
      if (speedAmount) {
        if (evalRes.isSampleSparse) {
          speedAmount.textContent = shortSampleText;
          if (overflowSpeedVal) overflowSpeedVal.textContent = shortSampleText;
        } else if (avgSp?.avgTps != null) {
          speedAmount.textContent = isCompact ? `${avgSp.avgTps}` : `${avgSp.avgTps} tok/s`;
          if (overflowSpeedVal) overflowSpeedVal.textContent = `${avgSp.avgTps} tok/s`;
        } else if (evalRes.streamSpeed != null) {
          speedAmount.textContent = isCompact ? `${evalRes.streamSpeed}` : `${evalRes.streamSpeed} tok/s`;
          if (overflowSpeedVal) overflowSpeedVal.textContent = `${evalRes.streamSpeed} tok/s`;
        } else if (evalRes.overallTps != null) {
          speedAmount.textContent = isCompact ? `${evalRes.overallTps}` : `${evalRes.overallTps} tok/s`;
          if (overflowSpeedVal) overflowSpeedVal.textContent = `${evalRes.overallTps} tok/s`;
        } else {
          speedAmount.textContent = isCompact ? '--' : '-- tok/s';
          if (overflowSpeedVal) overflowSpeedVal.textContent = '-- tok/s';
        }
      }
      updateSpeedBadgeHoverTitle(evalRes, avgSp);
    }

    const spBadge = el('speed-badge');
    const spAvgVal = el('speed-avg-val');
    const spVal = el('speed-val');
    const spDur = el('speed-duration');
    const spTtft = el('speed-ttft');
    const spTokens = el('speed-tokens');
    const spSub = el('speed-sub-label');
    const spTakeaway = el('speed-takeaway');
    const spBreakdownDet = el('speed-breakdown-details');
    const spBreakdownGrid = el('speed-breakdown-grid');

    const spMockTag = el('speed-mock-tag');
    if (spMockTag) {
      spMockTag.hidden = !(state.speedOverrideForTest && typeof state.speedOverrideForTest === 'object');
      if (!spMockTag.hidden) spMockTag.textContent = t('session.speed.mockTag');
    }
    if (spBadge) applyElv91PillTone(spBadge, evalRes);
    if (spAvgVal) {
      if (avgSp?.avgTps != null) {
        spAvgVal.textContent = `${avgSp.avgTps} tok/s`;
        const overallPart = (avgSp.avgOverallTps != null && Math.abs(avgSp.avgOverallTps - avgSp.avgTps) >= 0.5)
          ? t('session.speed.avgOverallPart', { overallTps: avgSp.avgOverallTps })
          : '';
        spAvgVal.title = t('session.speed.avgTip', {
          avgTps: avgSp.avgTps,
          overallPart,
          count: avgSp.count,
          totalTok: fmt(avgSp.totalOutputTokens),
          totalDur: avgSp.totalDurationSec ?? '—'
        });
      } else {
        spAvgVal.textContent = '—';
        spAvgVal.title = '';
      }
    }
    if (spVal) {
      if (evalRes.phase === 'queued') {
        spVal.textContent = evalRes.shortTitle || t('composer.runtime.reason.queued');
      } else if (evalRes.phase === 'waiting') {
        spVal.textContent = '等待首字';
      } else if (evalRes.phase === 'remote_unavailable') {
        spVal.textContent = evalRes.shortTitle || '—';
      } else if (evalRes.isSampleSparse) {
        spVal.textContent = shortSampleText;
      } else if (evalRes.streamSpeed != null) {
        spVal.textContent = `${evalRes.streamSpeed} tok/s`;
      } else if (evalRes.overallTps != null) {
        spVal.textContent = `${evalRes.overallTps} tok/s`;
      } else {
        spVal.textContent = '—';
      }
    }
    if (spDur) spDur.textContent = evalRes.durationFormatted || '—';
    if (spTtft) spTtft.textContent = evalRes.ttftFormatted || '—';
    if (spTokens) spTokens.textContent = evalRes.outputTokens != null ? `${fmt(evalRes.outputTokens)} tok` : '—';

    if (spSub) {
      if (evalRes.subLabel && evalRes.phase !== 'idle') {
        spSub.hidden = false;
        spSub.textContent = evalRes.subLabel;
      } else {
        spSub.hidden = true;
        spSub.textContent = '';
      }
    }
    if (spTakeaway) {
      const avgNote = (evalRes.phase === 'final' && evalRes.overallTps != null && (evalRes.isSampleSparse || (evalRes.streamSpeed != null && Math.abs(evalRes.overallTps - evalRes.streamSpeed) >= 5)))
        ? `（整体均速 ${evalRes.overallTps} tok/s）`
        : '';
      const sessionAvgNote = avgSp?.avgTps != null
        ? t('speed.takeaway.avgInline', { avgTps: avgSp.avgTps, count: avgSp.count })
        : '';
      spTakeaway.textContent = `${evalRes.comment || ''}${avgNote}${sessionAvgNote}`;
    }

    const canShowBreakdown = evalRes.phase === 'final' || evalRes.phase === 'streaming';
    const breakdownVisible = Boolean(canShowBreakdown && (state.timingDiagExpanded || state.speedBreakdownOpen));
    if (spBreakdownDet) {
      spBreakdownDet.style.display = breakdownVisible ? 'block' : 'none';
    }
    if (spBreakdownGrid && breakdownVisible) {
      spBreakdownGrid.replaceChildren();
      const unk = t('session.latestCall.unknownVal');
      const eText = evalRes.efficiency?.available
        ? `${evalRes.efficiency.score} 分 · ${evalRes.efficiency.tier?.title || evalRes.efficiency.grade}`
        : (evalRes.efficiency?.skippedReason === 'insufficient_sample' ? t('session.speed.scoreSkippedSparse') : t('session.speed.scoreSkippedMissing'));
      const stabText = evalRes.stability?.isStable
        ? t('session.speed.stabilityOk', { n: evalRes.stability.chunks, cv: evalRes.stability.intervalCv })
        : (evalRes.stability?.reason === 'high_variance'
          ? t('session.speed.stabilityHighVar', { n: evalRes.stability.chunks, cv: evalRes.stability.intervalCv })
          : t('session.speed.stabilityUnverified'));
      const fmtTierComment = (tier, elapsed) => (tier && tier.comment) ? String(tier.comment).replace('{elapsed}', elapsed || '—') : '';
      const streamCellVal = evalRes.isSampleSparse
        ? `${shortSampleText}${evalRes.shortWindowEstimateSpeed != null ? ` (${evalRes.shortWindowEstimateSpeed} tok/s)` : ''}`
        : (evalRes.speedTier ? `${evalRes.streamSpeed} tok/s · ${evalRes.speedTier.title}` : unk);
      const cells = [
        {
          k: t('session.speed.breakdown.eScore'),
          v: eText,
          color: evalRes.efficiency?.tier?.color || null,
          note: evalRes.efficiency?.tier?.comment || ''
        },
        {
          k: t('session.speed.breakdown.ttft'),
          v: evalRes.ttftTier ? `${evalRes.ttftFormatted} · ${evalRes.ttftTier.title}${evalRes.ttftRatioPct != null ? ` (${evalRes.ttftRatioPct}%)` : ''}` : unk,
          color: evalRes.ttftTier?.color || null,
          note: fmtTierComment(evalRes.ttftTier, evalRes.ttftFormatted)
        },
        {
          k: t('session.speed.breakdown.stream'),
          v: streamCellVal,
          color: evalRes.isSampleSparse ? null : (evalRes.speedTier?.color || null),
          note: evalRes.isSampleSparse ? t('session.speed.shortWindowNote') : (evalRes.speedTier?.comment || '')
        },
        {
          k: t('session.speed.breakdown.duration'),
          v: evalRes.durationTier ? `${evalRes.durationFormatted} · ${evalRes.durationTier.title}` : unk,
          color: evalRes.durationTier?.color || null,
          note: evalRes.durationTier?.comment || ''
        },
        { k: t('session.speed.breakdown.overall'), v: evalRes.overallTps != null ? `${evalRes.overallTps} tok/s` : unk, color: null, note: '' },
        {
          k: t('session.speed.breakdown.sessionAvg'),
          v: avgSp?.avgTps != null ? `${avgSp.avgTps} tok/s` : unk,
          color: null,
          note: avgSp?.avgTps != null
            ? `共 ${avgSp.count} 轮 · 累计 ${fmt(avgSp.totalOutputTokens)} tok / ${avgSp.totalDurationSec ?? '—'}s`
            : ''
        },
        { k: t('session.speed.breakdown.stability'), v: stabText, color: evalRes.stability?.isStable ? '#10B981' : null, note: '' }
      ];
      if (evalRes.isSampleSparse && evalRes.shortWindowEstimateSpeed != null) {
        cells.splice(3, 0, {
          k: t('session.speed.shortWindowEst'),
          v: `${evalRes.shortWindowEstimateSpeed} tok/s`,
          color: null,
          note: t('session.speed.shortWindowNote')
        });
      }
      if (evalRes.efficiency?.basis) {
        const b = evalRes.efficiency.basis;
        cells.push({
          k: t('session.speed.breakdown.basis'),
          v: `N=${b.N_work} · γ=${b.gamma} · w=[${b.w1}/${b.w2}/${b.w3}]`,
          color: null,
          note: ''
        });
      }
      for (const item of cells) {
        const cell = document.createElement('div');
        cell.className = 'call-detail-cell';
        const kEl = document.createElement('span');
        kEl.className = 'call-detail-k';
        kEl.textContent = item.k;
        const vEl = document.createElement('span');
        vEl.className = 'call-detail-v';
        if (item.color) {
          const dot = document.createElement('span');
          dot.className = 'tier-color-swatch';
          dot.style.backgroundColor = item.color;
          dot.setAttribute('aria-hidden', 'true');
          vEl.appendChild(dot);
          const txtEl = document.createElement('span');
          txtEl.textContent = item.v;
          vEl.appendChild(txtEl);
        } else {
          vEl.textContent = item.v;
        }
        cell.appendChild(kEl);
        cell.appendChild(vEl);
        if (item.note) {
          const noteEl = document.createElement('span');
          noteEl.className = 'call-detail-note';
          noteEl.textContent = item.note;
          cell.appendChild(noteEl);
        }
        spBreakdownGrid.appendChild(cell);
      }
    }
    state.lastSpeedEval = evalRes;
    if (typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
  }

  function isPriorTurnActivelyGenerating(cascadeId) {
    const cid = cascadeId || state.route;
    if (!cid) return false;
    const latestRec = typeof resolveLatestSessionCallRecord === 'function' ? resolveLatestSessionCallRecord() : null;
    if (latestRec && latestRec.status === 'streaming') return true;
    if (state.turnState?.streaming && !state.livePendingRequest) return true;
    if (state.livePendingRequest && state.livePendingRequest.cascadeId === cid && state.livePendingRequest.stage === 'dispatched') {
      return true;
    }
    try {
      const stopBtn = typeof document !== 'undefined' && document.querySelector?.('.surface-composer button[data-testid="stop-button"], .surface-composer button[aria-label^="Stop"], .surface-composer button[aria-label^="停止"]');
      if (stopBtn) return true;
    } catch { }
    return false;
  }

  function startPendingWaitTickTimer() {
    const updateWaitOnly = () => {
      if (state.disposed || !state.livePendingRequest || state.livePendingRequest.cascadeId !== state.route) {
        stopLiveWaitTickTimer();
        return;
      }
      if (typeof evaluateGenerationExperience === 'function') {
        renderSpeedExperienceInPlace(evaluateGenerationExperience(resolveSpeedEvaluationInput(), currentPanelLanguage));
      }
    };
    updateWaitOnly();
    stopLiveWaitTickTimer();
    state.liveWaitTickTimer = setInterval(updateWaitOnly, 1000);
  }

  function startLivePendingRequestWait(cascadeId, options = {}) {
    const cid = cascadeId || state.route;
    if (!cid) return null;
    const latestRec = resolveLatestSessionCallRecord();
    const now = Number(options.nowMs) || Date.now();
    const shouldQueue = options.queued !== undefined
      ? Boolean(options.queued)
      : isPriorTurnActivelyGenerating(cid);

    if (shouldQueue) {
      state.livePendingRequest = {
        cascadeId: cid,
        stage: 'queued',
        queuedAtMs: now,
        dispatchedAtMs: null,
        startedAtMs: null,
        firstTokenAtMs: null,
        queuedFromComposerDom: Boolean(options.fromDom),
        baselineCallId: latestRec?.callId || null,
        baselineCount: state.count || 0
      };
    } else {
      state.livePendingRequest = {
        cascadeId: cid,
        stage: 'dispatched',
        queuedAtMs: null,
        dispatchedAtMs: now,
        startedAtMs: now,
        firstTokenAtMs: null,
        queuedFromComposerDom: false,
        baselineCallId: latestRec?.callId || null,
        baselineCount: state.count || 0
      };
    }
    startPendingWaitTickTimer();
    if (!state.disposed && typeof syncComposerStatusBar === 'function') syncComposerStatusBar();
    if (!state.disposed && typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
    return state.livePendingRequest;
  }

  function promoteQueuedPendingRequestToDispatched(cascadeId, nowMs = Date.now()) {
    const req = state.livePendingRequest;
    const cid = cascadeId || state.route;
    if (!req || !cid || req.cascadeId !== cid || req.stage !== 'queued') return false;
    const latestRec = resolveLatestSessionCallRecord();
    const ts = Number(nowMs) || Date.now();
    req.stage = 'dispatched';
    req.dispatchedAtMs = ts;
    req.startedAtMs = ts;
    req.baselineCallId = latestRec?.callId || req.baselineCallId || null;
    req.baselineCount = state.count || req.baselineCount || 0;
    startPendingWaitTickTimer();
    if (!state.disposed && typeof syncComposerStatusBar === 'function') syncComposerStatusBar();
    if (!state.disposed && typeof syncFloatingOrbState === 'function') syncFloatingOrbState();
    return true;
  }

  function cancelOrEditQueuedPendingRequest(reason = 'canceled') {
    const req = state.livePendingRequest;
    if (!req) return false;
    if (req.stage === 'queued' || /cancel|abort|edit|rpc_cancel/i.test(String(reason))) {
      clearLivePendingRequestWait();
      if (!state.disposed && typeof evaluateGenerationExperience === 'function') {
        renderSpeedExperienceInPlace(evaluateGenerationExperience(resolveSpeedEvaluationInput(), currentPanelLanguage));
      }
      if (!state.disposed && typeof syncComposerStatusBar === 'function') syncComposerStatusBar();
      if (!state.disposed && typeof syncRequestsLiveViewIfVisible === 'function') syncRequestsLiveViewIfVisible();
      return true;
    }
    return false;
  }

  // 监听宿主输入框排队提交、撤回/取消与重编辑，避免排队或中断误产生假首字计时
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onComposerQueueKeydown = (e) => {
      if (state.disposed || !state.route) return;
      if (e.key === 'Escape' && state.livePendingRequest?.stage === 'queued') {
        if (e.target?.closest?.('.surface-composer')) {
          cancelOrEditQueuedPendingRequest('escape_edit');
        }
        return;
      }
      if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      const composer = e.target?.closest?.('.surface-composer');
      if (!composer || composer.closest?.('#ag-context-meter')) return;
      if (isPriorTurnActivelyGenerating(state.route) && e.target?.textContent?.trim() && !/^\/compact(?:\s|$)/i.test(e.target.textContent.trim())) {
        startLivePendingRequestWait(state.route, { queued: true, fromDom: true });
      }
    };
    const onComposerQueueClick = (e) => {
      if (state.disposed || !state.route) return;
      const btn = e.target?.closest?.('button');
      if (!btn || btn.closest?.('#ag-context-meter')) return;
      const testId = String(btn.getAttribute?.('data-testid') || '');
      const aria = String(btn.getAttribute?.('aria-label') || '');
      const txt = String(btn.textContent || '').trim();
      const composer = btn.closest?.('.surface-composer');
      if (composer && testId === 'send-button' && isPriorTurnActivelyGenerating(state.route)) {
        startLivePendingRequestWait(state.route, { queued: true, fromDom: true });
        return;
      }
      if (state.livePendingRequest?.stage === 'queued') {
        const metaStr = `${testId} ${aria} ${txt}`;
        if (/(?:stop|cancel|abort|remove|delete|edit|withdraw|停止|取消|删除|移除|编辑|撤回)/i.test(metaStr)) {
          cancelOrEditQueuedPendingRequest('dom_cancel_or_edit');
        }
      }
    };
    const onComposerQueueInput = (e) => {
      if (state.disposed || state.livePendingRequest?.stage !== 'queued' || !state.livePendingRequest.queuedFromComposerDom) return;
      const composer = e.target?.closest?.('.surface-composer');
      if (composer && !composer.closest?.('#ag-context-meter')) {
        cancelOrEditQueuedPendingRequest('dom_edit');
      }
    };
    document.addEventListener('keydown', onComposerQueueKeydown, true);
    document.addEventListener('click', onComposerQueueClick, true);
    document.addEventListener('input', onComposerQueueInput, true);
    earlyDisposeHooks.push(() => {
      try {
        document.removeEventListener('keydown', onComposerQueueKeydown, true);
        document.removeEventListener('click', onComposerQueueClick, true);
        document.removeEventListener('input', onComposerQueueInput, true);
      } catch { }
    });
  }

  function syncSpeedBadgeText() {
    if (typeof evaluateGenerationExperience === 'function') {
      const evalRes = evaluateGenerationExperience(resolveSpeedEvaluationInput(), currentPanelLanguage);
      renderSpeedExperienceInPlace(evalRes);
      return;
    }
    const sp = state.latest?.speed;
    const speedAmount = el('speed-amount');
    const overflowSpeedVal = el('overflow-speed-val');
    if (!speedAmount) return;
    const isCompact = state.layoutMode === 'compact';
    if (sp?.tps != null) {
      speedAmount.textContent = isCompact ? `${sp.tps}` : `${sp.tps} tok/s`;
      if (overflowSpeedVal) overflowSpeedVal.textContent = `${sp.tps} tok/s`;
    } else if (state.requestBusy) {
      const calcText = t('badge.speedCalc');
      speedAmount.textContent = isCompact ? '…' : calcText;
      if (overflowSpeedVal) overflowSpeedVal.textContent = calcText;
    } else {
      speedAmount.textContent = isCompact ? '--' : '-- tok/s';
      if (overflowSpeedVal) overflowSpeedVal.textContent = '-- tok/s';
    }
  }

  let lastCallCardLang = '';
  let timelineFetchController = null;
  let timelineFetchSeq = 0;

  function prefersReducedMotionNow() {
    try {
      return Boolean(typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function formatCallTimeStr(call) {
    if (!call) return '—';
    const rawTs = call.timestamp || (call.created_at ? Date.parse(call.created_at) : NaN);
    if (!Number.isFinite(rawTs) || rawTs <= 0) return t('session.latestCall.unknownVal');
    try {
      return new Date(rawTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    } catch {
      return new Date(rawTs).toLocaleTimeString();
    }
  }

  function formatCallModelTitle(call) {
    if (!call) return t('session.timeline.unknownModel');
    if (call.isModelUnknown) {
      if (call.rawPlaceholderId || (call.isPlaceholderOnly && (call.modelExactId || call.model))) {
        const rawId = call.rawPlaceholderId || call.modelExactId || call.model || '';
        return rawId ? t('session.latestCall.unknownMappedModel', { id: rawId }) : t('session.timeline.unknownModel');
      }
      return call.attributedModelLabel || t('session.timeline.unknownModel');
    }
    if (call.isPlaceholderOnly && !call.isRoutedModelVerified && !call.attributedModelLabel) {
      const rawId = call.rawPlaceholderId || call.modelExactId || call.model || '';
      return rawId ? t('session.latestCall.unknownMappedModel', { id: rawId }) : t('session.timeline.unknownModel');
    }
    const rawLbl = call.attributedModelLabel || call.modelLabel || (call.model && !/^model_/i.test(String(call.model)) ? String(call.model) : '');
    if (rawLbl) {
      if (typeof splitModelDisplayAndEffort === 'function') {
        const split = splitModelDisplayAndEffort(rawLbl, call.effort);
        if (split.baseLabel) return split.baseLabel;
      }
      return rawLbl;
    }
    if (call.stableModelId && !/^model_placeholder_/i.test(String(call.stableModelId))) return String(call.stableModelId);
    if (call.modelExactId && !/^model_placeholder_/i.test(String(call.modelExactId))) return String(call.modelExactId);
    if (call.model && !/^model_placeholder_/i.test(String(call.model))) return String(call.model);
    if (call.rawPlaceholderId || call.modelExactId || call.model) {
      return t('session.latestCall.unknownMappedModel', { id: call.rawPlaceholderId || call.modelExactId || call.model });
    }
    return t('session.timeline.unknownModel');
  }

  function buildCallDisplaySignature(call) {
    if (!call) return '';
    return [
      call.callId || '',
      call.outcomeStatus || call.status || '',
      call.inputTokens ?? '',
      call.cacheReadTokens ?? '',
      call.outputTokens ?? '',
      call.totalTokens ?? '',
      call.modelExactId || call.model || '',
      call.modelLabel || '',
      call.effort || '',
      call.durationSec ?? '',
      call.ttftSec ?? '',
      call.error || '',
      call.agentRole || ''
    ].join('|');
  }

  function resolveLatestSessionCallRecord() {
    if (!state.route) return null;
    const rawPool = [];
    if (Array.isArray(state.sessionCalls)) {
      for (const c of state.sessionCalls) {
        if (c) rawPool.push(c);
      }
    }
    if (Array.isArray(state.scan?.recentGeneratorCalls)) {
      for (const c of state.scan.recentGeneratorCalls) {
        if (c) rawPool.push(c);
      }
    }
    if (state.scan?.latestCallRecord) {
      rawPool.push(state.scan.latestCallRecord);
    }
    if (!rawPool.length) return null;

    const mergedById = new Map();
    const configs = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
    for (const raw of rawPool) {
      const norm = typeof normalizeSessionCallRecord === 'function'
        ? normalizeSessionCallRecord(raw, { cascadeId: state.route, cascadeModelConfigs: configs })
        : raw;
      if (!norm || !norm.callId) continue;
      const prev = mergedById.get(norm.callId);
      if (!prev) {
        mergedById.set(norm.callId, norm);
        continue;
      }
      // 同一 callId 从不同源补齐耗时、精确模型或状态，不产生第二条
      mergedById.set(norm.callId, {
        ...prev,
        ...norm,
        modelExactId: norm.modelExactId || prev.modelExactId || null,
        modelLabel: norm.modelLabel || prev.modelLabel || null,
        effort: norm.effort || prev.effort || null,
        ttftSec: norm.ttftSec ?? prev.ttftSec ?? null,
        durationSec: norm.durationSec ?? prev.durationSec ?? null,
        tps: norm.tps ?? prev.tps ?? null,
        streamingTps: norm.streamingTps ?? prev.streamingTps ?? null,
        error: norm.error || prev.error || null,
        errorClassification: norm.errorClassification || prev.errorClassification || null,
        hasInputCacheFields: Boolean(norm.hasInputCacheFields || prev.hasInputCacheFields),
        inputTokens: norm.hasInputCacheFields ? norm.inputTokens : (prev.hasInputCacheFields ? prev.inputTokens : norm.inputTokens),
        cacheReadTokens: norm.hasInputCacheFields ? norm.cacheReadTokens : (prev.hasInputCacheFields ? prev.cacheReadTokens : norm.cacheReadTokens),
        totalInputTokens: norm.hasInputCacheFields ? norm.totalInputTokens : (prev.hasInputCacheFields ? prev.totalInputTokens : norm.totalInputTokens),
        outputTokens: Math.max(Number(norm.outputTokens) || 0, Number(prev.outputTokens) || 0) || norm.outputTokens,
        totalTokens: Math.max(Number(norm.totalTokens) || 0, Number(prev.totalTokens) || 0) || norm.totalTokens,
        timestamp: norm.timestamp || prev.timestamp || null,
        created_at: norm.created_at || prev.created_at || null,
        stepIndex: norm.stepIndex ?? prev.stepIndex ?? null
      });
    }

    const candidates = Array.from(mergedById.values());
    if (!candidates.length) return null;
    candidates.sort((a, b) => {
      const ta = Number(a.timestamp) || 0;
      const tb = Number(b.timestamp) || 0;
      if (ta !== tb) return ta - tb;
      const sa = a.stepIndex != null ? Number(a.stepIndex) : -1;
      const sb = b.stepIndex != null ? Number(b.stepIndex) : -1;
      if (sa !== sb) return sa - sb;
      if (a.status === 'streaming' && b.status !== 'streaming') return 1;
      if (b.status === 'streaming' && a.status !== 'streaming') return -1;
      return 0;
    });
    return candidates[candidates.length - 1];
  }

  function isElementActivelyInspected() {
    try {
      const det = el('latest-call-details');
      const tl = el('session-timeline-drawer');
      if (det && state.latestCallDetailOpen && typeof det.matches === 'function' && det.matches(':hover')) return true;
      if (tl && state.historyDrawerOpen && typeof tl.matches === 'function' && tl.matches(':hover')) return true;
      const activeEl = shadow?.activeElement || document?.activeElement;
      if (activeEl && ((det && det.contains?.(activeEl)) || (tl && tl.contains?.(activeEl)))) return true;
      const sel = shadow?.getSelection?.() || window?.getSelection?.();
      if (sel && String(sel.toString() || '').trim().length > 0 && sel.anchorNode) {
        const card = el('latest-call-card');
        if (card && card.contains?.(sel.anchorNode)) return true;
      }
    } catch { }
    return false;
  }

  function isCallCardReadingProtected(incomingCall) {
    if (!state.displayedCallRecord || !incomingCall) return false;
    if (state.pinnedCallRecord) return true;
    const differentCall = incomingCall.callId !== state.displayedCallRecord.callId;
    if (!differentCall) return false;
    if (state.latestCallDetailOpen && state.displayedCallRecord.status !== 'streaming') return true;
    if (isElementActivelyInspected()) return true;
    return false;
  }

  function resolveCallStatusDisplay(call) {
    const out = call?.outcomeStatus || call?.status || 'unknown';
    if (out === 'streaming') return { text: t('session.latestCall.statusStreaming'), cls: 'key-pill pill-warn' };
    if (out === 'canceled') return { text: t('session.latestCall.statusCanceled'), cls: 'key-pill pill-muted' };
    if (out === 'success' || out === 'final') return { text: t('session.latestCall.statusSuccess'), cls: 'key-pill pill-good' };
    if (out === 'quota_exhausted' || out === 'context_overflow' || out === 'exceeded' || out === 'network' || out === 'network_error' || out === 'rate_limit' || out === 'failed' || call?.error) {
      return { text: t('session.latestCall.statusFailed'), cls: 'key-pill pill-danger' };
    }
    return { text: t('session.latestCall.statusUnknown'), cls: 'key-pill pill-muted' };
  }

  function formatCallCachePctText(call) {
    if (!call) return t('session.latestCall.unknownVal');
    if (call.cacheStatus === 'missing' || !call.hasInputCacheFields) return t('session.latestCall.unknownVal');
    if (call.cacheStatus === 'zero_input') return t('session.latestCall.naVal');
    if (call.cacheReadPct !== null && call.cacheReadPct !== undefined) return `${call.cacheReadPct}%`;
    return t('session.latestCall.unknownVal');
  }

  function applyLatestCallRecordToDom(call, { playAnim = false } = {}) {
    const card = el('latest-call-card');
    if (!card) return;
    const statusPill = el('latest-call-status-pill');
    const agentPill = el('latest-call-agent-pill');
    const timeEl = el('latest-call-time');
    const modelEl = el('latest-call-model');
    const effortEl = el('latest-call-effort');
    const tokInline = el('latest-call-tokens-inline');
    const cacheInline = el('latest-call-cache-inline');
    const durInline = el('latest-call-duration-inline');
    const detailGrid = el('latest-call-detail-grid');
    const errorBox = el('latest-call-error-box');
    const bodyEl = el('latest-call-body');

    const st = resolveCallStatusDisplay(call);
    if (statusPill) {
      statusPill.textContent = st.text;
      statusPill.className = st.cls;
    }

    if (agentPill) {
      if (call.agentRole === 'subagent') {
        agentPill.hidden = false;
        agentPill.className = 'call-agent-badge is-subagent';
        agentPill.textContent = call.subagentType ? `${t('session.latestCall.agentSub')} · ${call.subagentType}` : t('session.latestCall.agentSub');
      } else if (call.attributionConfidence === 'unidentified') {
        agentPill.hidden = false;
        agentPill.className = 'call-agent-badge is-unknown';
        agentPill.textContent = t('session.latestCall.agentUnknown');
      } else {
        agentPill.hidden = false;
        agentPill.className = 'call-agent-badge';
        agentPill.textContent = t('session.latestCall.agentMain');
      }
    }

    if (timeEl) timeEl.textContent = formatCallTimeStr(call);
    const modelTitle = formatCallModelTitle(call);
    if (modelEl) {
      modelEl.textContent = modelTitle;
      modelEl.title = call.modelExactId ? `${modelTitle} (${call.modelExactId})` : modelTitle;
    }
    if (effortEl) {
      if (call.effort) {
        effortEl.hidden = false;
        effortEl.textContent = call.effort;
      } else {
        effortEl.hidden = true;
        effortEl.textContent = '';
      }
    }

    const unk = t('session.latestCall.unknownVal');
    const scoreInline = el('latest-call-score-inline');
    const callEval = (typeof evaluateGenerationExperience === 'function')
      ? evaluateGenerationExperience({
        phase: call.status === 'streaming' ? 'streaming' : (call.outcomeStatus === 'canceled' ? 'canceled' : (call.error ? 'failed' : 'final')),
        outcomeStatus: call.outcomeStatus,
        ttftSec: call.ttftSec,
        streamingSec: call.streamingSec,
        totalDurationSec: call.durationSec,
        streamSpeed: call.streamingTps ?? call.streamSpeed,
        overallTps: call.tps,
        outputTokens: call.outputTokens,
        totalInputTokens: call.totalInputTokens,
        chunkCount: call.chunkCount,
        chunkIntervalsMs: call.chunkIntervalsMs,
        intervalCv: call.intervalCv,
        sampleSource: call.sampleSource || null,
        isSyntheticPoll: call.isSyntheticPoll === true,
        error: call.error
      }, currentPanelLanguage)
      : null;

    if (scoreInline) {
      if (callEval && callEval.efficiency?.available) {
        scoreInline.hidden = false;
        scoreInline.textContent = `${callEval.efficiency.score}分 · ${callEval.efficiency.grade}`;
        scoreInline.style.color = callEval.efficiency.tier?.color || '';
        scoreInline.style.borderColor = callEval.efficiency.tier?.color || '';
        scoreInline.title = callEval.shortTitle || '';
      } else if (call.eScore != null && call.eGrade) {
        scoreInline.hidden = false;
        scoreInline.textContent = `${call.eScore}分 · ${call.eGrade}`;
        scoreInline.style.color = callEval?.badge?.color || '';
        scoreInline.style.borderColor = callEval?.badge?.color || '';
      } else {
        scoreInline.hidden = true;
        scoreInline.textContent = '—';
        scoreInline.style.color = '';
        scoreInline.style.borderColor = '';
      }
    }

    const inpStr = call.hasInputCacheFields && call.inputTokens !== null ? short(call.inputTokens) : unk;
    const outStr = call.outputTokens !== null && call.outputTokens !== undefined ? short(call.outputTokens) : unk;
    if (tokInline) tokInline.textContent = t('session.latestCall.inlineTokens', { inp: inpStr, out: outStr });
    if (cacheInline) cacheInline.textContent = t('session.latestCall.inlineCache', { val: formatCallCachePctText(call) });
    if (durInline) durInline.textContent = call.durationSec !== null && call.durationSec !== undefined
      ? (typeof formatHumanDuration === 'function' ? formatHumanDuration(call.durationSec) : `${call.durationSec}s`)
      : '—';

    if (detailGrid) {
      detailGrid.replaceChildren();
      const agentDesc = call.agentRole === 'subagent'
        ? `${t('session.latestCall.agentSub')}${call.subagentRole ? ` (${call.subagentRole})` : (call.subagentType ? ` (${call.subagentType})` : '')}${call.parentCascadeId ? ` · parent ${String(call.parentCascadeId).slice(0, 8)}` : ''}${call.parentStepIndex != null ? ` · step #${call.parentStepIndex}` : ` · ${t('session.latestCall.missingParentStep')}`}`
        : (call.attributionConfidence === 'unidentified' ? t('session.latestCall.agentUnknown') : t('session.latestCall.agentMain'));
      const fmtDurOrUnk = (v) => (v !== null && v !== undefined) ? (typeof formatHumanDuration === 'function' ? formatHumanDuration(v) : `${v}s`) : unk;
      const eDetailVal = callEval?.efficiency?.available
        ? `${callEval.efficiency.score} 分 · ${callEval.efficiency.tier?.title || callEval.efficiency.grade}`
        : (call.eScore != null ? `${call.eScore} (${call.eGrade || '--'})` : (callEval?.efficiency?.skippedReason === 'insufficient_sample' ? t('session.speed.scoreSkippedSparse') : t('session.speed.scoreSkippedMissing')));
      const rawIdBadge = call.rawPlaceholderId ? ` (${t('session.latestCall.rawIdNote', { id: call.rawPlaceholderId })})` : '';
      const stableIdDisplay = (call.stableModelId && !/^model_placeholder_/i.test(String(call.stableModelId)))
        ? `${call.stableModelId}${rawIdBadge}`
        : ((call.modelExactId && !/^model_placeholder_/i.test(String(call.modelExactId)))
          ? `${call.modelExactId}${rawIdBadge}`
          : (call.rawPlaceholderId
            ? `${unk} (${t('session.latestCall.rawIdNote', { id: call.rawPlaceholderId })})`
            : (call.modelExactId || call.modelKey || unk)));
      const modelAndEffortDisplay = formatProductDisplayWithEffort(modelTitle, call.effort);
      const callStreamDisplay = callEval?.isSampleSparse
        ? `${t('session.speed.shortSampleBadge')}${callEval.shortWindowEstimateSpeed != null ? ` (${t('session.speed.shortWindowEst')}: ${callEval.shortWindowEstimateSpeed} tok/s)` : ''}`
        : ((call.streamingTps ?? call.streamSpeed) != null ? `${call.streamingTps ?? call.streamSpeed} tok/s${callEval?.speedTier ? ` · ${callEval.speedTier.title}` : ''}` : unk);
      const cells = [
        [t('session.latestCall.fieldTime'), formatCallTimeStr(call)],
        [t('session.latestCall.fieldStatus'), st.text],
        [t('session.latestCall.fieldModelId'), stableIdDisplay],
        [t('session.latestCall.fieldModelLabel'), modelAndEffortDisplay],
        [t('session.latestCall.fieldInput'), call.hasInputCacheFields && call.inputTokens !== null ? fmt(call.inputTokens) : unk],
        [t('session.latestCall.fieldCacheRead'), call.hasInputCacheFields && call.cacheReadTokens !== null ? fmt(call.cacheReadTokens) : unk],
        [t('session.latestCall.fieldTotalInput'), call.hasInputCacheFields && call.totalInputTokens !== null ? fmt(call.totalInputTokens) : unk],
        [t('session.latestCall.fieldOutput'), call.outputTokens !== null && call.outputTokens !== undefined
          ? `${fmt(call.outputTokens)}${call.thinkingTokens ? ` (${fmt(call.thinkingTokens)})` : ''}`
          : unk],
        [t('session.latestCall.fieldCacheRatio'), formatCallCachePctText(call)],
        [t('session.latestCall.fieldTtft'), `${fmtDurOrUnk(call.ttftSec)}${call.ttftRatioPct != null ? ` (${call.ttftRatioPct}%)` : ''}${callEval?.ttftTier ? ` · ${callEval.ttftTier.title}` : ''}`],
        [t('session.latestCall.fieldDuration'), `${fmtDurOrUnk(call.durationSec)}${callEval?.durationTier ? ` · ${callEval.durationTier.title}` : ''}`],
        [t('session.speed.streamRate'), callStreamDisplay],
        [t('session.speed.breakdown.overall'), call.tps !== null && call.tps !== undefined ? `${call.tps} tok/s` : unk],
        [t('session.speed.breakdown.eScore'), eDetailVal],
        [t('session.latestCall.fieldAgent'), agentDesc]
      ];
      for (const [k, v] of cells) {
        const cell = document.createElement('div');
        cell.className = 'call-detail-cell';
        const kEl = document.createElement('span');
        kEl.className = 'call-detail-k';
        kEl.textContent = k;
        const vEl = document.createElement('span');
        vEl.className = 'call-detail-v';
        vEl.textContent = v;
        cell.appendChild(kEl);
        cell.appendChild(vEl);
        detailGrid.appendChild(cell);
      }
    }

    if (errorBox) {
      if (call.error || st.cls.includes('pill-danger')) {
        errorBox.hidden = false;
        const reason = call.errorClassification?.reason || '';
        errorBox.textContent = [reason, call.error].filter(Boolean).join(' · ') || st.text;
      } else {
        errorBox.hidden = true;
        errorBox.textContent = '';
      }
    }

    if (bodyEl && playAnim && !prefersReducedMotionNow()) {
      if (state.callEnterAnimTimer) {
        clearTimeout(state.callEnterAnimTimer);
        state.callEnterAnimTimer = null;
      }
      bodyEl.classList?.remove?.('is-entering');
      void bodyEl.offsetWidth;
      bodyEl.classList?.add?.('is-entering');
      state.callEnterAnimTimer = setTimeout(() => {
        state.callEnterAnimTimer = null;
        bodyEl.classList?.remove?.('is-entering');
      }, 250);
    }
  }

  function syncLatestCallDetailsVisibility() {
    const det = el('latest-call-details');
    const row = el('latest-call-summary-row');
    if (det) det.style.display = state.latestCallDetailOpen ? 'block' : 'none';
    if (row) row.setAttribute?.('aria-expanded', state.latestCallDetailOpen ? 'true' : 'false');
  }

  function renderLatestCallCard({ fromUserAction = false, skipAnim = false } = {}) {
    const card = el('latest-call-card');
    if (!card) return;
    if (!state.route) {
      card.hidden = true;
      return;
    }

    const incoming = resolveLatestSessionCallRecord();
    const target = state.pinnedCallRecord || incoming;
    if (!target) {
      card.hidden = !state.historyDrawerOpen;
      return;
    }
    card.hidden = false;

    const newBanner = el('latest-call-new-banner');
    if (!fromUserAction && isCallCardReadingProtected(incoming)) {
      if (incoming && (!state.pendingLatestCallRecord || buildCallDisplaySignature(incoming) !== buildCallDisplaySignature(state.pendingLatestCallRecord))) {
        state.pendingLatestCallRecord = incoming;
      }
      if (newBanner) newBanner.hidden = false;
      if (state.pinnedCallRecord && lastCallCardLang !== currentPanelLanguage) {
        applyLatestCallRecordToDom(state.pinnedCallRecord, { playAnim: false });
        lastCallCardLang = currentPanelLanguage;
      }
      syncLatestCallDetailsVisibility();
      return;
    }

    if (newBanner) newBanner.hidden = true;
    state.pendingLatestCallRecord = null;

    const nextSig = buildCallDisplaySignature(target);
    const langChanged = lastCallCardLang !== currentPanelLanguage;
    if (nextSig === state.displayedCallSig && !langChanged) {
      syncLatestCallDetailsVisibility();
      return;
    }

    const hadPrev = Boolean(state.displayedCallRecord);
    const isRealReplacement = hadPrev && nextSig !== state.lastAnimatedCallSig && target.status !== 'streaming';
    const shouldAnimate = !skipAnim && isRealReplacement && nextSig !== state.displayedCallSig;

    state.displayedCallRecord = target;
    state.displayedCallSig = nextSig;
    if (target.status !== 'streaming') {
      state.lastAnimatedCallSig = nextSig;
    }
    lastCallCardLang = currentPanelLanguage;
    applyLatestCallRecordToDom(target, { playAnim: shouldAnimate });
    syncLatestCallDetailsVisibility();
  }

  function createDeltaBadgeEl(deltaVal, isMaxJump = false) {
    if (deltaVal === null || deltaVal === undefined || isNaN(deltaVal)) return null;
    const n = Number(deltaVal);
    const pill = document.createElement('span');
    const dirCls = n > 0 ? ' is-up' : (n < 0 ? ' is-down' : '');
    const jumpCls = isMaxJump ? ' is-jump' : '';
    pill.className = `timeline-delta-pill${dirCls}${jumpCls}`;
    const sign = n > 0 ? '+' : (n < 0 ? '-' : '');
    const jumpLabel = isMaxJump ? ` · ${t('session.timeline.maxJumpBadge')}` : '';
    pill.textContent = `Δ ${sign}${short(Math.abs(n))}${jumpLabel}`;
    return pill;
  }

  function renderTimelineInsightTabBody(tl, bodyEl) {
    if (!bodyEl) return;
    const prevBodyScroll = Number(bodyEl.scrollTop || 0);
    bodyEl.replaceChildren();
    const tab = state.timelineInsightTab || 'turns';

    if (tab === 'timing') {
      const tm = tl?.timingSummary;
      if (!tm || tm.activeWallSec <= 0) {
        const empty = document.createElement('div');
        empty.className = 'timeline-turn-meta';
        empty.textContent = t('session.timeline.timingEmpty');
        bodyEl.appendChild(empty);
        return;
      }
      const wallLine = document.createElement('div');
      wallLine.className = 'timeline-turn-meta';
      const fmtDur = (sec) => (formatHumanDuration ? formatHumanDuration(sec, currentPanelLanguage) : `${sec}s`);
      const wallTxt = tm.wallClockActiveSec > 0 ? fmtDur(tm.wallClockActiveSec) : fmtDur(tm.activeWallSec);
      const cumTxt = tm.cumulativeTaskSec > 0 ? fmtDur(tm.cumulativeTaskSec) : wallTxt;
      wallLine.textContent = (tm.hasConcurrentCalls && tm.cumulativeTaskSec > tm.wallClockActiveSec + 0.05)
        ? t('session.timing.wallVsCum', { wall: wallTxt, cum: cumTxt })
        : t('session.timeline.timingWall', { wall: wallTxt });
      bodyEl.appendChild(wallLine);

      const bar = document.createElement('div');
      bar.className = 'tl-timing-bar';
      const mkSeg = (cls, pct) => {
        const s = document.createElement('div');
        s.className = cls;
        s.style.width = `${Math.max(0, Math.min(100, Number(pct) || 0))}%`;
        return s;
      };
      bar.appendChild(mkSeg('tl-timing-seg-ttft', tm.ttftPct));
      bar.appendChild(mkSeg('tl-timing-seg-stream', tm.streamingPct));
      bar.appendChild(mkSeg('tl-timing-seg-tool', tm.toolExecPct));
      bodyEl.appendChild(bar);

      const stages = [
        { label: `${t('session.timeline.timingTtft')} (${tm.ttftCount})`, val: `${tm.totalTtftSec}s · ${tm.ttftPct}%` },
        { label: `${t('session.timeline.timingStream')} (${tm.streamingCount})`, val: `${tm.totalStreamingSec}s · ${tm.streamingPct}%` },
        { label: `${t('session.timeline.timingTool')} (${tm.toolExecCount}${tm.toolExecEstimated ? ' est.' : ''})`, val: `${tm.totalToolExecSec}s · ${tm.toolExecPct}%` }
      ];
      for (const st of stages) {
        const row = document.createElement('div');
        row.className = 'tl-insight-row';
        const l = document.createElement('span'); l.textContent = st.label;
        const r = document.createElement('span'); r.className = 'tl-tag-stat'; r.textContent = st.val;
        row.appendChild(l); row.appendChild(r);
        bodyEl.appendChild(row);
      }
      const tsDecl = document.createElement('div');
      tsDecl.className = 'timeline-turn-meta';
      tsDecl.textContent = t('session.timing.missingTsNote');
      bodyEl.appendChild(tsDecl);
      return;
    }

    if (tab === 'files') {
      const allFiles = Array.isArray(tl?.fileActivities) ? tl.fileActivities : [];
      if (allFiles.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'timeline-turn-meta';
        empty.textContent = t('session.timeline.filesEmpty');
        bodyEl.appendChild(empty);
        return;
      }
      const filterRow = document.createElement('div');
      filterRow.className = 'tl-insight-filter-row';
      for (const [fKey, lblKey] of [['all', 'session.timeline.filterAll'], ['read', 'session.timeline.filterRead'], ['write', 'session.timeline.filterWrite'], ['search', 'session.timeline.filterSearch']]) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `tl-filter-chip${state.timelineFileFilter === fKey ? ' active' : ''}`;
        chip.textContent = t(lblKey);
        chip.addEventListener('click', () => { state.timelineFileFilter = fKey; renderSessionTimeline(); });
        filterRow.appendChild(chip);
      }
      const qInput = document.createElement('input');
      qInput.type = 'text';
      qInput.className = 'tl-filter-input';
      qInput.value = state.timelineFileQuery || '';
      qInput.placeholder = t('session.timeline.fileSearchPh');
      qInput.addEventListener('input', (e) => {
        state.timelineFileQuery = e.target.value || '';
        renderSessionTimeline();
      });
      filterRow.appendChild(qInput);
      bodyEl.appendChild(filterRow);

      const q = (state.timelineFileQuery || '').trim().toLowerCase();
      const filtered = allFiles.filter(f => {
        if (state.timelineFileFilter === 'read' && !(f.readCount > 0)) return false;
        if (state.timelineFileFilter === 'write' && !(f.writeCount > 0)) return false;
        if (state.timelineFileFilter === 'search' && !(f.searchCount > 0)) return false;
        if (q && !String(f.path || '').toLowerCase().includes(q) && !String(f.basename || '').toLowerCase().includes(q)) return false;
        return true;
      });
      for (const f of filtered.slice(0, 60)) {
        const row = document.createElement('div');
        row.className = 'tl-insight-row';
        const main = document.createElement('div');
        main.className = 'tl-insight-row-main';
        const nameEl = document.createElement('span');
        nameEl.className = 'tl-insight-path';
        const safePath = typeof sanitizeCompositionPreview === 'function' ? sanitizeCompositionPreview(f.path || f.basename, 110) : (f.path || f.basename);
        nameEl.textContent = f.basename || safePath;
        nameEl.title = safePath;
        main.appendChild(nameEl);

        const statEl = document.createElement('span');
        statEl.className = 'tl-tag-stat';
        const ops = [
          f.readCount ? `R${f.readCount}` : '',
          f.writeCount ? `W${f.writeCount}` : '',
          f.searchCount ? `S${f.searchCount}` : ''
        ].filter(Boolean).join(' ');
        const linesTxt = (f.addedLines || f.removedLines) ? ` +${f.addedLines}/-${f.removedLines}` : '';
        const tTxt = Array.isArray(f.turnNumbers) && f.turnNumbers.length ? ` · T${f.turnNumbers.join(',')}` : '';
        statEl.textContent = `${ops}${linesTxt}${tTxt}`;
        row.appendChild(main);
        row.appendChild(statEl);
        const targetTurn = Array.isArray(f.turnNumbers) && f.turnNumbers.length ? f.turnNumbers[f.turnNumbers.length - 1] : null;
        if (targetTurn != null || f.lastStepIndex != null) {
          row.classList.add('is-clickable');
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'ctx-jump-step-btn';
          jBtn.textContent = targetTurn != null ? `T${targetTurn}` : `S${f.lastStepIndex}`;
          jBtn.addEventListener('click', (ev) => {
            ev?.stopPropagation?.();
            jumpToStepOrTurn({ turnIndex: targetTurn, stepIndex: f.lastStepIndex ?? null, timelineTab: 'turns' });
          });
          row.appendChild(jBtn);
        }
        bodyEl.appendChild(row);
      }
      if (prevBodyScroll > 0) bodyEl.scrollTop = prevBodyScroll;
      return;
    }

    if (tab === 'commands') {
      const allCmds = Array.isArray(tl?.commandExecutions) ? tl.commandExecutions : [];
      if (allCmds.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'timeline-turn-meta';
        empty.textContent = t('session.timeline.commandsEmpty');
        bodyEl.appendChild(empty);
        return;
      }
      const topProgs = Array.isArray(tl?.commandSummary?.topPrograms) ? tl.commandSummary.topPrograms : [];
      if (topProgs.length > 0) {
        const progLine = document.createElement('div');
        progLine.className = 'timeline-turn-meta';
        progLine.style.marginBottom = '4px';
        progLine.textContent = t('session.audit.topPrograms', {
          list: topProgs.slice(0, 5).map(p => `${p.program}×${p.count}`).join(', ')
        });
        bodyEl.appendChild(progLine);
      }
      const filterRow = document.createElement('div');
      filterRow.className = 'tl-insight-filter-row';
      for (const [cKey, lblKey] of [['all', 'session.timeline.filterAll'], ['failed', 'session.timeline.filterFailed'], ['slow', 'session.timeline.filterSlow'], ['bg', 'session.timeline.filterBg']]) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `tl-filter-chip${state.timelineCmdFilter === cKey ? ' active' : ''}`;
        chip.textContent = t(lblKey);
        chip.addEventListener('click', () => { state.timelineCmdFilter = cKey; renderSessionTimeline(); });
        filterRow.appendChild(chip);
      }
      const qInput = document.createElement('input');
      qInput.type = 'text';
      qInput.className = 'tl-filter-input';
      qInput.value = state.timelineCmdQuery || '';
      qInput.placeholder = t('session.timeline.cmdSearchPh');
      qInput.addEventListener('input', (e) => {
        state.timelineCmdQuery = e.target.value || '';
        renderSessionTimeline();
      });
      filterRow.appendChild(qInput);
      bodyEl.appendChild(filterRow);

      const q = (state.timelineCmdQuery || '').trim().toLowerCase();
      const filtered = allCmds.slice().reverse().filter(c => {
        if (state.timelineCmdFilter === 'failed' && c.status !== 'failed') return false;
        if (state.timelineCmdFilter === 'slow' && !c.isSlow) return false;
        if (state.timelineCmdFilter === 'bg' && !c.isBackground) return false;
        if (q && !String(c.command || '').toLowerCase().includes(q) && !String(c.program || '').toLowerCase().includes(q)) return false;
        return true;
      });
      for (const c of filtered.slice(0, 50)) {
        const row = document.createElement('div');
        row.className = 'tl-insight-row is-clickable';
        const main = document.createElement('div');
        main.className = 'tl-insight-row-main';
        const progTag = document.createElement('span');
        progTag.className = 'timeline-delta-pill';
        progTag.textContent = c.program || 'cmd';
        const cmdEl = document.createElement('span');
        cmdEl.className = 'tl-insight-cmd';
        const safeCmd = typeof sanitizeCompositionPreview === 'function' ? sanitizeCompositionPreview(c.command, 130) : c.command;
        cmdEl.textContent = safeCmd;
        cmdEl.title = safeCmd;
        main.appendChild(progTag);
        main.appendChild(cmdEl);

        const statEl = document.createElement('span');
        statEl.className = `tl-tag-stat${c.status === 'failed' ? ' tl-tag-warn' : (c.isSlow ? ' tl-tag-slow' : (c.isBackground ? ' tl-tag-bg' : ''))}`;
        const flags = [c.status === 'failed' ? '✕' : '', c.isSlow ? 'SLOW' : '', c.isBackground ? 'BG' : ''].filter(Boolean).join(' ');
        const durTxt = c.durationSec != null ? `${c.durationSec}s` : '';
        const stepTxt = `${c.turnNumber != null ? `T${c.turnNumber} ` : ''}S${c.stepIndex ?? '?'}`;
        statEl.textContent = [flags, durTxt, stepTxt].filter(Boolean).join(' · ');
        row.appendChild(main);
        row.appendChild(statEl);
        if (c.turnNumber != null || c.stepIndex != null) {
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'ctx-jump-step-btn';
          jBtn.textContent = c.turnNumber != null ? `T${c.turnNumber}` : `S${c.stepIndex}`;
          jBtn.addEventListener('click', (ev) => {
            ev?.stopPropagation?.();
            jumpToStepOrTurn({ turnIndex: c.turnNumber ?? null, stepIndex: c.stepIndex ?? null, timelineTab: 'turns' });
          });
          row.appendChild(jBtn);
        }
        bodyEl.appendChild(row);
      }
      if (prevBodyScroll > 0) bodyEl.scrollTop = prevBodyScroll;
      return;
    }

    if (tab === 'fleet') {
      const fleet = tl?.agentFleetSummary;
      if (!fleet || !fleet.mainAgent) {
        const empty = document.createElement('div');
        empty.className = 'timeline-turn-meta';
        empty.textContent = t('session.timeline.empty');
        bodyEl.appendChild(empty);
        return;
      }
      const note = document.createElement('div');
      note.className = 'timeline-turn-meta';
      note.textContent = t('session.timeline.fleetSummary', {
        main: short(fleet.mainOnlyTotalTokens || 0),
        fleet: short(fleet.fleetCombinedTotalTokens || 0)
      });
      bodyEl.appendChild(note);

      const mkAgentRow = (label, a, isSub = false) => {
        const row = document.createElement('div');
        row.className = 'tl-insight-row';
        const l = document.createElement('span');
        const relTag = isSub && (a.parentStepIndex == null && a.confidence === 'unknown')
          ? ` [${t('session.audit.subUnknownRel')}]`
          : (isSub && a.parentStepIndex != null ? ` @S${a.parentStepIndex}` : '');
        const mbStr = Array.isArray(a.modelBreakdown) && a.modelBreakdown.length
          ? a.modelBreakdown.map(m => `${m.modelLabel}(${m.callCount}/${short(m.totalTokens)})`).join(', ')
          : (a.models?.length ? a.models.join(', ') : '');
        l.textContent = `${label}${relTag}${mbStr ? ` · ${mbStr}` : ''}`;
        const r = document.createElement('span');
        r.className = 'tl-tag-stat';
        r.textContent = `${a.callCount} calls · ${short(a.totalTokens)} tok${a.streamingSec ? ` · ${a.streamingSec}s` : ''}`;
        row.appendChild(l);
        row.appendChild(r);
        if (isSub && a.parentStepIndex != null) {
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'ctx-jump-step-btn';
          jBtn.textContent = `S${a.parentStepIndex}`;
          jBtn.addEventListener('click', () => jumpToStepOrTurn({ stepIndex: a.parentStepIndex, timelineTab: 'turns' }));
          row.appendChild(jBtn);
        }
        bodyEl.appendChild(row);
      };
      mkAgentRow(t('session.timeline.fleetMain'), fleet.mainAgent, false);
      for (const sa of (fleet.subagents || [])) {
        mkAgentRow(`${t('session.latestCall.agentSub')} ${sa.type || sa.role || sa.childCid}`, sa, true);
      }
      if (fleet.unlinkedCount > 0) {
        const un = document.createElement('div');
        un.className = 'timeline-turn-meta';
        un.textContent = t('session.timeline.fleetUnlinked', { n: fleet.unlinkedCount });
        bodyEl.appendChild(un);
      }
      const collabList = Array.isArray(fleet.collaborationTimeline) ? fleet.collaborationTimeline : [];
      if (collabList.length > 0) {
        const collabHdr = document.createElement('div');
        collabHdr.className = 'timeline-turn-meta';
        collabHdr.style.marginTop = '6px';
        collabHdr.textContent = t('session.timeline.fleetCollabTitle', { n: collabList.length });
        bodyEl.appendChild(collabHdr);
        for (const ev of collabList.slice(0, 35)) {
          const row = document.createElement('div');
          row.className = 'tl-insight-row is-clickable';
          const l = document.createElement('span');
          l.textContent = `S${ev.stepIndex ?? '?'} · [${ev.role || ev.kind}] ${ev.detail || ''}`;
          const r = document.createElement('span');
          r.className = 'tl-tag-stat';
          r.textContent = ev.modelLabel || ev.status || '';
          row.appendChild(l);
          row.appendChild(r);
          row.addEventListener('click', () => jumpToStepOrTurn({ stepIndex: ev.stepIndex, callId: ev.callId, timelineTab: 'turns' }));
          bodyEl.appendChild(row);
        }
      }
      const tasks = Array.isArray(fleet.taskEvents) ? fleet.taskEvents : [];
      const taskHdr = document.createElement('div');
      taskHdr.className = 'timeline-turn-meta';
      taskHdr.style.marginTop = '6px';
      taskHdr.textContent = t('session.timeline.fleetTasksTitle', { n: tasks.length });
      bodyEl.appendChild(taskHdr);
      if (tasks.length === 0) {
        const emptyTask = document.createElement('div');
        emptyTask.className = 'timeline-turn-meta';
        emptyTask.textContent = t('session.timeline.fleetTasksEmpty');
        bodyEl.appendChild(emptyTask);
      } else {
        for (const te of tasks.slice(0, 25)) {
          const row = document.createElement('div');
          row.className = 'tl-insight-row';
          const l = document.createElement('span');
          l.textContent = `S${te.stepIndex ?? '?'} · [${te.toolName}] ${te.summary || ''}`;
          const r = document.createElement('span');
          r.className = 'tl-tag-stat';
          r.textContent = te.status || 'completed';
          row.appendChild(l);
          row.appendChild(r);
          bodyEl.appendChild(row);
        }
      }
      if (prevBodyScroll > 0) bodyEl.scrollTop = prevBodyScroll;
    }
  }

  function syncTrendControlButtons() {
    const mode = state.contextTrendMode === 'delta' ? 'delta' : 'total';
    const gran = state.contextTrendGranularity === 'turn' ? 'turn' : 'step';
    setPillActive(el('ctx-trend-mode-total'), mode === 'total');
    setPillActive(el('ctx-trend-mode-delta'), mode === 'delta');
    el('ctx-trend-mode-total')?.setAttribute?.('aria-pressed', mode === 'total' ? 'true' : 'false');
    el('ctx-trend-mode-delta')?.setAttribute?.('aria-pressed', mode === 'delta' ? 'true' : 'false');
    setPillActive(el('ctx-trend-gran-step'), gran === 'step');
    setPillActive(el('ctx-trend-gran-turn'), gran === 'turn');
    el('ctx-trend-gran-step')?.setAttribute?.('aria-pressed', gran === 'step' ? 'true' : 'false');
    el('ctx-trend-gran-turn')?.setAttribute?.('aria-pressed', gran === 'turn' ? 'true' : 'false');
  }

  function syncTimelineSortAndDeltaUi() {
    const isTurnsTab = (state.timelineInsightTab || 'turns') === 'turns';
    const deltaBtnEl = el('btn-timeline-delta-mode');
    if (deltaBtnEl) {
      deltaBtnEl.setAttribute?.('aria-pressed', state.timelineDeltaOnly ? 'true' : 'false');
      deltaBtnEl.textContent = state.timelineDeltaOnly ? t('session.timeline.deltaModeOnly') : t('session.timeline.deltaModeAll');
      deltaBtnEl.hidden = !isTurnsTab;
    }
    const sortGrp = el('timeline-sort-group');
    if (sortGrp) {
      sortGrp.hidden = !isTurnsTab;
      const curSort = state.timelineSortOrder || 'newest';
      sortGrp.querySelectorAll?.('[data-tl-sort]').forEach(btn => {
        const active = btn.getAttribute('data-tl-sort') === curSort;
        btn.classList?.toggle?.('active', active);
        btn.setAttribute?.('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function resolveTrendTimelineSource() {
    if (state.sessionTimeline && Array.isArray(state.sessionTimeline.turns) && state.sessionTimeline.turns.length > 0) {
      return state.sessionTimeline;
    }
    const liveCalls = Array.isArray(state.sessionCalls) ? state.sessionCalls : [];
    if (liveCalls.length > 0 && typeof groupSessionCallsByTurns === 'function') {
      const configs = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
      return groupSessionCallsByTurns([], liveCalls, { cascadeId: state.route || '', cascadeModelConfigs: configs });
    }
    return state.sessionTimeline || null;
  }

  function findMatchingCallForTrendPoint(timelineSrc, pt) {
    if (!pt) return null;
    const allCalls = [];
    if (Array.isArray(timelineSrc?.turns)) {
      for (const turn of timelineSrc.turns) {
        if (Array.isArray(turn?.calls)) allCalls.push(...turn.calls);
      }
    }
    if (Array.isArray(state.sessionCalls)) {
      for (const c of state.sessionCalls) {
        if (c) allCalls.push(c);
      }
    }
    if (pt.callId) {
      const byId = allCalls.find(c => c && String(c.callId || '') === String(pt.callId));
      if (byId) return byId;
    }
    if (pt.stepIndex != null) {
      const byStep = allCalls.find(c => c && c.stepIndex === pt.stepIndex && (pt.turnIndex == null || c.turnIndex == null || c.turnIndex === pt.turnIndex));
      if (byStep) return byStep;
    }
    return null;
  }

  // =========================================================================
  // 4 行 Bento 当前会话分析工作台 (容器宽屏自适应 / 双轨 / 树 / 耗时并发 / 钻取)
  // =========================================================================
  const CTX_COMP_CATEGORIES = [
    { key: 'system', color: '#F472B6', labelKey: 'session.comp.cat.system', overlapped: false },
    { key: 'definitions', color: '#FACC15', labelKey: 'session.comp.cat.definitions', overlapped: false },
    { key: 'injections', color: '#F472B6', labelKey: 'session.comp.cat.injections', overlapped: true },
    { key: 'skills', color: '#F6DF45', labelKey: 'session.comp.cat.skills', overlapped: true },
    { key: 'summaries', color: '#22E09B', labelKey: 'session.comp.cat.summaries', overlapped: false },
    { key: 'user', color: '#A855F7', labelKey: 'session.comp.cat.user', overlapped: false },
    { key: 'assistant', color: '#10B981', labelKey: 'session.comp.cat.assistant', overlapped: false },
    { key: 'thinking', color: '#22E09B', labelKey: 'session.comp.cat.thinking', overlapped: false },
    { key: 'tools', color: '#FB923C', labelKey: 'session.comp.cat.tools', overlapped: false }
  ];
  const CTX_COMP_COLOR_MAP = Object.fromEntries(CTX_COMP_CATEGORIES.map(c => [c.key, c.color]));

  let panelResizeObserver = null;
  function measureContextPanelContainerWidth() {
    if (Number.isFinite(Number(state.forcedPanelWidthForTest)) && Number(state.forcedPanelWidthForTest) > 0) {
      return Number(state.forcedPanelWidthForTest);
    }
    const pEl = el('panel');
    if (pEl) {
      if (typeof pEl.getBoundingClientRect === 'function') {
        const r = pEl.getBoundingClientRect();
        if (r && Number(r.width) > 0) return Number(r.width);
      }
      if (Number(pEl.clientWidth) > 0) return Number(pEl.clientWidth);
    }
    const effectiveDock = host.getAttribute?.('data-dock') || dockPosition;
    if (effectiveDock === 'aux') {
      const auxEl = findAuxSidebarContainer();
      if (auxEl) {
        if (typeof auxEl.getBoundingClientRect === 'function') {
          const ar = auxEl.getBoundingClientRect();
          if (ar && Number(ar.width) > 0) return Number(ar.width);
        }
        if (Number(auxEl.clientWidth) > 0) return Number(auxEl.clientWidth);
      }
    }
    return 472;
  }

  function syncContextPanelContainerWidthTier() {
    const pEl = el('panel');
    if (!pEl) return 'narrow';
    if (!panelResizeObserver && typeof ResizeObserver !== 'undefined') {
      try {
        panelResizeObserver = new ResizeObserver(() => {
          if (state.disposed) return;
          const prevTier = state.ctxWidthTier;
          const nextTier = syncContextPanelContainerWidthTier();
          if (prevTier !== nextTier && !pEl.hidden && activeContextTab === 'session') {
            renderContextTrendCard();
          }
        });
        panelResizeObserver.observe(pEl);
        activeDisposers.add(() => {
          try { panelResizeObserver?.disconnect?.(); } catch { }
          panelResizeObserver = null;
        });
      } catch { }
    }
    const w = measureContextPanelContainerWidth();
    const tier = w >= 1180 ? 'xl' : (w >= 860 ? 'wide' : (w >= 560 ? 'medium' : 'narrow'));
    state.ctxWidthTier = tier;
    pEl.setAttribute?.('data-ctx-width-tier', tier);
    return tier;
  }

  function highlightCompositionCategory(catKey) {
    state.ctxHoveredCategory = catKey || null;
    const applyCls = (containerId, attrName) => {
      const box = el(containerId);
      if (!box) return;
      const kids = Array.from(box.children || []);
      for (const ch of kids) {
        const k = ch.getAttribute?.(attrName);
        if (!k) continue;
        if (!catKey) {
          ch.classList?.remove?.('is-hovered', 'is-dimmed');
        } else if (k === catKey) {
          ch.classList?.add?.('is-hovered');
          ch.classList?.remove?.('is-dimmed');
        } else {
          ch.classList?.remove?.('is-hovered');
          ch.classList?.add?.('is-dimmed');
        }
      }
    };
    applyCls('ctx-main-segments', 'data-comp-cat');
    applyCls('ctx-subtrack-comp', 'data-comp-cat');
    applyCls('ctx-comp-legend', 'data-comp-cat');
  }

  function collectOrderedSessionCallsForCompare(timelineSrc) {
    const map = new Map();
    if (Array.isArray(timelineSrc?.turns)) {
      for (const t of timelineSrc.turns) {
        for (const c of (t?.calls || [])) {
          if (c && c.agentRole !== 'subagent') {
            const key = c.callId || `s:${c.stepIndex}:${c.timestamp}`;
            map.set(key, { ...c, turnIndex: c.turnIndex ?? t.turnIndex ?? null });
          }
        }
      }
    }
    if (Array.isArray(state.sessionCalls)) {
      for (const c of state.sessionCalls) {
        if (c && c.agentRole !== 'subagent') {
          const key = c.callId || `s:${c.stepIndex}:${c.timestamp}`;
          if (!map.has(key)) map.set(key, c);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const sa = Number.isInteger(Number(a.stepIndex)) ? Number(a.stepIndex) : Number.MAX_SAFE_INTEGER;
      const sb = Number.isInteger(Number(b.stepIndex)) ? Number(b.stepIndex) : Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0);
    });
  }

  function resolveSelectedAndBaselineCall() {
    const tl = resolveTrendTimelineSource();
    const calls = collectOrderedSessionCallsForCompare(tl);
    const incoming = resolveLatestSessionCallRecord();
    const activeCall = state.pinnedCallRecord || incoming || (calls.length ? calls[calls.length - 1] : null);
    const isPinned = Boolean(state.pinnedCallRecord || state.selectedTrendCallId);

    let activeIdx = -1;
    if (activeCall) {
      activeIdx = calls.findIndex(c =>
        (activeCall.callId && c.callId === activeCall.callId)
        || (activeCall.stepIndex != null && c.stepIndex === activeCall.stepIndex)
      );
    }
    if (activeIdx < 0 && calls.length > 0 && !isPinned) activeIdx = calls.length - 1;

    let baseCall = null;
    if (activeIdx > 0) {
      if (state.ctxCompareBase === 'prev_turn') {
        const curTurn = activeCall?.turnIndex ?? null;
        for (let i = activeIdx - 1; i >= 0; i--) {
          if (curTurn != null && calls[i].turnIndex != null && calls[i].turnIndex < curTurn) {
            baseCall = calls[i];
            break;
          }
        }
        if (!baseCall) baseCall = calls[activeIdx - 1];
      } else {
        baseCall = calls[activeIdx - 1];
      }
    }
    return {
      tl,
      calls,
      activeCall,
      baseCall,
      isPinned,
      targetStepIndex: (activeCall?.stepIndex !== null && activeCall?.stepIndex !== undefined && activeCall?.stepIndex !== '' && Number.isInteger(Number(activeCall.stepIndex))) ? Number(activeCall.stepIndex) : null,
      compareStepIndex: (baseCall?.stepIndex !== null && baseCall?.stepIndex !== undefined && baseCall?.stepIndex !== '' && Number.isInteger(Number(baseCall.stepIndex))) ? Number(baseCall.stepIndex) : null
    };
  }

  function jumpToStepOrTurn({ stepIndex = null, turnIndex = null, callId = null, timelineTab = null } = {}) {
    const tl = resolveTrendTimelineSource();
    const turns = Array.isArray(tl?.turns) ? tl.turns : [];
    let matchedCall = null;
    const allCalls = collectOrderedSessionCallsForCompare(tl);
    if (callId) matchedCall = allCalls.find(c => String(c.callId || '') === String(callId)) || null;
    if (!matchedCall && stepIndex != null) {
      matchedCall = allCalls.find(c => Number(c.stepIndex) === Number(stepIndex))
        || allCalls.find(c => c.stepIndex != null && Number(c.stepIndex) >= Number(stepIndex))
        || null;
    }
    if (!matchedCall && turnIndex != null) {
      const tObj = turns.find(t => Number(t.turnIndex) === Number(turnIndex));
      if (tObj && Array.isArray(tObj.calls) && tObj.calls.length) {
        matchedCall = tObj.calls[tObj.calls.length - 1];
      }
    }
    if (matchedCall) {
      state.pinnedCallRecord = matchedCall;
      state.selectedTrendCallId = matchedCall.callId || (matchedCall.stepIndex != null ? `step:${matchedCall.stepIndex}` : null);
      state.latestCallDetailOpen = true;
    } else if (stepIndex != null) {
      state.selectedTrendCallId = `step:${stepIndex}`;
    }
    if (turnIndex != null && turns.length) {
      const targetTurn = turns.find(t => Number(t.turnIndex) === Number(turnIndex));
      if (targetTurn) {
        const tk = targetTurn.turnKey || `turn-${targetTurn.turnIndex ?? 'x'}-${targetTurn.stepIndex ?? 'na'}`;
        state.expandedTurnKeys.add(tk);
      }
    }
    if (timelineTab) state.timelineInsightTab = timelineTab;
    state.historyDrawerOpen = true;
    renderContextTrendCard();
    renderLatestCallCard({ fromUserAction: true, skipAnim: true });
    renderSessionBentoSections();
    renderSessionTimeline();
    try {
      el('ctx-trend-card')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    } catch { }
  }

  function returnToLatestSessionPoint() {
    state.pinnedCallRecord = null;
    state.selectedTrendCallId = null;
    state.pendingLatestCallRecord = null;
    state.ctxFocusedTreeCat = null;
    renderContextTrendCard();
    renderLatestCallCard({ fromUserAction: true, skipAnim: true });
    renderSessionBentoSections();
    if (state.historyDrawerOpen) renderSessionTimeline();
  }

  function buildEffectiveSessionForComposition() {
    const scanSession = state.scan?.session || null;
    const tlComp = state.sessionTimeline?.compositionFromSteps || null;
    if (scanSession) {
      let next = scanSession;
      if (!scanSession.stepCompositionItems && tlComp?.stepCompositionItems) {
        next = { ...next, stepCompositionItems: tlComp.stepCompositionItems };
      }
      if (!scanSession.sequentialSlices && Array.isArray(tlComp?.sequentialSlices)) {
        next = { ...next, sequentialSlices: tlComp.sequentialSlices };
      }
      if (!scanSession.attachmentsDetail && Array.isArray(state.sessionTimeline?.attachmentsDetail)) {
        next = { ...next, attachmentsDetail: state.sessionTimeline.attachmentsDetail };
      }
      return next;
    }
    if (tlComp && !tlComp.attachmentsDetail && Array.isArray(state.sessionTimeline?.attachmentsDetail)) {
      return { ...tlComp, attachmentsDetail: state.sessionTimeline.attachmentsDetail };
    }
    return tlComp;
  }

  function renderTimingSummaryCardVisual(tl) {
    const donut = el('ctx-timing-donut');
    const concEl = el('ctx-timing-concurrency-note');
    const barEl = el('ctx-timing-stages-bar');
    const pillsEl = el('ctx-timing-stage-pills');
    const tsNoteEl = el('ctx-timing-ts-note');
    const tm = tl?.timingSummary || null;
    const sp = state.liveSpeed || state.turnState || null;

    let ttftSec = tm ? Number(tm.totalTtftSec || 0) : Number(sp?.ttft || 0);
    let streamSec = tm ? Number(tm.totalStreamingSec || 0) : Math.max(0, Number(sp?.duration || 0) - Number(sp?.ttft || 0));
    let toolSec = tm ? Number(tm.totalToolExecSec || 0) : 0;
    const sumStages = ttftSec + streamSec + toolSec;
    const wallSec = tm?.wallClockActiveSec > 0 ? Number(tm.wallClockActiveSec) : (tm?.activeWallSec > 0 ? Number(tm.activeWallSec) : sumStages);
    const cumSec = tm?.cumulativeTaskSec > 0 ? Number(tm.cumulativeTaskSec) : sumStages;

    const fmtSec = (v) => (typeof formatHumanDuration === 'function' ? formatHumanDuration(v, currentPanelLanguage) : `${Number(v || 0).toFixed(1)}s`);
    if (concEl) {
      const parts = [];
      if (wallSec > 0) {
        if (tm?.hasConcurrentCalls && cumSec > wallSec + 0.05) {
          parts.push(t('session.timing.wallVsCum', { wall: fmtSec(wallSec), cum: fmtSec(cumSec) }));
        } else {
          parts.push(t('session.timing.wallOnly', { wall: fmtSec(wallSec) }));
        }
      } else {
        parts.push('—');
      }
      if (tm?.concurrencySavedSec > 0.05 && tm?.hasConcurrentCalls) {
        parts.push(t('session.timing.savedConcurrent', { saved: fmtSec(tm.concurrencySavedSec) }));
      }
      if (tm?.isShortSample) {
        parts.push(t('session.timing.shortSample'));
      }
      concEl.textContent = parts.join(' · ');
    }

    const ttftPct = sumStages > 0 ? Math.round((ttftSec / sumStages) * 1000) / 10 : 0;
    const streamPct = sumStages > 0 ? Math.round((streamSec / sumStages) * 1000) / 10 : 0;
    const toolPct = sumStages > 0 ? Math.max(0, Math.round((100 - ttftPct - streamPct) * 10) / 10) : 0;

    if (barEl) {
      barEl.replaceChildren();
      const mkSeg = (cls, p) => {
        const s = document.createElement('div');
        s.className = cls;
        s.style.width = `${Math.max(0, Math.min(100, p))}%`;
        return s;
      };
      barEl.appendChild(mkSeg('tl-timing-seg-ttft', ttftPct));
      barEl.appendChild(mkSeg('tl-timing-seg-stream', streamPct));
      barEl.appendChild(mkSeg('tl-timing-seg-tool', toolPct));
    }

    if (pillsEl) {
      pillsEl.replaceChildren();
      const entries = [
        ['#FB923C', `${t('session.timeline.timingTtft')} ${ttftSec > 0 ? fmtSec(ttftSec) : '0s'} · ${ttftPct}%`],
        ['#A855F7', `${t('session.timeline.timingStream')} ${streamSec > 0 ? fmtSec(streamSec) : '0s'} · ${streamPct}%`],
        ['#10B981', `${t('session.timeline.timingTool')} ${toolSec > 0 ? fmtSec(toolSec) : '0s'} · ${toolPct}%`]
      ];
      for (const [col, txt] of entries) {
        const span = document.createElement('span');
        span.style.cssText = 'display:inline-flex;align-items:center;gap:4px;';
        const dot = document.createElement('i');
        dot.style.cssText = `width:6px;height:6px;border-radius:2px;background:${col};display:inline-block;`;
        const lbl = document.createElement('span');
        lbl.textContent = txt;
        span.appendChild(dot);
        span.appendChild(lbl);
        pillsEl.appendChild(span);
      }
    }

    if (donut) {
      const r = 22;
      const circ = 2 * Math.PI * r;
      const slices = [];
      const bgCircle = createSvgEl('circle', {
        cx: '32', cy: '32', r: String(r), fill: 'none',
        stroke: 'rgba(148,163,184,0.22)', 'stroke-width': '8'
      });
      if (bgCircle) slices.push(bgCircle);
      if (sumStages > 0) {
        let offsetAcc = 0;
        for (const [col, p] of [['#FB923C', ttftPct], ['#A855F7', streamPct], ['#10B981', toolPct]]) {
          if (p <= 0) continue;
          const dashLen = (p / 100) * circ;
          const arc = createSvgEl('circle', {
            cx: '32', cy: '32', r: String(r), fill: 'none',
            stroke: col, 'stroke-width': '8',
            'stroke-dasharray': `${dashLen.toFixed(2)} ${circ.toFixed(2)}`,
            'stroke-dashoffset': (-offsetAcc).toFixed(2),
            transform: 'rotate(-90 32 32)'
          });
          if (arc) slices.push(arc);
          offsetAcc += dashLen;
        }
      }
      const centerText = createSvgEl('text', {
        x: '32', y: '35', 'text-anchor': 'middle',
        fill: 'var(--ag-text-primary, #ececef)', 'font-size': '10', 'font-weight': '600'
      });
      if (centerText) {
        centerText.textContent = wallSec > 0 ? (wallSec >= 60 ? `${Math.round(wallSec)}s` : `${Number(wallSec.toFixed(1))}s`) : '—';
        slices.push(centerText);
      }
      if (typeof donut.replaceChildren === 'function') donut.replaceChildren(...slices);
      else {
        donut.innerHTML = '';
        slices.forEach(s => donut.appendChild?.(s));
      }
    }

    if (tsNoteEl) {
      tsNoteEl.textContent = t('session.timing.missingTsNote');
      tsNoteEl.hidden = false;
    }
  }

  function getContextUsageThresholds() {
    return {
      warnThreshold: state.customWarnThreshold ?? 75,
      dangerThreshold: state.customDangerThreshold ?? 90
    };
  }

  /**
   * 阈值与分档的唯一来源：顶栏进度条与「会话总览与关键指标」#ctx-ov-pct-summary 共用。
   * 6 档：unknown（无数据） / safe <warn / moderate >=50 / warn >=warnThreshold / danger >=dangerThreshold / full >=100
   */
  const CONTEXT_USAGE_TIERS = ['unknown', 'safe', 'moderate', 'warn', 'danger', 'full'];

  function computeContextUsageTier(rawPct, thresholds = null, opts = {}) {
    const { warnThreshold, dangerThreshold } = thresholds || getContextUsageThresholds();
    if (opts.exceeded === true) return 'full';
    const pct = Number(rawPct);
    if (rawPct === null || rawPct === undefined || !Number.isFinite(pct)) return 'unknown';
    if (opts.limitValid === false) return 'unknown';
    if (pct >= 100) return 'full';
    if (pct >= Number(dangerThreshold)) return 'danger';
    if (pct >= Number(warnThreshold)) return 'warn';
    if (pct >= 50) return 'moderate';
    return 'safe';
  }

  function renderSessionBentoSections(options = {}) {
    if (!el('ctx-bento-grid')) return;
    const pContext = el('panel');
    const isTest = (typeof process !== 'undefined' && Boolean(process.env?.NODE_TEST_CONTEXT)) ||
      Boolean(state.forceRenderForTest);
    if (!options?.force && !isTest && (!pContext || pContext.hidden || activeContextTab !== 'session' || isContextSettingsView)) return;
    const prevScrollTop = (pContext && typeof pContext.scrollTop === 'number') ? pContext.scrollTop : 0;
    const d = state.latest;
    const session = state.scan?.session || null;
    const { tl, activeCall, baseCall, isPinned, targetStepIndex, compareStepIndex } = resolveSelectedAndBaselineCall();

    // 1. Row 1 会话总览与严格区分口径
    const ovTitle = el('ctx-ov-title');
    if (ovTitle) {
      const titleStr = session?.title || tl?.sessionTitle || (state.route ? state.route.slice(0, 8) : t('session.ov.noTitle'));
      ovTitle.textContent = titleStr || t('session.ov.noTitle');
      ovTitle.title = titleStr || '';
    }
    const ovModel = el('ctx-ov-model');
    if (ovModel) {
      const mName = (activeCall ? formatCallModelTitle(activeCall) : '') || d?.model || '—';
      const eff = activeCall?.effort || d?.effort || '';
      ovModel.textContent = eff && !String(mName).toLowerCase().includes(eff.toLowerCase()) ? `${mName} · ${eff}` : mName;
    }
    const ovTurnStep = el('ctx-ov-turn-step');
    if (ovTurnStep) {
      const turnN = Array.isArray(tl?.turns) && tl.turns.length > 0 ? tl.turns.length : (session?.userMessages ?? 0);
      const stepN = session?.steps ?? activeCall?.stepIndex ?? state.count ?? null;
      ovTurnStep.textContent = stepN != null
        ? t('session.ov.turnsSteps', { turns: turnN || 0, steps: stepN })
        : t('session.ov.turnsOnly', { turns: turnN || 0 });
    }

    const pinnedBanner = el('ctx-ov-pinned-banner');
    const retLatestBtn = el('btn-ctx-return-latest');
    if (retLatestBtn) retLatestBtn.hidden = !isPinned;
    if (pinnedBanner) {
      const lbl = activeCall?.stepIndex != null ? `S${activeCall.stepIndex}` : (state.selectedTrendCallId || '#');
      const pinnedTxt = isPinned ? String(t('session.ov.pinnedTag', { label: lbl }) || '').trim() : '';
      if (pinnedTxt) {
        pinnedBanner.hidden = false;
        pinnedBanner.textContent = pinnedTxt;
      } else {
        pinnedBanner.hidden = true;
        pinnedBanner.textContent = '';
      }
    }

    const activeContextTokens = isPinned && activeCall
      ? (activeCall.contextWindowTokens ?? (activeCall.hasInputCacheFields ? activeCall.totalInputTokens : null))
      : (d?.actual ?? d?.postCompactEstimate ?? d?.estimate ?? null);
    const limitVal = d?.budget || d?.serviceLimit || null;
    const isHostConfirmedWindow = Boolean(d?.serviceLimit || state.hostContextWindowUsage?.limit || (d?.actual != null && d?.budget));
    const limitSourceEl = el('ctx-ov-limit-source');
    if (limitSourceEl) {
      if (limitVal) {
        limitSourceEl.hidden = false;
        limitSourceEl.textContent = isHostConfirmedWindow ? '宿主确认窗口' : '模型默认窗口';
      } else {
        limitSourceEl.hidden = true;
        limitSourceEl.textContent = '';
      }
    }
    const keyLimitEl = el('key-limit');
    if (keyLimitEl && limitVal && !d?.exceeded) {
      keyLimitEl.title = t(isHostConfirmedWindow ? 'session.ov.limitHost' : 'session.ov.limitPref', { val: short(limitVal) });
    }

    const ovCacheEl = el('ctx-ov-cache');
    if (ovCacheEl) {
      const stepHitTxt = activeCall ? formatCallCachePctText(activeCall) : '—';
      let cumHitTxt = '—';
      if (tl?.cacheSummary) {
        if (tl.cacheSummary.cacheStatus === 'zero_input') cumHitTxt = '0%';
        else if (tl.cacheSummary.cacheStatus !== 'missing' && tl.cacheSummary.cacheReadPct != null) cumHitTxt = `${tl.cacheSummary.cacheReadPct}%`;
      }
      ovCacheEl.textContent = `${stepHitTxt} / ${cumHitTxt}`;
    }

    const ovTotalEl = el('ctx-ov-total');
    if (ovTotalEl) {
      const cumTot = tl?.sessionTokenTotals?.totalTokens ?? (Array.isArray(state.sessionCalls) && state.sessionCalls.length
        ? state.sessionCalls.reduce((s, c) => s + Number(c?.totalTokens || 0), 0)
        : null);
      ovTotalEl.textContent = cumTot != null && cumTot > 0 ? short(cumTot) : (cumTot === 0 && tl?.totalCalls > 0 ? '0' : '—');
    }

    // 2. Row 2 Left: 双轨进度条与组成图例
    const effSession = buildEffectiveSessionForComposition();
    const targetSummaryForComp = {
      actual: activeContextTokens,
      budget: limitVal
    };
    const breakdown = (effSession && typeof buildSessionCompositionBreakdown === 'function')
      ? buildSessionCompositionBreakdown(effSession, targetSummaryForComp, {
        targetStepIndex: isPinned ? targetStepIndex : null,
        compareStepIndex: isPinned ? compareStepIndex : null,
        budgetTokens: limitVal
      })
      : null;

    const mainSegmentsEl = el('ctx-main-segments');
    const mainUnaccEl = el('ctx-main-unaccounted');
    const subCompEl = el('ctx-subtrack-comp');
    const subLabelEl = el('ctx-subtrack-label');
    const keySegTrack = el('key-seg-track');
    const keySegLegend = el('key-seg-legend');
    const compLegendEl = el('ctx-comp-legend');
    const ratioPill = el('ctx-comp-ratio-pill');
    const basisPill = el('ctx-comp-basis-pill');

    const { warnThreshold, dangerThreshold } = getContextUsageThresholds();

    const usedPctRaw = (activeContextTokens != null && limitVal > 0)
      ? (activeContextTokens / limitVal) * 100
      : ((d?.percent != null && Number.isFinite(Number(d.percent))) ? Number(d.percent) : null);
    const usedPctForBar = usedPctRaw != null ? Math.min(100, Math.max(0, usedPctRaw)) : null;

    let usageTier = 'unknown';
    const isExceeded = Boolean(d?.exceeded) || (usedPctRaw != null && usedPctRaw > 100);
    usageTier = computeContextUsageTier(usedPctRaw, { warnThreshold, dangerThreshold }, {
      exceeded: isExceeded,
      limitValid: limitVal > 0
    });

    const ovPctSummaryEl = el('ctx-ov-pct-summary');
    if (ovPctSummaryEl) {
      ovPctSummaryEl.setAttribute('data-usage-tier', usageTier);
      if (usedPctRaw != null && Number.isFinite(usedPctRaw) && limitVal > 0) {
        const remPct = Math.max(0, 100 - usedPctRaw);
        const tierKey = `session.ov.tier.${usageTier}`;
        ovPctSummaryEl.textContent = usageTier === 'full'
          ? `${usedPctRaw.toFixed(1)}% · ${t(tierKey)}`
          : `${usedPctRaw.toFixed(1)}% · ${t(tierKey, { pct: remPct.toFixed(1) })}`;
      } else {
        ovPctSummaryEl.textContent = '—';
      }
    }

    if (ratioPill) {
      ratioPill.textContent = usedPctForBar != null ? `${usedPctForBar.toFixed(1)}%` : '—';
    }

    const estMid = breakdown?.estimatedTotalMedian || 0;
    const unaccTok = breakdown?.unaccountedTokens || 0;
    if (basisPill) {
      if (activeContextTokens != null && estMid > 0) {
        basisPill.setAttribute('data-basis', 'mixed');
        basisPill.textContent = t('session.dual.basisHostPlusEst', { actual: short(activeContextTokens), est: short(estMid) });
      } else if (estMid > 0) {
        basisPill.setAttribute('data-basis', 'local_estimate');
        basisPill.textContent = t('session.dual.basisEstOnly');
      } else if (activeContextTokens != null) {
        basisPill.setAttribute('data-basis', 'server_usage');
        basisPill.textContent = t('session.dual.basisHostOnly');
      } else {
        basisPill.setAttribute('data-basis', 'empty');
        basisPill.textContent = '—';
      }
    }

    const nonOverlapItems = (breakdown?.items || []).filter(it => !it.overlapped);
    const totalWindowDenom = limitVal > 0 ? limitVal : Math.max(1, activeContextTokens || estMid || 1);
    const usedDenom = Math.max(1, (activeContextTokens != null && activeContextTokens >= estMid) ? activeContextTokens : (estMid + unaccTok));

    if (mainSegmentsEl) {
      mainSegmentsEl.replaceChildren();
      const segs = [];
      let totalMainPct = 0;
      for (const it of nonOverlapItems) {
        if (!it.median || it.median <= 0) continue;
        const wPct = (it.median / totalWindowDenom) * 100;
        totalMainPct += wPct;
        const block = document.createElement('div');
        block.className = 'ctx-seg-block';
        block.setAttribute('data-comp-cat', it.key);
        block.style.width = `${Math.max(0.4, Math.min(100, wPct)).toFixed(2)}%`;
        block.style.background = CTX_COMP_COLOR_MAP[it.key] || '#94a3b8';
        block.title = `${t(`session.comp.cat.${it.key}`)}: ${short(it.median)} (${it.pctOfUsed ?? it.pct}%)`;
        block.addEventListener('mouseenter', () => highlightCompositionCategory(it.key));
        block.addEventListener('mouseleave', () => highlightCompositionCategory(null));
        segs.push(block);
      }
      mainSegmentsEl.style.width = `${Math.min(100, totalMainPct).toFixed(2)}%`;
      for (const b of segs) mainSegmentsEl.appendChild(b);
    }

    if (mainUnaccEl) {
      if (unaccTok > 0 && limitVal > 0) {
        const uPct = Math.min(100, (unaccTok / totalWindowDenom) * 100);
        mainUnaccEl.hidden = false;
        mainUnaccEl.style.width = `${Math.max(0.4, uPct).toFixed(2)}%`;
        mainUnaccEl.title = `${t('session.dual.unaccounted')}: ${short(unaccTok)}`;
      } else {
        mainUnaccEl.hidden = true;
        mainUnaccEl.style.width = '0%';
      }
    }

    // 副轨模式决策：低占用 (<25%) 默认开启「已用构成 100%」，可随时切至「缓存结构」
    const cacheTotalCheck = activeCall ? ((Number(activeCall.inputTokens) || 0) + (Number(activeCall.cacheReadTokens) || 0)) : 0;
    const effSubMode = state.ctxSubtrackMode || ((usedPctForBar !== null && usedPctForBar < 25) ? 'comp' : (cacheTotalCheck > 0 ? 'cache' : 'comp'));
    setPillActive(el('ctx-subtrack-mode-comp'), effSubMode === 'comp');
    setPillActive(el('ctx-subtrack-mode-cache'), effSubMode === 'cache');
    el('ctx-subtrack-mode-comp')?.setAttribute?.('aria-pressed', String(effSubMode === 'comp'));
    el('ctx-subtrack-mode-cache')?.setAttribute?.('aria-pressed', String(effSubMode === 'cache'));

    if (effSubMode === 'cache') {
      if (subLabelEl) subLabelEl.textContent = t('session.dual.subTitleCache');
      if (subCompEl) subCompEl.hidden = true;
      if (compLegendEl) compLegendEl.hidden = true;
      if (keySegTrack) keySegTrack.hidden = false;
      if (keySegLegend) keySegLegend.hidden = false;
      const segCall = activeCall || {};
      const segInfo = typeof computeContextSegments === 'function'
        ? computeContextSegments({
          inputTokens: segCall.inputTokens ?? 0,
          cacheCreationInputTokens: segCall.cacheCreationInputTokens ?? segCall.cache_creation_input_tokens ?? null,
          cacheReadTokens: segCall.cacheReadTokens ?? segCall.cacheTokens ?? 0,
          outputTokens: segCall.outputTokens ?? 0,
          actual: activeContextTokens ?? segCall.totalTokens ?? 0
        }, limitVal || 0)
        : null;
      if (segInfo && segInfo.usedTokens > 0) {
        if (el('key-seg-fresh')) el('key-seg-fresh').style.width = `${segInfo.freshPct}%`;
        if (el('key-seg-cache-write')) el('key-seg-cache-write').style.width = `${segInfo.cacheWritePct}%`;
        if (el('key-seg-cache-read')) el('key-seg-cache-read').style.width = `${segInfo.cacheReadPct}%`;
        if (keySegLegend) {
          keySegLegend.replaceChildren();
          const addLeg = (cHex, txt) => {
            const sp = document.createElement('span');
            sp.className = 'key-seg-legend-item';
            if (cHex) {
              const sw = document.createElement('i');
              sw.className = 'key-seg-swatch';
              sw.style.background = cHex;
              sp.appendChild(sw);
            }
            const tSpan = document.createElement('span');
            tSpan.textContent = txt;
            sp.appendChild(tSpan);
            keySegLegend.appendChild(sp);
          };
          addLeg('#38bdf8', `${t('session.dual.cacheFresh')} ${short(segInfo.freshInputTokens)}`);
          if (segInfo.hasCacheWrite && segInfo.cacheWriteTokens > 0) addLeg('#f59e0b', `${t('session.dual.cacheWrite')} ${short(segInfo.cacheWriteTokens)}`);
          addLeg('#34d399', `${t('session.dual.cacheRead')} ${short(segInfo.cacheReadTokens)}`);
        }
      } else if (keySegTrack) {
        keySegTrack.hidden = true;
      }
    } else {
      if (subLabelEl) subLabelEl.textContent = t('session.dual.subTitleComp');
      if (keySegTrack) keySegTrack.hidden = true;
      if (keySegLegend) keySegLegend.hidden = true;
      if (subCompEl) {
        subCompEl.hidden = false;
        subCompEl.replaceChildren();
        for (const it of nonOverlapItems) {
          if (!it.median || it.median <= 0) continue;
          const part = document.createElement('div');
          part.className = 'ctx-seg-block';
          part.setAttribute('data-comp-cat', it.key);
          part.style.width = `${Math.max(1, (it.median / usedDenom) * 100).toFixed(2)}%`;
          part.style.background = CTX_COMP_COLOR_MAP[it.key] || '#94a3b8';
          part.title = `${t(`session.comp.cat.${it.key}`)}: ${short(it.median)} (${it.pctOfUsed}%)`;
          part.addEventListener('mouseenter', () => highlightCompositionCategory(it.key));
          part.addEventListener('mouseleave', () => highlightCompositionCategory(null));
          subCompEl.appendChild(part);
        }
        if (unaccTok > 0) {
          const uPart = document.createElement('div');
          uPart.className = 'ctx-main-unaccounted';
          uPart.style.width = `${Math.max(1, (unaccTok / usedDenom) * 100).toFixed(2)}%`;
          uPart.title = `${t('session.dual.unaccounted')}: ${short(unaccTok)}`;
          subCompEl.appendChild(uPart);
        }
      }
      if (compLegendEl) {
        compLegendEl.hidden = false;
        compLegendEl.replaceChildren();
        const nonZeroList = [];
        const zeroList = [];
        for (const it of (breakdown?.items || [])) {
          if (it.median > 0 || it.chars > 0 || it.count > 0) nonZeroList.push(it);
          else zeroList.push(it);
        }
        const toShow = state.ctxZerosExpanded ? [...nonZeroList, ...zeroList] : nonZeroList;
        for (const it of toShow) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ctx-comp-leg-item';
          btn.setAttribute('data-comp-cat', it.key);
          const left = document.createElement('span');
          left.className = 'ctx-comp-leg-left';
          const dot = document.createElement('i');
          dot.className = 'key-seg-swatch';
          dot.style.background = CTX_COMP_COLOR_MAP[it.key] || '#94a3b8';
          const lbl = document.createElement('span');
          lbl.textContent = t(`session.comp.cat.${it.key}`);
          left.appendChild(dot);
          left.appendChild(lbl);

          const val = document.createElement('span');
          val.className = 'ctx-comp-leg-val';
          val.textContent = it.median > 0 ? `${short(it.median)} · ${it.pctOfUsed}%` : '0';

          btn.appendChild(left);
          btn.appendChild(val);
          btn.addEventListener('mouseenter', () => highlightCompositionCategory(it.key));
          btn.addEventListener('mouseleave', () => highlightCompositionCategory(null));
          compLegendEl.appendChild(btn);
        }
        if (unaccTok > 0) {
          const uBtn = document.createElement('button');
          uBtn.type = 'button';
          uBtn.className = 'ctx-comp-leg-item';
          uBtn.title = t('session.dual.unaccountedTip');
          const uPct = usedDenom > 0 ? Math.round((unaccTok / usedDenom) * 1000) / 10 : 0;
          const uLeft = document.createElement('span');
          uLeft.className = 'ctx-comp-leg-left';
          const uDot = document.createElement('i');
          uDot.className = 'key-seg-swatch';
          uDot.style.background = 'repeating-linear-gradient(-45deg, #94a3b8, #94a3b8 2px, transparent 2px, transparent 4px)';
          const uLbl = document.createElement('span');
          uLbl.textContent = t('session.dual.unaccounted');
          uLeft.appendChild(uDot);
          uLeft.appendChild(uLbl);
          const uVal = document.createElement('span');
          uVal.className = 'ctx-comp-leg-val';
          uVal.textContent = `${short(unaccTok)} · ${uPct}%`;
          uBtn.appendChild(uLeft);
          uBtn.appendChild(uVal);
          compLegendEl.appendChild(uBtn);
        }
        if (zeroList.length > 0) {
          const zBtn = document.createElement('button');
          zBtn.type = 'button';
          zBtn.id = 'btn-ctx-legend-zeros';
          zBtn.className = 'ctx-comp-zeros-btn';
          zBtn.textContent = state.ctxZerosExpanded ? t('session.dual.zerosHide') : t('session.dual.zerosBtn', { n: zeroList.length });
          zBtn.addEventListener('click', () => {
            state.ctxZerosExpanded = !state.ctxZerosExpanded;
            renderSessionBentoSections();
          });
          compLegendEl.appendChild(zBtn);
        }
      }
    }

    // 3. Row 2 Right: 耗时并发图表
    renderTimingSummaryCardVisual(tl);

    // 4. Row 3 Left: 选中步骤详情与前一轮/前一步比较
    const stepCardTitleEl = el('latest-call-card-title');
    if (stepCardTitleEl) {
      stepCardTitleEl.textContent = isPinned ? t('session.stepCard.titlePinned') : t('session.stepCard.titleLatest');
    }
    setPillActive(el('btn-ctx-cmp-step'), state.ctxCompareBase !== 'prev_turn');
    setPillActive(el('btn-ctx-cmp-turn'), state.ctxCompareBase === 'prev_turn');
    const cmpSummaryEl = el('ctx-step-compare-summary');
    if (cmpSummaryEl) {
      if (activeCall && baseCall) {
        const aCtx = activeCall.contextWindowTokens ?? activeCall.totalInputTokens ?? null;
        const bCtx = baseCall.contextWindowTokens ?? baseCall.totalInputTokens ?? null;
        const ctxDelta = (aCtx != null && bCtx != null) ? aCtx - bCtx : null;
        const outDelta = (activeCall.outputTokens != null && baseCall.outputTokens != null) ? (activeCall.outputTokens - baseCall.outputTokens) : null;
        const baseTag = baseCall.stepIndex != null ? `S${baseCall.stepIndex}` : (baseCall.turnIndex != null ? `T${baseCall.turnIndex}` : '#');
        const parts = [`vs ${baseTag}`];
        if (ctxDelta !== null) parts.push(`ΔCtx ${ctxDelta > 0 ? '+' : ''}${short(ctxDelta)}`);
        if (outDelta !== null) parts.push(`ΔOut ${outDelta > 0 ? '+' : ''}${short(outDelta)}`);
        if (activeCall.cacheReadPct != null && baseCall.cacheReadPct != null) {
          const cDiff = Math.round((activeCall.cacheReadPct - baseCall.cacheReadPct) * 10) / 10;
          parts.push(`ΔCache ${cDiff > 0 ? '+' : ''}${cDiff}%`);
        }
        cmpSummaryEl.hidden = false;
        cmpSummaryEl.textContent = parts.join(' · ');
      } else {
        cmpSummaryEl.hidden = true;
        cmpSummaryEl.textContent = '';
      }
    }

    // 5. Token 构成与缓存命中摘要
    renderTokenBreakdownWidget(tl, activeCall);
  }

  function formatTrendInspectText(pt) {
    if (!pt) return t('session.trend.inspectHint');
    const deltaStr = pt.deltaTokens != null
      ? `${pt.deltaTokens > 0 ? '+' : ''}${short(pt.deltaTokens)}`
      : '—';
    const modelStr = pt.modelLabel ? ` · ${pt.modelLabel}` : '';
    const estMark = pt.isEstimated ? ` [${t('session.trend.basisEstimate')}]` : '';
    return t('session.trend.inspectFmt', {
      label: pt.label || `#${(pt.index || 0) + 1}`,
      total: short(pt.totalContextTokens || 0),
      delta: deltaStr,
      inp: short(pt.freshInputTokens || 0),
      cap: short(pt.cacheReadTokens || 0),
      model: `${modelStr}${estMark}`
    });
  }

  function renderContextTrendCard(options = {}) {
    const card = el('ctx-trend-card');
    if (!card) return;
    const pContext = el('panel');
    const isTest = (typeof process !== 'undefined' && Boolean(process.env?.NODE_TEST_CONTEXT)) ||
      Boolean(state.forceRenderForTest);
    if (!options?.force && !isTest && (!pContext || pContext.hidden || activeContextTab !== 'session' || isContextSettingsView)) return;
    syncTrendControlButtons();
    const svg = el('ctx-trend-svg');
    const emptyEl = el('ctx-trend-empty');
    const badgeEl = el('ctx-trend-basis-badge');
    const truncEl = el('ctx-trend-trunc-note');
    const legendEl = el('ctx-trend-legend');
    const inspectEl = el('ctx-trend-inspect');

    const timelineSrc = resolveTrendTimelineSource();
    const fallbackEst = (state.latest?.actual == null && Number(state.latest?.estimate) > 0)
      ? Number(state.latest.estimate)
      : (state.scan?.session?.total?.low > 0 && state.latest?.actual == null ? Number(state.scan.session.total.low) : null);
    const series = typeof buildContextTrendSeries === 'function'
      ? buildContextTrendSeries(timelineSrc, {
        mode: state.contextTrendMode,
        granularity: state.contextTrendGranularity,
        compressAll: Boolean(state.trendCompressAll),
        contextChangeEvents: timelineSrc?.contextChangeEvents || [],
        maxPoints: 40,
        fallbackEstimateTokens: fallbackEst,
        fallbackModelLabel: state.latest?.model || ''
      })
      : { points: [], totalPoints: 0, truncatedCount: 0, basis: 'empty', maxTotalTokens: 0, maxAbsDeltaTokens: 0 };
    state.lastTrendSeries = series;

    if (badgeEl) {
      badgeEl.setAttribute?.('data-basis', series.basis || 'empty');
      if (series.basis === 'local_estimate') badgeEl.textContent = t('session.trend.basisEstimate');
      else if (series.basis === 'mixed') badgeEl.textContent = t('session.trend.basisMixed');
      else if (series.basis === 'server_usage') badgeEl.textContent = t('session.trend.basisServer');
      else badgeEl.textContent = '—';
    }
    if (truncEl) {
      if (series.truncatedCount > 0) {
        truncEl.hidden = false;
        truncEl.textContent = t('session.trend.truncatedNote', { shown: series.points.length, total: series.totalPoints });
      } else {
        truncEl.hidden = true;
        truncEl.textContent = '';
      }
    }
    if (legendEl) {
      legendEl.replaceChildren?.();
      const addLegend = (color, labelText) => {
        const span = document.createElement('span');
        const dot = document.createElement('span');
        dot.className = 'ctx-trend-legend-dot';
        dot.style.background = color;
        span.appendChild(dot);
        const lblSpan = document.createElement('span');
        lblSpan.textContent = labelText;
        span.appendChild(lblSpan);
        legendEl.appendChild(span);
      };
      if (series.mode === 'delta') {
        addLegend('#10B981', t('session.trend.legendDeltaPos'));
        addLegend('#FB923C', t('session.trend.legendDeltaNeg'));
      } else {
        addLegend('#10B981', t('session.trend.legendInput'));
        addLegend('#FB923C', t('session.trend.legendCache'));
      }
    }

    const pillEl = el('ctx-trend-pill');
    const pts = Array.isArray(series.points) ? series.points : [];
    if (!pts.length) {
      if (emptyEl) emptyEl.hidden = false;
      if (pillEl) pillEl.hidden = true;
      if (svg) {
        if (typeof svg.replaceChildren === 'function') svg.replaceChildren();
        else svg.innerHTML = '';
        svg.style.display = 'none';
      }
      if (inspectEl) inspectEl.textContent = t('session.trend.inspectHint');
      if (typeof renderTrendPulseExtras === 'function') renderTrendPulseExtras(series, pts, svg, timelineSrc, { displayPt: null });
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (svg) svg.style.display = 'block';

    let selectedPt = null;
    if (state.selectedTrendCallId) {
      selectedPt = pts.find(p => (p.callId && p.callId === state.selectedTrendCallId) || (p.stepIndex != null && `step:${p.stepIndex}` === state.selectedTrendCallId) || String(p.index) === String(state.selectedTrendCallId)) || null;
    }
    if (!selectedPt && state.pinnedCallRecord) {
      const pCid = state.pinnedCallRecord.callId;
      const pStep = state.pinnedCallRecord.stepIndex;
      selectedPt = pts.find(p => (pCid && p.callId === pCid) || (pStep != null && p.stepIndex === pStep)) || null;
    }
    const displayPt = selectedPt || pts[pts.length - 1];
    if (inspectEl) {
      inspectEl.textContent = formatTrendInspectText(displayPt);
    }
    if (pillEl) {
      const pillDelta = displayPt?.deltaTokens != null ? ` · Δ${displayPt.deltaTokens > 0 ? '+' : ''}${short(displayPt.deltaTokens)}` : '';
      pillEl.hidden = false;
      pillEl.textContent = `${displayPt?.label || `#${(displayPt?.index || 0) + 1}`} · ${short(displayPt?.totalContextTokens || 0)}${pillDelta}`;
    }
    if (!svg) return;

    const panelWrapW = el('ctx-trend-chart-wrap')?.clientWidth || 0;
    const tierDefaultW = state.ctxWidthTier === 'wide' ? 620 : (state.ctxWidthTier === 'medium' ? 480 : 360);
    const width = Math.max(320, Math.min(760, panelWrapW > 180 ? panelWrapW : tierDefaultW));
    const height = state.ctxWidthTier === 'wide' ? 128 : 114;
    const padL = 40;
    const padR = 12;
    const padT = 14;
    const padB = 20;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    svg.setAttribute?.('viewBox', `0 0 ${width} ${height}`);

    const nodes = [];
    const slotW = plotW / Math.max(1, pts.length);
    const barW = Math.max(3, Math.min(20, slotW * 0.66));

    const bindTrendPointEvents = (node, pt) => {
      if (!node) return;
      const onPick = () => {
        state.selectedTrendCallId = pt.callId || (pt.stepIndex != null ? `step:${pt.stepIndex}` : String(pt.index));
        if (inspectEl) inspectEl.textContent = formatTrendInspectText(pt);
        const matched = findMatchingCallForTrendPoint(timelineSrc, pt);
        if (matched) {
          state.pinnedCallRecord = matched;
          state.latestCallDetailOpen = true;
          renderLatestCallCard({ fromUserAction: true, skipAnim: true });
          renderSessionTimeline();
        }
        renderContextTrendCard();
        renderSessionBentoSections();
      };
      node.addEventListener?.('click', onPick);
      node.addEventListener?.('mouseenter', () => {
        if (typeof handleTrendPointHover === 'function') handleTrendPointHover(pt, timelineSrc);
        else if (inspectEl) inspectEl.textContent = formatTrendInspectText(pt);
      });
    };

    if (series.mode === 'delta') {
      const posMax = Math.max(0, ...pts.map(p => (p.deltaTokens != null && p.deltaTokens > 0) ? p.deltaTokens : 0));
      const negMax = Math.max(0, ...pts.map(p => (p.deltaTokens != null && p.deltaTokens < 0) ? Math.abs(p.deltaTokens) : 0));
      const span = Math.max(1000, posMax + negMax);
      let zeroY = padT + plotH;
      if (posMax > 0 && negMax > 0) {
        zeroY = Math.max(padT + 14, Math.min(padT + plotH - 14, padT + (posMax / span) * plotH));
      } else if (negMax > 0 && posMax === 0) {
        zeroY = padT + 6;
      }
      const zeroLine = createSvgEl('line', {
        x1: padL, y1: zeroY.toFixed(1), x2: width - padR, y2: zeroY.toFixed(1),
        stroke: 'rgba(148,163,184,0.45)', 'stroke-width': 1, 'stroke-dasharray': '3 2'
      });
      const zeroLbl = createSvgEl('text', {
        x: padL - 4, y: (zeroY + 3).toFixed(1), 'text-anchor': 'end',
        fill: 'var(--ag-text-muted, #8a8a94)', 'font-size': '9'
      });
      if (zeroLbl) zeroLbl.textContent = '0';
      if (posMax > 0) {
        const topLbl = createSvgEl('text', {
          x: padL - 4, y: (padT + 7).toFixed(1), 'text-anchor': 'end',
          fill: '#34d399', 'font-size': '9'
        });
        if (topLbl) topLbl.textContent = `+${short(posMax)}`;
        if (topLbl) nodes.push(topLbl);
      }
      if (negMax > 0) {
        const botLbl = createSvgEl('text', {
          x: padL - 4, y: (padT + plotH).toFixed(1), 'text-anchor': 'end',
          fill: '#f59e0b', 'font-size': '9'
        });
        if (botLbl) botLbl.textContent = `-${short(negMax)}`;
        if (botLbl) nodes.push(botLbl);
      }
      if (zeroLine) nodes.push(zeroLine);
      if (zeroLbl) nodes.push(zeroLbl);

      pts.forEach((pt, i) => {
        const cx = padL + (i + 0.5) * slotW;
        const bx = cx - barW / 2;
        const dVal = pt.deltaTokens;
        const upH = zeroY - padT;
        const dnH = (padT + plotH) - zeroY;
        let by = zeroY - 2;
        let bh = 2;
        let fill = 'rgba(148,163,184,0.45)';
        if (dVal != null && dVal > 0 && posMax > 0) {
          bh = Math.max(2, (dVal / posMax) * upH);
          by = zeroY - bh;
          fill = pt.isEstimated ? '#fbbf24' : (pt.isMaxJump ? '#22c55e' : '#34d399');
        } else if (dVal != null && dVal < 0 && negMax > 0) {
          bh = Math.max(2, (Math.abs(dVal) / negMax) * dnH);
          by = zeroY;
          fill = '#f59e0b';
        }
        const isSel = selectedPt === pt;
        const bar = createSvgEl('rect', {
          x: bx.toFixed(1), y: by.toFixed(1), width: barW.toFixed(1), height: bh.toFixed(1), rx: 1.5,
          fill,
          stroke: (isSel || pt.isMaxJump) ? '#ffffff' : 'none',
          'stroke-width': isSel ? 1.4 : (pt.isMaxJump ? 0.9 : 0),
          'data-trend-index': String(pt.index),
          'data-step-index': pt.stepIndex != null ? String(pt.stepIndex) : '',
          class: 'ctx-trend-bar'
        });
        const hit = createSvgEl('rect', {
          x: (padL + i * slotW).toFixed(1), y: padT, width: slotW.toFixed(1), height: plotH,
          fill: 'transparent', style: 'cursor:pointer',
          'data-trend-index': String(pt.index),
          'data-step-index': pt.stepIndex != null ? String(pt.stepIndex) : ''
        });
        bindTrendPointEvents(hit, pt);
        bindTrendPointEvents(bar, pt);
        if (bar) nodes.push(bar);
        if (hit) nodes.push(hit);
      });
    } else {
      const maxVal = Math.max(1000, series.maxTotalTokens || 0);
      [0, 0.5, 1].forEach(r => {
        const y = padT + plotH * (1 - r);
        const grid = createSvgEl('line', {
          x1: padL, y1: y.toFixed(1), x2: width - padR, y2: y.toFixed(1),
          stroke: 'rgba(148,163,184,0.18)', 'stroke-width': 1
        });
        if (grid) nodes.push(grid);
        if (r === 0 || r === 1) {
          const lbl = createSvgEl('text', {
            x: padL - 4, y: (y + 3).toFixed(1), 'text-anchor': 'end',
            fill: 'var(--ag-text-muted, #8a8a94)', 'font-size': '9'
          });
          if (lbl) {
            lbl.textContent = r === 0 ? '0' : short(maxVal);
            nodes.push(lbl);
          }
        }
      });

      const linePts = [];
      let selectedX = null;
      const baseBottomY = padT + plotH;
      const defs = createSvgEl('defs', {});
      const gradId = 'ctx-mint-area-grad';
      const grad = createSvgEl('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' });
      const stop1 = createSvgEl('stop', { offset: '0%', 'stop-color': '#10B981', 'stop-opacity': '0.26' });
      const stop2 = createSvgEl('stop', { offset: '100%', 'stop-color': '#10B981', 'stop-opacity': '0.02' });
      if (grad && stop1 && stop2 && defs) {
        grad.appendChild?.(stop1);
        grad.appendChild?.(stop2);
        defs.appendChild?.(grad);
        nodes.push(defs);
      }

      pts.forEach((pt, i) => {
        const cx = padL + (i + 0.5) * slotW;
        const bx = cx - Math.max(3, barW * 0.55) / 2;
        const totalH = Math.max(1.5, (pt.totalContextTokens / maxVal) * plotH);
        const topY = baseBottomY - totalH;
        const isSel = displayPt === pt;
        if (isSel) selectedX = cx;
        linePts.push({ x: cx, y: topY, pt, isSel });

        // 甜瓜橙增量/新输入伴随柱
        const incH = pt.deltaTokens > 0
          ? Math.min(totalH, Math.max(2, (pt.deltaTokens / maxVal) * plotH))
          : (pt.freshInputTokens > 0 ? Math.min(totalH, Math.max(2, (pt.freshInputTokens / maxVal) * plotH)) : 0);
        if (incH > 0.5) {
          const rDelta = createSvgEl('rect', {
            x: bx.toFixed(1), y: (baseBottomY - incH).toFixed(1), width: Math.max(3, barW * 0.55).toFixed(1), height: incH.toFixed(1), rx: 1.5,
            fill: pt.isEstimated ? 'rgba(250, 204, 21, 0.45)' : 'rgba(251, 146, 60, 0.58)',
            'data-trend-index': String(pt.index),
            'data-step-index': pt.stepIndex != null ? String(pt.stepIndex) : '',
            class: 'ctx-trend-bar'
          });
          bindTrendPointEvents(rDelta, pt);
          if (rDelta) nodes.push(rDelta);
        }
      });

      if (linePts.length >= 1) {
        // 阶梯状薄荷绿折线与柔和面积填充
        let stepD = `M ${linePts[0].x.toFixed(1)} ${linePts[0].y.toFixed(1)}`;
        for (let idx = 1; idx < linePts.length; idx++) {
          const prev = linePts[idx - 1];
          const cur = linePts[idx];
          stepD += ` H ${cur.x.toFixed(1)} V ${cur.y.toFixed(1)}`;
        }
        if (linePts.length >= 2) {
          const areaD = `${stepD} L ${linePts[linePts.length - 1].x.toFixed(1)} ${baseBottomY.toFixed(1)} L ${linePts[0].x.toFixed(1)} ${baseBottomY.toFixed(1)} Z`;
          const trendArea = createSvgEl('path', {
            d: areaD, fill: `url(#${gradId})`, style: 'pointer-events:none'
          });
          if (trendArea) nodes.push(trendArea);
          const trendLine = createSvgEl('path', {
            d: stepD, fill: 'none', stroke: '#10B981', 'stroke-width': 2, style: 'pointer-events:none'
          });
          if (trendLine) nodes.push(trendLine);
        }
        // 数据点圆点 & 选中点狂欢洋红游标线
        if (selectedX != null) {
          const cursorLine = createSvgEl('line', {
            x1: selectedX.toFixed(1), y1: padT, x2: selectedX.toFixed(1), y2: baseBottomY.toFixed(1),
            stroke: '#E11D74', 'stroke-width': 1.5, 'stroke-dasharray': '3 2', style: 'pointer-events:none'
          });
          if (cursorLine) nodes.push(cursorLine);
        }
        linePts.forEach((lp, i) => {
          const pt = lp.pt;
          const dot = createSvgEl('circle', {
            cx: lp.x.toFixed(1), cy: lp.y.toFixed(1), r: lp.isSel ? '3.8' : '2.2',
            fill: lp.isSel ? '#E11D74' : '#10B981',
            stroke: lp.isSel ? '#ffffff' : 'none',
            'stroke-width': lp.isSel ? '1.3' : '0',
            'data-trend-index': String(pt.index),
            'data-step-index': pt.stepIndex != null ? String(pt.stepIndex) : '',
            class: 'ctx-trend-bar'
          });
          const hit = createSvgEl('rect', {
            x: (padL + i * slotW).toFixed(1), y: padT, width: slotW.toFixed(1), height: plotH,
            fill: 'transparent', style: 'cursor:pointer',
            'data-trend-index': String(pt.index),
            'data-step-index': pt.stepIndex != null ? String(pt.stepIndex) : ''
          });
          bindTrendPointEvents(hit, pt);
          bindTrendPointEvents(dot, pt);
          if (dot) nodes.push(dot);
          if (hit) nodes.push(hit);
        });
      }
    }

    // 仅在有证据的上下文变化事件对应步骤位置绘制金合欢黄事件菱形标点 (支持点击追踪)
    const evList = Array.isArray(timelineSrc?.contextChangeEvents) ? timelineSrc.contextChangeEvents : [];
    if (evList.length > 0 && pts.length > 0) {
      const evColorMap = {
        compaction: '#FACC15',
        prune: '#22E09B',
        inject: '#F472B6',
        model: '#10B981',
        mode: '#A855F7',
        unknown_drop: '#FB923C'
      };
      for (const ev of evList) {
        const ptIdx = pts.findIndex(p =>
          (ev.callId && p.callId === ev.callId)
          || (ev.stepIndex != null && Number(p.stepIndex) === Number(ev.stepIndex))
          || (ev.turnIndex != null && Number(p.turnIndex) === Number(ev.turnIndex))
        );
        if (ptIdx < 0) continue;
        const cx = padL + (ptIdx + 0.5) * slotW;
        const evDot = createSvgEl('circle', {
          cx: cx.toFixed(1), cy: '7', r: '3.2',
          fill: evColorMap[ev.type] || '#FACC15',
          stroke: 'var(--ctx-ck-card, #151517)', 'stroke-width': '1',
          style: 'cursor:pointer', 'data-event-type': ev.type
        });
        if (evDot) {
          evDot.addEventListener?.('click', () => jumpToStepOrTurn({ stepIndex: ev.stepIndex, turnIndex: ev.turnIndex, callId: ev.callId }));
          nodes.push(evDot);
        }
      }
    }

    const firstX = createSvgEl('text', { x: padL, y: height - 5, fill: 'var(--ag-text-muted, #8a8a94)', 'font-size': '9' });
    if (firstX) {
      firstX.textContent = pts[0].label || '#1';
      nodes.push(firstX);
    }
    if (pts.length > 1) {
      const lastX = createSvgEl('text', { x: width - padR, y: height - 5, 'text-anchor': 'end', fill: 'var(--ag-text-muted, #8a8a94)', 'font-size': '9' });
      if (lastX) {
        lastX.textContent = pts[pts.length - 1].label || `#${pts.length}`;
        nodes.push(lastX);
      }
    }

    if (typeof svg.replaceChildren === 'function') svg.replaceChildren(...nodes);
    else {
      svg.innerHTML = '';
      nodes.forEach(n => svg.appendChild?.(n));
    }
    if (typeof renderTrendPulseExtras === 'function') {
      renderTrendPulseExtras(series, pts, svg, timelineSrc, { width, height, padL, padR, padT, padB, plotW, plotH, slotW, displayPt });
    }
  }

  function renderSessionTimeline() {
    const drawer = el('session-timeline-drawer');
    const toggleBtn = el('btn-session-history-toggle');
    if (toggleBtn) {
      toggleBtn.textContent = state.historyDrawerOpen ? t('session.timeline.hideHistory') : t('session.timeline.viewHistory');
      toggleBtn.setAttribute?.('aria-expanded', state.historyDrawerOpen ? 'true' : 'false');
    }
    if (!drawer) return;
    drawer.style.display = state.historyDrawerOpen ? 'flex' : 'none';
    if (!state.historyDrawerOpen) return;

    const sumEl = el('session-timeline-summary');
    const listEl = el('session-timeline-list');
    const insightBodyEl = el('session-timeline-insight-body');
    const insightBarEl = el('timeline-insight-bar');
    const unlinkedEl = el('session-timeline-unlinked');
    const moreWrap = el('session-timeline-more-wrap');
    const moreBtn = el('btn-timeline-load-more');

    syncTimelineSortAndDeltaUi();
    if (insightBarEl) {
      insightBarEl.querySelectorAll?.('.tl-tab-btn').forEach(btn => {
        const isAct = btn.getAttribute('data-tl-tab') === (state.timelineInsightTab || 'turns');
        btn.classList.toggle('active', isAct);
        btn.setAttribute?.('aria-selected', isAct ? 'true' : 'false');
      });
    }

    if (state.timelineLoading && !state.sessionTimeline) {
      if (sumEl) sumEl.textContent = t('session.timeline.loading');
      if (listEl) { listEl.hidden = false; listEl.replaceChildren(); }
      if (insightBodyEl) { insightBodyEl.hidden = true; insightBodyEl.replaceChildren(); }
      if (unlinkedEl) unlinkedEl.hidden = true;
      if (moreWrap) moreWrap.hidden = true;
      return;
    }

    const tl = state.sessionTimeline;
    const eventsEl = el('session-timeline-events');
    if (!tl || (!tl.turns?.length && !tl.unlinkedSubagentCalls?.length && !tl.contextChangeEvents?.length)) {
      if (sumEl) sumEl.textContent = state.timelineError ? translateBackendText(state.timelineError) : t('session.timeline.empty');
      if (eventsEl) { eventsEl.hidden = true; eventsEl.replaceChildren(); }
      if (listEl) { listEl.hidden = false; listEl.replaceChildren(); }
      if (insightBodyEl) { insightBodyEl.hidden = true; insightBodyEl.replaceChildren(); }
      if (unlinkedEl) unlinkedEl.hidden = true;
      if (moreWrap) moreWrap.hidden = true;
      return;
    }

    const ctxEvents = Array.isArray(tl.contextChangeEvents) ? tl.contextChangeEvents : [];
    if (eventsEl) {
      eventsEl.replaceChildren();
      if (ctxEvents.length > 0) {
        eventsEl.hidden = false;
        const evTitle = document.createElement('div');
        evTitle.className = 'timeline-context-events-title';
        evTitle.textContent = t('session.timeline.eventsTitle', { n: ctxEvents.length });
        const evList = document.createElement('div');
        evList.className = 'timeline-context-events-list';
        for (const ev of ctxEvents) {
          const evRow = document.createElement('div');
          evRow.className = 'timeline-event-row is-clickable';
          const leftBox = document.createElement('div');
          leftBox.className = 'timeline-event-left';
          const badge = document.createElement('span');
          const safeType = ['compaction', 'prune', 'inject', 'model', 'mode', 'unknown_drop'].includes(ev.type) ? ev.type : 'inject';
          badge.className = `timeline-event-badge is-${safeType}`;
          badge.textContent = t(`session.timeline.event.${safeType}`);
          const detailEl = document.createElement('span');
          detailEl.className = 'timeline-event-detail';
          const turnPart = ev.turnIndex != null ? `T${ev.turnIndex} ` : '';
          const stepPart = Number.isInteger(ev.stepIndex) && ev.stepIndex >= 0 ? `#${ev.stepIndex} ` : '';
          const srcPart = ev.source ? ` [${ev.source}]` : '';
          const rawDesc = ev.type === 'unknown_drop' ? t('session.timeline.event.unknown_drop') : (ev.detail || '');
          detailEl.textContent = `${turnPart}${stepPart}${rawDesc}${srcPart}`.trim() || badge.textContent;
          leftBox.appendChild(badge);
          leftBox.appendChild(detailEl);

          const tokEl = document.createElement('span');
          tokEl.className = 'timeline-event-tokens';
          const bTxt = ev.beforeTokens != null ? short(ev.beforeTokens) : '—';
          const aTxt = ev.afterTokens != null ? short(ev.afterTokens) : '—';
          const dTxt = ev.deltaTokens != null ? ` (${ev.deltaTokens > 0 ? '+' : ''}${short(ev.deltaTokens)})` : '';
          tokEl.textContent = `${bTxt} → ${aTxt}${dTxt}`;

          evRow.appendChild(leftBox);
          evRow.appendChild(tokEl);
          evRow.addEventListener('click', () => jumpToStepOrTurn({ stepIndex: ev.stepIndex, turnIndex: ev.turnIndex, callId: ev.callId, timelineTab: 'turns' }));
          evList.appendChild(evRow);
        }
        eventsEl.appendChild(evTitle);
        eventsEl.appendChild(evList);
      } else {
        eventsEl.hidden = true;
      }
    }

    const turns = Array.isArray(tl.turns) ? tl.turns : [];
    const cacheText = tl.cacheSummary && tl.cacheSummary.cacheStatus !== 'missing'
      ? (tl.cacheSummary.cacheStatus === 'zero_input' ? t('session.latestCall.naVal') : `${tl.cacheSummary.cacheReadPct}%`)
      : t('session.latestCall.unknownVal');
    if (sumEl) {
      sumEl.replaceChildren();
      const sLine = document.createElement('div');
      sLine.textContent = t('session.timeline.summary', {
        turns: turns.length,
        calls: tl.totalCalls || 0,
        main: tl.mainCallsCount || 0,
        sub: tl.subagentCallsCount || 0,
        cache: cacheText
      });
      sumEl.appendChild(sLine);
      if (tl.contextDeltaSummary?.latestContextTokens != null) {
        const dSum = tl.contextDeltaSummary;
        const netTxt = dSum.netDeltaTokens != null
          ? `${dSum.netDeltaTokens > 0 ? '+' : ''}${short(dSum.netDeltaTokens)}`
          : '—';
        const dLine = document.createElement('div');
        dLine.style.marginTop = '2px';
        dLine.textContent = t('session.timeline.deltaSummary', {
          net: netTxt,
          init: short(dSum.initialContextTokens || 0),
          latest: short(dSum.latestContextTokens || 0)
        });
        sumEl.appendChild(dLine);
      }
      const noteLine = document.createElement('div');
      noteLine.style.marginTop = '2px';
      noteLine.textContent = t('session.timeline.windowNote');
      sumEl.appendChild(noteLine);
      if (Array.isArray(tl.modelBreakdown) && tl.modelBreakdown.length > 0) {
        const mbWrap = document.createElement('div');
        mbWrap.className = 'timeline-model-breakdown';
        const mbHdr = document.createElement('div');
        mbHdr.className = 'timeline-model-hdr';
        mbHdr.textContent = t('session.timeline.modelBreakdownTitle');
        mbWrap.appendChild(mbHdr);
        for (const mItem of tl.modelBreakdown) {
          const mRow = document.createElement('div');
          mRow.className = 'timeline-model-row';
          const mName = document.createElement('span');
          mName.className = `timeline-model-name${mItem.isUnknown ? ' is-unknown' : ''}`;
          mName.textContent = mItem.isUnknown && !mItem.rawModelId
            ? t('session.timeline.unknownModel')
            : (mItem.modelLabel || mItem.modelKey || t('session.timeline.unknownModel'));
          if (mItem.rawModelId) mName.title = String(mItem.rawModelId);
          const mVal = document.createElement('span');
          mVal.className = 'timeline-model-val';
          mVal.textContent = `${mItem.callCount} · ${short(mItem.totalTokens || 0)} (${mItem.pct ?? 0}%)`;
          mRow.appendChild(mName);
          mRow.appendChild(mVal);
          mbWrap.appendChild(mRow);
        }
        if (tl.sessionTokenTotals) {
          const st = tl.sessionTokenTotals;
          const totLine = document.createElement('div');
          totLine.className = 'timeline-turn-meta';
          totLine.textContent = t('session.timeline.modelTotalsLine', {
            calls: st.callCount || 0,
            total: short(st.totalTokens || 0),
            inp: short(st.inputTokens || 0),
            cap: short(st.cacheReadTokens || 0),
            out: short(st.outputTokens || 0)
          });
          mbWrap.appendChild(totLine);
        }
        sumEl.appendChild(mbWrap);
      }
      if (tl.subagentNote) {
        const dbNoteLine = document.createElement('div');
        dbNoteLine.style.marginTop = '2px';
        dbNoteLine.textContent = t('session.timeline.dbMissingNote', { reason: tl.subagentNote });
        sumEl.appendChild(dbNoteLine);
      }
    }

    const activeInsightTab = state.timelineInsightTab || 'turns';
    if (activeInsightTab !== 'turns') {
      if (listEl) listEl.hidden = true;
      if (moreWrap) moreWrap.hidden = true;
      if (unlinkedEl) unlinkedEl.hidden = true;
      if (insightBodyEl) {
        insightBodyEl.hidden = false;
        renderTimelineInsightTabBody(tl, insightBodyEl);
      }
      return;
    }

    if (insightBodyEl) insightBodyEl.hidden = true;
    if (listEl) {
      listEl.hidden = false;
      const curRouteKey = state.route || '';
      const sameTimelineRoute = state.timelineRenderedRoute === curRouteKey;
      const prevScrollTop = sameTimelineRoute ? Number(listEl.scrollTop || 0) : 0;
      listEl.replaceChildren();
      state.timelineRenderedRoute = curRouteKey;
      const resolveTurnKey = (tObj) => tObj?.turnKey || `turn-${tObj?.turnIndex ?? 'x'}-${tObj?.stepIndex ?? 'na'}`;
      const sortOrder = state.timelineSortOrder || 'newest';
      let descTurns;
      if (sortOrder === 'oldest') {
        descTurns = [...turns];
      } else if (sortOrder === 'delta_desc') {
        const resolveTurnMaxJump = (tObj) => {
          const turnDelta = tObj?.deltaFromPrevTurn != null ? Math.abs(Number(tObj.deltaFromPrevTurn)) : 0;
          const calls = Array.isArray(tObj?.calls) ? tObj.calls : [];
          let callMax = 0;
          for (const c of calls) {
            if (c?.deltaFromPrevStep != null && Number.isFinite(Number(c.deltaFromPrevStep))) {
              const absD = Math.abs(Number(c.deltaFromPrevStep));
              if (absD > callMax) callMax = absD;
            }
          }
          return Math.max(turnDelta, callMax);
        };
        descTurns = [...turns].sort((a, b) => resolveTurnMaxJump(b) - resolveTurnMaxJump(a));
      } else {
        descTurns = [...turns].reverse();
      }
      if (descTurns.length > 0 && state.timelineAutoExpandedRoute !== curRouteKey) {
        state.timelineAutoExpandedRoute = curRouteKey;
        if (state.expandedTurnKeys.size === 0) {
          state.expandedTurnKeys.add(resolveTurnKey(descTurns[0]));
        }
      }
      const limit = Math.max(5, Number(state.timelinePageLimit) || 10);
      const visibleTurns = descTurns.slice(0, limit);

      const createCallRow = (call) => {
        const row = document.createElement('div');
        const isSelected = state.pinnedCallRecord && state.pinnedCallRecord.callId === call.callId;
        row.className = `timeline-call-row${call.agentRole === 'subagent' ? ' is-subagent' : ''}${isSelected ? ' is-selected' : ''}`;
        row.setAttribute('role', 'button');
        row.setAttribute('tabindex', '0');

        const main = document.createElement('div');
        main.className = 'timeline-call-main';
        const roleBadge = document.createElement('span');
        roleBadge.className = `call-agent-badge${call.agentRole === 'subagent' ? ' is-subagent' : (call.attributionConfidence === 'unidentified' ? ' is-unknown' : '')}`;
        roleBadge.textContent = call.agentRole === 'subagent'
          ? (call.subagentType ? `${t('session.latestCall.agentSub')}·${call.subagentType}` : t('session.latestCall.agentSub'))
          : (call.attributionConfidence === 'unidentified' ? t('session.latestCall.agentUnknown') : t('session.latestCall.agentMain'));
        const mName = document.createElement('span');
        mName.className = 'timeline-turn-prompt';
        const baseModelTitle = formatCallModelTitle(call);
        const effortText = call.effort ? String(call.effort).trim() : '';
        const hasEffortParen = effortText && baseModelTitle.trim().toLowerCase().endsWith(`(${effortText.toLowerCase()})`);
        mName.textContent = (effortText && !hasEffortParen) ? `${baseModelTitle} (${effortText})` : baseModelTitle;
        main.appendChild(roleBadge);
        main.appendChild(mName);
        const deltaBadge = createDeltaBadgeEl(call.deltaFromPrevStep, Boolean(call.isMaxContextJump));
        if (deltaBadge) main.appendChild(deltaBadge);

        const stats = document.createElement('div');
        stats.className = 'timeline-call-stats';
        const st = resolveCallStatusDisplay(call);
        if (state.timelineDeltaOnly && call.contextWindowTokens != null) {
          const dVal = call.deltaFromPrevStep;
          const dStr = dVal != null ? `${dVal > 0 ? '+' : ''}${short(dVal)}` : '—';
          stats.textContent = `${formatCallTimeStr(call)} · Δ ${dStr} → ${short(call.contextWindowTokens)} · ${st.text}`;
        } else {
          const inpTxt = call.hasInputCacheFields ? short(call.totalInputTokens) : t('session.latestCall.unknownVal');
          const eTag = (call.eScore != null && call.eGrade) ? ` · ${call.eScore}分(${call.eGrade})` : '';
          stats.textContent = `${formatCallTimeStr(call)} · 入${inpTxt}/出${short(call.outputTokens || 0)} · 缓${formatCallCachePctText(call)}${eTag} · ${st.text}`;
        }

        row.appendChild(main);
        row.appendChild(stats);
        const inspectCall = () => {
          state.pinnedCallRecord = call;
          state.latestCallDetailOpen = true;
          renderLatestCallCard({ fromUserAction: true, skipAnim: false });
          renderSessionTimeline();
        };
        row.addEventListener('click', inspectCall);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inspectCall(); }
        });
        return row;
      };

      for (const turn of visibleTurns) {
        const turnKey = resolveTurnKey(turn);
        const isOpen = state.expandedTurnKeys.has(turnKey);
        const cardEl = document.createElement('div');
        cardEl.className = 'timeline-turn-card';

        const hdrBtn = document.createElement('button');
        hdrBtn.type = 'button';
        hdrBtn.className = 'timeline-turn-hdr';
        hdrBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

        const left = document.createElement('div');
        left.className = 'timeline-turn-left';
        const idxEl = document.createElement('span');
        idxEl.className = 'timeline-turn-idx';
        idxEl.textContent = t('session.timeline.turnLabel', { n: turn.turnIndex });
        const rawTurnPrompt = turn.preview || turn.userPromptPreview || '';
        const promptText = typeof sanitizeTurnPreviewText === 'function' ? sanitizeTurnPreviewText(rawTurnPrompt, 120) : rawTurnPrompt;
        const promptEl = document.createElement('span');
        promptEl.className = 'timeline-turn-prompt';
        promptEl.textContent = promptText || t('session.timeline.turnNoPrompt');
        if (promptText) promptEl.title = promptText;
        left.appendChild(idxEl);
        left.appendChild(promptEl);
        const turnDeltaBadge = createDeltaBadgeEl(turn.deltaFromPrevTurn, false);
        if (turnDeltaBadge) left.appendChild(turnDeltaBadge);

        const metaEl = document.createElement('span');
        metaEl.className = 'timeline-turn-meta';
        if (state.timelineDeltaOnly && turn.lastContextTokens != null) {
          const td = turn.deltaFromPrevTurn;
          metaEl.textContent = `${turn.calls?.length || 0} · ${td != null ? `Δ${td > 0 ? '+' : ''}${short(td)} ` : ''}→ ${short(turn.lastContextTokens)}`;
        } else {
          metaEl.textContent = t('session.timeline.turnSummary', {
            calls: turn.calls?.length || 0,
            inp: short(turn.inputTokens || 0),
            cap: short(turn.cacheReadTokens || 0),
            out: short(turn.outputTokens || 0)
          });
        }

        hdrBtn.appendChild(left);
        hdrBtn.appendChild(metaEl);
        hdrBtn.addEventListener('click', () => {
          if (state.expandedTurnKeys.has(turnKey)) state.expandedTurnKeys.delete(turnKey);
          else state.expandedTurnKeys.add(turnKey);
          renderSessionTimeline();
        });
        cardEl.appendChild(hdrBtn);

        if (isOpen && Array.isArray(turn.calls)) {
          const bodyEl = document.createElement('div');
          bodyEl.className = 'timeline-turn-body';
          for (const call of turn.calls) {
            bodyEl.appendChild(createCallRow(call));
          }
          cardEl.appendChild(bodyEl);
        }
        listEl.appendChild(cardEl);
      }

      if (moreWrap && moreBtn) {
        const remaining = descTurns.length - visibleTurns.length;
        if (remaining > 0) {
          moreWrap.hidden = false;
          moreBtn.textContent = t('session.timeline.loadMore', { n: remaining });
        } else {
          moreWrap.hidden = true;
        }
      }

      if (unlinkedEl) {
        const unlinked = Array.isArray(tl.unlinkedSubagentCalls) ? tl.unlinkedSubagentCalls : [];
        if (unlinked.length > 0) {
          unlinkedEl.hidden = false;
          unlinkedEl.replaceChildren();
          const uTitle = document.createElement('div');
          uTitle.className = 'session-timeline-unlinked-title';
          uTitle.textContent = t('session.timeline.unlinkedTitle', { n: unlinked.length });
          unlinkedEl.appendChild(uTitle);
          for (const uCall of unlinked) {
            unlinkedEl.appendChild(createCallRow(uCall));
          }
        } else {
          unlinkedEl.hidden = true;
          unlinkedEl.replaceChildren();
        }
      }
      if (prevScrollTop > 0) {
        const maxScroll = Math.max(0, (listEl.scrollHeight || 0) - (listEl.clientHeight || 0));
        listEl.scrollTop = maxScroll > 0 ? Math.min(prevScrollTop, maxScroll) : prevScrollTop;
      }
    }
  }

  async function fetchSessionTimeline(id, { force = false } = {}) {
    if (!id || state.disposed || id !== state.route) return null;
    if (!force && state.timelineLoading) return null;
    const seq = ++timelineFetchSeq;
    const gen = state.generation;
    state.timelineLoading = true;
    state.timelineError = '';
    if (state.historyDrawerOpen) renderSessionTimeline();

    try {
      if (timelineFetchController) {
        try { timelineFetchController.abort(); } catch { }
      }
      timelineFetchController = typeof AbortController === 'function' ? new AbortController() : null;
      const liveCalls = Array.isArray(state.sessionCalls) ? state.sessionCalls : [];
      const configs = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
      const hasIpc = typeof window !== 'undefined' && typeof window.contextMeterAPI?.getSessionTimeline === 'function';
      let timelineData = null;

      if (hasIpc || hasLiveHttpBridge()) {
        const out = await callBackendWithPriority({
          ipcCall: hasIpc ? () => window.contextMeterAPI.getSessionTimeline(id, { force, liveCalls, cascadeModelConfigs: configs }) : null,
          liveRoute: '/session-timeline',
          liveBody: { id, force, liveCalls, cascadeModelConfigs: configs },
          liveFetchOpts: timelineFetchController ? { signal: timelineFetchController.signal } : {}
        });
        const res = out?.result;
        if (res?.ok && res.data) {
          timelineData = res.data;
        } else if (res && !res.ok) {
          state.timelineError = res.error || '';
        }
      } else if (typeof groupSessionCallsByTurns === 'function') {
        timelineData = groupSessionCallsByTurns([], liveCalls, { cascadeId: id, cascadeModelConfigs: configs });
      }

      if (gen !== state.generation || seq !== timelineFetchSeq || state.disposed || !sameRouteId(id, state.route)) return null;
      if (timelineData) {
        if (timelineData.cascadeId && UUID_STRICT_RE.test(String(timelineData.cascadeId)) && !sameRouteId(timelineData.cascadeId, state.route)) return null;
        state.sessionTimeline = timelineData;
        state.lastTimelineFetchAt = Date.now();
      }
    } catch (e) {
      if (e?.name !== 'AbortError' && gen === state.generation && !state.disposed && sameRouteId(id, state.route)) {
        state.timelineError = e?.message || String(e || '');
      }
    } finally {
      if (seq === timelineFetchSeq && !state.disposed && sameRouteId(id, state.route)) {
        state.timelineLoading = false;
        if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
        if (typeof renderSessionBentoSections === 'function') renderSessionBentoSections();
        if (state.historyDrawerOpen) renderSessionTimeline();
        renderComposerStatusBar();
        renderTurnFooterStats();
        syncOverflowMenuMetrics?.();
      }
    }
    return state.sessionTimeline;
  }

  function scheduleLatestCallRefresh({ allowTimelineRefresh = false } = {}) {
    if (state.disposed) return;
    if (allowTimelineRefresh && state.historyDrawerOpen && state.route) {
      const latest = resolveLatestSessionCallRecord();
      const sig = buildCallDisplaySignature(latest);
      if (sig && sig !== state.lastTimelineCallSig && Date.now() - state.lastTimelineFetchAt > 1200) {
        state.lastTimelineCallSig = sig;
        void fetchSessionTimeline(state.route);
      }
    }
    renderLatestCallCard();
  }

  // 渲染上下文与全局状态（无论在主页 / 还是会话页 /c/<id>，始终保持插件栏挂载与可用）
  function render() {
    host.hidden = false;
    host.setAttribute('data-has-session', state.route ? 'true' : 'false');
    enforceMarketplaceAvoidance();
    ensureHostDocked();
    renderConversationScopeUI();
    if (!state.route) {
      host.setAttribute('data-compacting', 'false');
      hideContextTooltip();
      const barFill = el('bar-fill');
      if (barFill) barFill.style.width = '0%';
      const badgePctVal = el('badge-pct-val');
      if (badgePctVal) badgePctVal.textContent = '--%';
      el('amount').textContent = t('badge.noSession');
      setHoverExtra(t('badge.clickOpenCli'));
      syncSpeedBadgeText();
      el('badge-tokens').title = t('badge.tokensTitle');
      syncContextModelSelectionFromState();
      renderLatestCallCard({ skipAnim: true });
      renderSessionBentoSections();
      renderSessionTimeline();
      renderComposerStatusBar();
      renderTurnFooterStats();
      return;
    }
    renderSessionCost();

    const d = state.latest, session = state.scan?.session;
    const disp = resolveDisplayStatus(d, session);
    const stale = state.requestError || state.requestAt && Date.now() - state.requestAt > 20000;
    const incomplete = session?.unknownFiles > 0;
    const danger = disp.isError || d?.exceeded;

    let pct = null;
    if (d?.exceeded) {
      pct = 100;
    } else if (d?.percent != null && !danger && !stale) {
      pct = Math.min(100, Math.max(0, d.percent));
    } else if (d?.actual != null && d?.budget && !danger && !stale) {
      pct = Math.min(100, Math.max(0, (d.actual / d.budget) * 100));
    }

    const { warnThreshold, dangerThreshold } = getContextUsageThresholds();
    // 顶栏进度条与总览 #ctx-ov-pct-summary 共用同一分档来源，颜色严格由分档推导
    const topbarTier = computeContextUsageTier(pct, { warnThreshold, dangerThreshold }, {
      exceeded: Boolean(danger),
      limitValid: pct != null
    });
    const barColor = (topbarTier === 'full' || topbarTier === 'danger') ? '#ff4d4f'
      : (topbarTier === 'warn' || stale || incomplete) ? '#faad14' : '#69c0ff';
    const tone = danger ? '#ff9292' : stale || incomplete || (d?.estimated && !d?.compacted) ? '#f2c46d' : '#b7c1ff';
    host.style.setProperty('--tone', tone);
    host.style.setProperty('--bar-color', barColor);

    const barFill = el('bar-fill');
    if (barFill) barFill.style.width = pct != null ? `${pct}%` : (d?.exceeded ? '100%' : '0%');
    const isCompactingNow = Boolean(state.compacting && state.compacting.cascadeId === state.route && !disp.isError);

    updateRingAndBubble(d, session, pct, danger, stale, incomplete, disp, isCompactingNow);

    syncContextModelSelectionFromState();

    host.setAttribute('data-compacting', isCompactingNow ? 'true' : 'false');
    const status = disp.isError || disp.kind === 'canceled'
      ? disp.statusText
      : isCompactingNow ? t('badge.status.compacting')
        : stale ? t('badge.status.stale')
          : state.scanError ? t('badge.status.scanErr', { err: translateBackendText(state.scanError) })
            : incomplete ? t('badge.status.incomplete', { count: session.unknownFiles })
              : d?.compacted ? t('badge.status.compacted')
                : d?.estimated ? t('badge.status.estimated')
                  : t('badge.status.normal');
    const statusNode = el('status');
    if (statusNode) statusNode.textContent = status;

    const corpus = session?.total
      ? t('badge.corpus.range', { range: range(session.total), inc: incomplete ? t('badge.corpus.incPlus') : '' })
      : state.scanBusy ? t('badge.corpus.scanning') : t('badge.corpus.pending');

    const badgePctVal = el('badge-pct-val');
    if (disp.isError || disp.kind === 'canceled') {
      el('amount').textContent = disp.amountText;
      if (badgePctVal) badgePctVal.textContent = disp.badgeText;
      setHoverExtra(disp.hoverExtra);
    } else if (isCompactingNow) {
      const curTok = d?.actual != null ? d.actual : (d?.postCompactEstimate ?? null);
      el('amount').textContent = curTok != null ? `${short(curTok)} (${t('badge.pct.compacting')})` : t('badge.pct.compacting');
      if (badgePctVal) badgePctVal.textContent = t('badge.pct.compacting');
      const budgetStr = d?.budget ? ` / ${short(d.budget)}` : '';
      setHoverExtra(`${budgetStr} · ${corpus}`);
    } else if (stale) {
      el('amount').textContent = t('badge.delayed');
      if (badgePctVal) badgePctVal.textContent = pct != null ? `${pct.toFixed(0)}%` : '--%';
      setHoverExtra(` · ${corpus}`);
    } else if (d?.compacted && d?.postCompactEstimate != null) {
      const pctRound = pct != null ? (pct > 0 && pct < 1 ? 1 : Math.round(pct)) : null;
      const pctStr = pctRound != null ? ` (${pctRound}%)` : '';
      el('amount').textContent = `~${short(d.postCompactEstimate)}${pctStr}`;
      if (badgePctVal) badgePctVal.textContent = pctRound != null ? `~${pctRound}%` : '--%';
      const budgetStr = d?.budget ? ` / ${short(d.budget)}` : '';
      setHoverExtra(`${budgetStr} · ${corpus}`);
    } else if (d?.actual != null) {
      const pctStr = pct != null ? ` (${pct.toFixed(0)}%)` : '';
      el('amount').textContent = `${short(d.actual)}${pctStr}`;
      if (badgePctVal) badgePctVal.textContent = pct != null ? `${pct.toFixed(0)}%` : '--%';
      const budgetStr = d?.budget ? ` / ${short(d.budget)}` : '';
      setHoverExtra(`${budgetStr} · ${corpus}`);
    } else {
      el('amount').textContent = t('badge.actualUnknown');
      if (badgePctVal) badgePctVal.textContent = '--%';
      setHoverExtra(` · ${corpus}`);
    }

    el('badge-tokens').title = t('badge.tokensTitle');

    // 渲染输出速度 (顶栏显示当前会话平均速度, 统一使用 tok/s)
    const sp = d?.speed;
    const speedBadge = el('badge-speed');
    const speedHoverExtra = el('speed-hover-extra');
    syncSpeedBadgeText();
    const avgSpForRender = getSessionAverageSpeed(state.lastSpeedEval || null);
    if (speedBadge) {
      if (sp?.tps != null) {
        if (speedHoverExtra) {
          speedHoverExtra.textContent = `${sp.duration ? ` · ${sp.duration}s` : ''}${sp.outputTokens ? ` · ${short(sp.outputTokens)} tok` : ''}`;
        }
      } else if (avgSpForRender?.avgTps != null) {
        if (speedHoverExtra) {
          speedHoverExtra.textContent = `${avgSpForRender.totalDurationSec ? ` · ${avgSpForRender.totalDurationSec}s` : ''}${avgSpForRender.totalOutputTokens ? ` · ${short(avgSpForRender.totalOutputTokens)} tok` : ''}`;
        }
      } else if (state.requestBusy) {
        if (speedHoverExtra) speedHoverExtra.textContent = '';
      } else {
        if (speedHoverExtra) speedHoverExtra.textContent = t('badge.speedHoverIdle');
      }
      updateSpeedBadgeHoverTitle(state.lastSpeedEval || null, avgSpForRender);
    }

    if (el('key-summary')) {
      const keyBar = el('key-bar-fill');
      const keyBadge = el('key-badge');
      const keyUsed = el('key-used');
      const keyLimit = el('key-limit');
      const keyRemaining = el('key-remaining');
      const keyTakeaway = el('key-takeaway');

      if (keyBar) keyBar.style.width = pct != null ? `${pct}%` : (d?.exceeded ? '100%' : '0%');

      if (disp.isError || disp.kind === 'canceled') {
        if (keyBadge) {
          keyBadge.textContent = disp.keyBadgeText;
          keyBadge.className = disp.pillClass;
        }

        const usedTokenCount = d?.actual != null ? d.actual : (d?.used != null ? d.used : (d?.estimate != null ? d.estimate : (session?.total?.low ?? null)));
        const budgetTokenCount = d?.budget || (d?.serviceLimit ? d.serviceLimit : 983040);

        if (disp.isOverflow) {
          if (keyUsed) keyUsed.textContent = d.serviceLimit ? `>${short(d.serviceLimit)}` : t('key.overflowUsed');
          if (keyLimit) keyLimit.textContent = d.serviceLimit ? short(d.serviceLimit) : short(budgetTokenCount);
          if (keyRemaining) keyRemaining.textContent = t('key.overflowRem');
        } else {
          // 非超限错误：保留已有上下文用量，标明其状态，不归零、不清空
          if (keyUsed) {
            keyUsed.textContent = usedTokenCount != null ? (d?.actual != null ? `${short(usedTokenCount)}${pct != null ? ` (${pct.toFixed(1)}%)` : ''}` : t('key.estShort', { val: short(usedTokenCount) })) : '—';
          }
          if (keyLimit) keyLimit.textContent = budgetTokenCount ? short(budgetTokenCount) : '—';
          if (keyRemaining) {
            if (usedTokenCount != null && budgetTokenCount) {
              const rem = Math.max(0, budgetTokenCount - usedTokenCount);
              const remP = Math.max(0, 100 - (pct || ((usedTokenCount / budgetTokenCount) * 100)));
              keyRemaining.textContent = `${short(rem)} (${remP.toFixed(1)}%)`;
            } else {
              keyRemaining.textContent = t('key.pending');
            }
          }
        }
        if (keyTakeaway) {
          keyTakeaway.textContent = disp.keyTakeaway;
          const showErrTakeaway = Boolean(disp.isError);
          keyTakeaway.hidden = !showErrTakeaway;
          keyTakeaway.style.display = showErrTakeaway ? '' : 'none';
        }
      } else if (isCompactingNow) {
        if (keyBadge) {
          keyBadge.textContent = t('key.pill.compacting');
          keyBadge.className = 'key-pill pill-info';
        }
        const curUsed = d?.actual != null ? d.actual : (d?.postCompactEstimate ?? d?.estimate ?? null);
        if (keyUsed) {
          keyUsed.textContent = curUsed != null
            ? `${d?.actual != null ? '' : '~'}${short(curUsed)}${pct != null ? ` (${pct.toFixed(1)}%)` : ''}`
            : '—';
        }
        if (keyLimit) keyLimit.textContent = d?.budget ? short(d.budget) : '—';
        if (keyRemaining) {
          if (curUsed != null && d?.budget && pct != null) {
            const rem = Math.max(0, d.budget - curUsed);
            const remPct = Math.max(0, 100 - pct);
            keyRemaining.textContent = `${short(rem)} (${remPct.toFixed(1)}%)`;
          } else {
            keyRemaining.textContent = t('key.pending');
          }
        }
        if (keyTakeaway) {
          keyTakeaway.textContent = t('key.takeaway.compacting');
          keyTakeaway.hidden = false;
          keyTakeaway.style.display = '';
        }
      } else if (d?.compacted && d?.postCompactEstimate != null) {
        if (pct != null) {
          const limitVal = d.budget || 256000;
          const remainVal = Math.max(0, limitVal - d.postCompactEstimate);
          const remainPct = Math.max(0, 100 - pct);
          if (keyBadge) {
            keyBadge.textContent = t('key.pill.compacted');
            keyBadge.className = pct >= 90 ? 'key-pill pill-danger' : (pct >= 75 ? 'key-pill pill-warn' : 'key-pill pill-good');
          }
          if (keyUsed) keyUsed.textContent = `~${short(d.postCompactEstimate)} (${pct.toFixed(1)}%)`;
          if (keyLimit) keyLimit.textContent = short(limitVal);
          if (keyRemaining) keyRemaining.textContent = `~${short(remainVal)} (${remainPct.toFixed(1)}%)`;
          if (keyTakeaway) {
            keyTakeaway.textContent = t('key.takeaway.compacted', { pct: pct.toFixed(1), rem: short(remainVal) });
            keyTakeaway.hidden = false;
            keyTakeaway.style.display = '';
          }
        } else {
          if (keyBadge) {
            keyBadge.textContent = t('key.pill.compacted');
            keyBadge.className = 'key-pill pill-good';
          }
          if (keyUsed) keyUsed.textContent = `~${short(d.postCompactEstimate)}`;
          if (keyLimit) keyLimit.textContent = d?.budget ? short(d.budget) : '—';
          if (keyRemaining) keyRemaining.textContent = t('key.pending');
          if (keyTakeaway) {
            keyTakeaway.textContent = t('badge.status.compacted');
            keyTakeaway.hidden = false;
            keyTakeaway.style.display = '';
          }
        }
      } else if (d?.actual != null && pct != null) {
        const limitVal = d.budget || 256000;
        const remainVal = Math.max(0, limitVal - d.actual);
        const remainPct = Math.max(0, 100 - pct);

        if (keyBadge) {
          if (pct >= 90) { keyBadge.textContent = t('key.pill.tight'); keyBadge.className = 'key-pill pill-danger'; }
          else if (pct >= 75) { keyBadge.textContent = t('key.pill.elevated'); keyBadge.className = 'key-pill pill-warn'; }
          else { keyBadge.textContent = t('key.pill.normal'); keyBadge.className = 'key-pill pill-good'; }
        }
        if (keyUsed) keyUsed.textContent = `${short(d.actual)} (${pct.toFixed(1)}%)`;
        if (keyLimit) keyLimit.textContent = short(limitVal);
        if (keyRemaining) keyRemaining.textContent = `${short(remainVal)} (${remainPct.toFixed(1)}%)`;
        if (keyTakeaway) {
          if (pct >= 90) {
            keyTakeaway.textContent = t('key.takeaway.90', { pct: pct.toFixed(1), rem: short(remainVal) });
            keyTakeaway.hidden = false;
            keyTakeaway.style.display = '';
          } else if (pct >= 75) {
            keyTakeaway.textContent = t('key.takeaway.75', { pct: pct.toFixed(1), rem: short(remainVal) });
            keyTakeaway.hidden = false;
            keyTakeaway.style.display = '';
          } else {
            keyTakeaway.textContent = t('key.takeaway.ok', { pct: pct.toFixed(1), rem: short(remainVal) });
            keyTakeaway.hidden = true;
            keyTakeaway.style.display = 'none';
          }
        }
      } else {
        if (keyBadge) { keyBadge.textContent = d?.estimated ? t('key.pill.est') : t('key.pill.reading'); keyBadge.className = 'key-pill pill-muted'; }
        if (keyUsed) keyUsed.textContent = d?.estimate ? t('key.estPrefix', { val: short(d.estimate) }) : (session?.total ? short(session.total.low) : '—');
        if (keyLimit) keyLimit.textContent = d?.budget ? short(d.budget) : '—';
        if (keyRemaining) keyRemaining.textContent = t('key.pending');
        if (keyTakeaway) {
          keyTakeaway.textContent = t('key.takeaway.est');
          keyTakeaway.hidden = true;
          keyTakeaway.style.display = 'none';
        }
      }
    }

    if (el('speed-summary')) {
      if (typeof evaluateGenerationExperience === 'function') {
        const evalRes = state.lastSpeedEval || evaluateGenerationExperience(resolveSpeedEvaluationInput(), currentPanelLanguage);
        renderSpeedExperienceInPlace(evalRes);
      } else {
        const spBadge = el('speed-badge');
        const spAvgVal = el('speed-avg-val');
        const spVal = el('speed-val');
        const spDur = el('speed-duration');
        const spTtft = el('speed-ttft');
        const spTokens = el('speed-tokens');
        const spTakeaway = el('speed-takeaway');
        if (spAvgVal) {
          spAvgVal.textContent = avgSpForRender?.avgTps != null ? `${avgSpForRender.avgTps} tok/s` : '—';
        }

        if (sp?.tps != null) {
          if (spBadge) {
            if (sp.tps >= 80) { spBadge.textContent = t('speed.pill.fast'); spBadge.className = 'key-pill pill-good'; }
            else if (sp.tps >= 35) { spBadge.textContent = t('speed.pill.smooth'); spBadge.className = 'key-pill pill-good'; }
            else if (sp.tps >= 15) { spBadge.textContent = t('speed.pill.good'); spBadge.className = 'key-pill pill-warn'; }
            else { spBadge.textContent = t('speed.pill.slow'); spBadge.className = 'key-pill pill-danger'; }
          }
          if (spVal) spVal.textContent = `${sp.tps} tok/s`;
          if (spDur) spDur.textContent = sp.duration ? `${sp.duration}s` : '—';
          if (spTtft) spTtft.textContent = sp.ttft ? `${sp.ttft}s` : '—';
          if (spTokens) spTokens.textContent = `${fmt(sp.outputTokens)} tok`;
          if (spTakeaway) {
            const modelStr = d?.model ? `（${d.model}）` : '';
            const streamInfo = sp.streamingTps ? t('speed.streamPart', { tps: sp.streamingTps }) : '';
            const avgPart = avgSpForRender?.avgTps != null
              ? t('speed.avgPart', {
                avgTps: avgSpForRender.avgTps,
                count: avgSpForRender.count,
                totalTok: fmt(avgSpForRender.totalOutputTokens),
                totalDur: avgSpForRender.totalDurationSec ?? '—'
              })
              : '';
            spTakeaway.textContent = t('speed.takeaway.ok', {
              tone: sp.tps >= 35 ? t('speed.tone.smooth') : t('speed.tone.steady'),
              tps: sp.tps,
              stream: streamInfo,
              dur: sp.duration,
              tok: fmt(sp.outputTokens),
              model: modelStr,
              avgPart
            });
          }
        } else {
          if (spBadge) { spBadge.textContent = state.requestBusy ? t('speed.pill.calc') : t('speed.pill.idle'); spBadge.className = 'key-pill pill-muted'; }
          if (spVal) spVal.textContent = '—';
          if (spDur) spDur.textContent = '—';
          if (spTtft) spTtft.textContent = '—';
          if (spTokens) spTokens.textContent = '—';
          if (spTakeaway) spTakeaway.textContent = t('speed.takeaway.idle');
        }
      }
    }

    const setTechText = (id, text) => {
      const node = el(id);
      if (node) node.textContent = text;
    };
    setTechText('model', d?.model?.startsWith('MODEL_PLACEHOLDER') ? t('tech.modelPlaceholder', { id: d.model }) : d?.model || t('tech.modelMissing'));
    setTechText('request-status', d?.exceeded ? t('tech.req.exceeded') : d?.network ? t('tech.req.network') : d?.error ? t('tech.req.failed') : isCompactingNow ? t('tech.req.compacting') : d?.compacted ? t('tech.req.compacted') : d?.status === 'reported' ? t('tech.req.reported') : d?.status === 'estimated' ? t('tech.req.estimated') : t('tech.req.waiting'));
    setTechText('actual', d?.actual != null ? token(d.actual) : d?.exceeded ? t('tech.actual.exceeded', { val: fmt(d.serviceLimit || 0) }) : d?.compacted ? t('tech.actual.compacted') : t('tech.actual.unknown'));
    if (d?.exceeded && !d.serviceLimit) setTechText('actual', t('tech.actual.exceededNoLim'));
    setTechText('estimate', d?.estimate ? t('tech.est.val', { val: fmt(d.estimate), note: d.exceeded ? t('tech.est.under') : (d.compacted ? t('tech.est.compacted') : t('tech.est.ref')) }) : t('tech.est.none'));
    setTechText('budget', token(d?.budget));
    setTechText('service-limit', d?.serviceLimit ? t('tech.svcLim.val', { val: fmt(d.serviceLimit) }) : t('tech.svcLim.none'));
    setTechText('percent', d?.percent != null && !danger && !stale
      ? (d.compacted ? t('tech.pct.compactedVal', { pct: d.percent.toFixed(1) }) : t('tech.pct.val', { pct: d.percent.toFixed(1) }))
      : t('tech.pct.none'));
    setTechText('session-total', session?.total ? range(session.total) + (incomplete ? t('tech.plusUnknown') : '') : state.scanError ? t('tech.scanIncomplete') : t('tech.scanning'));
    setTechText('characters', session?.total ? fmt(session.total.chars) : '—');
    for (const name of ['user', 'assistant', 'thinking', 'tools', 'summaries']) {
      if (name === 'summaries' && session?.groups?.summaries && Number(session.checkpointCount) > 0 && Number.isInteger(session.lastCheckpointIndex) && session.lastCheckpointIndex >= 0) {
        setTechText(name, t('tech.summaries.withCheckpoints', {
          range: range(session.groups.summaries),
          count: session.checkpointCount,
          step: session.lastCheckpointIndex
        }));
      } else {
        setTechText(name, session?.groups ? range(session.groups[name]) : '—');
      }
    }
    setTechText('system', session?.groups ? range({ low: (session.groups.system?.low || 0) + (session.groups.definitions?.low || 0), high: (session.groups.system?.high || 0) + (session.groups.definitions?.high || 0) }) : '—');
    const subGrp = session?.compositionSubgroups;
    setTechText('injections', (subGrp && Number(subGrp.injectionCount) > 0)
      ? t('session.tech.subCount', { range: range(subGrp.injections), count: subGrp.injectionCount })
      : '—');
    setTechText('skills', (subGrp && Number(subGrp.skillCount) > 0)
      ? t('session.tech.subCount', { range: range(subGrp.skills), count: subGrp.skillCount })
      : '—');
    if (el('composition-gap')) {
      const comp = (session && typeof buildSessionCompositionBreakdown === 'function')
        ? buildSessionCompositionBreakdown(session, d)
        : null;
      if (comp && comp.actualTokens != null && comp.estimatedTotalMedian > 0) {
        const diffSign = comp.diffTokens > 0 ? '+' : (comp.diffTokens < 0 ? '-' : '');
        setTechText('composition-gap', t('session.tech.gapVal', {
          actual: short(comp.actualTokens),
          est: short(comp.estimatedTotalMedian),
          diff: `${diffSign}${short(Math.abs(comp.diffTokens || 0))}`
        }));
      } else {
        setTechText('composition-gap', '—');
      }
    }
    setTechText('attachment-total', session?.attachmentTotal ? range(session.attachmentTotal) + (incomplete ? t('tech.plusUnknownShort') : '') : '—');
    setTechText('steps', session?.steps != null ? t('tech.stepsVal', { steps: fmt(session.steps), user: session.userMessages, assistant: session.assistantMessages }) : t('tech.stepsNone'));
    setTechText('coverage', Array.isArray(session?.attachments)
      ? t('tech.coverageVal', {
        total: session.attachments.length,
        user: session.attachments.filter(f => f.source === 'user').length,
        assistant: session.attachments.filter(f => f.source === 'assistant').length,
        read: session.attachments.filter(f => f.chars > 0).length,
        unknown: session.unknownFiles,
        rescan: state.scanBusy ? t('tech.coverageRescan') : '',
        err: state.scanError ? t('tech.coverageErr', { err: translateBackendText(state.scanError) }) : ''
      })
      : (state.scanError ? translateBackendText(state.scanError) : t('tech.coverageScanning')));
    setTechText('updated', t('tech.updatedVal', {
      req: state.requestAt ? new Date(state.requestAt).toLocaleTimeString() : t('tech.unread'),
      scan: state.scan ? new Date(state.scan.scannedAt).toLocaleTimeString() : t('tech.unfinished')
    }));
    const refreshBtn = el('refresh');
    if (refreshBtn) refreshBtn.disabled = state.scanBusy;
    scheduleLatestCallRefresh({ allowTimelineRefresh: false });
    if (typeof syncContextPanelContainerWidthTier === 'function') syncContextPanelContainerWidthTier();
    if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
    if (typeof renderSessionBentoSections === 'function') renderSessionBentoSections();
    if (state.historyDrawerOpen) renderSessionTimeline();
    renderComposerStatusBar();
    renderTurnFooterStats();
    syncOverflowMenuMetrics?.();
  }

  const MAX_FLUSH_BATCH_CALLS = 500;
  const MAX_FLUSH_BATCH_BYTES = 900 * 1024;
  const MAX_LIVE_RECORD_BODY_BYTES = 1024 * 1024;
  const utf8Encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function getUtf8ByteLength(str) {
    const s = String(str ?? '');
    if (utf8Encoder) return utf8Encoder.encode(s).length;
    if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') return Buffer.byteLength(s, 'utf8');
    let bytes = 0;
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        const next = s.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) { bytes += 4; i++; }
        else bytes += 3;
      } else bytes += 3;
    }
    return bytes;
  }

  const getSingleCallBodyBytes = call => 12 + getUtf8ByteLength(JSON.stringify(call));

  const getModelRank = (model, modelKey) => {
    const s = String(model || '').trim();
    if (!s) return 0;
    if (/^model_placeholder_/i.test(s)) return modelKey ? 2 : 1;
    return modelKey ? 3 : 2;
  };

  const getDateRank = call => {
    if (!call) return 0;
    const hasDate = Boolean(call.date && /^\d{4}-\d{2}-\d{2}/.test(String(call.date)));
    const isProv = call.dateIsProvisional === true || call.dateSource === 'provisional';
    if (isProv) return hasDate ? 1 : 0;
    let hasValidCreatedAt = false;
    if (call.created_at) {
      const dt = new Date(call.created_at);
      hasValidCreatedAt = !Number.isNaN(dt.getTime());
    }
    if (call.dateSource === 'transcript' && (hasDate || hasValidCreatedAt)) return 4;
    if (hasValidCreatedAt) return 3;
    if (hasDate) return 2;
    return 0;
  };

  const resolveWatermarkDate = call => {
    if (!call) return '';
    const isProv = call.dateIsProvisional === true || call.dateSource === 'provisional';
    if (!isProv && call.created_at) {
      const dt = new Date(call.created_at);
      if (!Number.isNaN(dt.getTime())) return formatLocalYmd(dt);
    }
    return (call.date && /^\d{4}-\d{2}-\d{2}/.test(String(call.date))) ? String(call.date).slice(0, 10) : '';
  };

  function rawRevIsPresent(val) {
    return val !== null && val !== '';
  }

  const extractSourceRevision = row => {
    if (!row || typeof row !== 'object') return null;
    const raw = row.sourceRevision ?? row.revision ?? row.metadataRevision;
    if (raw !== undefined && rawRevIsPresent(raw)) {
      const num = Number(raw);
      if (Number.isFinite(num)) return num;
    }
    const rawUpdated = row.updated_at ?? row.sourceUpdatedAt;
    if (rawUpdated !== undefined && rawRevIsPresent(rawUpdated)) {
      const ts = typeof rawUpdated === 'number' ? rawUpdated : Date.parse(String(rawUpdated));
      if (Number.isFinite(ts)) return ts;
    }
    return null;
  };

  const compareSourceRevision = (incRev, baseRev) => {
    const a = typeof incRev === 'number' && Number.isFinite(incRev) ? incRev : null;
    const b = typeof baseRev === 'number' && Number.isFinite(baseRev) ? baseRev : null;
    if (a === null && b === null) return 0;
    if (a !== null && b === null) return 1;
    if (a === null && b !== null) return -1;
    if (a === b) return 0;
    return a > b ? 1 : -1;
  };

  const compareWatermarkUsage = (a, b) => {
    const totDiff = (a?.tot || 0) - (b?.tot || 0);
    if (totDiff !== 0) return totDiff;
    return (a?.out || 0) - (b?.out || 0);
  };

  const canAdoptNextDate = (nextWm, prevWm) => {
    if (!prevWm) return Boolean(nextWm?.date);
    const nextDateRank = nextWm?.dateRank || 0;
    const prevDateRank = prevWm?.dateRank || 0;
    if (nextDateRank > prevDateRank) return Boolean(nextWm?.date);
    if (nextDateRank < prevDateRank) return false;
    if (!nextWm?.date) return false;
    if (!prevWm?.date) return true;
    const usageCmp = compareWatermarkUsage(nextWm, prevWm);
    const revCmp = compareSourceRevision(nextWm.sourceRevision, prevWm.sourceRevision);
    if (nextDateRank >= 2) {
      if (revCmp > 0 && usageCmp >= 0) return true;
      if (usageCmp > 0 && revCmp >= 0) return true;
      return nextWm.date === prevWm.date && (nextWm.createdAt || '') === (prevWm.createdAt || '') && revCmp >= 0 && usageCmp >= 0;
    }
    return nextWm.date < prevWm.date;
  };

  const getFinalCallWatermark = call => ({
    inp: call?.inputTokens || 0,
    cap: call?.cacheTokens || 0,
    tot: (call?.inputTokens || 0) + (call?.cacheTokens || 0) + (call?.outputTokens || 0),
    out: call?.outputTokens || 0,
    model: String(call?.model || '').trim(),
    modelKey: String(call?.modelKey || '').trim(),
    isPriced: Boolean(call?.isPriced),
    costUSD: Number(call?.costUSD || 0),
    date: resolveWatermarkDate(call),
    createdAt: call?.created_at ? String(call.created_at) : '',
    dateSource: call?.dateSource ? String(call.dateSource) : '',
    dateRank: getDateRank(call),
    sourceRevision: extractSourceRevision(call)
  });

  function hasWatermarkProgressed(nextWm, prevWm) {
    if (!prevWm) return true;
    const usageCmp = compareWatermarkUsage(nextWm, prevWm);
    if (usageCmp > 0) return true;
    if (getModelRank(nextWm.model, nextWm.modelKey) > getModelRank(prevWm.model, prevWm.modelKey)) return true;
    if (!prevWm.modelKey && Boolean(nextWm.modelKey)) return true;
    if (!prevWm.isPriced && Boolean(nextWm.isPriced)) return true;
    const nextDateRank = nextWm.dateRank || 0;
    const prevDateRank = prevWm.dateRank || 0;
    if (nextDateRank > prevDateRank) return true;
    const usageRegressed = usageCmp < 0;
    const revCmp = compareSourceRevision(nextWm.sourceRevision, prevWm.sourceRevision);
    if (!usageRegressed && revCmp > 0) return true;
    const takeNextDate = canAdoptNextDate(nextWm, prevWm);
    if (
      takeNextDate &&
      nextDateRank >= 2 &&
      nextDateRank === prevDateRank &&
      Boolean(nextWm.date) &&
      (
        nextWm.date !== prevWm.date ||
        (nextDateRank >= 3 && Boolean(nextWm.createdAt) && nextWm.createdAt !== (prevWm.createdAt || ''))
      )
    ) {
      return true;
    }
    const hasUnacceptedDate = Boolean(prevWm.date) && Boolean(nextWm.date) && nextWm.date !== prevWm.date && !takeNextDate;
    if (!usageRegressed && revCmp >= 0 && !hasUnacceptedDate && nextWm.isPriced && !(prevWm.costUSD > 0) && nextWm.costUSD > 0) return true;
    return false;
  }

  function mergeWatermarks(prevWm, nextWm) {
    if (!prevWm) return { ...nextWm };
    const nextRank = getModelRank(nextWm.model, nextWm.modelKey);
    const prevRank = getModelRank(prevWm.model, prevWm.modelKey);
    const nextDateRank = nextWm.dateRank || 0;
    const prevDateRank = prevWm.dateRank || 0;
    const usageCmp = compareWatermarkUsage(nextWm, prevWm);
    const usageRegressed = usageCmp < 0;
    const revCmp = compareSourceRevision(nextWm.sourceRevision, prevWm.sourceRevision);
    const takeNextUsage = usageCmp > 0 || (usageCmp === 0 && revCmp >= 0);
    const takeNextDate = canAdoptNextDate(nextWm, prevWm);
    const mergedSourceRevision = revCmp >= 0
      ? (nextWm.sourceRevision ?? prevWm.sourceRevision ?? null)
      : (prevWm.sourceRevision ?? null);
    let mergedCost = Math.max(prevWm.isPriced ? (prevWm.costUSD || 0) : 0, nextWm.isPriced ? (nextWm.costUSD || 0) : 0);
    if (!usageRegressed && revCmp >= 0 && nextWm.isPriced && (takeNextDate || nextWm.date === prevWm.date || !prevWm.date)) {
      mergedCost = nextWm.costUSD || 0;
    }
    return {
      inp: takeNextUsage ? (nextWm.inp ?? 0) : (prevWm.inp ?? 0),
      cap: takeNextUsage ? (nextWm.cap ?? 0) : (prevWm.cap ?? 0),
      tot: takeNextUsage ? nextWm.tot : prevWm.tot,
      out: takeNextUsage ? nextWm.out : prevWm.out,
      model: nextRank >= prevRank && nextWm.model ? nextWm.model : prevWm.model,
      modelKey: nextWm.modelKey || prevWm.modelKey || '',
      isPriced: Boolean(prevWm.isPriced || nextWm.isPriced),
      costUSD: mergedCost,
      date: takeNextDate ? nextWm.date : (prevWm.date || nextWm.date || ''),
      createdAt: takeNextDate ? (nextWm.createdAt || '') : (prevWm.createdAt || ''),
      dateSource: takeNextDate ? (nextWm.dateSource || '') : (prevWm.dateSource || ''),
      dateRank: Math.max(prevDateRank, nextDateRank),
      sourceRevision: mergedSourceRevision
    };
  }

  function mergePendingCallData(prevCall, nextCall) {
    if (!prevCall) return nextCall;
    const prevWm = getFinalCallWatermark(prevCall);
    const nextWm = getFinalCallWatermark(nextCall);
    const merged = { ...nextCall };
    const usageCmp = compareWatermarkUsage(nextWm, prevWm);
    const revCmp = compareSourceRevision(nextWm.sourceRevision, prevWm.sourceRevision);
    const takePrevUsage = usageCmp < 0 || (usageCmp === 0 && revCmp < 0);
    if (takePrevUsage) {
      merged.inputTokens = prevCall.inputTokens;
      merged.cacheTokens = prevCall.cacheTokens;
      merged.cacheReadTokens = prevCall.cacheReadTokens;
      merged.outputTokens = prevCall.outputTokens;
      merged.thinkingTokens = prevCall.thinkingTokens;
      merged.responseTokens = prevCall.responseTokens;
      merged.totalTokens = prevCall.totalTokens;
    }
    const takeNextDate = canAdoptNextDate(nextWm, prevWm);
    const takePrevDate = !takeNextDate && Boolean(prevWm.date || (prevWm.dateRank || 0) > (nextWm.dateRank || 0));
    if (takePrevDate) {
      merged.date = prevCall.date;
      merged.created_at = prevCall.created_at;
      if (prevCall.dateSource !== undefined) merged.dateSource = prevCall.dateSource;
      else delete merged.dateSource;
      merged.dateIsProvisional = prevCall.dateIsProvisional;
      if (prevCall.timestamp !== undefined) merged.timestamp = prevCall.timestamp;
    }
    if (revCmp < 0 && prevWm.sourceRevision !== null) {
      merged.sourceRevision = prevWm.sourceRevision;
    } else if (nextWm.sourceRevision !== null) {
      merged.sourceRevision = nextWm.sourceRevision;
    } else {
      delete merged.sourceRevision;
    }
    if (getModelRank(prevWm.model, prevWm.modelKey) > getModelRank(nextWm.model, nextWm.modelKey)) {
      merged.model = prevCall.model;
    }
    if (!merged.requestedModel && prevCall.requestedModel) {
      merged.requestedModel = prevCall.requestedModel;
    }
    if (!merged.requestedModelRaw && prevCall.requestedModelRaw) {
      merged.requestedModelRaw = prevCall.requestedModelRaw;
    }
    if (!nextWm.modelKey && prevWm.modelKey) {
      merged.modelKey = prevCall.modelKey;
    }
    if (typeof calculateRequestApiCost === 'function' && (merged.model || merged.modelKey)) {
      const recalc = calculateRequestApiCost(merged);
      if (recalc.isPriced) {
        merged.modelKey = recalc.modelKey;
        merged.isPriced = true;
        merged.costUSD = recalc.costUSD ?? 0;
      }
    } else if (!nextWm.isPriced && prevWm.isPriced) {
      merged.isPriced = prevCall.isPriced;
      merged.costUSD = prevCall.costUSD;
    } else if (nextWm.isPriced && prevWm.isPriced && (takePrevUsage || takePrevDate) && (prevWm.costUSD || 0) > (nextWm.costUSD || 0)) {
      merged.costUSD = prevCall.costUSD;
    }
    return merged;
  }

  function takeNextPendingBatch(pendingMap) {
    const chunk = [];
    const snap = [];
    let totalBytes = 12; // '{"calls":[]}'
    for (const call of pendingMap.values()) {
      if (chunk.length >= MAX_FLUSH_BATCH_CALLS) break;
      const itemBytes = getUtf8ByteLength(JSON.stringify(call));
      if (12 + itemBytes > MAX_FLUSH_BATCH_BYTES) continue;
      const addedBytes = (chunk.length > 0 ? 1 : 0) + itemBytes;
      if (chunk.length > 0 && totalBytes + addedBytes > MAX_FLUSH_BATCH_BYTES) break;
      chunk.push(call);
      snap.push({ callId: call.callId, wm: getFinalCallWatermark(call) });
      totalBytes += addedBytes;
    }
    return { chunk, snap };
  }

  function commitConfirmedEntries(entries) {
    for (const entry of entries) {
      state.quarantinedOversizeMap?.delete(entry.callId);
      const curSynced = state.syncedFinalMap.get(entry.callId);
      const nextSynced = mergeWatermarks(curSynced, entry.wm);
      state.syncedFinalMap.set(entry.callId, nextSynced);
      const curPending = state.pendingFinalCalls.get(entry.callId);
      if (curPending && !hasWatermarkProgressed(getFinalCallWatermark(curPending), nextSynced)) {
        state.pendingFinalCalls.delete(entry.callId);
      }
    }
  }

  const EXPLICIT_OVERSIZE_RE = /\b413\b|payload\s+too\s+large|entity\s+too\s+large|body\s+too\s+large|(?:payload|body|size|record|message|batch|bytes?)\b.*(?:exceeds?|exceeded|over)\b|(?:exceeds?|exceeded|over)\b.*(?:\d+\s*(?:kib|mib|kb|mb|bytes?)|(?:size|payload|body)\s*(?:limit|max))|传输体积超限|体积超限|超出上限|超过.*上限/i;

  function isExplicitOversizeError(recRes) {
    if (!recRes || typeof recRes !== 'object') return false;
    if (recRes.status === 413) return true;
    if (recRes.code === 'PAYLOAD_TOO_LARGE' || recRes.code === 'OVERSIZE' || recRes.phase === 'oversize_guard') return true;
    return EXPLICIT_OVERSIZE_RE.test(String(recRes.error || ''));
  }

  function quarantineOversizedEntry(callId, wm) {
    if (!state.quarantinedOversizeMap) state.quarantinedOversizeMap = new Map();
    const prevQuarantined = state.quarantinedOversizeMap.get(callId);
    state.quarantinedOversizeMap.set(callId, mergeWatermarks(prevQuarantined, wm));
    const curPending = state.pendingFinalCalls.get(callId);
    if (curPending && !hasWatermarkProgressed(getFinalCallWatermark(curPending), wm) && getSingleCallBodyBytes(curPending) > MAX_FLUSH_BATCH_BYTES) {
      state.pendingFinalCalls.delete(callId);
    }
  }

  async function flushPendingFinalCalls(triggerSyncEvenIfUnchanged) {
    if (triggerSyncEvenIfUnchanged && state.flushFinalsBusy) {
      state.pendingFlushForceSync = true;
    }
    if (state.flushFinalsBusy || state.disposed || !state.pendingFinalCalls?.size) return;
    if (Date.now() < (state.nextFlushRetryAt || 0)) return;
    state.flushFinalsBusy = true;
    let anySucceeded = false;
    let anyChanged = false;
    let failedDuringLoop = false;
    try {
      while (!state.disposed && state.pendingFinalCalls.size > 0) {
        if (Date.now() < (state.nextFlushRetryAt || 0)) break;
        const { chunk, snap } = takeNextPendingBatch(state.pendingFinalCalls);
        if (!chunk.length) break;
        const recRes = await recordModelCallsRemote(chunk);
        if (state.disposed) break;
        if (recRes?.ok === true) {
          anySucceeded = true;
          if (recRes.changed) anyChanged = true;
          commitConfirmedEntries(snap);
        } else {
          failedDuringLoop = true;
          state.nextFlushRetryAt = Date.now() + (document.hidden ? 15000 : 3000);
          break;
        }
      }
      if (!state.disposed && !failedDuringLoop && state.pendingFinalCalls.size > 0 && Date.now() >= (state.nextOversizeRetryAt || 0)) {
        const oversizedItems = [];
        for (const call of state.pendingFinalCalls.values()) {
          const singleBytes = getSingleCallBodyBytes(call);
          if (singleBytes > MAX_FLUSH_BATCH_BYTES) {
            oversizedItems.push({ call, singleBytes, wm: getFinalCallWatermark(call) });
          }
        }
        for (const item of oversizedItems) {
          if (state.disposed) break;
          if (!state.pendingFinalCalls.has(item.call.callId)) continue;
          const isLiveHttpMode = (typeof window !== 'undefined' && typeof window.contextMeterAPI?.recordCalls !== 'function' && hasLiveHttpBridge())
            || shouldPreferLiveHost(typeof window?.contextMeterAPI?.recordCalls === 'function', '/record-calls');
          if (isLiveHttpMode && item.singleBytes > MAX_LIVE_RECORD_BODY_BYTES) {
            quarantineOversizedEntry(item.call.callId, item.wm);
            console.warn(`Context Meter: 单条调用记录超过实时通道 1MiB 上限 (${item.singleBytes} bytes)，已隔离跳过: ${item.call.callId}`);
            continue;
          }
          const recRes = await recordModelCallsRemote([item.call]);
          if (state.disposed) break;
          if (recRes?.ok === true) {
            anySucceeded = true;
            if (recRes.changed) anyChanged = true;
            state.nextOversizeRetryAt = 0;
            commitConfirmedEntries([{ callId: item.call.callId, wm: item.wm }]);
          } else if ((isLiveHttpMode && (item.singleBytes > MAX_LIVE_RECORD_BODY_BYTES || recRes?.status === 413)) || isExplicitOversizeError(recRes)) {
            quarantineOversizedEntry(item.call.callId, item.wm);
            console.warn(`Context Meter: 超大调用记录入账被拒绝，已隔离跳过: ${item.call.callId}`);
          } else {
            failedDuringLoop = true;
            const retryAt = Date.now() + (document.hidden ? 15000 : 3000);
            state.nextOversizeRetryAt = retryAt;
            state.nextFlushRetryAt = retryAt;
            break;
          }
        }
      }
      if (!state.disposed && !failedDuringLoop && state.pendingFinalCalls.size > 0 && (state.nextOversizeRetryAt || 0) > Date.now()) {
        const { chunk: remainingNormal } = takeNextPendingBatch(state.pendingFinalCalls);
        if (!remainingNormal.length) {
          state.nextFlushRetryAt = state.nextOversizeRetryAt;
        }
      }
      if (!state.disposed && anySucceeded) {
        if (!failedDuringLoop && state.pendingFinalCalls.size === 0) {
          state.nextFlushRetryAt = 0;
          state.nextOversizeRetryAt = 0;
        }
        if (triggerSyncEvenIfUnchanged || state.pendingFlushForceSync || anyChanged) {
          state.pendingFlushForceSync = false;
          automaticHistorySyncPending = true;
          syncPendingAutomaticHistory();
        }
        if (typeof scheduleQuotaPostTurnRefresh === 'function') {
          scheduleQuotaPostTurnRefresh();
        }
      }
    } finally {
      state.flushFinalsBusy = false;
      if (anySucceeded && !state.disposed && state.pendingFinalCalls.size > 0 && Date.now() >= (state.nextFlushRetryAt || 0)) {
        void flushPendingFinalCalls(true);
      }
    }
  }

  function getRendererCsrfToken() {
    const direct = typeof window !== 'undefined' ? window.__APP_CONFIG__?.csrfToken : null;
    if (typeof direct === 'string' && direct.trim()) return direct.trim();
    try {
      const stored = typeof window !== 'undefined' ? window.localStorage?.getItem?.('agy_session_csrf_token') : null;
      if (typeof stored === 'string' && stored.trim()) return stored.trim();
    } catch { }
    return '';
  }

  function resolveDefaultBudgetFallbackForCompaction(baseLatest) {
    if (baseLatest?.budget && baseLatest.budget > 0) return baseLatest.budget;
    if (state.scan?.preCompactLatest?.budget && state.scan.preCompactLatest.budget > 0) {
      return state.scan.preCompactLatest.budget;
    }
    if (state.latest?.budget && state.latest.budget > 0) return state.latest.budget;
    return null;
  }

  function resolveEffectiveLatestWithCompaction(candidateLatest, candidateMeta = null, candidateGenIndex = -1) {
    const scanSession = state.scan?.session || null;
    const scanCpIdx = Number.isInteger(scanSession?.lastCheckpointIndex) ? scanSession.lastCheckpointIndex : -1;
    const scanGenCount = Number.isFinite(Number(state.scan?.generatorCount)) ? Number(state.scan.generatorCount) : -1;
    const hCwu = (state.hostContextWindowUsage && state.hostContextWindowUsage.cascadeId === state.route)
      ? state.hostContextWindowUsage
      : null;
    const hostCpActive = Boolean(hCwu?.estimatedAfterCompaction);
    const hostStepIdx = Number.isInteger(hCwu?.lastStepIndex) ? hCwu.lastStepIndex : -1;
    const hostGenIdx = Number.isInteger(hCwu?.generatorMetadataIndex) ? hCwu.generatorMetadataIndex : -1;

    const effectiveCpIdx = Math.max(scanCpIdx, hostCpActive ? Math.max(0, hostStepIdx) : -1);
    if (effectiveCpIdx < 0 && !hostCpActive) {
      return withStepError(candidateLatest, candidateMeta);
    }

    if (candidateLatest && !candidateLatest.compacted) {
      const rowMaxStep = typeof extractGeneratorMaxStep === 'function'
        ? extractGeneratorMaxStep(candidateMeta)
        : -1;
      const hasOutcome = candidateLatest.actual !== null || Boolean(candidateLatest.error);
      if (rowMaxStep >= 0) {
        if (rowMaxStep > effectiveCpIdx && hasOutcome) {
          if (hCwu && hCwu.estimatedAfterCompaction && (hostStepIdx < 0 || rowMaxStep > hostStepIdx)) {
            hCwu.estimatedAfterCompaction = false;
          }
          return withStepError(candidateLatest, candidateMeta);
        }
      } else if (hasOutcome) {
        const lastModelStep = Number.isInteger(scanSession?.lastModelStepAt)
          ? scanSession.lastModelStepAt
          : (Number.isInteger(scanSession?.lastAssistantAt) ? scanSession.lastAssistantAt : -1);
        // 若旧检查点之后已存在真实模型/工具步，证明 scanCpIdx 是早先已被超越的历史检查点（二次压缩期间亦应保持压缩前真实用量，避免误拿旧检查点重算）
        const scanAlreadyHasPostModelStep = scanCpIdx >= 0 && lastModelStep > scanCpIdx && !hostCpActive;
        const isCompactingCurrentRoute = Boolean(state.compacting && state.compacting.cascadeId === state.route);
        const genAdvancedPastScan = !isCompactingCurrentRoute && scanCpIdx >= 0 && scanGenCount > 0 && candidateGenIndex >= scanGenCount && !hostCpActive;
        const genAdvancedPastHost = !isCompactingCurrentRoute && hostCpActive && hostGenIdx >= 0 && candidateGenIndex > hostGenIdx;
        if (scanAlreadyHasPostModelStep || genAdvancedPastScan || genAdvancedPastHost) {
          if (hCwu && hCwu.estimatedAfterCompaction) {
            hCwu.estimatedAfterCompaction = false;
          }
          return withStepError(candidateLatest, candidateMeta);
        }
      }
    }

    if (typeof buildPostCompactSummary === 'function') {
      const baseRef = (candidateLatest && !candidateLatest.compacted)
        ? {
          ...(state.scan?.preCompactLatest || state.latest || {}),
          ...candidateLatest,
          budget: candidateLatest.budget || resolveDefaultBudgetFallbackForCompaction(candidateLatest),
          model: candidateLatest.model || state.scan?.preCompactLatest?.model || state.latest?.model || '',
          modelId: candidateLatest.modelId || state.scan?.preCompactLatest?.modelId || state.latest?.modelId || null,
          modelRaw: candidateLatest.modelRaw || state.scan?.preCompactLatest?.modelRaw || state.latest?.modelRaw || '',
          speed: candidateLatest.speed || state.latest?.speed || state.scan?.preCompactLatest?.speed || null
        }
        : (state.scan?.preCompactLatest || candidateLatest || state.latest || null);
      const compactedObj = buildPostCompactSummary({
        session: scanSession,
        postCheckpointAttachmentTotal: scanSession?.postCheckpointAttachmentTotal,
        system: scanSession?.groups?.system,
        definitions: scanSession?.groups?.definitions,
        previousLatest: baseRef,
        hostContextWindowUsage: hCwu,
        defaultBudgetFallback: resolveDefaultBudgetFallbackForCompaction(baseRef)
      });
      return withStepError(compactedObj, null);
    }

    return withStepError(candidateLatest, candidateMeta);
  }

  async function requestPoll(generation, id) {
    state.requestBusy = true;
    const controller = new AbortController(); state.controllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const csrf = getRendererCsrfToken(); if (!csrf) throw new Error('后台尚未就绪');
      const fromCache = Boolean(state.restoredFromCache);
      const prevCount = state.count || 0;
      let offset = Math.max(0, prevCount - 3);
      const fetchMeta = off => fetch('/exa.language_server_pb.LanguageServerService/GetCascadeTrajectoryGeneratorMetadata', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Connect-Protocol-Version': '1', 'x-codeium-csrf-token': csrf }, body: JSON.stringify({ cascadeId: id, generatorMetadataOffset: off, includeMessages: false }), signal: controller.signal });
      let response = await fetchMeta(offset);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      let data = await response.json(); if (generation !== state.generation || state.disposed || !sameRouteId(id, state.route)) return;
      let rows = data.generatorMetadata || [];
      if (fromCache && offset > 0 && (!rows.length || offset + rows.length < prevCount)) {
        offset = 0;
        response = await fetchMeta(0);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        data = await response.json(); if (generation !== state.generation || state.disposed || !sameRouteId(id, state.route)) return;
        rows = data.generatorMetadata || [];
      }
      state.restoredFromCache = false;
      const nextCount = rows.length ? offset + rows.length : 0;
      if (fromCache && nextCount < prevCount) {
        sessionSnapshotCache.delete(id);
        state.sessionCallsMap?.clear();
        if (!nextCount) Object.assign(state, { latest: null, displayedCallRecord: null, displayedCallSig: '', lastSpeedEval: null });
      }
      state.count = nextCount;
      if (!state.sessionCallsMap) state.sessionCallsMap = new Map();
      if (!state.syncedFinalMap) state.syncedFinalMap = new Map();
      if (!state.pendingFinalCalls) state.pendingFinalCalls = new Map();
      if (!state.quarantinedOversizeMap) state.quarantinedOversizeMap = new Map();
      const wasHydrated = Boolean(state.callsHydrated);
      let hasNewOrProgressedPending = false;
      const modelConfigsList = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
      for (let i = 0; i < rows.length; i++) {
        const call = parseGeneratorCall ? parseGeneratorCall(rows[i], id, 'desktop', { cascadeModelConfigs: modelConfigsList }) : null;
        if (call && call.callId) {
          const prevSessionCall = state.sessionCallsMap.get(call.callId);
          const prevSynced = state.syncedFinalMap.get(call.callId);
          const prevPending = state.pendingFinalCalls.get(call.callId);
          const prevQuarantined = state.quarantinedOversizeMap.get(call.callId);
          let effectiveCall = (prevSessionCall && call.status === 'final' && prevSessionCall.status === 'final')
            ? mergePendingCallData(prevSessionCall, call)
            : call;
          const isNewLiveObservation = Boolean(
            (wasHydrated && !prevSessionCall) ||
            prevSessionCall?.liveRealtimeConfirmed === true ||
            (state.livePendingRequest && state.livePendingRequest.cascadeId === id && call.callId !== state.livePendingRequest.baselineCallId)
          );
          if (isNewLiveObservation) {
            const trackedReq = state.lastRequestedModelByCascade?.get?.(id);
            const useTrackedReq = !effectiveCall.requestedModel && trackedReq && (Date.now() - (trackedReq.ts || 0) < 300000);
            effectiveCall = {
              ...effectiveCall,
              ...(useTrackedReq ? {
                requestedModel: trackedReq.requestedModel,
                ...(trackedReq.requestedModelRaw ? { requestedModelRaw: trackedReq.requestedModelRaw } : {})
              } : {}),
              liveRealtimeConfirmed: true,
              liveObservedAtMs: prevSessionCall?.liveObservedAtMs || Date.now()
            };
          }
          if (prevPending && effectiveCall.status === 'final' && prevPending.status === 'final') {
            effectiveCall = mergePendingCallData(prevPending, effectiveCall);
          }
          if (effectiveCall.status === 'final') {
            if (prevSynced) {
              const effWm0 = getFinalCallWatermark(effectiveCall);
              const uCmp0 = compareWatermarkUsage(effWm0, prevSynced);
              const rCmp0 = compareSourceRevision(effWm0.sourceRevision, prevSynced.sourceRevision);
              const restoreSyncedUsage = (uCmp0 < 0 || (uCmp0 === 0 && rCmp0 < 0)) && prevSynced.inp !== undefined;
              const restoreSyncedDate = (prevSynced.dateRank || 0) >= 2 && Boolean(prevSynced.date) && !canAdoptNextDate(effWm0, prevSynced);
              const restoreSyncedRev = rCmp0 < 0 && prevSynced.sourceRevision !== null && prevSynced.sourceRevision !== undefined;
              if (restoreSyncedUsage || restoreSyncedDate || restoreSyncedRev) {
                effectiveCall = {
                  ...effectiveCall,
                  ...(restoreSyncedUsage ? {
                    inputTokens: prevSynced.inp,
                    cacheTokens: prevSynced.cap,
                    cacheReadTokens: prevSynced.cap,
                    outputTokens: prevSynced.out,
                    totalTokens: prevSynced.tot
                  } : {}),
                  ...(restoreSyncedDate ? {
                    date: prevSynced.date,
                    created_at: prevSynced.createdAt || null,
                    ...(prevSynced.dateSource ? { dateSource: prevSynced.dateSource } : {}),
                    dateIsProvisional: false
                  } : {}),
                  ...(restoreSyncedRev ? { sourceRevision: prevSynced.sourceRevision } : {})
                };
                if (restoreSyncedDate && !prevSynced.dateSource) delete effectiveCall.dateSource;
                if (typeof calculateRequestApiCost === 'function' && (effectiveCall.model || effectiveCall.modelKey)) {
                  const recalc = calculateRequestApiCost(effectiveCall);
                  if (recalc.isPriced) {
                    effectiveCall.modelKey = recalc.modelKey;
                    effectiveCall.isPriced = true;
                    effectiveCall.costUSD = recalc.costUSD ?? 0;
                  }
                }
              }
            }
            if (getDateRank(effectiveCall) === 1) {
              let earliestProvDate = effectiveCall.date ? String(effectiveCall.date).slice(0, 10) : '';
              for (const ref of [prevPending, prevSynced, prevQuarantined]) {
                const refRank = ref ? (ref.dateRank !== undefined ? ref.dateRank : getDateRank(ref)) : 0;
                const refDate = ref?.date ? String(ref.date).slice(0, 10) : '';
                if (refRank === 1 && refDate && (!earliestProvDate || refDate < earliestProvDate)) {
                  earliestProvDate = refDate;
                }
              }
              if (earliestProvDate && earliestProvDate !== String(effectiveCall.date || '').slice(0, 10)) {
                effectiveCall = { ...effectiveCall, date: earliestProvDate, created_at: null, dateSource: 'provisional', dateIsProvisional: true };
                if (typeof calculateRequestApiCost === 'function' && (effectiveCall.model || effectiveCall.modelKey)) {
                  const recalc = calculateRequestApiCost(effectiveCall);
                  if (recalc.isPriced) {
                    effectiveCall.modelKey = recalc.modelKey;
                    effectiveCall.isPriced = true;
                    effectiveCall.costUSD = recalc.costUSD ?? 0;
                  }
                }
              }
            }
          }
          state.sessionCallsMap.set(call.callId, effectiveCall);
          if (effectiveCall.status === 'final') {
            const wm = getFinalCallWatermark(effectiveCall);
            if (hasWatermarkProgressed(wm, prevSynced)) {
              if (prevQuarantined && !hasWatermarkProgressed(wm, prevQuarantined) && getSingleCallBodyBytes(effectiveCall) > MAX_FLUSH_BATCH_BYTES) {
                continue;
              }
              const prevPendingWm = prevPending ? getFinalCallWatermark(prevPending) : null;
              const progressedVsPending = hasWatermarkProgressed(wm, prevPendingWm);
              if (progressedVsPending) {
                hasNewOrProgressedPending = true;
                if (getSingleCallBodyBytes(effectiveCall) > MAX_FLUSH_BATCH_BYTES) {
                  state.nextOversizeRetryAt = 0;
                }
              }
              const notRegressedVsPending = !prevPendingWm || (
                compareWatermarkUsage(wm, prevPendingWm) >= 0 &&
                compareSourceRevision(wm.sourceRevision, prevPendingWm.sourceRevision) >= 0 &&
                canAdoptNextDate(wm, prevPendingWm) &&
                getModelRank(wm.model, wm.modelKey) >= getModelRank(prevPendingWm.model, prevPendingWm.modelKey) &&
                (wm.dateRank || 0) >= (prevPendingWm.dateRank || 0) &&
                (!prevPendingWm.modelKey || Boolean(wm.modelKey)) &&
                (!prevPendingWm.isPriced || Boolean(wm.isPriced))
              );
              if (progressedVsPending || notRegressedVsPending) {
                const nextPendingCall = prevPending ? mergePendingCallData(prevPending, effectiveCall) : effectiveCall;
                state.pendingFinalCalls.set(call.callId, nextPendingCall);
              }
            }
          }
        }
      }
      state.callsHydrated = true;
      state.sessionCalls = Array.from(state.sessionCallsMap.values());
      state.sessionCostTotal = state.sessionCalls.reduce((sum, c) => sum + (c.isPriced ? (c.costUSD || 0) : 0), 0);

      // 清除等待首字计时器与排队->调度状态流转（禁止用轮询时间戳伪造分块间隔）
      const newestPollCall = state.sessionCalls.length ? state.sessionCalls[state.sessionCalls.length - 1] : null;
      if (newestPollCall) {
        if (state.livePendingRequest && state.livePendingRequest.cascadeId === id) {
          const isNewCall = newestPollCall.callId !== state.livePendingRequest.baselineCallId;
          const gotFirstToken = (newestPollCall.outputTokens || 0) > 0 || newestPollCall.ttftSec != null || newestPollCall.status === 'final';
          if (state.livePendingRequest.stage === 'queued') {
            const baselineCall = state.livePendingRequest.baselineCallId
              ? state.sessionCallsMap?.get?.(state.livePendingRequest.baselineCallId)
              : null;
            if ((isNewCall && gotFirstToken) || (state.count > (state.livePendingRequest.baselineCount || 0) && gotFirstToken) || (isNewCall && newestPollCall.error)) {
              state.livePendingRequest.stage = 'first_token';
              state.livePendingRequest.firstTokenAtMs = Date.now();
              clearLivePendingRequestWait();
            } else if (isNewCall || (state.count > (state.livePendingRequest.baselineCount || 0))) {
              promoteQueuedPendingRequestToDispatched(id, newestPollCall.timestamp || Date.now());
            } else if (baselineCall && baselineCall.status === 'final' && !state.livePendingRequest.queuedFromComposerDom) {
              promoteQueuedPendingRequestToDispatched(id, Date.now());
            }
          } else if ((isNewCall && gotFirstToken) || (state.count > (state.livePendingRequest.baselineCount || 0) && gotFirstToken) || newestPollCall.error) {
            state.livePendingRequest.stage = 'first_token';
            state.livePendingRequest.firstTokenAtMs = Date.now();
            clearLivePendingRequestWait();
          }
        }
      }

      if (hasNewOrProgressedPending) {
        state.nextFlushRetryAt = 0;
      }
      if (state.pendingFinalCalls.size > 0) {
        void flushPendingFinalCalls(wasHydrated);
      }
      let matchedPollRow = false;
      for (let i = rows.length - 1; i >= 0; i--) {
        const value = summarize(rows[i], { cascadeModelConfigs: state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [] });
        if (value) {
          matchedPollRow = true;
          state.latest = resolveEffectiveLatestWithCompaction(value, rows[i], offset + i);
          const callInfo = parseGeneratorCall ? parseGeneratorCall(rows[i], id, 'desktop', { cascadeModelConfigs: modelConfigsList }) : null;
          updateLiveSpeedTracker(id, rows[i], state.latest, callInfo);
          break;
        }
      }
      if (!matchedPollRow && state.latest?.compacted) {
        state.latest = resolveEffectiveLatestWithCompaction(state.latest, null, -1);
      }
      if (rows.some(r => r && !r.chatModel) && !state.scanBusy && Date.now() - (state.lastCompactForceScanAt || 0) > 1500) {
        triggerImmediateCompactScan(id);
      }
      state.requestAt = Date.now(); state.requestError = '';
      if (state.historyDrawerOpen) scheduleLatestCallRefresh({ allowTimelineRefresh: true });
    } catch (e) { if (generation === state.generation && !state.disposed) state.requestError = e.name === 'AbortError' ? '读取超时' : e.message; }
    finally {
      clearTimeout(timeout);
      state.controllers.delete(controller);
      if (generation === state.generation && !state.disposed) {
        state.requestBusy = false;
        const latestRecNow = resolveLatestSessionCallRecord();
        const isStreamingNow = Boolean((latestRecNow && latestRecNow.status === 'streaming') || state.compacting);
        const nextDelay = document.hidden ? 15000 : (isStreamingNow ? 1000 : 3000);
        state.requestNext = Date.now() + nextDelay;
        render();
      }
    }
  }

  async function scan(generation, id, force = false) {
    const myScanSeq = ++activeScanSeq;
    const scanStartedAtMs = Date.now();
    state.scanBusy = true; render();
    try {
      let result;
      const hasIpcScan = typeof window !== 'undefined' && typeof window.contextMeterAPI?.scan === 'function';
      if (!hasIpcScan && !hasLiveHttpBridge()) {
        throw new Error('完整重启 Antigravity 后启用附件扫描');
      }
      const controller = new AbortController();
      activeScanController = controller;
      state.controllers.add(controller);
      const timeout = setTimeout(() => controller.abort(), 180000);
      try {
        const out = await callBackendWithPriority({
          ipcCall: hasIpcScan ? () => window.contextMeterAPI.scan(id, force) : null,
          liveRoute: '/scan',
          liveBody: { id, force },
          liveFetchOpts: { signal: controller.signal }
        });
        result = out.result;
      } finally {
        clearTimeout(timeout);
        state.controllers.delete(controller);
        if (activeScanController === controller) activeScanController = null;
      }
      if (generation !== state.generation || state.disposed || myScanSeq !== activeScanSeq || !sameRouteId(id, state.route)) return;
      if (result?.data?.abortedStale) return;
      if (result?.data?.conversation && UUID_STRICT_RE.test(String(result.data.conversation)) && !sameRouteId(result.data.conversation, state.route)) return;
      if (!result?.ok) throw new Error(result?.error || '扫描未返回有效结果');
      state.scan = result.data; state.scanError = '';
      const scannedCpIdx = Number.isInteger(result.data.session?.lastCheckpointIndex)
        ? result.data.session.lastCheckpointIndex
        : -1;
      const scannedInProgressCpIdx = Number.isInteger(result.data.session?.inProgressCheckpointIndex)
        ? result.data.session.inProgressCheckpointIndex
        : -1;
      if (scannedInProgressCpIdx >= 0 && !state.compacting && id === state.route) {
        beginCompactingTransition(id);
      }
      if (state.compacting && state.compacting.cascadeId === id) {
        if (!state.compacting.baselineHydrated) {
          const firstScanAlreadyCompacted = scannedCpIdx >= 0
            && Boolean(result.data.latest?.compacted)
            && !state.lastDomCompactingActive
            && scannedInProgressCpIdx < 0;
          if (firstScanAlreadyCompacted) {
            clearCompactingTransition();
          } else {
            state.compacting.baselineCheckpointIndex = scannedCpIdx;
            state.compacting.baselineHydrated = true;
          }
        } else if (scannedCpIdx > state.compacting.baselineCheckpointIndex && scannedInProgressCpIdx < 0) {
          clearCompactingTransition();
        } else if (state.compacting.domEndedAtMs > 0 && scanStartedAtMs >= state.compacting.domEndedAtMs) {
          state.compacting.postDomEndScans = (state.compacting.postDomEndScans || 0) + 1;
        }
      }
      if (Array.isArray(result.data.cascadeModelConfigs) && result.data.cascadeModelConfigs.length) {
        state.cascadeModelConfigs = result.data.cascadeModelConfigs;
      }
      if (result.data.scannedAt >= state.requestAt && result.data.latest) {
        state.latest = result.data.latest;
        state.requestAt = result.data.scannedAt;
      }
      state.latest = resolveEffectiveLatestWithCompaction(
        state.latest || result.data.latest || null,
        null,
        state.count > 0 ? state.count - 1 : -1
      );
      if (state.latest?.compacted && !state.requestAt) {
        state.requestAt = Number(result.data.scannedAt || Date.now());
      }
      renderFiles(result.data.session);
      if (state.historyDrawerOpen) scheduleLatestCallRefresh({ allowTimelineRefresh: true });
    } catch (e) {
      if (generation === state.generation && !state.disposed && myScanSeq === activeScanSeq) {
        state.scanError = e.message;
      }
    }
    finally {
      if (generation === state.generation && !state.disposed && myScanSeq === activeScanSeq) {
        state.scanBusy = false;
        if (state.pendingCompactForceScan && id === state.route) {
          state.pendingCompactForceScan = false;
          state.lastCompactForceScanAt = Date.now();
          void scan(state.generation, id, true);
          return;
        }
        if (
          state.compacting
          && state.compacting.cascadeId === id
          && state.compacting.domEndedAtMs > 0
          && (state.compacting.postDomEndScans || 0) >= 1
          && (state.compacting.postDomEndScans || 0) <= 3
          && !compactThrottleTimer
        ) {
          compactThrottleTimer = setTimeout(() => {
            compactThrottleTimer = null;
            if (!state.disposed && state.compacting && state.compacting.cascadeId === id && state.route === id && !state.scanBusy) {
              triggerImmediateCompactScan(id);
            }
          }, 350);
        }
        state.scanNext = Date.now() + (document.hidden ? 60000 : 20000);
        render();
      }
    }
  }

  // =========================================================================
  // 模块 5: 模型额度看板（ELV-34）—— 顶栏圆环入口、共享池归组、多状态机与定时刷新
  // =========================================================================
  const QUOTA_REFRESH_FG_MS = 60000;
  const QUOTA_REFRESH_BG_MS = 180000;
  const QUOTA_STALE_MS = 180000;
  const QUOTA_ANIM_DURATION_MS = 220;
  const QUOTA_CAL_STORAGE_PREFIX = 'ag_quota_token_cal_v2_';
  const quotaState = {
    accountScopeKey: null,
    collectorVersion: null,
    snapshot: null,
    rawInput: null,
    browsePoolKey: null,
    busy: false,
    lastFetchedAtMs: null,
    lastSuccessAtMs: null,
    nextRefreshAtMs: null,
    error: null,
    errorKind: null,
    consecutiveErrors: 0,
    lastResetRequeryKey: null,
    autoPaused: false
  };
  quotaStateInitialized = true;
  let quotaAutoTimer = null;
  let quotaResetTimer = null;
  let quotaPostTurnTimer = null;
  let quotaFeedbackTimer = null;
  let quotaInFlightPromise = null;
  let quotaInFlightManual = false;
  let quotaAbortController = null;
  const QUOTA_BAR_CHARGE_DURATION_MS = 720;
  let quotaRefreshSpinAnim = null;
  let quotaBarChargeTimer = null;
  let quotaBarChargePlaying = false;
  let quotaLastChargeDetail = null;
  const quotaAnimRafs = new Set();
  const quotaActiveChargeRefs = new Set();
  const quotaNumAnimState = new WeakMap();
  const quotaNodeRefsMap = new WeakMap();
  let quotaCalibrationScope = null;
  let quotaCalibrationMap = {};
  let quotaLastEstComputeSig = '';
  let quotaCachedEstByKey = null;
  let quotaLastSnapshotSig = null;
  let quotaPendingSmoothAnim = false;
  let quotaBadgeLastHasFraction = false;

  function isQuotaReducedMotion() {
    try {
      return Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function clearQuotaBarChargeAnimations() {
    if (quotaBarChargeTimer) {
      clearTimeout(quotaBarChargeTimer);
      quotaBarChargeTimer = null;
    }
    quotaBarChargePlaying = false;
    for (const ref of quotaActiveChargeRefs) {
      if (ref?.track) removeQuotaAttrIfPresent(ref.track, 'data-charging');
      if (ref?.chargeStage) setQuotaHiddenIfChanged(ref.chargeStage, true);
      if (Array.isArray(ref?.segFills)) {
        for (const sf of ref.segFills) {
          if (!sf) continue;
          removeQuotaAttrIfPresent(sf, 'data-cell-pulse');
          sf.style?.removeProperty?.('--quota-cell-delay');
        }
      }
    }
    quotaActiveChargeRefs.clear();
  }

  function triggerQuotaBarsChargeAnimation(targets) {
    if (!Array.isArray(targets) || !targets.length) return false;
    // 动画进行中不堆积或重启多轮播放；减少动态效果下交由静态提示处理
    if (quotaBarChargePlaying || isQuotaReducedMotion()) return false;
    const panelQuotaEl = el('panel-quota');
    if (!panelQuotaEl || panelQuotaEl.hidden) return false;

    const validRefs = [];
    for (const ref of targets) {
      if (ref && ref.chargeEligible && ref.track && ref.chargeStage) {
        validRefs.push(ref);
      }
    }
    if (!validRefs.length) return false;

    const details = [];
    for (const ref of validRefs) {
      removeQuotaAttrIfPresent(ref.track, 'data-charging');
      setQuotaHiddenIfChanged(ref.chargeStage, false);
      const activeCells = Number.isInteger(ref.activeCells) ? ref.activeCells : 0;
      const segFills = Array.isArray(ref.segFills) ? ref.segFills : [];
      if (activeCells > 0 && segFills.length === 20) {
        const stepMs = Math.max(22, Math.min(48, Math.round(420 / activeCells)));
        let pulseCount = 0;
        let staticEmptyCount = 0;
        for (let idx = 0; idx < 20; idx++) {
          const sf = segFills[idx];
          if (!sf) continue;
          if (idx < activeCells) {
            setQuotaAttrIfChanged(sf, 'data-cell-pulse', 'true');
            sf.style?.setProperty?.('--quota-cell-delay', `${idx * stepMs}ms`);
            pulseCount++;
          } else {
            removeQuotaAttrIfPresent(sf, 'data-cell-pulse');
            sf.style?.removeProperty?.('--quota-cell-delay');
            staticEmptyCount++;
          }
        }
        details.push({ activeCells, stepMs, pulseCount, staticEmptyCount });
      }
      quotaActiveChargeRefs.add(ref);
    }
    quotaLastChargeDetail = { targetCount: validRefs.length, bars: details };
    // 仅触发单次整体可见性提交，确保后续 CSS 逐格延迟关键帧同步起播
    if (typeof panelQuotaEl.offsetHeight === 'number') void panelQuotaEl.offsetHeight;
    for (const ref of validRefs) {
      setQuotaAttrIfChanged(ref.track, 'data-charging', 'true');
    }

    quotaBarChargePlaying = true;
    quotaBarChargeTimer = setTimeout(() => {
      clearQuotaBarChargeAnimations();
    }, QUOTA_BAR_CHARGE_DURATION_MS + 30);
    return true;
  }

  function triggerQuotaRefreshIconSpin() {
    if (isQuotaReducedMotion()) return;
    const btn = el('btn-quota-refresh');
    const icon = btn?.querySelector?.('.quota-refresh-icon');
    if (!icon || typeof icon.animate !== 'function') return;
    if (quotaRefreshSpinAnim && quotaRefreshSpinAnim.playState === 'running') return;
    try {
      const anim = icon.animate(
        [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'none' }
      );
      quotaRefreshSpinAnim = anim;
      const clearRef = () => {
        if (quotaRefreshSpinAnim === anim) quotaRefreshSpinAnim = null;
      };
      anim.onfinish = clearRef;
      anim.oncancel = clearRef;
    } catch { }
  }

  function clearQuotaAnimations() {
    for (const rafId of quotaAnimRafs) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    }
    quotaAnimRafs.clear();
    clearQuotaBarChargeAnimations();
    if (quotaRefreshSpinAnim) {
      try { quotaRefreshSpinAnim.cancel(); } catch { }
      quotaRefreshSpinAnim = null;
    }
  }

  function clearQuotaTimers() {
    if (quotaAutoTimer) { clearTimeout(quotaAutoTimer); quotaAutoTimer = null; }
    if (quotaResetTimer) { clearTimeout(quotaResetTimer); quotaResetTimer = null; }
    if (quotaPostTurnTimer) { clearTimeout(quotaPostTurnTimer); quotaPostTurnTimer = null; }
    if (quotaFeedbackTimer) { clearTimeout(quotaFeedbackTimer); quotaFeedbackTimer = null; }
    // PR #83：看板滚动恢复属于额度看板生命周期内任务，销毁与切页时必须一并清理
    try { clearQuotaScrollRestoreTimers(); } catch { }
    clearQuotaAnimations();
    try { quotaAbortController?.abort?.(); } catch { }
    quotaAbortController = null;
  }

  function loadQuotaCalibrationForScope(scopeKey) {
    const clean = scopeKey ? String(scopeKey).trim() : 'anonymous';
    if (quotaCalibrationScope === clean) return quotaCalibrationMap;
    quotaCalibrationScope = clean;
    quotaCalibrationMap = {};
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(`${QUOTA_CAL_STORAGE_PREFIX}${clean}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') quotaCalibrationMap = parsed;
        }
      }
    } catch { }
    return quotaCalibrationMap;
  }

  function saveQuotaCalibrationForScope(scopeKey, nextMap) {
    const clean = scopeKey ? String(scopeKey).trim() : 'anonymous';
    quotaCalibrationScope = clean;
    quotaCalibrationMap = nextMap && typeof nextMap === 'object' ? nextMap : {};
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`${QUOTA_CAL_STORAGE_PREFIX}${clean}`, JSON.stringify(quotaCalibrationMap));
      }
    } catch { }
  }

  // 仅在值实际改变时写入 DOM，避免重复替换 Text 节点或重设属性引发重排与闪烁
  function setQuotaTextIfChanged(node, text) {
    if (!node) return;
    const next = text == null ? '' : String(text);
    if (node.textContent !== next) node.textContent = next;
  }

  function setQuotaHiddenIfChanged(node, hidden) {
    if (!node) return;
    const next = Boolean(hidden);
    if (Boolean(node.hidden) !== next) node.hidden = next;
  }

  function setQuotaAttrIfChanged(node, name, val) {
    if (!node) return;
    const next = String(val);
    if (getChildAttr(node, name) !== next) node.setAttribute(name, next);
  }

  function removeQuotaAttrIfPresent(node, name) {
    if (!node) return;
    if (getChildAttr(node, name) !== null) node.removeAttribute?.(name);
  }

  function setQuotaClassIfChanged(node, cls) {
    if (!node) return;
    const next = String(cls || '');
    if (node.className !== next) node.className = next;
  }

  function hideQuotaRefreshFeedback() {
    if (quotaFeedbackTimer) { clearTimeout(quotaFeedbackTimer); quotaFeedbackTimer = null; }
    const fb = el('quota-refresh-feedback');
    if (fb) setQuotaHiddenIfChanged(fb, true);
  }

  function showQuotaUpToDateFeedback() {
    const fb = el('quota-refresh-feedback');
    if (!fb) return;
    if (quotaFeedbackTimer) { clearTimeout(quotaFeedbackTimer); quotaFeedbackTimer = null; }
    setQuotaTextIfChanged(fb, t('quota.refresh.upToDate'));
    setQuotaHiddenIfChanged(fb, false);
    quotaFeedbackTimer = setTimeout(() => {
      quotaFeedbackTimer = null;
      if (!state.disposed && el('quota-refresh-feedback')) {
        setQuotaHiddenIfChanged(el('quota-refresh-feedback'), true);
      }
    }, 1800);
  }

  function computeQuotaVisualSignature(view) {
    if (!view || !Array.isArray(view.pools)) return 'empty';
    const parts = [
      quotaBadgeWindowMode || 'auto',
      view.currentModel?.productKey || '',
      view.activeStatus || '',
      view.badge?.fraction == null ? 'null' : view.badge.fraction.toFixed(4)
    ];
    for (const p of view.pools) {
      const bStr = (p.buckets || []).map(b => `${b.bucketId}:${b.remainingFraction == null ? 'null' : b.remainingFraction.toFixed(4)}:${b.resetAtMs || ''}`).join(',');
      parts.push(`${p.poolKey}=${p.status}=${bStr}`);
    }
    return parts.join('|');
  }

  function formatQuotaNumPctValue(pctVal) {
    if (!Number.isFinite(pctVal)) return '';
    const clamped = Math.max(0, Math.min(100, pctVal));
    if (clamped === 0) return '0%';
    if (clamped > 0 && clamped < 0.1) return '<0.1%';
    if (clamped < 1) return `${clamped.toFixed(1)}%`;
    return `${Math.round(clamped)}%`;
  }

  function animateQuotaPercentNode(node, targetFrac, animate, fallbackText = '') {
    if (!node) return;
    const prevState = quotaNumAnimState.get(node) || { rafId: 0, currentPct: null, targetPct: null };
    if (targetFrac == null || !Number.isFinite(Number(targetFrac))) {
      if (prevState.rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(prevState.rafId);
        quotaAnimRafs.delete(prevState.rafId);
      }
      quotaNumAnimState.set(node, { rafId: 0, currentPct: null, targetPct: null });
      setQuotaTextIfChanged(node, fallbackText);
      return;
    }

    const targetPct = Math.max(0, Math.min(100, Number(targetFrac) * 100));
    const canAnimate = Boolean(
      animate &&
      !isQuotaReducedMotion() &&
      typeof requestAnimationFrame === 'function' &&
      prevState.currentPct !== null &&
      Math.abs(targetPct - prevState.currentPct) >= 0.05
    );

    if (!canAnimate) {
      if (prevState.rafId && prevState.targetPct !== null && Math.abs(prevState.targetPct - targetPct) < 0.05) {
        return;
      }
      if (prevState.rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(prevState.rafId);
        quotaAnimRafs.delete(prevState.rafId);
      }
      quotaNumAnimState.set(node, { rafId: 0, currentPct: targetPct, targetPct });
      setQuotaTextIfChanged(node, formatQuotaNumPctValue(targetPct));
      return;
    }

    if (prevState.rafId && prevState.targetPct !== null && Math.abs(prevState.targetPct - targetPct) < 0.05) {
      return;
    }

    if (prevState.rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(prevState.rafId);
      quotaAnimRafs.delete(prevState.rafId);
    }

    const startPct = prevState.currentPct;
    const startTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const animObj = { rafId: 0, currentPct: startPct, targetPct };
    quotaNumAnimState.set(node, animObj);

    const step = (nowTs) => {
      if (state.disposed) {
        quotaAnimRafs.delete(animObj.rafId);
        animObj.rafId = 0;
        return;
      }
      const curNow = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const rawT = Math.min(1, Math.max(0, (curNow - startTs) / QUOTA_ANIM_DURATION_MS));
      const eased = 1 - Math.pow(1 - rawT, 3);
      const val = startPct + (targetPct - startPct) * eased;
      animObj.currentPct = val;
      setQuotaTextIfChanged(node, formatQuotaNumPctValue(val));
      if (rawT < 1) {
        animObj.rafId = requestAnimationFrame(step);
        quotaAnimRafs.add(animObj.rafId);
      } else {
        quotaAnimRafs.delete(animObj.rafId);
        animObj.rafId = 0;
        animObj.currentPct = targetPct;
        setQuotaTextIfChanged(node, formatQuotaNumPctValue(targetPct));
      }
    };
    animObj.rafId = requestAnimationFrame(step);
    quotaAnimRafs.add(animObj.rafId);
  }

  function resetQuotaState(opts = {}) {
    clearQuotaTimers();
    if (opts.clearAccountScope !== false) {
      sessionSnapshotCache.clear();
      quotaState.accountScopeKey = null;
      quotaCalibrationScope = null;
      quotaCalibrationMap = {};
    }
    quotaLastEstComputeSig = '';
    quotaCachedEstByKey = null;
    quotaLastSnapshotSig = null;
    quotaPendingSmoothAnim = false;
    quotaBadgeLastHasFraction = false;
    quotaExpandedPoolKeys.clear();
    lastComputedQuotaView = null;
    quotaState.snapshot = null;
    quotaState.rawInput = null;
    quotaState.browsePoolKey = null;
    quotaState.busy = false;
    quotaState.lastFetchedAtMs = null;
    quotaState.lastSuccessAtMs = null;
    quotaState.nextRefreshAtMs = null;
    quotaState.error = null;
    quotaState.errorKind = null;
    quotaState.consecutiveErrors = 0;
    quotaState.lastResetRequeryKey = null;
    quotaInFlightPromise = null;
    renderQuotaBoard();
  }

  function refreshQuotaTokenEstimates() {
    quotaLastEstComputeSig = '';
    quotaCachedEstByKey = null;
    if (!state.disposed && (quotaState.snapshot || quotaState.rawInput)) {
      renderQuotaBoard(Date.now(), { animate: false });
    }
  }

  function handleQuotaAccountSwitch(nextScopeKey, opts = {}) {
    const cleanNext = nextScopeKey ? String(nextScopeKey).trim() : null;
    const prev = quotaState.accountScopeKey;
    const changed = Boolean(cleanNext && prev && cleanNext !== prev);
    if (changed || opts.forceRefresh) {
      resetQuotaState({ clearAccountScope: true });
      if (cleanNext) quotaState.accountScopeKey = cleanNext;
      if (!state.disposed) void syncQuotaFromHost(true);
      return true;
    }
    if (cleanNext && !prev) {
      quotaState.accountScopeKey = cleanNext;
    }
    return false;
  }

  function getQuotaStatusLabelText(statusKey) {
    const keyMap = {
      available: 'quota.state.available',
      low: 'quota.state.low',
      exhausted: 'quota.state.exhausted',
      no_permission: 'quota.state.no_permission',
      stale: 'quota.state.stale',
      error: 'quota.state.error',
      unknown: 'quota.state.unknown'
    };
    return t(keyMap[statusKey] || 'quota.state.unknown');
  }

  function getQuotaShortBadgeText(statusKey) {
    const keyMap = {
      exhausted: 'quota.short.exhausted',
      no_permission: 'quota.short.no_permission',
      error: 'quota.short.error',
      stale: 'quota.short.stale',
      unknown: 'quota.short.unknown'
    };
    return keyMap[statusKey] ? t(keyMap[statusKey]) : '';
  }

  function getQuotaPillClass(statusKey) {
    if (statusKey === 'available') return 'pill-good';
    if (statusKey === 'low' || statusKey === 'stale') return 'pill-warn';
    if (statusKey === 'exhausted' || statusKey === 'error') return 'pill-danger';
    if (statusKey === 'no_permission') return 'pill-info';
    return 'pill-muted';
  }

  function formatQuotaDateTime(ms) {
    if (!Number.isFinite(Number(ms)) || Number(ms) <= 0) return t('quota.time.unknown');
    const d = new Date(Number(ms));
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${mo}-${da} ${hh}:${mi}:${ss}`;
  }

  function formatCountdownMsCompact(ms) {
    if (!Number.isFinite(Number(ms))) return t('quota.time.unknown');
    if (ms <= 0) return '0s';
    const sec = Math.ceil(ms / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (d > 0) return `${d}天${h}小时`;
    if (h > 0) return `${h}小时${m}分`;
    if (m > 0) return `${m}分`;
    return `${s}秒`;
  }

  function formatQuotaWindowTitle(bucket) {
    if (!bucket) return '';
    return bucket.windowLabel || '周期限额';
  }

  function getActiveQuotaModelInput() {
    if (activeSessionModelConfirmed && (activeSessionModelKey || activeSessionProductKey)) {
      if (activeSessionModelUnknown) {
        return {
          modelId: activeSessionModelKey || '',
          label: activeSessionModelLabel || activeSessionModelKey || activeSessionProductKey,
          productKey: activeSessionProductKey || '',
          role: activeSessionModelRole || undefined,
          isUnknownModel: true
        };
      }
      const cfgList = state.cascadeModelConfigs || state.scan?.cascadeModelConfigs || [];
      const activeKeyLower = String(activeSessionModelKey || '').trim().toLowerCase();
      const matched = activeKeyLower ? cfgList.find(c =>
        String(c?.modelId || '').trim().toLowerCase() === activeKeyLower ||
        String(c?.modelOrAlias?.model || '').trim().toLowerCase() === activeKeyLower
      ) : null;
      if (matched) return matched;
      return {
        modelId: activeSessionModelKey || '',
        label: activeSessionModelLabel || state.latest?.model || activeSessionModelKey || activeSessionProductKey,
        productKey: activeSessionProductKey || '',
        role: activeSessionModelRole || undefined
      };
    }
    if (state.latest?.modelId || state.latest?.model) {
      return {
        modelId: state.latest.modelId || state.latest.model,
        label: state.latest.model || state.latest.modelId
      };
    }
    return null;
  }

  function attachTokenEstimatesToQuotaView(view, nowMs) {
    const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
    if (!view || !Array.isArray(view.pools) || !core?.applyQuotaTokenEstimates) return view;
    const scopeKey = quotaState.accountScopeKey || view.accountScopeKey || 'anonymous';
    const historyLoaded = Array.isArray(ANTIGRAVITY_TOKEN_DATA.recentModelUsage);
    const usageEvents = historyLoaded ? ANTIGRAVITY_TOKEN_DATA.recentModelUsage : [];
    const coverageStartMs = ANTIGRAVITY_TOKEN_DATA.quotaUsageCoverageStartMs ?? null;
    let maxEvTs = 0;
    let sumEvTokens = 0;
    for (let i = 0; i < usageEvents.length; i++) {
      const ev = usageEvents[i];
      const evTs = Number(ev?.ts ?? ev?.timestamp ?? 0);
      if (Number.isFinite(evTs) && evTs > maxEvTs) maxEvTs = evTs;
      const evTok = Number(ev?.totalTokens ?? ev?.tok ?? 0);
      if (Number.isFinite(evTok) && evTok > 0) sumEvTokens += evTok;
    }
    const poolSig = view.pools.map(p => `${p.poolKey}:${(p.buckets || []).map(b => `${b.bucketId}=${b.remainingFraction ?? 'n'}`).join(',')}`).join(';');
    const computeSig = `${scopeKey}|${historyLoaded ? 1 : 0}|${view.fetchedAtMs || 0}|${coverageStartMs ?? 'null'}|${usageEvents.length}|${maxEvTs}|${Math.round(sumEvTokens)}|${poolSig}`;

    if (quotaLastEstComputeSig === computeSig && quotaCachedEstByKey) {
      const enrichedPools = view.pools.map(p => {
        const nextBuckets = (p.buckets || []).map(b => {
          const bKey = `${p.poolKey}::${b.bucketId || b.windowKey}`;
          return quotaCachedEstByKey[bKey] ? { ...b, tokenEstimate: quotaCachedEstByKey[bKey] } : b;
        });
        const pb = p.primaryBucket ? (nextBuckets.find(b => b.bucketId === p.primaryBucket.bucketId) || nextBuckets[0] || p.primaryBucket) : (nextBuckets[0] || null);
        return { ...p, buckets: nextBuckets, primaryBucket: pb, tokenEstimate: pb?.tokenEstimate || p.tokenEstimate || null };
      });
      return { ...view, pools: enrichedPools };
    }

    const calMap = loadQuotaCalibrationForScope(scopeKey);
    const applied = core.applyQuotaTokenEstimates(view, {
      accountScopeKey: scopeKey,
      usageEvents,
      historyCoverageStartMs: coverageStartMs,
      historyLoaded,
      calibrationMap: calMap,
      nowMs: view.fetchedAtMs || nowMs
    });
    // 历史用量首次扫描尚未落盘时只读推算，不向 localStorage 持久化外部消耗锁定状态，防止冷启动竞态污染整个周期
    if (historyLoaded && applied?.nextCalibrationMap) {
      saveQuotaCalibrationForScope(scopeKey, applied.nextCalibrationMap);
    }
    const cacheObj = {};
    for (const p of (applied?.snapshot?.pools || [])) {
      for (const b of (p.buckets || [])) {
        cacheObj[`${p.poolKey}::${b.bucketId || b.windowKey}`] = b.tokenEstimate || null;
      }
    }
    quotaLastEstComputeSig = computeSig;
    quotaCachedEstByKey = cacheObj;
    return applied?.snapshot || view;
  }

  function applyQuotaBadgeWindowModeToView(view, core) {
    if (!view || !Array.isArray(view.pools) || !view.pools.length) return view;
    const mode = VALID_QUOTA_WINDOW_MODES.includes(quotaBadgeWindowMode) ? quotaBadgeWindowMode : 'auto';
    const hasUnmatchedCurrent = Boolean(view.currentModel && !view.currentModel.poolKey) || Boolean(view.currentModel?.isUnknownModel);
    if (hasUnmatchedCurrent) {
      return {
        ...view,
        badge: {
          ...(view.badge || {}),
          windowMode: mode,
          dualBuckets: null,
          fraction: null,
          status: 'unknown',
          statusLabel: view.badge?.statusLabel || getQuotaStatusLabelText('unknown'),
          text: view.badge?.text || t('quota.short.unknown'),
          tag: '',
          pace: null
        },
        activeReset: {
          hasResetTime: false,
          resetTimeIso: null,
          resetAtMs: null,
          resetTimeText: null,
          countdownText: null,
          isResetPassed: false
        }
      };
    }
    const targetPool = (view.currentModel?.poolKey
      ? view.pools.find(p => p.poolKey === view.currentModel.poolKey)
      : null) || view.pools[0] || null;
    if (!targetPool || !Array.isArray(targetPool.buckets) || !targetPool.buckets.length) {
      return { ...view, badge: { ...(view.badge || {}), windowMode: mode, dualBuckets: null } };
    }
    const selFn = typeof selectPrimaryQuotaBucket === 'function' ? selectPrimaryQuotaBucket : core?.selectPrimaryQuotaBucket;
    const pickMode = mode === 'both' ? 'auto' : mode;
    const sel = selFn ? selFn(targetPool.buckets, pickMode) : null;
    const pb = sel?.primaryBucket || targetPool.primaryBucket || targetPool.buckets[0] || null;
    if (pb) {
      targetPool.primaryBucket = pb;
      targetPool.selectionReason = sel?.selectionReason || targetPool.selectionReason;
    }

    const fmtPct = f => (core?.formatQuotaPercentText ? core.formatQuotaPercentText(f) : `${Math.round(Number(f) * 100)}%`);
    let dualBuckets = null;
    const pairFn = typeof resolveQuotaWindowBucketPair === 'function' ? resolveQuotaWindowBucketPair : core?.resolveQuotaWindowBucketPair;
    if (mode === 'both' && pairFn && view.activeStatus !== 'error' && view.activeStatus !== 'no_permission') {
      const pair = pairFn(targetPool.buckets);
      if (pair?.bucket5h && pair?.bucket7d && pair.bucket5h.remainingFraction != null && pair.bucket7d.remainingFraction != null) {
        dualBuckets = [
          { key: '5h', text: `5h ${fmtPct(pair.bucket5h.remainingFraction)}` },
          { key: '7d', text: `7d ${fmtPct(pair.bucket7d.remainingFraction)}` }
        ];
      }
    }

    const nextBadge = { ...(view.badge || {}), windowMode: mode, dualBuckets };
    let nextActiveReset = view.activeReset;
    if (pb && pb.remainingFraction != null && view.activeStatus !== 'error' && view.activeStatus !== 'no_permission') {
      nextBadge.fraction = pb.remainingFraction;
      if (pb.isExhausted || pb.remainingFraction === 0) {
        nextBadge.text = t('quota.short.exhausted');
      } else {
        nextBadge.text = fmtPct(pb.remainingFraction);
      }
      nextBadge.tag = view.syncState === 'stale' ? t('quota.short.stale') : (pb.windowShort || '');
      nextBadge.pace = (pb.pace && pb.pace.available && view.syncState !== 'stale') ? pb.pace : null;
      nextActiveReset = {
        hasResetTime: Boolean(pb.hasResetTime),
        resetTimeIso: pb.resetTimeIso ?? null,
        resetAtMs: pb.resetAtMs ?? null,
        resetTimeText: pb.resetTimeText ?? null,
        countdownText: pb.countdownText ?? null,
        isResetPassed: Boolean(pb.isResetPassed)
      };
    }

    return {
      ...view,
      badge: nextBadge,
      activeReset: nextActiveReset
    };
  }

  function computeEffectiveQuotaView(nowMs = Date.now()) {
    const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
    const currentModelInput = getActiveQuotaModelInput();

    // 1. 优先复用 rawInput 通过 buildModelQuotaSnapshot 完整演算（支持测试注入原始响应或本地配置变更）
    if (quotaState.rawInput && core?.buildModelQuotaSnapshot) {
      const built = core.buildModelQuotaSnapshot({
        ...quotaState.rawInput,
        currentModel: currentModelInput,
        browsePoolKey: quotaState.browsePoolKey,
        fetchMeta: {
          fetchedAtMs: quotaState.lastSuccessAtMs ?? quotaState.lastFetchedAtMs,
          nextRefreshAtMs: quotaState.nextRefreshAtMs,
          staleThresholdMs: QUOTA_STALE_MS,
          error: quotaState.error,
          errorKind: quotaState.errorKind
        },
        nowMs
      });
      return applyQuotaBadgeWindowModeToView(attachTokenEstimatesToQuotaView(built, nowMs), core);
    }

    // 2. 基于主进程返回的标准化 snapshot 重新结合当前会话模型与实时 nowMs 刷新视图状态
    const base = quotaState.snapshot;
    if (!base) {
      const hasErr = Boolean(quotaState.error);
      return {
        schemaVersion: 1,
        syncState: hasErr ? 'error' : 'unknown',
        fetchedAtMs: quotaState.lastSuccessAtMs ?? quotaState.lastFetchedAtMs,
        nextRefreshAtMs: quotaState.nextRefreshAtMs,
        staleThresholdMs: QUOTA_STALE_MS,
        lastError: quotaState.error,
        errorKind: quotaState.errorKind,
        currentModel: currentModelInput ? { productLabel: String(currentModelInput.label || currentModelInput.modelId) } : null,
        activeStatus: hasErr ? 'error' : 'unknown',
        activeStatusLabel: getQuotaStatusLabelText(hasErr ? 'error' : 'unknown'),
        badge: {
          text: getQuotaShortBadgeText(hasErr ? 'error' : 'unknown'),
          tag: hasErr ? t('quota.retry') : '',
          fraction: null,
          status: hasErr ? 'error' : 'unknown',
          statusLabel: getQuotaStatusLabelText(hasErr ? 'error' : 'unknown')
        },
        activeReset: { hasResetTime: false, resetTimeText: null, countdownText: null, isResetPassed: false },
        browsePoolKey: quotaState.browsePoolKey,
        planTierName: ANTIGRAVITY_TOKEN_DATA.planStatus?.tierName || null,
        pools: []
      };
    }

    const updatedPools = (base.pools || []).map(p => {
      const nextBuckets = (p.buckets || []).map(b => {
        if (!b.resetTimeIso || !core?.formatQuotaResetMeta) return { ...b };
        const rm = core.formatQuotaResetMeta(b.resetTimeIso, nowMs);
        return {
          ...b,
          hasResetTime: rm.hasResetTime,
          resetAtMs: rm.resetAtMs,
          resetTimeText: rm.resetTimeText,
          countdownText: rm.countdownText,
          isResetPassed: rm.isResetPassed
        };
      });
      const pickMode = quotaBadgeWindowMode === 'both' ? 'auto' : quotaBadgeWindowMode;
      const sel = (typeof selectPrimaryQuotaBucket === 'function')
        ? selectPrimaryQuotaBucket(nextBuckets, pickMode)
        : (() => {
          const priced = nextBuckets.filter(b => b.remainingFraction !== null).sort((a, b) => a.remainingFraction - b.remainingFraction);
          return { primaryBucket: priced[0] || nextBuckets[0] || null, selectionReason: priced.length <= 1 ? 'single_window' : 'tighter_window' };
        })();
      const pb = sel.primaryBucket || p.primaryBucket || nextBuckets[0] || null;
      const pbFrac = pb?.remainingFraction ?? p.remainingFraction ?? null;
      const pbExhausted = pb ? Boolean(pb.isExhausted || pb.remainingFraction === 0) : Boolean(p.isExhausted);
      const nextStatus = p.noPermission
        ? 'no_permission'
        : (pbFrac == null
          ? (p.status || 'unknown')
          : (pbExhausted ? 'exhausted' : (pbFrac <= 0.2 ? 'low' : 'available')));
      return {
        ...p,
        buckets: nextBuckets,
        primaryBucket: pb,
        selectionReason: sel.selectionReason || p.selectionReason || 'single_window',
        status: nextStatus,
        remainingFraction: pbFrac,
        percentText: pb?.percentText ?? p.percentText ?? null,
        isExhausted: pbExhausted,
        hasResetTime: Boolean(pb?.hasResetTime ?? p.hasResetTime),
        resetTimeIso: pb?.resetTimeIso ?? p.resetTimeIso ?? null,
        resetAtMs: pb?.resetAtMs ?? p.resetAtMs ?? null,
        resetTimeText: pb?.resetTimeText ?? p.resetTimeText ?? null,
        countdownText: pb?.countdownText ?? p.countdownText ?? null,
        isResetPassed: Boolean(pb?.isResetPassed ?? p.isResetPassed)
      };
    });

    // 针对实时切换后的会话模型重新匹配池与模型
    const targetCandidates = currentModelInput
      ? (typeof currentModelInput === 'object'
        ? [currentModelInput.modelId, currentModelInput.modelOrAlias?.model, currentModelInput.label, currentModelInput.model]
        : [String(currentModelInput)]
      ).filter(v => typeof v === 'string' && v.trim())
      : [];
    const targetLowers = targetCandidates.map(v => v.trim().toLowerCase());
    const targetStripped = targetLowers.map(v => v.replace(/^model_/, ''));
    const normFn = core?.normalizeModelLookupName;
    const targetNorms = normFn
      ? [...new Set(targetCandidates.map(v => normFn(v)).filter(Boolean))]
      : [];
    let matchedPool = null;
    let matchedModel = null;
    if (!currentModelInput?.isUnknownModel && (targetLowers.length > 0 || currentModelInput?.productKey)) {
      for (const p of updatedPools) {
        for (const m of (p.models || [])) {
          const allIds = [...(m.modelIds || []), ...(m.aliases || [])].map(x => String(x).toLowerCase());
          if (allIds.some(id => targetLowers.includes(id) || targetStripped.includes(id.replace(/^model_/, '')))) {
            matchedPool = p;
            matchedModel = m;
            break;
          }
        }
        if (matchedPool) break;
      }
      if (!matchedPool && currentModelInput?.productKey) {
        for (const p of updatedPools) {
          for (const m of (p.models || [])) {
            if (m.productKey && m.productKey === currentModelInput.productKey) {
              matchedPool = p;
              matchedModel = m;
              break;
            }
          }
          if (matchedPool) break;
        }
      }
      if (!matchedPool) {
        for (const p of updatedPools) {
          for (const m of (p.models || [])) {
            if (m.productLabel && targetLowers.includes(m.productLabel.toLowerCase())) {
              matchedPool = p;
              matchedModel = m;
              break;
            }
            if (normFn && m.productLabel) {
              const mNorm = normFn(m.productLabel);
              if (mNorm && targetNorms.includes(mNorm)) {
                matchedPool = p;
                matchedModel = m;
                break;
              }
            }
          }
          if (matchedPool) break;
        }
      }
      if (!matchedPool && core?.getSharedQuotaGroupKey) {
        const gKey = core.getSharedQuotaGroupKey(currentModelInput);
        matchedPool = updatedPools.find(p => p.poolKey === gKey) || null;
        if (matchedPool) matchedModel = matchedPool.models?.[0] || null;
      }
    }

    const lastOkMs = quotaState.lastSuccessAtMs ?? base.fetchedAtMs ?? null;
    const ageExpired = lastOkMs !== null && (nowMs - lastOkMs > QUOTA_STALE_MS);
    const anyResetPassed = updatedPools.some(p => p.isResetPassed && p.remainingFraction === 0);
    const hasAnyPool = updatedPools.some(p => p.remainingFraction !== null || p.noPermission);
    let syncState = 'unknown';
    if (!hasAnyPool && quotaState.error) syncState = 'error';
    else if (hasAnyPool && (quotaState.error || ageExpired || anyResetPassed)) syncState = 'stale';
    else if (hasAnyPool) syncState = 'fresh';

    const paceFn = typeof evaluateQuotaPace === 'function' ? evaluateQuotaPace : core?.evaluateQuotaPace;
    if (paceFn) {
      for (const p of updatedPools) {
        const paceStatus = p.noPermission
          ? 'no_permission'
          : (syncState === 'error' || syncState === 'stale' ? syncState : p.status);
        for (const b of (p.buckets || [])) {
          b.pace = paceFn(b, nowMs, { status: paceStatus });
        }
        if (p.primaryBucket) {
          const matchedBucket = (p.buckets || []).find(x => x === p.primaryBucket || (p.primaryBucket.bucketId && x.bucketId === p.primaryBucket.bucketId));
          if (matchedBucket && matchedBucket.pace) p.primaryBucket.pace = matchedBucket.pace;
          else p.primaryBucket.pace = paceFn(p.primaryBucket, nowMs, { status: paceStatus });
        }
      }
    }

    let activeStatus = 'unknown';
    let badgeText = t('quota.short.unknown');
    let badgeTag = '';
    let activeFraction = null;
    let activeReset = { hasResetTime: false, resetTimeText: null, countdownText: null, isResetPassed: false };

    if (syncState === 'error') {
      activeStatus = 'error';
      badgeText = t('quota.short.error');
      badgeTag = t('quota.retry');
    } else if (matchedModel?.noPermission || matchedPool?.noPermission) {
      activeStatus = 'no_permission';
      badgeText = t('quota.short.no_permission');
    } else if (matchedPool) {
      activeFraction = matchedPool.remainingFraction;
      activeReset = {
        hasResetTime: matchedPool.hasResetTime,
        resetTimeIso: matchedPool.resetTimeIso,
        resetAtMs: matchedPool.resetAtMs,
        resetTimeText: matchedPool.resetTimeText,
        countdownText: matchedPool.countdownText,
        isResetPassed: matchedPool.isResetPassed
      };
      if (matchedPool.remainingFraction === null) {
        activeStatus = syncState === 'stale' ? 'stale' : 'unknown';
        badgeText = t(syncState === 'stale' ? 'quota.short.stale' : 'quota.short.unknown');
      } else if (matchedPool.isExhausted || matchedPool.remainingFraction === 0) {
        activeStatus = syncState === 'stale' ? 'stale' : 'exhausted';
        badgeText = t('quota.short.exhausted');
        badgeTag = matchedPool.primaryBucket?.windowShort || '';
      } else {
        activeStatus = syncState === 'stale' ? 'stale' : (matchedPool.remainingFraction <= 0.2 ? 'low' : 'available');
        badgeText = core?.formatQuotaPercentText ? core.formatQuotaPercentText(matchedPool.remainingFraction) : matchedPool.percentText;
        badgeTag = syncState === 'stale' ? t('quota.short.stale') : (matchedPool.primaryBucket?.windowShort || '');
      }
    } else if (!currentModelInput?.isUnknownModel && syncState === 'stale') {
      activeStatus = 'stale';
      badgeText = t('quota.short.stale');
    }

    const baseOut = attachTokenEstimatesToQuotaView({
      ...base,
      syncState,
      fetchedAtMs: lastOkMs,
      nextRefreshAtMs: quotaState.nextRefreshAtMs,
      lastError: quotaState.error,
      errorKind: quotaState.errorKind,
      currentModel: matchedModel
        ? {
          productKey: matchedModel.productKey,
          productLabel: matchedModel.productLabel,
          poolKey: matchedPool.poolKey,
          poolTitle: matchedPool.title,
          noPermission: matchedModel.noPermission,
          unavailabilityReason: matchedModel.unavailabilityReason,
          noticeText: matchedModel.noticeText
        }
        : (currentModelInput
          ? {
            productLabel: String(currentModelInput.label || currentModelInput.modelId),
            poolKey: null,
            poolTitle: null,
            isUnknownModel: Boolean(currentModelInput.isUnknownModel)
          }
          : base.currentModel),
      activeStatus,
      activeStatusLabel: getQuotaStatusLabelText(activeStatus),
      badge: {
        text: badgeText,
        tag: badgeTag,
        fraction: activeFraction,
        status: activeStatus,
        statusLabel: getQuotaStatusLabelText(activeStatus)
      },
      activeReset,
      browsePoolKey: quotaState.browsePoolKey || matchedPool?.poolKey || updatedPools[0]?.poolKey || null,
      pools: updatedPools
    }, nowMs);
    return applyQuotaBadgeWindowModeToView(baseOut, core);
  }

  function formatBucketTokenEstimateLine(est) {
    if (!est || est.estSource === 'unavailable' || est.estSource === 'unknown') return '';
    if (est.estBasis === 'exhausted' || est.estSource === 'exhausted' || est.estRemainingTokens === 0) {
      return t('quota.est.exhausted');
    }
    if (est.estBasis === 'incomplete_samples' || est.estSource === 'incomplete') {
      return t('quota.est.incomplete');
    }
    if (est.estBasis === 'calibration_expired' || est.estSource === 'expired') {
      return t('quota.est.expired');
    }
    if (est.estBasis === 'coverage_incomplete') {
      return t('quota.est.coverageIncomplete');
    }
    if (est.estRemainingTokens != null && est.estRemainingShort) {
      let basisKey = 'quota.est.basisCached';
      if (est.estBasis === 'stale_with_divergence' || est.estSource === 'unreliable_cached') {
        basisKey = 'quota.est.basisStaleDivergence';
      } else if (est.estBasis === 'delta_calibrated' && est.estSource === 'delta') {
        basisKey = 'quota.est.basisDelta';
      } else if (est.estBasis === 'cycle_estimated' && est.estSource === 'cycle') {
        basisKey = 'quota.est.basisCycle';
      }
      const mainPart = t('quota.est.approx', { tokens: est.estRemainingShort });
      const basisPart = t(basisKey);
      const mixedPart = est.mixedPoolModels ? ` (${t('quota.est.mixedModels')})` : '';
      const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : null;
      const usedShort = est.cycleTokensUsed > 0 && core?.formatApproxTokensShort
        ? core.formatApproxTokensShort(est.cycleTokensUsed)
        : null;
      return usedShort
        ? `${mainPart} · ${basisPart}${mixedPart} · ${t('quota.est.cycleUsed', { used: usedShort })}`
        : `${mainPart} · ${basisPart}${mixedPart}`;
    }
    return t('quota.est.waiting');
  }

  function getChildAttr(node, name) {
    if (!node) return null;
    if (typeof node.getAttribute === 'function') return node.getAttribute(name);
    return node.attributes?.[name] ?? null;
  }

  function reconcileQuotaChildOrder(container, desiredNodes) {
    const cur = Array.from(container.children || []);
    const sameOrder = cur.length === desiredNodes.length && cur.every((n, idx) => n === desiredNodes[idx]);
    if (sameOrder) return;
    if (typeof container.removeChild === 'function' && typeof container.insertBefore === 'function') {
      const wantSet = new Set(desiredNodes);
      for (const ch of cur) {
        if (!wantSet.has(ch)) container.removeChild(ch);
      }
      for (let i = 0; i < desiredNodes.length; i++) {
        const node = desiredNodes[i];
        const atIdx = container.children[i] || null;
        if (atIdx !== node) {
          container.insertBefore(node, atIdx);
        }
      }
      return;
    }
    if (typeof container.replaceChildren === 'function') {
      container.replaceChildren(...desiredNodes);
    } else {
      if (Array.isArray(container.children)) container.children.length = 0;
      for (const n of desiredNodes) container.appendChild?.(n);
    }
  }

  function getQuotaPaceTierLabel(pace) {
    if (!pace || !pace.tierKey) return '';
    if (pace.tierKey === 'surplus') return t('quota.pace.surplus');
    if (pace.tierKey === 'balanced') return t('quota.pace.balanced');
    if (pace.tierKey === 'fast') return t('quota.pace.fast');
    return t('quota.pace.overburn');
  }

  function formatQuotaPaceDeltaText(pace) {
    if (!pace || !pace.available) return '';
    const label = getQuotaPaceTierLabel(pace);
    if (pace.isExhausted) return `${label} · ${t('quota.pace.exhaustedTag')}`;
    if (pace.tier === 2 && pace.deltaPct === 0) return label;
    const sign = pace.deltaPct >= 0 ? '+' : '';
    return `${label} ${sign}${pace.deltaPct}%`;
  }

  function computePaceRingDotCoords(cx, cy, radius, timeRemaining) {
    const tFrac = Math.max(0, Math.min(1, Number(timeRemaining) || 0));
    const angle = -Math.PI / 2 + 2 * Math.PI * tFrac;
    return {
      x: Number((cx + radius * Math.cos(angle)).toFixed(2)),
      y: Number((cy + radius * Math.sin(angle)).toFixed(2))
    };
  }

  function renderQuotaBucketsContainer(container, buckets, statusOverride = null, opts = {}) {
    if (!container) return;
    const list = Array.isArray(buckets) ? buckets : [];
    const animate = Boolean(opts.animate);
    const nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
    if (!list.length) {
      reconcileQuotaChildOrder(container, []);
      return;
    }

    const MINI_RING_C = 2 * Math.PI * 5.5;
    const existingRows = new Map();
    for (const child of Array.from(container.children || [])) {
      const bKey = getChildAttr(child, 'data-bucket-key');
      if (bKey) existingRows.set(bKey, child);
    }

    const desiredRows = [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const bKey = String(b.bucketId || b.windowKey || `b-${i}`);

      let row = existingRows.get(bKey);
      let refs = row ? quotaNodeRefsMap.get(row) : null;

      if (!row || !refs) {
        row = document.createElement('div');
        row.className = 'quota-bucket-row';
        row.setAttribute('data-bucket-key', bKey);

        const meta = document.createElement('div');
        meta.className = 'quota-bucket-meta';

        const leftBox = document.createElement('span');
        leftBox.className = 'quota-bucket-left';

        const miniSvg = createQuotaSvgEl('svg');
        let miniFill = null;
        let miniDot = null;
        if (miniSvg) {
          miniSvg.setAttribute('class', 'quota-mini-ring-svg');
          miniSvg.setAttribute('width', '15');
          miniSvg.setAttribute('height', '15');
          miniSvg.setAttribute('viewBox', '0 0 16 16');
          miniSvg.setAttribute('aria-hidden', 'true');
          const miniTrack = createQuotaSvgEl('circle');
          miniFill = createQuotaSvgEl('circle');
          miniDot = createQuotaSvgEl('circle');
          if (miniTrack) {
            miniTrack.setAttribute('class', 'quota-mini-ring-track');
            miniTrack.setAttribute('cx', '8');
            miniTrack.setAttribute('cy', '8');
            miniTrack.setAttribute('r', '5.5');
            miniTrack.setAttribute('fill', 'none');
            miniTrack.setAttribute('stroke-width', '2');
            miniSvg.appendChild(miniTrack);
          }
          if (miniFill) {
            miniFill.setAttribute('class', 'quota-mini-ring-fill');
            miniFill.setAttribute('cx', '8');
            miniFill.setAttribute('cy', '8');
            miniFill.setAttribute('r', '5.5');
            miniFill.setAttribute('fill', 'none');
            miniFill.setAttribute('stroke-width', '2');
            miniFill.setAttribute('stroke-linecap', 'round');
            miniFill.setAttribute('transform', 'rotate(-90 8 8)');
            miniFill.setAttribute('stroke-dasharray', `${MINI_RING_C.toFixed(2)} ${MINI_RING_C.toFixed(2)}`);
            miniFill.setAttribute('stroke-dashoffset', MINI_RING_C.toFixed(2));
            miniSvg.appendChild(miniFill);
          }
          if (miniDot) {
            miniDot.setAttribute('class', 'quota-mini-pace-dot');
            miniDot.setAttribute('cx', '8');
            miniDot.setAttribute('cy', '2.5');
            miniDot.setAttribute('r', '1.35');
            miniDot.hidden = true;
            miniSvg.appendChild(miniDot);
          }
          leftBox.appendChild(miniSvg);
        }

        const nameEl = document.createElement('span');
        nameEl.className = 'quota-bucket-name';
        leftBox.appendChild(nameEl);

        const valEl = document.createElement('span');
        valEl.className = 'quota-bucket-val';
        const pctEl = document.createElement('span');
        pctEl.className = 'quota-pct-num';
        const resetEl = document.createElement('span');
        resetEl.className = 'quota-reset-span';
        valEl.appendChild(pctEl);
        valEl.appendChild(resetEl);

        meta.appendChild(leftBox);
        meta.appendChild(valEl);

        const track = document.createElement('div');
        track.className = 'quota-bar-track';
        const fillEl = document.createElement('div');
        fillEl.className = 'quota-bar-fill';
        track.appendChild(fillEl);

        // 独立充能动画层：保留在 track.children[1]，兼容既有充能动画与测试索引
        const chargeStage = document.createElement('div');
        chargeStage.className = 'quota-bar-charge-stage';
        chargeStage.hidden = true;
        const chargeFill = document.createElement('div');
        chargeFill.className = 'quota-bar-charge-fill';
        const chargeSheen = document.createElement('div');
        chargeSheen.className = 'quota-bar-charge-sheen';
        chargeStage.appendChild(chargeFill);
        chargeStage.appendChild(chargeSheen);
        track.appendChild(chargeStage);

        // 20 格离散分段上轨层：保留在 track.children[2]，原地复用不重建
        const segsWrap = document.createElement('div');
        segsWrap.className = 'quota-bar-segments';
        const segFills = [];
        for (let sIdx = 0; sIdx < 20; sIdx++) {
          const seg = document.createElement('span');
          seg.className = 'quota-seg';
          const segFill = document.createElement('span');
          segFill.className = 'quota-seg-fill';
          seg.appendChild(segFill);
          segsWrap.appendChild(seg);
          segFills.push(segFill);
        }
        track.appendChild(segsWrap);

        // 时间基准与消耗节奏下轨：原地复用于 row.children[2]
        const paceWrap = document.createElement('div');
        paceWrap.className = 'quota-pace-wrap';
        paceWrap.hidden = true;

        const paceTrack = document.createElement('div');
        paceTrack.className = 'quota-pace-track';
        const paceTimeFill = document.createElement('div');
        paceTimeFill.className = 'quota-pace-time-fill';
        const paceGap = document.createElement('div');
        paceGap.className = 'quota-pace-gap';
        paceGap.hidden = true;
        const paceTick = document.createElement('div');
        paceTick.className = 'quota-pace-tick';
        paceTrack.appendChild(paceTimeFill);
        paceTrack.appendChild(paceGap);
        paceTrack.appendChild(paceTick);

        const paceMeta = document.createElement('div');
        paceMeta.className = 'quota-pace-meta';
        const paceTimeText = document.createElement('span');
        paceTimeText.className = 'quota-pace-time-text';
        const paceTierPill = document.createElement('span');
        paceTierPill.className = 'quota-pace-tier-pill';
        paceMeta.appendChild(paceTimeText);
        paceMeta.appendChild(paceTierPill);

        paceWrap.appendChild(paceTrack);
        paceWrap.appendChild(paceMeta);

        const estEl = document.createElement('div');
        estEl.className = 'quota-bucket-est';
        estEl.hidden = true;

        row.appendChild(meta);
        row.appendChild(track);
        row.appendChild(paceWrap);
        row.appendChild(estEl);
        refs = {
          nameEl,
          miniSvg,
          miniFill,
          miniDot,
          pctEl,
          resetEl,
          track,
          fillEl,
          chargeStage,
          chargeFill,
          chargeSheen,
          chargeRef: { track, chargeStage, segFills, activeCells: 0, chargeEligible: false },
          segsWrap,
          segFills,
          paceWrap,
          paceTimeFill,
          paceGap,
          paceTick,
          paceTimeText,
          paceTierPill,
          estEl
        };
        quotaNodeRefsMap.set(row, refs);
      }

      const {
        nameEl, miniSvg, miniFill, miniDot, pctEl, resetEl, track, fillEl,
        chargeStage, chargeRef, segsWrap, segFills,
        paceWrap, paceTimeFill, paceGap, paceTick, paceTimeText, paceTierPill, estEl
      } = refs;
      if (nameEl) setQuotaTextIfChanged(nameEl, formatQuotaWindowTitle(b));

      const pace = (statusOverride === 'no_permission' || opts.paceSuppressed)
        ? null
        : (b.pace && b.pace.available ? b.pace : null);

      if (pace) {
        setQuotaAttrIfChanged(row, 'data-pace-tier', String(pace.tier));
      } else {
        removeQuotaAttrIfPresent(row, 'data-pace-tier');
      }

      if (pctEl) {
        if (statusOverride === 'no_permission') {
          animateQuotaPercentNode(pctEl, null, false, t('quota.short.no_permission'));
        } else if (b.remainingFraction == null) {
          animateQuotaPercentNode(pctEl, null, false, t('quota.time.unknown'));
        } else {
          animateQuotaPercentNode(pctEl, b.remainingFraction, animate, b.percentText);
        }
      }

      if (resetEl) {
        const resetSuffix = b.hasResetTime
          ? ` · ${b.resetTimeText}${b.countdownText ? ` (${b.isResetPassed ? b.countdownText : formatCountdownMsCompact((b.resetAtMs || 0) - nowMs)})` : ''}`
          : ` · ${t('quota.time.reset')}: ${t('quota.time.unknown')}`;
        setQuotaTextIfChanged(resetEl, resetSuffix);
      }

      const bStatus = statusOverride || (b.remainingFraction == null
        ? 'unknown'
        : (b.isExhausted || b.remainingFraction === 0 ? 'exhausted' : (b.remainingFraction <= 0.2 ? 'low' : 'available')));
      const hasValidFrac = b.remainingFraction != null && Number.isFinite(Number(b.remainingFraction)) && statusOverride !== 'no_permission';
      const scaleVal = b.remainingFraction == null ? 0 : Math.max(0, Math.min(1, b.remainingFraction));
      const scaleStr = scaleVal.toFixed(4);
      const stageWidthStr = `${(scaleVal * 100).toFixed(2)}%`;

      if (miniSvg && miniFill) {
        if (!hasValidFrac) {
          setQuotaAttrIfChanged(miniFill, 'stroke-dashoffset', MINI_RING_C.toFixed(2));
          if (miniDot) setQuotaHiddenIfChanged(miniDot, true);
        } else {
          const offsetStr = (MINI_RING_C * (1 - scaleVal)).toFixed(2);
          setQuotaAttrIfChanged(miniFill, 'stroke-dashoffset', offsetStr);
          if (miniDot) {
            if (pace) {
              const pos = computePaceRingDotCoords(8, 8, 5.5, pace.timeRemaining);
              setQuotaAttrIfChanged(miniDot, 'cx', String(pos.x));
              setQuotaAttrIfChanged(miniDot, 'cy', String(pos.y));
              setQuotaHiddenIfChanged(miniDot, false);
            } else {
              setQuotaHiddenIfChanged(miniDot, true);
            }
          }
        }
      }

      if (fillEl) {
        setQuotaAttrIfChanged(fillEl, 'data-status', bStatus);
        if (getChildAttr(fillEl, 'data-fraction') !== scaleStr) {
          fillEl.setAttribute('data-fraction', scaleStr);
          if (typeof fillEl.style?.setProperty === 'function') {
            fillEl.style.setProperty('--quota-scale', scaleStr);
          }
          if (fillEl.style) {
            fillEl.style.transform = `scaleX(${scaleStr})`;
          }
        }
        let activeCells = 0;
        if (segsWrap && Array.isArray(segFills) && segFills.length === 20) {
          setQuotaAttrIfChanged(segsWrap, 'data-status', bStatus);
          if (hasValidFrac) {
            setQuotaHiddenIfChanged(segsWrap, false);
            const EPS = 1e-9;
            const fullBlocks = pace
              ? pace.fullBlocks
              : Math.min(20, Math.floor(scaleVal * 20 + EPS));
            const partialRaw = pace
              ? pace.partialBlockFrac
              : (fullBlocks >= 20 ? 0 : Math.max(0, scaleVal * 20 - fullBlocks));
            const partialFrac = partialRaw < EPS ? 0 : partialRaw;
            const minVis = pace
              ? pace.hasMinVisibleBlock
              : (scaleVal > 0 && fullBlocks === 0 && partialFrac > 0);
            const minOpacity = pace
              ? pace.partialVisualOpacity
              : (minVis && partialFrac < 0.25 ? 0.25 : partialFrac);
            activeCells = Math.min(20, fullBlocks + (partialFrac > 0 ? 1 : 0));

            for (let sIdx = 0; sIdx < 20; sIdx++) {
              const sf = segFills[sIdx];
              if (!sf?.style) continue;
              if (sIdx < fullBlocks) {
                if (sf.style.width !== '100%') sf.style.width = '100%';
                if (sf.style.opacity !== '1') sf.style.opacity = '1';
                sf.style.setProperty?.('--seg-opacity', '1');
              } else if (sIdx === fullBlocks && partialFrac > 0) {
                if (minVis && partialFrac < 0.25) {
                  if (sf.style.width !== '100%') sf.style.width = '100%';
                  const opStr = String(minOpacity);
                  if (sf.style.opacity !== opStr) sf.style.opacity = opStr;
                  sf.style.setProperty?.('--seg-opacity', opStr);
                } else {
                  const wStr = `${(partialFrac * 100).toFixed(1)}%`;
                  if (sf.style.width !== wStr) sf.style.width = wStr;
                  if (sf.style.opacity !== '0.85') sf.style.opacity = '0.85';
                  sf.style.setProperty?.('--seg-opacity', '0.85');
                }
              } else {
                if (sf.style.width !== '0%') sf.style.width = '0%';
                if (sf.style.opacity !== '0') sf.style.opacity = '0';
                sf.style.setProperty?.('--seg-opacity', '0');
                removeQuotaAttrIfPresent(sf, 'data-cell-pulse');
                sf.style?.removeProperty?.('--quota-cell-delay');
              }
            }
          } else {
            setQuotaHiddenIfChanged(segsWrap, true);
          }
        }

        const chargeEligible = Boolean(
          statusOverride !== 'no_permission' &&
          bStatus !== 'no_permission' &&
          bStatus !== 'unknown' &&
          b.remainingFraction != null &&
          Number.isFinite(Number(b.remainingFraction)) &&
          scaleVal > 0 &&
          activeCells > 0
        );
        if (chargeStage) {
          setQuotaAttrIfChanged(chargeStage, 'data-status', bStatus);
          if (getChildAttr(chargeStage, 'data-fraction') !== scaleStr) {
            chargeStage.setAttribute('data-fraction', scaleStr);
            if (chargeStage.style) {
              chargeStage.style.width = stageWidthStr;
            }
          }
        }
        if (track) {
          setQuotaAttrIfChanged(track, 'data-charge-eligible', chargeEligible ? 'true' : 'false');
          setQuotaAttrIfChanged(track, 'data-segmented', hasValidFrac ? 'true' : 'false');
          if (!chargeEligible) {
            removeQuotaAttrIfPresent(track, 'data-charging');
            if (chargeStage) setQuotaHiddenIfChanged(chargeStage, true);
            if (chargeRef) quotaActiveChargeRefs.delete(chargeRef);
          }
        }
        if (chargeRef) {
          chargeRef.activeCells = activeCells;
          chargeRef.chargeEligible = chargeEligible;
          if (chargeEligible && Array.isArray(opts.chargeTargets)) {
            opts.chargeTargets.push(chargeRef);
          }
        }
      }

      if (paceWrap) {
        if (pace) {
          setQuotaHiddenIfChanged(paceWrap, false);
          setQuotaAttrIfChanged(paceWrap, 'data-pace-tier', String(pace.tier));
          const timeLeftPctStr = `${(pace.timeRemaining * 100).toFixed(2)}%`;
          if (paceTimeFill?.style && paceTimeFill.style.width !== timeLeftPctStr) {
            paceTimeFill.style.width = timeLeftPctStr;
          }
          if (paceTick?.style && paceTick.style.left !== timeLeftPctStr) {
            paceTick.style.left = timeLeftPctStr;
          }
          if (paceGap) {
            if (pace.hasGap && pace.gapWidthPct > 0) {
              setQuotaHiddenIfChanged(paceGap, false);
              setQuotaAttrIfChanged(paceGap, 'data-pace-tier', String(pace.tier));
              if (paceGap.style) {
                const lStr = `${pace.gapLeftPct.toFixed(2)}%`;
                const wStr = `${pace.gapWidthPct.toFixed(2)}%`;
                if (paceGap.style.left !== lStr) paceGap.style.left = lStr;
                if (paceGap.style.width !== wStr) paceGap.style.width = wStr;
              }
            } else {
              setQuotaHiddenIfChanged(paceGap, true);
            }
          }
          const countdownStr = formatCountdownMsCompact(pace.remainingTimeMs);
          if (paceTimeText) {
            setQuotaTextIfChanged(paceTimeText, t('quota.pace.resetIn', { countdown: countdownStr, pct: pace.timePct }));
          }
          const pillLabel = formatQuotaPaceDeltaText(pace);
          if (paceTierPill) {
            setQuotaAttrIfChanged(paceTierPill, 'data-pace-tier', String(pace.tier));
            setQuotaTextIfChanged(paceTierPill, pillLabel);
          }
          const deltaSign = pace.deltaPct >= 0 ? '+' : '';
          const tipLines = [
            t('quota.pace.tooltip', {
              quotaPct: pace.quotaPct,
              timePct: pace.timePct,
              countdown: countdownStr,
              window: formatQuotaWindowTitle(b),
              deltaStr: `${deltaSign}${pace.deltaPct}%`,
              tierLabel: getQuotaPaceTierLabel(pace)
            })
          ];
          if (pace.estRunoutMs) {
            tipLines.push(t('quota.pace.estRunout', { eta: formatCountdownMsCompact(pace.estRunoutMs) }));
          }
          const tipText = tipLines.join('\n');
          if (paceWrap.title !== tipText) paceWrap.title = tipText;
        } else {
          setQuotaHiddenIfChanged(paceWrap, true);
          removeQuotaAttrIfPresent(paceWrap, 'data-pace-tier');
          if (paceGap) setQuotaHiddenIfChanged(paceGap, true);
        }
      }

      if (estEl) {
        const estText = statusOverride === 'no_permission' ? '' : formatBucketTokenEstimateLine(b.tokenEstimate);
        if (estText) {
          setQuotaHiddenIfChanged(estEl, false);
          setQuotaTextIfChanged(estEl, estText);
        } else {
          setQuotaHiddenIfChanged(estEl, true);
          setQuotaTextIfChanged(estEl, '');
        }
      }
      desiredRows.push(row);
    }

    reconcileQuotaChildOrder(container, desiredRows);
  }

  function renderPoolCompactList(compactBox, pool, paceSuppressed = false) {
    if (!compactBox) return;
    const list = Array.isArray(pool?.buckets) ? pool.buckets : [];
    if (pool?.noPermission || !list.length) {
      setQuotaHiddenIfChanged(compactBox, true);
      reconcileQuotaChildOrder(compactBox, []);
      return;
    }
    setQuotaHiddenIfChanged(compactBox, false);

    const existingRows = new Map();
    for (const ch of Array.from(compactBox.children || [])) {
      const bk = getChildAttr(ch, 'data-bucket-key');
      if (bk) existingRows.set(bk, ch);
    }

    const desiredRows = [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const bKey = String(b.bucketId || b.windowKey || `b-${i}`);
      let cRow = existingRows.get(bKey);
      let cRefs = cRow ? quotaNodeRefsMap.get(cRow) : null;

      if (!cRow || !cRefs) {
        cRow = document.createElement('div');
        cRow.className = 'quota-pool-compact-row';
        cRow.setAttribute('data-bucket-key', bKey);

        const winEl = document.createElement('span');
        winEl.className = 'quota-compact-win';

        const barEl = document.createElement('div');
        barEl.className = 'quota-compact-bar';
        const cFill = document.createElement('div');
        cFill.className = 'quota-compact-fill';
        const cGap = document.createElement('div');
        cGap.className = 'quota-compact-gap';
        cGap.hidden = true;
        const cTick = document.createElement('div');
        cTick.className = 'quota-compact-tick';
        cTick.hidden = true;
        barEl.appendChild(cFill);
        barEl.appendChild(cGap);
        barEl.appendChild(cTick);

        const cVal = document.createElement('span');
        cVal.className = 'quota-compact-val';
        const cTier = document.createElement('span');
        cTier.className = 'quota-compact-tier';
        cTier.hidden = true;

        cRow.appendChild(winEl);
        cRow.appendChild(barEl);
        cRow.appendChild(cVal);
        cRow.appendChild(cTier);

        cRefs = { winEl, cFill, cGap, cTick, cVal, cTier };
        quotaNodeRefsMap.set(cRow, cRefs);
      }

      const { winEl, cFill, cGap, cTick, cVal, cTier } = cRefs;
      const wShort = b.windowShort || (b.windowKey === '5h' ? '5h' : (b.windowKey === 'weekly' ? '7d' : (b.windowKey === 'daily' ? '24h' : '—')));
      setQuotaTextIfChanged(winEl, wShort);

      const pace = !paceSuppressed && b.pace && b.pace.available ? b.pace : null;
      const frac = b.remainingFraction == null ? null : Math.max(0, Math.min(1, Number(b.remainingFraction)));
      const bStatus = frac == null
        ? 'unknown'
        : (b.isExhausted || frac === 0 ? 'exhausted' : (frac <= 0.2 ? 'low' : 'available'));

      if (pace) {
        setQuotaAttrIfChanged(cRow, 'data-pace-tier', String(pace.tier));
      } else {
        removeQuotaAttrIfPresent(cRow, 'data-pace-tier');
      }

      if (cFill) {
        setQuotaAttrIfChanged(cFill, 'data-status', bStatus);
        const isZeroFill = frac == null || frac === 0 || b.isExhausted === true;
        if (isZeroFill) {
          setQuotaAttrIfChanged(cFill, 'data-empty', 'true');
          if (cFill.style && cFill.style.width !== '0%') cFill.style.width = '0%';
        } else {
          removeQuotaAttrIfPresent(cFill, 'data-empty');
          const wPct = `${(frac * 100).toFixed(1)}%`;
          if (cFill.style && cFill.style.width !== wPct) cFill.style.width = wPct;
        }
      }
      if (cGap) {
        if (pace && pace.hasGap && pace.gapWidthPct > 0) {
          setQuotaHiddenIfChanged(cGap, false);
          setQuotaAttrIfChanged(cGap, 'data-pace-tier', String(pace.tier));
          if (cGap.style) {
            const lStr = `${pace.gapLeftPct.toFixed(2)}%`;
            const wStr = `${pace.gapWidthPct.toFixed(2)}%`;
            if (cGap.style.left !== lStr) cGap.style.left = lStr;
            if (cGap.style.width !== wStr) cGap.style.width = wStr;
          }
        } else {
          setQuotaHiddenIfChanged(cGap, true);
        }
      }
      if (cTick) {
        if (pace) {
          setQuotaHiddenIfChanged(cTick, false);
          const tStr = `${(pace.timeRemaining * 100).toFixed(2)}%`;
          if (cTick.style && cTick.style.left !== tStr) cTick.style.left = tStr;
        } else {
          setQuotaHiddenIfChanged(cTick, true);
        }
      }
      if (cVal) {
        setQuotaTextIfChanged(cVal, frac == null ? t('quota.time.unknown') : (b.percentText || `${Math.round(frac * 100)}%`));
      }
      if (cTier) {
        if (pace) {
          setQuotaHiddenIfChanged(cTier, false);
          setQuotaTextIfChanged(cTier, getQuotaPaceTierLabel(pace));
        } else {
          setQuotaHiddenIfChanged(cTier, true);
          setQuotaTextIfChanged(cTier, '');
        }
      }
      desiredRows.push(cRow);
    }
    reconcileQuotaChildOrder(compactBox, desiredRows);
  }

  function syncComposerStatusBarWidth() {
    const csbBar = el('composer-status-bar');
    if (!csbBar) return 'normal';
    let hostWidth = 0;
    try {
      const parentRect = csbBar.parentElement?.getBoundingClientRect?.();
      if (parentRect && Number.isFinite(parentRect.width) && parentRect.width > 0) {
        hostWidth = parentRect.width;
      }
    } catch { }
    if (!hostWidth && typeof window !== 'undefined' && Number.isFinite(Number(window.innerWidth)) && Number(window.innerWidth) > 0) {
      hostWidth = Number(window.innerWidth);
    }
    const mode = hostWidth > 0 && hostWidth < 500
      ? 'tight'
      : (hostWidth > 0 && hostWidth < 680 ? 'narrow' : 'normal');
    setQuotaAttrIfChanged(csbBar, 'data-csb-width', mode);
    return mode;
  }

  function renderComposerQuotaSummary(view = lastComputedQuotaView, nowMs = Date.now()) {
    const group = el('csb-group-quota');
    if (!group) return;
    syncComposerStatusBarWidth();
    if (!showComposerQuotaSummary || !view || !Array.isArray(view.pools) || !view.pools.length) {
      setQuotaHiddenIfChanged(group, true);
      return;
    }

    const hasUnmatchedCurrentModel = Boolean(view.currentModel && !view.currentModel.poolKey) || Boolean(view.currentModel?.isUnknownModel);
    const pool = hasUnmatchedCurrentModel
      ? null
      : ((view.currentModel?.poolKey
        ? view.pools.find(p => p.poolKey === view.currentModel.poolKey)
        : null) || view.pools[0] || null);
    if (!pool) {
      setQuotaHiddenIfChanged(group, true);
      return;
    }

    const core = typeof __AGContextMeterCore !== 'undefined' ? __AGContextMeterCore : (globalThis.__AGContextMeterCore || null);
    const fmtPct = f => (core?.formatQuotaPercentText ? core.formatQuotaPercentText(f) : `${Math.round(Number(f) * 100)}%`);
    const CSB_RING_C = 2 * Math.PI * 5.5;
    const paceSuppressed = Boolean(pool.noPermission || view.syncState === 'stale' || view.syncState === 'error' || view.activeStatus === 'stale' || view.activeStatus === 'error');

    const applyWin = (winId, ringId, dotId, textId, prefix, bucket, statusOverride, isSecondary) => {
      const winEl = el(winId);
      const ringEl = el(ringId);
      const dotEl = el(dotId);
      const textEl = el(textId);
      if (!winEl) return;
      if (!bucket && statusOverride !== 'no_permission') {
        setQuotaHiddenIfChanged(winEl, true);
        return;
      }
      setQuotaHiddenIfChanged(winEl, false);
      setQuotaAttrIfChanged(winEl, 'data-secondary', isSecondary ? 'true' : 'false');

      const frac = bucket?.remainingFraction ?? null;
      const validFrac = statusOverride !== 'no_permission' && frac != null && Number.isFinite(Number(frac));
      const bStatus = statusOverride || (!validFrac
        ? 'unknown'
        : (bucket.isExhausted || frac === 0 ? 'exhausted' : (frac <= 0.2 ? 'low' : 'available')));
      const pace = !paceSuppressed && bucket?.pace && bucket.pace.available ? bucket.pace : null;

      setQuotaAttrIfChanged(winEl, 'data-quota-state', bStatus);
      if (pace && (bStatus === 'available' || bStatus === 'low' || bStatus === 'exhausted')) {
        setQuotaAttrIfChanged(winEl, 'data-pace-tier', String(pace.tier));
      } else {
        removeQuotaAttrIfPresent(winEl, 'data-pace-tier');
      }

      if (ringEl) {
        const dashOffset = validFrac ? (CSB_RING_C * (1 - Math.max(0, Math.min(1, Number(frac))))).toFixed(2) : CSB_RING_C.toFixed(2);
        setQuotaAttrIfChanged(ringEl, 'stroke-dashoffset', dashOffset);
      }
      if (dotEl) {
        if (pace && validFrac) {
          const pos = computePaceRingDotCoords(8, 8, 5.5, pace.timeRemaining);
          setQuotaAttrIfChanged(dotEl, 'cx', String(pos.x));
          setQuotaAttrIfChanged(dotEl, 'cy', String(pos.y));
          setQuotaHiddenIfChanged(dotEl, false);
        } else {
          setQuotaHiddenIfChanged(dotEl, true);
        }
      }
      if (textEl) {
        const valText = statusOverride === 'no_permission'
          ? t('quota.short.no_permission')
          : (validFrac ? fmtPct(frac) : t('quota.short.unknown'));
        setQuotaTextIfChanged(textEl, prefix ? `${prefix} ${valText}` : valText);
      }
    };

    const altWarnEl = el('csb-quota-alt-warn');
    const moreEl = el('csb-quota-more');

    if (pool.noPermission) {
      applyWin('csb-quota-5h', 'csb-quota-ring-5h', 'csb-quota-dot-5h', 'csb-quota-text-5h', '', null, null, true);
      applyWin('csb-quota-7d', 'csb-quota-ring-7d', 'csb-quota-dot-7d', 'csb-quota-text-7d', '', null, null, true);
      applyWin('csb-quota-single', 'csb-quota-ring-single', 'csb-quota-dot-single', 'csb-quota-text-single', '', null, 'no_permission', false);
      if (altWarnEl) setQuotaHiddenIfChanged(altWarnEl, true);
    } else {
      const pairFn = typeof resolveQuotaWindowBucketPair === 'function' ? resolveQuotaWindowBucketPair : core?.resolveQuotaWindowBucketPair;
      const pair = pairFn ? pairFn(pool.buckets || []) : { bucket5h: null, bucket7d: null };
      const b5h = pair?.bucket5h || null;
      const b7d = pair?.bucket7d || null;

      if (b5h && b7d) {
        const pb = pool.primaryBucket || null;
        const primaryIs7d = Boolean(pb && (pb === b7d || pb.windowKey === 'weekly' || pb.windowShort === '7d'));
        applyWin('csb-quota-5h', 'csb-quota-ring-5h', 'csb-quota-dot-5h', 'csb-quota-text-5h', '5h', b5h, null, primaryIs7d);
        applyWin('csb-quota-7d', 'csb-quota-ring-7d', 'csb-quota-dot-7d', 'csb-quota-text-7d', '7d', b7d, null, !primaryIs7d);
        applyWin('csb-quota-single', 'csb-quota-ring-single', 'csb-quota-dot-single', 'csb-quota-text-single', '', null, null, true);

        const altBucket = primaryIs7d ? b5h : b7d;
        const altShort = primaryIs7d ? '5h' : '7d';
        const altPace = !paceSuppressed && altBucket?.pace?.available ? altBucket.pace : null;
        const altLowOrExhausted = Boolean(altBucket && (altBucket.isExhausted || (altBucket.remainingFraction != null && altBucket.remainingFraction <= 0.2)));
        const altPaceWarn = Boolean(altPace && (altPace.tier === 3 || altPace.tier === 4));
        if (altWarnEl && (altPaceWarn || altLowOrExhausted)) {
          const warnTier = altPace ? (altPace.tier >= 3 ? altPace.tier : (altBucket.isExhausted ? 4 : 3)) : (altBucket.isExhausted ? 4 : 3);
          const warnLabel = altBucket.isExhausted
            ? t('quota.short.exhausted')
            : (altPaceWarn ? getQuotaPaceTierLabel(altPace) : t('quota.pace.fast'));
          setQuotaHiddenIfChanged(altWarnEl, false);
          setQuotaAttrIfChanged(altWarnEl, 'data-pace-tier', String(warnTier));
          setQuotaTextIfChanged(altWarnEl, `${altShort} ${warnLabel}`);
        } else if (altWarnEl) {
          setQuotaHiddenIfChanged(altWarnEl, true);
        }
      } else if (b5h || b7d) {
        applyWin('csb-quota-5h', 'csb-quota-ring-5h', 'csb-quota-dot-5h', 'csb-quota-text-5h', '5h', b5h, null, false);
        applyWin('csb-quota-7d', 'csb-quota-ring-7d', 'csb-quota-dot-7d', 'csb-quota-text-7d', '7d', b7d, null, false);
        applyWin('csb-quota-single', 'csb-quota-ring-single', 'csb-quota-dot-single', 'csb-quota-text-single', '', null, null, true);
        if (altWarnEl) setQuotaHiddenIfChanged(altWarnEl, true);
      } else {
        applyWin('csb-quota-5h', 'csb-quota-ring-5h', 'csb-quota-dot-5h', 'csb-quota-text-5h', '', null, null, true);
        applyWin('csb-quota-7d', 'csb-quota-ring-7d', 'csb-quota-dot-7d', 'csb-quota-text-7d', '', null, null, true);
        const sb = pool.primaryBucket || pool.buckets?.[0] || null;
        applyWin('csb-quota-single', 'csb-quota-ring-single', 'csb-quota-dot-single', 'csb-quota-text-single', sb?.windowShort || '', sb, sb ? null : (view.activeStatus || 'unknown'), false);
        if (altWarnEl) setQuotaHiddenIfChanged(altWarnEl, true);
      }
    }

    const otherPools = view.pools.filter(p => p.poolKey !== pool.poolKey);
    if (moreEl) {
      if (otherPools.length > 0) {
        setQuotaHiddenIfChanged(moreEl, false);
        setQuotaTextIfChanged(moreEl, `+${otherPools.length}`);
      } else {
        setQuotaHiddenIfChanged(moreEl, true);
      }
    }

    const poolLines = (pool.buckets || []).map(b => {
      const wTag = b.windowShort || formatQuotaWindowTitle(b);
      const paceText = (!paceSuppressed && b.pace?.available) ? ` · ${formatQuotaPaceDeltaText(b.pace)}` : '';
      return `${wTag}: ${b.percentText || t('quota.time.unknown')}${paceText}`;
    });
    const otherText = otherPools.length
      ? `${t('quota.pace.otherPoolsMore', { count: otherPools.length })}: ${otherPools.map(p => `${p.title} (${p.percentText})`).join(' / ')}`
      : '';
    const tipTitle = [`${pool.title}`, poolLines.join(' | '), otherText].filter(Boolean).join('\n');
    if (group.title !== tipTitle) group.title = tipTitle;
    setQuotaHiddenIfChanged(group, false);
  }

  // =========================================================================
  // PR #83：额度看板双层滚动恢复
  // =========================================================================
  const QUOTA_SCROLL_RESTORE_STEPS_MS = [0, 400, 1200, 2200];
  const QUOTA_SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ', 'Spacebar']);
  let quotaScrollRestoreTimers = [];
  let quotaScrollUserIntentAt = 0;

  function clearQuotaScrollRestoreTimers() {
    for (const timer of quotaScrollRestoreTimers) clearTimeout(timer);
    quotaScrollRestoreTimers = [];
  }

  function cancelQuotaScrollRestore() {
    if (!quotaScrollRestoreTimers.length) return false;
    quotaScrollUserIntentAt = Date.now();
    clearQuotaScrollRestoreTimers();
    return true;
  }

  function applyQuotaScrollPositions(entries) {
    // 用户刚主动滚过就绝不再抢回去（移除旧实现里「恢复期间冻结用户滚动」的逻辑）
    if (Date.now() - quotaScrollUserIntentAt < 200) return;
    for (const [node, top] of entries) {
      if (!node || typeof top !== 'number') continue;
      if (Math.abs(Number(node.scrollTop) - top) > 1) node.scrollTop = top;
    }
  }

  function armPanelScrollRestoreTimers(entries) {
    clearQuotaScrollRestoreTimers();
    if (!entries || !entries.length) return;
    for (const delay of QUOTA_SCROLL_RESTORE_STEPS_MS) {
      if (delay === 0) {
        applyQuotaScrollPositions(entries);
        continue;
      }
      quotaScrollRestoreTimers.push(setTimeout(() => {
        if (state.disposed) return;
        const panelEl = el('panel-quota');
        if (!panelEl || panelEl.hidden) return;
        applyQuotaScrollPositions(entries);
      }, delay));
    }
  }

  let quotaScrollIntentBound = false;
  function bindQuotaScrollUserIntentOnce() {
    if (quotaScrollIntentBound) return;
    quotaScrollIntentBound = true;
    bindQuotaScrollUserIntent();
  }

  function bindQuotaScrollUserIntent() {
    for (const nodeId of ['view-quota', 'panel-quota', 'panel']) {
      const node = el(nodeId);
      if (!node?.addEventListener) continue;
      for (const evt of ['wheel', 'touchstart', 'mousedown']) {
        node.addEventListener(evt, () => { cancelQuotaScrollRestore(); }, { passive: true });
      }
      node.addEventListener('keydown', (e) => {
        if (e && QUOTA_SCROLL_KEYS.has(e.key)) cancelQuotaScrollRestore();
      });
    }
    if (typeof activeDisposers !== 'undefined') {
      activeDisposers.add(() => { clearQuotaScrollRestoreTimers(); });
    }
  }

  function renderQuotaBoard(nowMs = Date.now(), renderOpts = {}) {
    bindQuotaScrollUserIntentOnce();
    const panel = el('panel-quota');
    const scrollPositions = !state.disposed && panel && !panel.hidden
      ? [el('view-quota'), panel, el('panel')].filter(node => node && !node.hidden).map(node => [node, node.scrollTop])
      : [];
    const viewQuotaBody = el('view-quota');
    const view = computeEffectiveQuotaView(nowMs);
    lastComputedQuotaView = view;
    const currentSig = computeQuotaVisualSignature(view);
    const chargeBarTargets = renderOpts.chargeBars ? [] : null;
    const shouldAnimate = Boolean(
      renderOpts.animate !== undefined
        ? renderOpts.animate
        : (quotaPendingSmoothAnim && quotaLastSnapshotSig !== null && currentSig !== quotaLastSnapshotSig)
    );
    if (renderOpts.consumeAnim !== false && quotaPendingSmoothAnim) {
      quotaPendingSmoothAnim = false;
    }
    quotaLastSnapshotSig = currentSig;

    // 1. 渲染顶栏圆环入口与窄屏溢出菜单项（不只靠颜色，必含数值/状态短文本与时间刻点）
    const bQuota = el('badge-quota');
    const qFill = el('quota-ring-fill');
    const qPaceDot = el('quota-ring-pace-dot');
    const qVal = el('quota-badge-val');
    const qTag = el('quota-badge-tag');
    const qDual = el('quota-badge-dual');
    const oQuotaVal = el('overflow-quota-val');
    const matchedPoolObjTop = (view.pools || []).find(p => p.poolKey === view.currentModel?.poolKey) || null;
    const topPaceAllowed = view.activeStatus === 'available' || view.activeStatus === 'low';
    const topPace = topPaceAllowed
      ? ((view.badge?.pace && view.badge.pace.available ? view.badge.pace : null)
        || (matchedPoolObjTop?.primaryBucket?.pace && matchedPoolObjTop.primaryBucket.pace.available ? matchedPoolObjTop.primaryBucket.pace : null))
      : null;

    if (bQuota) {
      setQuotaAttrIfChanged(bQuota, 'data-quota-state', view.activeStatus || 'unknown');
      if (topPace) {
        setQuotaAttrIfChanged(bQuota, 'data-quota-pace-tier', String(topPace.tier));
      } else {
        removeQuotaAttrIfPresent(bQuota, 'data-quota-pace-tier');
      }
      const tipModel = view.currentModel?.productLabel || t('quota.current.unmatched');
      const matchedPoolObj = matchedPoolObjTop;
      const reasonMap = {
        tighter_window: '最紧缩窗口优先',
        tie_window: '同余量优先短窗口',
        single_window: '单一限额窗口',
        user_5h: t('quota.modeTag.5h'),
        user_weekly: t('quota.modeTag.weekly')
      };
      const winLines = (matchedPoolObj?.buckets || []).map(b => {
        const wTag = b.windowShort || formatQuotaWindowTitle(b);
        const wReset = b.hasResetTime ? `${b.resetTimeText} (${formatCountdownMsCompact((b.resetAtMs || 0) - nowMs)})` : t('quota.time.unknown');
        const paceNote = (b.pace && b.pace.available && topPaceAllowed) ? ` · ${formatQuotaPaceDeltaText(b.pace)}` : '';
        return `${wTag}: ${b.percentText || t('quota.time.unknown')} (${wReset}${paceNote})`;
      });
      const selNote = matchedPoolObj?.primaryBucket
        ? `${matchedPoolObj.primaryBucket.windowShort || formatQuotaWindowTitle(matchedPoolObj.primaryBucket)} · ${reasonMap[matchedPoolObj.selectionReason] || ''}`
        : '';
      const modeTag = t(`quota.modeTag.${quotaBadgeWindowMode}`);
      const updatedStr = view.fetchedAtMs ? new Date(view.fetchedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : t('quota.time.unknown');
      const poolHeader = matchedPoolObj?.title ? ` · ${matchedPoolObj.title}` : '';
      const tipReset = view.activeReset?.hasResetTime
        ? `${view.activeReset.resetTimeText} (${formatCountdownMsCompact((view.activeReset.resetAtMs || 0) - nowMs)})`
        : t('quota.time.unknown');
      const nextTitle = [
        `${tipModel}${poolHeader} · ${view.activeStatusLabel} (${view.badge.text})${selNote ? ` [${selNote}]` : ''} · [${modeTag}]`,
        winLines.length ? winLines.join(' | ') : `${t('quota.time.reset')}: ${tipReset}`,
        `更新: ${updatedStr}`,
        t('settings.quotaBadgeMode.desc')
      ].filter(Boolean).join('\n');
      if (bQuota.title !== nextTitle) bQuota.title = nextTitle;
      setQuotaAttrIfChanged(bQuota, 'aria-label', `${t('badge.quota.aria')}: ${view.badge.text} (${view.activeStatusLabel})`);
    }
    if (qPaceDot) {
      if (topPace) {
        const dotPos = computePaceRingDotCoords(9, 9, RING_RADIUS, topPace.timeRemaining);
        setQuotaAttrIfChanged(qPaceDot, 'cx', String(dotPos.x));
        setQuotaAttrIfChanged(qPaceDot, 'cy', String(dotPos.y));
        setQuotaHiddenIfChanged(qPaceDot, false);
      } else {
        setQuotaHiddenIfChanged(qPaceDot, true);
      }
    }
    if (qFill) {
      if (view.badge.fraction == null) {
        const nextDash = view.activeStatus === 'unknown' ? '10 30.84' : `0 ${RING_CIRCUMFERENCE.toFixed(2)}`;
        setQuotaAttrIfChanged(qFill, 'stroke-dasharray', nextDash);
        setQuotaAttrIfChanged(qFill, 'stroke-dashoffset', '0');
        quotaBadgeLastHasFraction = false;
      } else {
        const clampedFrac = Math.max(0, Math.min(1, view.badge.fraction));
        const offsetStr = (RING_CIRCUMFERENCE * (1 - clampedFrac)).toFixed(2);
        const dashStr = `${RING_CIRCUMFERENCE.toFixed(2)} ${RING_CIRCUMFERENCE.toFixed(2)}`;
        if (!quotaBadgeLastHasFraction && qFill.style && typeof qFill.getBoundingClientRect === 'function') {
          qFill.style.transition = 'none';
          qFill.setAttribute('stroke-dasharray', dashStr);
          qFill.setAttribute('stroke-dashoffset', offsetStr);
          qFill.getBoundingClientRect();
          qFill.style.transition = '';
        } else {
          setQuotaAttrIfChanged(qFill, 'stroke-dasharray', dashStr);
          setQuotaAttrIfChanged(qFill, 'stroke-dashoffset', offsetStr);
        }
        quotaBadgeLastHasFraction = true;
      }
    }
    const useDualDisplay = quotaBadgeWindowMode === 'both'
      && state.layoutMode !== 'compact'
      && Array.isArray(view.badge.dualBuckets)
      && view.badge.dualBuckets.length === 2;
    if (bQuota) {
      if (useDualDisplay) bQuota.setAttribute?.('data-quota-dual', 'true');
      else bQuota.removeAttribute?.('data-quota-dual');
    }
    if (useDualDisplay && qDual) {
      if (qVal) setQuotaHiddenIfChanged(qVal, true);
      if (qTag) setQuotaHiddenIfChanged(qTag, true);
      setQuotaHiddenIfChanged(qDual, false);
      const line0 = qDual.children?.[0] || document.createElement('span');
      line0.className = 'quota-dual-line';
      line0.textContent = view.badge.dualBuckets[0].text;
      const line1 = qDual.children?.[1] || document.createElement('span');
      line1.className = 'quota-dual-line is-secondary';
      line1.textContent = view.badge.dualBuckets[1].text;
      if (qDual.children?.length !== 2) {
        qDual.replaceChildren?.();
        qDual.appendChild?.(line0);
        qDual.appendChild?.(line1);
      }
    } else {
      if (qDual) setQuotaHiddenIfChanged(qDual, true);
      if (qVal) {
        setQuotaHiddenIfChanged(qVal, false);
        const hasNumericPct = view.activeStatus !== 'exhausted' && view.activeStatus !== 'no_permission' && view.activeStatus !== 'error' && view.badge.fraction != null;
        if (hasNumericPct) {
          animateQuotaPercentNode(qVal, view.badge.fraction, shouldAnimate, view.badge.text);
          if (!shouldAnimate) {
            setQuotaTextIfChanged(qVal, view.badge.text);
          }
        } else {
          let dispVal = view.badge.text;
          if (view.activeStatus === 'exhausted') dispVal = t('quota.short.exhausted');
          else if (view.activeStatus === 'no_permission') dispVal = t('quota.short.no_permission');
          else if (view.activeStatus === 'error') dispVal = t('quota.short.error');
          else if (view.activeStatus === 'unknown' || view.badge.fraction == null) {
            dispVal = view.activeStatus === 'stale' ? t('quota.short.stale') : (view.badge.text || t('quota.short.unknown'));
          }
          animateQuotaPercentNode(qVal, null, false, dispVal);
          setQuotaTextIfChanged(qVal, dispVal);
        }
      }
      if (qTag) {
        let dispTag = view.badge.tag;
        if (view.activeStatus === 'error') dispTag = t('quota.retry');
        else if (view.activeStatus === 'stale' && view.badge.fraction != null) dispTag = t('quota.short.stale');
        if (dispTag) {
          setQuotaHiddenIfChanged(qTag, false);
          setQuotaTextIfChanged(qTag, dispTag);
        } else {
          setQuotaHiddenIfChanged(qTag, true);
          setQuotaTextIfChanged(qTag, '');
        }
      }
    }
    if (oQuotaVal) {
      const dispTxt = useDualDisplay
        ? view.badge.dualBuckets.map(b => b.text).join(' / ')
        : (view.badge.fraction != null && view.activeStatus !== 'exhausted' && view.activeStatus !== 'no_permission' && view.activeStatus !== 'error'
          ? view.badge.text
          : (qVal ? qVal.textContent : view.badge.text));
      const dispTag = (!useDualDisplay && qTag && !qTag.hidden) ? qTag.textContent : '';
      setQuotaTextIfChanged(oQuotaVal, dispTag ? `${dispTxt} · ${dispTag}` : dispTxt);
    }
    if (typeof syncFloatingOrbState === 'function') syncFloatingOrbState();

    // 2. 刷新按钮与横幅渲染（请求中维持现有文字、宽度与卡片数据，避免闪烁与布局抽动）
    const btnRefresh = el('btn-quota-refresh');
    const txtRefresh = el('quota-refresh-text');
    if (btnRefresh) {
      if (Boolean(btnRefresh.disabled) !== Boolean(quotaState.busy)) {
        btnRefresh.disabled = Boolean(quotaState.busy);
      }
      setQuotaAttrIfChanged(btnRefresh, 'data-busy', quotaState.busy ? 'true' : 'false');
    }
    if (txtRefresh) {
      setQuotaTextIfChanged(txtRefresh, t('quota.refresh.btn'));
    }

    const tierPill = el('quota-plan-tier-pill');
    if (tierPill) {
      const tierTxt = view.planTierName || ANTIGRAVITY_TOKEN_DATA.planStatus?.tierName || '';
      if (tierTxt && tierTxt !== '未知') {
        setQuotaHiddenIfChanged(tierPill, false);
        setQuotaTextIfChanged(tierPill, tierTxt);
      } else {
        setQuotaHiddenIfChanged(tierPill, true);
      }
    }

    const bannerEl = el('quota-banner');
    const bannerTextEl = el('quota-banner-text');
    const bannerRetryBtn = el('btn-quota-banner-retry');
    const bannerRestartBtn = el('btn-quota-banner-restart');
    if (bannerEl && bannerTextEl) {
      const currentVer = METER_RENDERER_VERSION;
      const isBridgeMissing = quotaState.errorKind === 'bridge_unavailable';
      const observedBackendVer = backendStatus.backendVersion || quotaState.collectorVersion || null;
      const isStaleCollectorAfterUpdate = Boolean(
        pendingUpdateRestart &&
        (!quotaState.collectorVersion || quotaState.collectorVersion !== currentVer) &&
        (Boolean(quotaState.error) || view.activeStatus === 'no_permission' || view.activeStatus === 'unknown')
      );
      const isExplicitBackendMismatch = Boolean(
        !isBridgeMissing &&
        !isStaleCollectorAfterUpdate &&
        observedBackendVer &&
        observedBackendVer !== currentVer &&
        (backendStatus.hotReloadFallback || pendingUpdateRestart || backendStatus.backendVersionMismatch)
      );
      const needsRestartAction = isBridgeMissing || isStaleCollectorAfterUpdate || isExplicitBackendMismatch;
      if (bannerRestartBtn) {
        setQuotaHiddenIfChanged(bannerRestartBtn, !(needsRestartAction && hostSupportsRestart));
      }
      if (bannerRetryBtn) {
        setQuotaHiddenIfChanged(bannerRetryBtn, isBridgeMissing);
      }

      if (isBridgeMissing) {
        setQuotaHiddenIfChanged(bannerEl, false);
        setQuotaAttrIfChanged(bannerEl, 'data-tone', 'warn');
        const msg = hostSupportsRestart
          ? t('quota.bridgeMissing')
          : `${t('quota.bridgeMissing')} ${t('client.restart.hostNotSupported')}`;
        setQuotaTextIfChanged(bannerTextEl, msg);
      } else if (isStaleCollectorAfterUpdate) {
        setQuotaHiddenIfChanged(bannerEl, false);
        setQuotaAttrIfChanged(bannerEl, 'data-tone', 'warn');
        const msg = hostSupportsRestart
          ? t('quota.pendingRestartBanner')
          : `${t('quota.pendingRestartBanner')} ${t('client.restart.hostNotSupported')}`;
        setQuotaTextIfChanged(bannerTextEl, msg);
      } else if (isExplicitBackendMismatch) {
        setQuotaHiddenIfChanged(bannerEl, false);
        setQuotaAttrIfChanged(bannerEl, 'data-tone', 'warn');
        const baseMsg = t('quota.backendMismatchBanner', {
          uiVer: currentVer,
          backendVer: `v${observedBackendVer}`,
          source: backendStatus.backendSource || 'host'
        });
        const msg = hostSupportsRestart ? baseMsg : `${baseMsg} ${t('client.restart.hostNotSupported')}`;
        setQuotaTextIfChanged(bannerTextEl, msg);
      } else if (view.syncState === 'error' && view.lastError) {
        setQuotaHiddenIfChanged(bannerEl, false);
        setQuotaAttrIfChanged(bannerEl, 'data-tone', 'error');
        setQuotaTextIfChanged(bannerTextEl, t('quota.errorBanner', { reason: view.lastError }));
      } else if (view.syncState === 'stale') {
        setQuotaHiddenIfChanged(bannerEl, false);
        setQuotaAttrIfChanged(bannerEl, 'data-tone', 'warn');
        const staleReason = view.lastError
          || (view.pools.some(p => p.isResetPassed && p.remainingFraction === 0) ? t('quota.resetPassReason') : t('quota.ageExpiredReason'));
        setQuotaTextIfChanged(bannerTextEl, t('quota.staleBanner', { reason: staleReason }));
      } else {
        setQuotaHiddenIfChanged(bannerEl, true);
      }
    }

    // 三时间分列渲染：数据更新时间 / 下次自动刷新 / 当前额度重置
    const tUpd = el('quota-time-updated');
    const tNext = el('quota-time-next');
    const tReset = el('quota-time-reset');
    if (tUpd) {
      const updStr = formatQuotaDateTime(view.fetchedAtMs);
      setQuotaTextIfChanged(tUpd, updStr);
      if (tUpd.title !== updStr) tUpd.title = updStr;
    }
    if (tNext) {
      const prevNextText = String(tNext.textContent || '').trim();
      const hasValidNextText = Boolean(prevNextText && prevNextText !== '—' && prevNextText !== t('quota.time.unknown') && prevNextText !== t('quota.refresh.busy'));
      let nextStr = null;
      if (quotaState.busy) {
        if (!hasValidNextText) nextStr = t('quota.refresh.busy');
      } else if (quotaState.autoPaused) {
        nextStr = t('quota.time.paused');
      } else if (Number.isFinite(Number(quotaState.nextRefreshAtMs))) {
        const nextDiff = quotaState.nextRefreshAtMs - nowMs;
        if (nextDiff > 0) {
          nextStr = `${formatQuotaDateTime(quotaState.nextRefreshAtMs).slice(6)} (${formatCountdownMsCompact(nextDiff)})`;
        } else if (!hasValidNextText) {
          nextStr = t('quota.refresh.busy');
        }
      } else {
        nextStr = t('quota.time.unknown');
      }
      if (nextStr !== null) {
        setQuotaTextIfChanged(tNext, nextStr);
        if (tNext.title !== nextStr) tNext.title = nextStr;
      }
    }
    if (tReset) {
      let resetStr = t('quota.time.unknown');
      if (view.activeReset?.hasResetTime) {
        const diffText = view.activeReset.isResetPassed
          ? t('quota.resetPassReason')
          : formatCountdownMsCompact((view.activeReset.resetAtMs || 0) - nowMs);
        resetStr = `${view.activeReset.resetTimeText} (${diffText})`;
      }
      setQuotaTextIfChanged(tReset, resetStr);
      if (tReset.title !== resetStr) tReset.title = resetStr;
    }

    // 当前会话模型概览卡片（唯一主池双轨与所属模型芯片）
    const renderQuotaModelChips = (chipsBox, modelsList, currentProductKey) => {
      if (!chipsBox) return;
      const list = Array.isArray(modelsList) ? modelsList : [];
      if (!list.length) {
        setQuotaHiddenIfChanged(chipsBox, true);
        return;
      }
      setQuotaHiddenIfChanged(chipsBox, false);
      const chipsSig = list.map(m => `${m.productKey}:${m.productLabel}:${(m.efforts || []).join('/')}:${m.noPermission ? 1 : 0}:${m.noticeText || ''}:${currentProductKey === m.productKey ? 1 : 0}:${t('quota.short.no_permission')}`).join(';');
      if (getChildAttr(chipsBox, 'data-chips-sig') === chipsSig) return;
      chipsBox.setAttribute('data-chips-sig', chipsSig);
      const chipNodes = [];
      for (const m of list) {
        const chip = document.createElement('span');
        chip.className = 'quota-model-chip';
        if (currentProductKey && m.productKey === currentProductKey) {
          chip.setAttribute('data-current-model', 'true');
        }
        const lbl = document.createElement('span');
        lbl.textContent = m.productLabel;
        chip.appendChild(lbl);
        if (m.efforts && m.efforts.length) {
          const ef = document.createElement('span');
          ef.className = 'quota-chip-efforts';
          ef.textContent = `(${m.efforts.join('/')})`;
          chip.appendChild(ef);
        }
        if (m.noPermission) {
          const np = document.createElement('span');
          np.className = 'quota-chip-noperm';
          np.textContent = t('quota.short.no_permission');
          chip.appendChild(np);
        } else if (m.noticeText) {
          const nt = document.createElement('span');
          nt.className = 'quota-chip-notice';
          nt.title = m.noticeText;
          nt.textContent = m.noticeTitle || 'Notice';
          chip.appendChild(nt);
        }
        chipNodes.push(chip);
      }
      reconcileQuotaChildOrder(chipsBox, chipNodes);
    };

    const curModelEl = el('quota-cur-model');
    const curPoolEl = el('quota-cur-pool');
    const curEstEl = el('quota-cur-est');
    const curStatusEl = el('quota-cur-status');
    const curPacePillEl = el('quota-cur-pace-pill');
    const curAlertEl = el('quota-cur-alert');
    const curBucketsEl = el('quota-cur-buckets');
    const curModelsChipsEl = el('quota-cur-models-chips');

    const matchedPoolObj = view.pools.find(p => p.poolKey === view.currentModel?.poolKey);
    const paceSuppressedGlobal = view.syncState === 'stale' || view.syncState === 'error';

    if (curModelEl) {
      setQuotaTextIfChanged(curModelEl, view.currentModel?.productLabel || t('quota.current.unmatched'));
    }
    if (curPoolEl) {
      setQuotaTextIfChanged(curPoolEl, view.currentModel?.poolTitle ? `${view.currentModel.poolTitle}` : '');
    }
    if (curEstEl) {
      const curEstText = !view.currentModel?.noPermission && matchedPoolObj?.primaryBucket?.tokenEstimate
        ? formatBucketTokenEstimateLine(matchedPoolObj.primaryBucket.tokenEstimate)
        : '';
      if (curEstText) {
        setQuotaHiddenIfChanged(curEstEl, false);
        setQuotaTextIfChanged(curEstEl, curEstText);
      } else {
        setQuotaHiddenIfChanged(curEstEl, true);
        setQuotaTextIfChanged(curEstEl, '');
      }
    }
    if (curStatusEl) {
      setQuotaClassIfChanged(curStatusEl, `key-pill ${getQuotaPillClass(view.activeStatus)}`);
      setQuotaTextIfChanged(curStatusEl, getQuotaStatusLabelText(view.activeStatus));
    }
    if (curPacePillEl) {
      const curPrimaryPace = !view.currentModel?.noPermission && !paceSuppressedGlobal && matchedPoolObj?.primaryBucket?.pace?.available
        ? matchedPoolObj.primaryBucket.pace
        : null;
      if (curPrimaryPace) {
        setQuotaHiddenIfChanged(curPacePillEl, false);
        setQuotaAttrIfChanged(curPacePillEl, 'data-pace-tier', String(curPrimaryPace.tier));
        setQuotaTextIfChanged(curPacePillEl, `${t('quota.pace.labelPrefix')} · ${formatQuotaPaceDeltaText(curPrimaryPace)}`);
      } else {
        setQuotaHiddenIfChanged(curPacePillEl, true);
        removeQuotaAttrIfPresent(curPacePillEl, 'data-pace-tier');
        setQuotaTextIfChanged(curPacePillEl, '');
      }
    }
    if (curAlertEl) {
      if (view.currentModel?.noPermission && view.currentModel?.unavailabilityReason) {
        setQuotaHiddenIfChanged(curAlertEl, false);
        setQuotaAttrIfChanged(curAlertEl, 'data-kind', 'noperm');
        setQuotaTextIfChanged(curAlertEl, view.currentModel.unavailabilityReason);
      } else if (
        view.currentModel?.noticeText &&
        !/^(?:new|beta|preview|updated|notice|recommended)$/i.test(String(view.currentModel.noticeText).trim())
      ) {
        setQuotaHiddenIfChanged(curAlertEl, false);
        setQuotaAttrIfChanged(curAlertEl, 'data-kind', 'notice');
        setQuotaTextIfChanged(curAlertEl, `Notice: ${view.currentModel.noticeText}`);
      } else {
        setQuotaHiddenIfChanged(curAlertEl, true);
      }
    }
    if (curBucketsEl) {
      renderQuotaBucketsContainer(
        curBucketsEl,
        matchedPoolObj?.buckets || [],
        view.currentModel?.noPermission ? 'no_permission' : null,
        {
          animate: shouldAnimate,
          nowMs,
          chargeTargets: view.currentModel?.noPermission ? null : chargeBarTargets,
          paceSuppressed: paceSuppressedGlobal
        }
      );
    }
    if (curModelsChipsEl) {
      renderQuotaModelChips(curModelsChipsEl, matchedPoolObj?.models || [], view.currentModel?.productKey || null);
    }

    // 其他共享额度池列表（当前池已于上方唯一双轨区展示，此处不再重复渲染主池）
    const poolsHeadingEl = el('quota-pools-heading');
    const poolsHeaderEl = poolsHeadingEl?.parentElement || null;
    const listEl = el('quota-pools-list');
    if (listEl) {
      const hasIdentifiedCurrentPool = Boolean(view.currentModel?.poolKey && view.pools.some(p => p.poolKey === view.currentModel.poolKey));
      if (poolsHeadingEl) {
        setQuotaTextIfChanged(poolsHeadingEl, t(hasIdentifiedCurrentPool ? 'quota.pools.othersHeading' : 'quota.pools.heading'));
      }
      if (!view.pools.length) {
        if (poolsHeaderEl) setQuotaHiddenIfChanged(poolsHeaderEl, false);
        setQuotaHiddenIfChanged(listEl, false);
        let emptyEl = Array.from(listEl.children || []).find(ch => String(ch.className || '').includes('quota-pools-empty-state')) || null;
        if (!emptyEl) {
          emptyEl = document.createElement('div');
          emptyEl.className = 'quota-pools-empty-state';
          if (emptyEl.style) emptyEl.style.cssText = 'font-size:11px;color:var(--ag-text-muted);padding:10px;text-align:center;border:1px dashed var(--ag-border-subcard);border-radius:7px';
        }
        setQuotaTextIfChanged(emptyEl, t('quota.pools.empty'));
        reconcileQuotaChildOrder(listEl, [emptyEl]);
      } else {
        const existingCards = new Map();
        for (const ch of Array.from(listEl.children || [])) {
          const pk = getChildAttr(ch, 'data-pool-key');
          if (pk) existingCards.set(pk, ch);
        }

        const desiredCards = [];
        for (let pIdx = 0; pIdx < view.pools.length; pIdx++) {
          const pool = view.pools[pIdx];
          const isCurrentPool = hasIdentifiedCurrentPool ? pool.poolKey === view.currentModel.poolKey : false;
          if (isCurrentPool) continue;
          const isBrowsing = Boolean(view.browsePoolKey && pool.poolKey === view.browsePoolKey);
          const isExpanded = quotaExpandedPoolKeys.has(pool.poolKey);

          let card = existingCards.get(pool.poolKey);
          let refs = card ? quotaNodeRefsMap.get(card) : null;

          if (!card || !refs) {
            card = document.createElement('div');
            card.className = 'quota-pool-card';
            card.setAttribute('data-pool-key', pool.poolKey);
            card.addEventListener('click', () => {
              const curKey = computeEffectiveQuotaView(Date.now())?.currentModel?.poolKey || null;
              if (curKey !== pool.poolKey) {
                if (quotaExpandedPoolKeys.has(pool.poolKey)) {
                  quotaExpandedPoolKeys.delete(pool.poolKey);
                } else {
                  quotaExpandedPoolKeys.add(pool.poolKey);
                }
              }
              quotaState.browsePoolKey = pool.poolKey;
              renderQuotaBoard(Date.now(), { animate: false });
            });

            const top = document.createElement('div');
            top.className = 'quota-pool-top';
            const titleEl = document.createElement('div');
            titleEl.className = 'quota-pool-title';
            const tagsEl = document.createElement('div');
            tagsEl.className = 'quota-pool-tags';
            const curTagEl = document.createElement('span');
            curTagEl.className = 'quota-current-tag';
            curTagEl.hidden = true;
            const stPill = document.createElement('span');
            stPill.className = 'key-pill quota-pool-status-pill';
            const chevronEl = document.createElement('span');
            chevronEl.className = 'quota-pool-chevron';
            tagsEl.appendChild(curTagEl);
            tagsEl.appendChild(stPill);
            tagsEl.appendChild(chevronEl);
            top.appendChild(titleEl);
            top.appendChild(tagsEl);

            const reasonEl = document.createElement('div');
            reasonEl.className = 'quota-pool-reason';
            if (reasonEl.style) reasonEl.style.cssText = 'font-size:10.5px;color:var(--ag-text-muted);margin-bottom:4px';
            reasonEl.hidden = true;

            const bucketsBox = document.createElement('div');
            bucketsBox.className = 'quota-buckets-list';

            const chipsBox = document.createElement('div');
            chipsBox.className = 'quota-models-chips';

            const compactBox = document.createElement('div');
            compactBox.className = 'quota-pool-compact-list';
            compactBox.hidden = true;

            card.appendChild(top);
            card.appendChild(reasonEl);
            card.appendChild(bucketsBox);
            card.appendChild(chipsBox);
            card.appendChild(compactBox);
            refs = { titleEl, curTagEl, stPill, chevronEl, reasonEl, bucketsBox, chipsBox, compactBox };
            quotaNodeRefsMap.set(card, refs);
          }

          const { titleEl, curTagEl, stPill, chevronEl, reasonEl, bucketsBox, chipsBox, compactBox } = refs;

          if (isCurrentPool) setQuotaAttrIfChanged(card, 'data-active-current', 'true');
          else removeQuotaAttrIfPresent(card, 'data-active-current');
          if (isBrowsing) setQuotaAttrIfChanged(card, 'data-browsing', 'true');
          else removeQuotaAttrIfPresent(card, 'data-browsing');
          setQuotaAttrIfChanged(card, 'data-compact', isExpanded ? 'false' : 'true');
          setQuotaAttrIfChanged(card, 'aria-expanded', isExpanded ? 'true' : 'false');

          if (titleEl) setQuotaTextIfChanged(titleEl, pool.title);
          if (curTagEl) {
            if (isCurrentPool) {
              setQuotaHiddenIfChanged(curTagEl, false);
              setQuotaTextIfChanged(curTagEl, t('quota.current.tag'));
            } else {
              setQuotaHiddenIfChanged(curTagEl, true);
            }
          }
          if (chevronEl) {
            if (isCurrentPool) {
              setQuotaHiddenIfChanged(chevronEl, true);
            } else {
              setQuotaHiddenIfChanged(chevronEl, false);
              setQuotaTextIfChanged(chevronEl, isExpanded ? `▾ ${t('quota.pace.collapseHint')}` : `▸ ${t('quota.pace.expandHint')}`);
            }
          }
          if (stPill) {
            const pStatus = pool.noPermission ? 'no_permission' : (pool.status || 'unknown');
            setQuotaClassIfChanged(stPill, `key-pill quota-pool-status-pill ${getQuotaPillClass(pStatus)}`);
            const pctStr = !pool.noPermission && pool.percentText && pool.percentText !== '未知' ? ` · ${pool.percentText}` : '';
            setQuotaTextIfChanged(stPill, `${getQuotaStatusLabelText(pStatus)}${pctStr}`);
          }

          const poolPaceSuppressed = Boolean(pool.noPermission || view.syncState === 'stale' || view.syncState === 'error');
          if (pool.noPermission && pool.unavailabilityReason) {
            if (reasonEl) {
              setQuotaHiddenIfChanged(reasonEl, false);
              setQuotaTextIfChanged(reasonEl, pool.unavailabilityReason);
            }
            if (bucketsBox) {
              setQuotaHiddenIfChanged(bucketsBox, true);
              renderQuotaBucketsContainer(bucketsBox, [], null, { animate: false, nowMs });
            }
            if (compactBox) setQuotaHiddenIfChanged(compactBox, true);
          } else {
            if (reasonEl) setQuotaHiddenIfChanged(reasonEl, true);
            if (bucketsBox) {
              if (pool.buckets && pool.buckets.length) {
                setQuotaHiddenIfChanged(bucketsBox, false);
                renderQuotaBucketsContainer(bucketsBox, pool.buckets, null, {
                  animate: shouldAnimate,
                  nowMs,
                  chargeTargets: chargeBarTargets,
                  paceSuppressed: poolPaceSuppressed
                });
              } else {
                setQuotaHiddenIfChanged(bucketsBox, true);
                renderQuotaBucketsContainer(bucketsBox, [], null, { animate: false, nowMs });
              }
            }
            if (compactBox) {
              if (!isExpanded && pool.buckets && pool.buckets.length) {
                renderPoolCompactList(compactBox, pool, poolPaceSuppressed);
              } else {
                setQuotaHiddenIfChanged(compactBox, true);
              }
            }
          }

          if (chipsBox) {
            renderQuotaModelChips(chipsBox, pool.models || [], view.currentModel?.productKey || null);
          }
          desiredCards.push(card);
        }
        reconcileQuotaChildOrder(listEl, desiredCards);
        const hasOtherCards = desiredCards.length > 0;
        if (poolsHeaderEl) setQuotaHiddenIfChanged(poolsHeaderEl, !hasOtherCards);
        setQuotaHiddenIfChanged(listEl, !hasOtherCards);
      }
    }

    if (!state.disposed && panel && !panel.hidden) {
      // PR #83：把恢复绑定到真实 DOM 更新点（覆盖约 2.2s 的历史回填），
      // 且不再冻结用户滚动 —— 用户一旦主动滚动立即取消待恢复任务
      armPanelScrollRestoreTimers(scrollPositions);
    }

    if (renderOpts.chargeBars) {
      if (isQuotaReducedMotion()) {
        showQuotaUpToDateFeedback();
      } else if (chargeBarTargets && chargeBarTargets.length > 0) {
        triggerQuotaBarsChargeAnimation(chargeBarTargets);
      }
    }

    renderComposerQuotaSummary(view, nowMs);
    scheduleQuotaResetConfirmIfNeeded(view, nowMs);
  }

  function scheduleQuotaResetConfirmIfNeeded(view, nowMs = Date.now()) {
    if (state.disposed) return;
    if (quotaResetTimer) { clearTimeout(quotaResetTimer); quotaResetTimer = null; }
    // 找到未来最近的 resetAtMs 并设定到点 +2s 自动刷新；若刚过 reset 且尚未确认重拉则安排一次即时确认
    let soonestFutureMs = null;
    let passedKey = null;
    for (const p of (view.pools || [])) {
      for (const b of (p.buckets || [])) {
        if (!b.hasResetTime || !Number.isFinite(b.resetAtMs)) continue;
        if (b.resetAtMs > nowMs) {
          if (soonestFutureMs === null || b.resetAtMs < soonestFutureMs) soonestFutureMs = b.resetAtMs;
        } else if (b.remainingFraction === 0) {
          const rKey = `${p.poolKey}:${b.bucketId}:${b.resetTimeIso}`;
          if (quotaState.lastResetRequeryKey !== rKey) {
            passedKey = rKey;
          }
        }
      }
    }
    if (passedKey && !quotaState.busy) {
      quotaState.lastResetRequeryKey = passedKey;
      quotaResetTimer = setTimeout(() => { void syncQuotaFromHost(true); }, 1500);
      return;
    }
    if (soonestFutureMs !== null) {
      const waitMs = Math.min(2147483000, Math.max(2000, soonestFutureMs - nowMs + 2000));
      quotaResetTimer = setTimeout(() => { void syncQuotaFromHost(true); }, waitMs);
    }
  }

  function scheduleQuotaAutoRefresh(delayMs = null) {
    if (state.disposed) return;
    if (quotaAutoTimer) { clearTimeout(quotaAutoTimer); quotaAutoTimer = null; }
    const isWindowActive = host.getAttribute('data-window-active') !== 'false' && (typeof document === 'undefined' || !document.hidden);
    let interval = delayMs;
    if (!Number.isFinite(interval) || interval <= 0) {
      if (quotaState.consecutiveErrors > 0) {
        interval = Math.min(180000, 30000 * Math.pow(2, Math.min(2, quotaState.consecutiveErrors - 1)));
      } else {
        interval = isWindowActive ? QUOTA_REFRESH_FG_MS : QUOTA_REFRESH_BG_MS;
      }
    }
    quotaState.nextRefreshAtMs = Date.now() + interval;
    quotaAutoTimer = setTimeout(() => {
      quotaAutoTimer = null;
      if (!state.disposed) void syncQuotaFromHost(false, { silent: true });
    }, interval);
  }

  function onQuotaWindowFocus() {
    if (state.disposed) return;
    quotaState.autoPaused = false;
    const elapsed = quotaState.lastFetchedAtMs ? (Date.now() - quotaState.lastFetchedAtMs) : Infinity;
    if (elapsed >= 20000 && !quotaState.busy) {
      void syncQuotaFromHost(false, { silent: true });
    } else {
      scheduleQuotaAutoRefresh();
    }
  }

  function onQuotaWindowBlur() {
    if (state.disposed) return;
    scheduleQuotaAutoRefresh(QUOTA_REFRESH_BG_MS);
  }

  function scheduleQuotaPostTurnRefresh() {
    if (state.disposed) return;
    if (quotaPostTurnTimer) clearTimeout(quotaPostTurnTimer);
    quotaPostTurnTimer = setTimeout(() => {
      quotaPostTurnTimer = null;
      const elapsed = quotaState.lastFetchedAtMs ? (Date.now() - quotaState.lastFetchedAtMs) : Infinity;
      if (!state.disposed && !quotaState.busy && elapsed > 5000) {
        void syncQuotaFromHost(true);
      }
    }, 1500);
  }

  async function maybeRefreshQuotaOnOpen() {
    const elapsed = quotaState.lastFetchedAtMs ? (Date.now() - quotaState.lastFetchedAtMs) : Infinity;
    if (!quotaState.snapshot || elapsed > 15000) {
      await syncQuotaFromHost(false);
    }
  }

  function mergeQuotaConfigsPreservingCapabilities(prevConfigs, nextConfigs) {
    if (!Array.isArray(nextConfigs) || !nextConfigs.length) return Array.isArray(prevConfigs) ? prevConfigs : [];
    const prevById = new Map();
    if (Array.isArray(prevConfigs)) {
      for (const item of prevConfigs) {
        const key = String(item?.model || item?.modelId || item?.modelOrAlias?.model || '').trim().toLowerCase();
        if (key) prevById.set(key, item);
      }
    }
    return nextConfigs.map(cfg => {
      if (!cfg || typeof cfg !== 'object') return cfg;
      const key = String(cfg.model || cfg.modelId || cfg.modelOrAlias?.model || '').trim().toLowerCase();
      const prev = key ? prevById.get(key) : null;
      if (!prev) return cfg;
      const merged = { ...cfg };
      for (const field of ['maxTokens', 'maxOutputTokens', 'thinkingBudget', 'minThinkingBudget', 'thinkingLevel', 'supportsModelInfoOverride', 'capabilitySource']) {
        if ((merged[field] == null || merged[field] === '') && prev[field] != null && prev[field] !== '') {
          merged[field] = prev[field];
        }
      }
      return merged;
    });
  }

  async function syncQuotaFromHost(force = false, meta = {}) {
    if (state.disposed) return null;
    const isManual = Boolean(meta.manual);
    if (quotaInFlightPromise) {
      if ((isManual || force) && !quotaInFlightManual) {
        if (isManual) triggerQuotaRefreshIconSpin();
        try { await quotaInFlightPromise; } catch { }
        if (state.disposed) return null;
        return syncQuotaFromHost(true, meta);
      }
      return quotaInFlightPromise;
    }

    const isSilent = Boolean(meta.silent) && !isManual;
    if (isManual) triggerQuotaRefreshIconSpin();
    quotaInFlightManual = isManual;
    const runner = (async () => {
      const prevSig = computeQuotaVisualSignature(computeEffectiveQuotaView(Date.now()));
      quotaState.busy = true;
      renderQuotaBoard(Date.now(), { animate: false, consumeAnim: false });
      let payload = null;
      let rpcErr = null;
      let missingBridge = false;
      let usedBackendSource = null;
      const reqStartMs = Date.now();
      try {
        const hasIpcGetQuota = typeof window !== 'undefined' && typeof window.contextMeterAPI?.getQuota === 'function';
        const hasLivePort = hasLiveHttpBridge() && hasLiveRouteCapability('/quota');
        if (!hasIpcGetQuota && !hasLivePort) {
          missingBridge = true;
          rpcErr = t('quota.bridgeMissing');
        } else {
          quotaAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const out = await callBackendWithPriority({
            ipcCall: hasIpcGetQuota ? () => window.contextMeterAPI.getQuota({ force: Boolean(force) }) : null,
            liveRoute: '/quota',
            liveBody: {
              force: Boolean(force),
              origin: typeof window !== 'undefined' ? (window.location?.origin || undefined) : undefined
            },
            liveFetchOpts: { signal: quotaAbortController?.signal }
          });
          usedBackendSource = out.source;
          const resObj = out.result;
          if (resObj?.ok && resObj.data) {
            payload = resObj.data;
          } else if (resObj?.error) {
            rpcErr = resObj.error;
          }
        }
      } catch (e) {
        if (e?.name !== 'AbortError') {
          rpcErr = e?.message || '请求模型额度失败';
        }
      } finally {
        quotaAbortController = null;
      }

      if (state.disposed) return null;
      const nowMs = Date.now();
      const quotaDurationMs = nowMs - reqStartMs;
      quotaState.busy = false;
      quotaState.lastFetchedAtMs = nowMs;

      if (payload) {
        if (payload.accountSwitched || (payload.accountScopeKey && quotaState.accountScopeKey && payload.accountScopeKey !== quotaState.accountScopeKey)) {
          clearQuotaBarChargeAnimations();
          quotaState.snapshot = null;
          quotaState.rawInput = null;
          quotaState.browsePoolKey = null;
          quotaState.lastResetRequeryKey = null;
          quotaLastEstComputeSig = '';
          quotaCachedEstByKey = null;
        }
        if (payload.accountScopeKey) quotaState.accountScopeKey = payload.accountScopeKey;
        if (payload.collectorVersion) quotaState.collectorVersion = payload.collectorVersion;
        if (usedBackendSource) {
          syncObservedBackendMeta(usedBackendSource, payload, quotaDurationMs);
          if (backendStatus.backendVersion === METER_RENDERER_VERSION && !backendStatus.backendVersionMismatch) {
            pendingUpdateRestart = false;
          }
        }

        if (payload.ok !== false) {
          quotaState.snapshot = payload.snapshot || null;
          quotaState.rawInput = null;
          quotaState.lastSuccessAtMs = payload.lastSuccessAtMs || payload.fetchedAtMs || nowMs;
          quotaState.error = null;
          quotaState.errorKind = null;
          quotaState.consecutiveErrors = 0;
          if (Array.isArray(payload.cascadeModelConfigs) && payload.cascadeModelConfigs.length > 0) {
            state.cascadeModelConfigs = mergeQuotaConfigsPreservingCapabilities(
              payload.accountSwitched ? [] : state.cascadeModelConfigs,
              payload.cascadeModelConfigs
            );
            syncContextModelSelectionFromState();
          }
        } else {
          quotaState.error = payload.error || '刷新失败';
          quotaState.errorKind = payload.errorKind || 'network';
          quotaState.consecutiveErrors += 1;
          if (payload.snapshot && !quotaState.snapshot) {
            quotaState.snapshot = payload.snapshot;
          }
        }
      } else if (rpcErr) {
        quotaState.error = rpcErr;
        quotaState.errorKind = missingBridge ? 'bridge_unavailable' : 'network';
        quotaState.consecutiveErrors += 1;
      }

      const nextView = computeEffectiveQuotaView(nowMs);
      const nextSig = computeQuotaVisualSignature(nextView);
      const hasDataChanged = nextSig !== prevSig;
      const requestSucceeded = Boolean(payload && payload.ok !== false && !rpcErr && !quotaState.error);
      const shouldAnimateChange = Boolean(hasDataChanged && !quotaState.error && prevSig !== 'empty' && !isSilent);
      const panelQuotaEl = el('panel-quota');
      const shouldChargeBars = Boolean(isManual && requestSucceeded && panelQuotaEl && !panelQuotaEl.hidden);
      quotaPendingSmoothAnim = shouldAnimateChange;
      if (!hasDataChanged && isManual && requestSucceeded) {
        showQuotaUpToDateFeedback();
      } else if (hasDataChanged || !requestSucceeded) {
        hideQuotaRefreshFeedback();
      }

      if (missingBridge) {
        clearQuotaTimers();
        quotaState.nextRefreshAtMs = null;
      } else {
        scheduleQuotaAutoRefresh();
      }
      if (
        requestSucceeded &&
        hasDataChanged &&
        !historySyncBusy &&
        (Date.now() - lastHistorySync > 2000) &&
        ((typeof window !== 'undefined' && typeof window.contextMeterAPI?.getTokenHistory === 'function') || hasLiveHttpBridge())
      ) {
        void syncTokenHistoryFromHost(false);
      }
      renderQuotaBoard(nowMs, { animate: shouldAnimateChange, chargeBars: shouldChargeBars });
      return quotaState.snapshot;
    })();

    quotaInFlightPromise = runner;
    try {
      return await runner;
    } finally {
      if (quotaInFlightPromise === runner) {
        quotaInFlightPromise = null;
        quotaInFlightManual = false;
      }
    }
  }

  el('btn-ctx-timing-diag-toggle')?.addEventListener('click', () => {
    state.timingDiagExpanded = !state.timingDiagExpanded;
    state.speedBreakdownOpen = state.timingDiagExpanded;
    syncTimingDiagFoldUi?.();
    if (typeof evaluateGenerationExperience === 'function') {
      renderSpeedExperienceInPlace(evaluateGenerationExperience(resolveSpeedEvaluationInput(), currentPanelLanguage));
    }
    positionFloatingPanels();
  });

  el('latest-call-summary-row')?.addEventListener('click', () => {
    state.latestCallDetailOpen = !state.latestCallDetailOpen;
    if (!state.latestCallDetailOpen && state.pinnedCallRecord) {
      state.pinnedCallRecord = null;
      renderSessionTimeline();
    }
    if (!state.latestCallDetailOpen && state.pendingLatestCallRecord) {
      renderLatestCallCard({ fromUserAction: true });
    } else {
      syncLatestCallDetailsVisibility();
    }
    positionFloatingPanels();
  });
  el('latest-call-summary-row')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      el('latest-call-summary-row')?.click();
    }
  });
  el('latest-call-new-banner')?.addEventListener('click', () => {
    state.pinnedCallRecord = null;
    state.pendingLatestCallRecord = null;
    renderLatestCallCard({ fromUserAction: true });
    if (state.historyDrawerOpen) renderSessionTimeline();
    positionFloatingPanels();
  });
  el('btn-session-history-toggle')?.addEventListener('click', () => {
    state.historyDrawerOpen = !state.historyDrawerOpen;
    if (!state.historyDrawerOpen && state.pinnedCallRecord) {
      state.pinnedCallRecord = null;
      renderLatestCallCard({ fromUserAction: true, skipAnim: true });
    }
    renderSessionTimeline();
    if (state.historyDrawerOpen && state.route) {
      void fetchSessionTimeline(state.route, { force: !state.sessionTimeline });
    }
    positionFloatingPanels();
    syncPanelPickerActiveState();
  });
  el('btn-timeline-load-more')?.addEventListener('click', () => {
    state.timelinePageLimit = (Number(state.timelinePageLimit) || 10) + 10;
    renderSessionTimeline();
    positionFloatingPanels();
  });
  el('timeline-insight-bar')?.addEventListener('click', (e) => {
    const rawTarget = e?.target || e?.currentTarget;
    const sortBtn = rawTarget?.closest?.('[data-tl-sort]')
      || (rawTarget?.getAttribute?.('data-tl-sort') ? rawTarget : null);
    if (sortBtn) {
      const nextSort = sortBtn.getAttribute('data-tl-sort') || 'newest';
      if (['newest', 'oldest', 'delta_desc'].includes(nextSort)) {
        state.timelineSortOrder = nextSort;
        renderSessionTimeline();
        positionFloatingPanels();
      }
      return;
    }
    const tabBtn = rawTarget?.closest?.('.tl-tab-btn')
      || (rawTarget?.getAttribute?.('data-tl-tab') ? rawTarget : null);
    if (tabBtn) {
      const nextTab = tabBtn.getAttribute('data-tl-tab') || 'turns';
      state.timelineInsightTab = nextTab;
      renderSessionTimeline();
      positionFloatingPanels();
      return;
    }
    if (rawTarget?.id === 'btn-timeline-delta-mode' || rawTarget?.closest?.('#btn-timeline-delta-mode')) {
      state.timelineDeltaOnly = !state.timelineDeltaOnly;
      renderSessionTimeline();
      positionFloatingPanels();
    }
  });
  el('ctx-trend-mode-total')?.addEventListener('click', () => {
    state.contextTrendMode = 'total';
    renderContextTrendCard();
  });
  el('ctx-trend-mode-delta')?.addEventListener('click', () => {
    state.contextTrendMode = 'delta';
    renderContextTrendCard();
  });
  el('ctx-trend-gran-step')?.addEventListener('click', () => {
    state.contextTrendGranularity = 'step';
    renderContextTrendCard();
  });
  el('ctx-trend-gran-turn')?.addEventListener('click', () => {
    state.contextTrendGranularity = 'turn';
    renderContextTrendCard();
  });
  el('btn-ctx-return-latest')?.addEventListener('click', () => {
    returnToLatestSessionPoint();
  });
  // =========================================================================
  // 手动刷新按钮三态微交互：idle / loading / done / error
  // =========================================================================
  const REFRESH_MIN_SPIN_MS = 420;
  const REFRESH_TERMINAL_HOLD_MS = 800;
  let refreshFeedbackState = 'idle';
  let refreshFeedbackInFlight = false;
  let refreshStateTimer = null;
  let refreshShimmerTimer = null;

  function applyRefreshFeedbackState(nextState) {
    refreshFeedbackState = nextState;
    const btn = el('btn-ctx-session-refresh');
    if (btn) {
      btn.setAttribute?.('data-refresh-state', nextState);
      btn.setAttribute?.('aria-busy', nextState === 'loading' ? 'true' : 'false');
    }
    return refreshFeedbackState;
  }

  function isReducedMotionPreferred() {
    try {
      return typeof window?.matchMedia === 'function'
        && Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
    } catch { return false; }
  }

  /**
   * 仅在手动刷新成功瞬间给当前卡片上下文主进度条触发一次轻扫高光。
   * 只改伪元素的 transform 与 opacity，零重排、不跳滚动条；后台静默轮询绝不调用。
   */
  function triggerOverviewTrackShimmer() {
    const track = el('ctx-main-track');
    if (!track) return false;
    if (isReducedMotionPreferred()) return false;
    track.removeAttribute?.('data-refresh-shimmer');
    try { void track.offsetWidth; } catch { }
    track.setAttribute?.('data-refresh-shimmer', 'on');
    if (refreshShimmerTimer) clearTimeout(refreshShimmerTimer);
    refreshShimmerTimer = setTimeout(() => {
      refreshShimmerTimer = null;
      try { track.removeAttribute?.('data-refresh-shimmer'); } catch { }
    }, 460);
    return true;
  }

  function scheduleRefreshTerminal(state) {
    if (refreshStateTimer) clearTimeout(refreshStateTimer);
    applyRefreshFeedbackState(state);
    refreshStateTimer = setTimeout(() => {
      refreshStateTimer = null;
      applyRefreshFeedbackState('idle');
    }, REFRESH_TERMINAL_HOLD_MS);
  }

  async function runSessionRefreshFeedback() {
    if (refreshFeedbackInFlight) return false;
    if (!state.route) return false;
    refreshFeedbackInFlight = true;
    const startedAt = Date.now();
    applyRefreshFeedbackState('loading');
    let ok = false;
    try {
      const settled = await Promise.allSettled([
        scan(state.generation, state.route, true),
        fetchSessionTimeline(state.route, { force: true })
      ]);
      ok = settled.some(item => item.status === 'fulfilled' && item.value?.ok !== false);
    } catch { ok = false; }
    // 最小旋转时长：即便本地接口 20ms 返回也等满至少 420ms 再切终态，绝不吞动画
    const remaining = Math.max(0, REFRESH_MIN_SPIN_MS - (Date.now() - startedAt));
    if (remaining > 0) {
      await new Promise(resolve => { setTimeout(resolve, remaining); });
    }
    refreshFeedbackInFlight = false;
    if (ok) {
      scheduleRefreshTerminal('done');
      triggerOverviewTrackShimmer();
    } else {
      scheduleRefreshTerminal('error');
    }
    return ok;
  }

  el('btn-ctx-session-refresh')?.addEventListener('click', () => {
    void runSessionRefreshFeedback();
  });
  el('btn-ctx-return-latest')?.addEventListener('click', () => {
    returnToLatestSessionPoint();
  });
  el('ctx-subtrack-mode-comp')?.addEventListener('click', () => {
    state.ctxSubtrackMode = 'comp';
    renderSessionBentoSections();
  });
  el('ctx-subtrack-mode-cache')?.addEventListener('click', () => {
    state.ctxSubtrackMode = 'cache';
    renderSessionBentoSections();
  });

  el('btn-ctx-cmp-step')?.addEventListener('click', () => {
    state.ctxCompareBase = 'prev_step';
    renderSessionBentoSections();
  });
  el('btn-ctx-cmp-turn')?.addEventListener('click', () => {
    state.ctxCompareBase = 'prev_turn';
    renderSessionBentoSections();
  });
  el('ctx-trend-card')?.addEventListener('keydown', (e) => {
    const pts = Array.isArray(state.lastTrendSeries?.points) ? state.lastTrendSeries.points : [];
    if (!pts.length) return;
    if (e.key === 'Escape') {
      e.preventDefault?.();
      returnToLatestSessionPoint();
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault?.();
    let curIdx = pts.findIndex(p =>
      (state.selectedTrendCallId && ((p.callId && p.callId === state.selectedTrendCallId) || (p.stepIndex != null && `step:${p.stepIndex}` === state.selectedTrendCallId) || String(p.index) === String(state.selectedTrendCallId)))
      || (state.pinnedCallRecord && ((p.callId && p.callId === state.pinnedCallRecord.callId) || (p.stepIndex != null && p.stepIndex === state.pinnedCallRecord.stepIndex)))
    );
    if (curIdx < 0) curIdx = pts.length - 1;
    let nextIdx = curIdx;
    if (e.key === 'ArrowLeft') nextIdx = Math.max(0, curIdx - 1);
    else if (e.key === 'ArrowRight') nextIdx = Math.min(pts.length - 1, curIdx + 1);
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = pts.length - 1;
    const targetPt = pts[nextIdx];
    if (targetPt) {
      jumpToStepOrTurn({ stepIndex: targetPt.stepIndex ?? null, turnIndex: targetPt.turnIndex ?? null, callId: targetPt.callId || null });
    }
  });
  ['btn-save-default-view-ctx', 'btn-save-default-view-tokens'].forEach(btnId => {
    el(btnId)?.addEventListener('click', () => {
      void saveCurrentViewAsDefault(btnId);
    });
  });

  el('btn-quota-refresh')?.addEventListener('click', () => {
    void syncQuotaFromHost(true, { manual: true });
  });
  el('btn-quota-banner-retry')?.addEventListener('click', () => {
    void syncQuotaFromHost(true, { manual: true });
  });

  const btnQuotaBannerRestartInit = el('btn-quota-banner-restart');
  if (btnQuotaBannerRestartInit) {
    btnQuotaBannerRestartInit.hidden = true;
    btnQuotaBannerRestartInit.addEventListener('click', () => {
      openClientRestartConfirmFlow();
    });
  }
  renderQuotaBoard();

  const setPaneBatch = enabled => {
    paneBatch = enabled;
    paneCloseSelection.clear();
    renderConversationScopeUI(true);
    syncPaneHighlights();
  };
  el('ctx-scope-batch')?.addEventListener('click', () => setPaneBatch(!paneBatch));
  el('ctx-scope-batch-cancel')?.addEventListener('click', () => setPaneBatch(false));
  el('ctx-scope-batch-others')?.addEventListener('click', () => {
    const layout = parseConversationLayout();
    const keep = layout.panes.includes(state.route) ? state.route : layout.focusedPaneId;
    paneCloseSelection.clear();
    for (const id of layout.panes) if (id !== keep) paneCloseSelection.add(id);
    syncPaneBatchControls(layout);
    syncPaneHighlights();
  });
  el('ctx-scope-batch-close')?.addEventListener('click', () => {
    const layout = parseConversationLayout();
    const ids = layout.panes.filter(id => paneCloseSelection.has(id));
    const keep = ids.length === layout.panes.length ? layout.focusedPaneId || layout.panes[0] : null;
    void closeNativePanes(ids, keep);
  });
  el('ctx-scope-menu')?.addEventListener('click', event => {
    const action = event.target.closest('[data-pane-action]')?.getAttribute('data-pane-action');
    const id = paneMenuId;
    dismissPaneMenu();
    if (!id || !action) return;
    if (action === 'focus') {
      findNativePane(id)?.content.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1 }));
      return;
    }
    const { panes } = parseConversationLayout();
    if (!panes.includes(id)) return;
    const ids = action === 'close' ? [id] : action === 'others' ? panes.filter(pane => pane !== id) : panes.slice(panes.indexOf(id) + 1);
    void closeNativePanes(ids, action === 'close' ? null : id);
  });
  const dismissPaneMenuOutside = event => {
    if (paneMenuId && !event.composedPath?.()?.includes(el('ctx-scope-menu'))) dismissPaneMenu();
  };
  const dismissPaneMenuOnEscape = event => {
    if (event.key === 'Escape' && paneMenuId) {
      event.stopPropagation();
      dismissPaneMenu();
    }
  };
  const dismissPaneMenuOnBlur = () => {
    paneHoverId = null;
    dismissPaneMenu();
    syncPaneHighlights();
  };
  document.addEventListener?.('pointerdown', dismissPaneMenuOutside, true);
  document.addEventListener?.('keydown', dismissPaneMenuOnEscape, true);
  window.addEventListener?.('blur', dismissPaneMenuOnBlur);
  earlyDisposeHooks.push(() => {
    document.removeEventListener?.('pointerdown', dismissPaneMenuOutside, true);
    document.removeEventListener?.('keydown', dismissPaneMenuOnEscape, true);
    window.removeEventListener?.('blur', dismissPaneMenuOnBlur);
    if (paneHighlightFrame) cancelAnimationFrame?.(paneHighlightFrame);
    dismissPaneMenu();
    setScopeTopLayer(el('ctx-scope-highlights'), false);
  });
  el('btn-ctx-scope-follow')?.addEventListener('click', () => {
    if (state.pinnedViewRoute) resumeFollowFocusView();
  });

  let quotaTickCounter = 0;
  let hasTriggeredInitialQuotaSync = false;
  function tick() {
    if (state.disposed || (globalThis.__AGContextMeterActiveHost && globalThis.__AGContextMeterActiveHost !== host)) {
      earlyForceDispose();
      return;
    }
    if (!host.isConnected) {
      ensureHostDocked();
    }
    if (enforceMarketplaceAvoidance()) {
      if (isAnyPanelOpen()) showPanel('none');
    }
    const prevLayout = state.layout;
    const prevRoute = state.route;
    const id = route();
    const nextLayout = state.layout;
    const layoutChanged = Boolean(nextLayout && nextLayout.layoutKey !== state.lastLayoutKey);
    if (nextLayout) state.lastLayoutKey = nextLayout.layoutKey;
    if (prevLayout && nextLayout && prevLayout.panes.length !== nextLayout.panes.length) {
      layoutMeasurementDirty = true;
      ensureHostDocked();
    }
    if (id !== prevRoute) {
      if (prevRoute) saveSessionSnapshotToCache(prevRoute);
      const sameScreenSwitch = isSameScreenSessionSwitch(prevLayout, nextLayout, prevRoute, id);
      const cachedSnap = (sameScreenSwitch && id) ? readSessionSnapshotFromCache(id) : null;
      for (const controller of state.controllers) controller.abort(); state.controllers.clear(); state.generation++;
      if (timelineFetchController) {
        try { timelineFetchController.abort(); } catch { }
        timelineFetchController = null;
      }
      if (state.callRenderTimer) { clearTimeout(state.callRenderTimer); state.callRenderTimer = null; }
      if (state.callEnterAnimTimer) { clearTimeout(state.callEnterAnimTimer); state.callEnterAnimTimer = null; }
      clearLivePendingRequestWait();
      clearCompactingTransition();
      if (state.sessionCallsMap) {
        state.sessionCallsMap.clear();
        cachedSnap?.callsEntries.forEach(([k, v]) => state.sessionCallsMap.set(k, v));
      }
      if (state.expandedTurnKeys) state.expandedTurnKeys.clear();
      if (state.expandedTreeCats) state.expandedTreeCats.clear();
      Object.assign(state, {
        route: id, count: 0, latest: null, sessionCalls: [], sessionCostTotal: 0,
        callsHydrated: false, requestAt: 0, requestError: '', requestBusy: false, requestNext: 0,
        scanBusy: false, scanNext: 0, scanError: '', scan: null,
        displayedCallRecord: null, displayedCallSig: '', pendingLatestCallRecord: null,
        pinnedCallRecord: null, latestCallDetailOpen: false, lastAnimatedCallSig: '',
        historyDrawerOpen: false, sessionTimeline: null, timelineLoading: false,
        timelineError: '', timelinePageLimit: 10, timelineAutoExpandedRoute: null, timelineRenderedRoute: null,
        timelineInsightTab: 'turns', timelineDeltaOnly: Boolean(state.timelineDeltaOnly),
        timelineSortOrder: state.timelineSortOrder || 'newest',
        contextTrendMode: state.contextTrendMode || 'total',
        contextTrendGranularity: state.contextTrendGranularity || 'step',
        selectedTrendCallId: null, lastTrendSeries: null,
        ctxFocusedTreeCat: null, ctxAutoExpandedAuxRoute: null,
        timelineFileFilter: 'all', timelineFileQuery: '',
        timelineCmdFilter: 'all', timelineCmdQuery: '',
        lastTimelineFetchAt: 0, lastTimelineCallSig: '',
        speedBreakdownOpen: false, streamSampleTracker: null, liveSpeed: null, turnState: null, lastSpeedEval: null, speedOverrideForTest: null,
        pendingCompactForceScan: false, lastCompactForceScanAt: 0, hostContextWindowUsage: null,
        lastDomCompactingActive: false, lastDomCompactedBannerCount: -1,
        restoredFromCache: false
      }, cachedSnap ? { ...cachedSnap.patch, sessionCalls: cachedSnap.patch.sessionCalls.slice(), restoredFromCache: true } : null);
      // 避免切换会话后立刻撞上 15s 周期历史刷新，若已做过同步则确保至少留出 7s 窗口给当前会话优先加载
      if (lastHistorySync > 0) {
        lastHistorySync = Math.max(lastHistorySync, Date.now() - 8000);
      }
      const keepAuxOpen = dockPosition === 'aux' && !dockFallbackReason && !el('panel')?.hidden;
      if (!sameScreenSwitch && !keepAuxOpen) toggle(false);
      if (keepAuxOpen && activeContextTab === 'session') {
        state.historyDrawerOpen = true;
      }
      hideContextTooltip(); renderFiles(state.scan?.session || null); render();
      syncAuxContextBar();
      if (keepAuxOpen && id && activeContextTab === 'session' && !state.timelineLoading) {
        void fetchSessionTimeline(id, { force: true });
      }
    } else if (layoutChanged) {
      renderConversationScopeUI(true);
      syncAuxContextBar();
    }
    if (id && !document.hidden) checkHostDomCompactionSignals();
    if (id && !state.requestBusy && Date.now() >= state.requestNext) void requestPoll(state.generation, id);
    if (id && !state.scanBusy && Date.now() >= state.scanNext) void scan(state.generation, id);
    if (!state.disposed && state.pendingFinalCalls?.size && !state.flushFinalsBusy && Date.now() >= (state.nextFlushRetryAt || 0)) {
      void flushPendingFinalCalls(false);
    }
    syncPendingAutomaticHistory();
    if (!hasTriggeredInitialQuotaSync) {
      hasTriggeredInitialQuotaSync = true;
      if (!quotaState.snapshot && !quotaState.busy && !quotaInFlightPromise) {
        void syncQuotaFromHost(false);
      }
    }
    const historyInView = !el('panel-tokens')?.hidden
      || (!el('panel')?.hidden && !isContextSettingsView && activeContextTab === 'speed');
    if (Date.now() - lastHistorySync > (historyInView ? 15000 : 60000)) {
      lastHistorySync = Date.now();
      void syncTokenHistoryFromHost(false);
    }
    quotaTickCounter = (quotaTickCounter + 1) % 2;
    if (quotaTickCounter === 0) void maybeAutoCompact();
    if (quotaTickCounter === 0 && el('panel-quota') && !el('panel-quota').hidden) {
      renderQuotaBoard(Date.now());
    }
  }

  const timer = setInterval(tick, 500);
  // 监听 SPA 路由跳转，切会话微任务内立即清旧状态并发起新会话采集，消除轮询间隙旧数据残留
  let routeHookScheduled = false;
  const scheduleImmediateRouteTick = () => {
    if (routeHookScheduled || state.disposed) return;
    routeHookScheduled = true;
    Promise.resolve().then(() => {
      routeHookScheduled = false;
      if (state.disposed) return;
      enforceMarketplaceAvoidance();
      const nextLayout = parseConversationLayout();
      if (resolveEffectiveRoute(nextLayout, false) !== state.route || nextLayout.layoutKey !== state.lastLayoutKey) {
        tick();
      }
    });
  };
  let origPushState = null;
  let origReplaceState = null;
  let wrappedPushState = null;
  let wrappedReplaceState = null;
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('popstate', scheduleImmediateRouteTick);
  }
  if (typeof globalThis.history === 'object' && globalThis.history) {
    if (typeof globalThis.history.pushState === 'function') {
      origPushState = globalThis.history.pushState;
      wrappedPushState = function (...args) {
        const res = origPushState.apply(this, args);
        scheduleImmediateRouteTick();
        return res;
      };
      try { globalThis.history.pushState = wrappedPushState; } catch { wrappedPushState = null; }
    }
    if (typeof globalThis.history.replaceState === 'function') {
      origReplaceState = globalThis.history.replaceState;
      wrappedReplaceState = function (...args) {
        const res = origReplaceState.apply(this, args);
        scheduleImmediateRouteTick();
        return res;
      };
      try { globalThis.history.replaceState = wrappedReplaceState; } catch { wrappedReplaceState = null; }
    }
  }
  async function verifyHotReloadAndRefreshQuota() {
    if (state.disposed) return null;
    if (typeof window !== 'undefined' && typeof window.contextMeterAPI?.getRuntimeInfo === 'function') {
      try {
        const rt = await window.contextMeterAPI.getRuntimeInfo();
        if (rt && rt.ok && rt.backendVersion) {
          backendStatus.ipcBackendVersion = String(rt.backendVersion);
          if (!backendStatus.backendVersion) {
            backendStatus.backendVersion = String(rt.backendVersion);
            backendStatus.backendSource = 'electron-ipc';
          }
          backendStatus.backendVersionMismatch = Boolean(backendStatus.backendVersion && backendStatus.backendVersion !== METER_RENDERER_VERSION);
        }
      } catch { }
    }
    if (hasLiveHttpBridge() && shouldPreferLiveHost(typeof window?.contextMeterAPI?.getQuota === 'function', '/runtime-info')) {
      try {
        const liveRt = await postLiveHttpEndpoint('/runtime-info', {});
        if (liveRt && liveRt.ok) {
          syncObservedBackendMeta('live-host', liveRt);
        }
      } catch {
        backendStatus.liveHealthy = false;
      }
    }
    const snap = await syncQuotaFromHost(true);
    const strictUpdateState = recomputeStrictUpdateState();
    pendingUpdateRestart = strictUpdateState.stage === 'pending_restart';
    syncPopoverByStrictStage(strictUpdateState, { liveInjected: Boolean(lastApplyUpdateResult?.liveInjected) });
    syncHostSettingsUi();
    return {
      rendererVersion: METER_RENDERER_VERSION,
      backendSource: backendStatus.backendSource,
      backendVersion: backendStatus.backendVersion,
      backendPid: backendStatus.backendPid,
      ipcBackendVersion: backendStatus.ipcBackendVersion,
      liveHostVersion: backendStatus.liveHostVersion,
      hotReloadFallback: backendStatus.hotReloadFallback,
      backendVersionMismatch: backendStatus.backendVersionMismatch,
      pendingUpdateRestart,
      strictUpdateState,
      quotaAttempted: Boolean(quotaState.lastFetchedAtMs),
      quotaOk: Boolean(snap && !quotaState.error),
      quotaActiveStatus: computeEffectiveQuotaView(Date.now()).activeStatus,
      lastQuotaDurationMs: backendStatus.lastQuotaDurationMs
    };
  }

  function captureHotReloadState() {
    if (inheritedHotReloadState) return inheritedHotReloadState;
    const pCtx = el('panel');
    const pTokens = el('panel-tokens');
    const pQuota = el('panel-quota');
    const openPanel = (pQuota && !pQuota.hidden) ? 'quota'
      : ((pTokens && !pTokens.hidden) ? 'tokens'
        : ((pCtx && !pCtx.hidden) ? 'context' : 'none'));
    const scrollTops = {};
    for (const sId of HOT_RELOAD_SCROLL_IDS) {
      const n = el(sId);
      if (n && Number(n.scrollTop) > 0) scrollTops[sId] = Number(n.scrollTop);
    }
    const openDrawers = [];
    for (const btnId of ['btn-toggle-rehydrate-details']) {
      if (el(btnId)?.getAttribute?.('aria-expanded') === 'true') {
        openDrawers.push(btnId);
      }
    }
    return {
      capturedAt: Date.now(),
      openPanel,
      activeContextTab,
      isContextSettingsView,
      updatePopoverOpen: Boolean(el('update-popover')?.style?.display === 'block'),
      updatePopoverTrigger: currentUpdateTrigger || 'ctx',
      updateState: {
        targetVersion: updateTargetVersion,
        activatedTarget: updateActivatedTarget,
        actionPhase: updateActionPhase,
        checkResult: lastCheckUpdateResult,
        applyResult: lastApplyUpdateResult,
        lastError: lastUpdateError
      },
      pinnedViewRoute: state.pinnedViewRoute || null,
      browsePoolKey: quotaState.browsePoolKey || null,
      scrollTops,
      openDrawers,
      drafts: {}
    };
  }

  function applyInheritedHotReloadState(saved) {
    if (!saved || typeof saved !== 'object' || state.disposed) return;
    if (saved.updateState && typeof saved.updateState === 'object') {
      const us = saved.updateState;
      if (us.targetVersion) updateTargetVersion = us.targetVersion;
      updateActivatedTarget = Boolean(us.activatedTarget);
      updateActionPhase = us.actionPhase === 'error' ? 'error' : 'idle';
      if (us.checkResult) lastCheckUpdateResult = us.checkResult;
      if (us.applyResult) lastApplyUpdateResult = us.applyResult;
      if (us.lastError) lastUpdateError = us.lastError;
      const strict = recomputeStrictUpdateState();
      pendingUpdateRestart = strict.stage === 'pending_restart';
      syncPopoverByStrictStage(strict, { liveInjected: Boolean(lastApplyUpdateResult?.liveInjected) });
      syncHostSettingsUi();
    }
    if (saved.updatePopoverOpen && typeof showUpdatePopover === 'function') {
      showUpdatePopover(saved.updatePopoverTrigger || 'ctx');
    }
    if (saved.browsePoolKey) {
      quotaState.browsePoolKey = saved.browsePoolKey;
    }
    if (saved.pinnedViewRoute && typeof saved.pinnedViewRoute === 'string') {
      state.pinnedViewRoute = saved.pinnedViewRoute;
      lastScopeRenderSig = '';
    }
    if (saved.openPanel && saved.openPanel !== 'none') {
      showPanel(saved.openPanel);
      if (saved.openPanel === 'context' && saved.activeContextTab) {
        switchContextTab('session');
      }
    }
    if (Array.isArray(saved.openDrawers)) {
      for (const btnId of saved.openDrawers) {
        const btn = el(btnId);
        if (btn && btn.getAttribute?.('aria-expanded') !== 'true') {
          try { btn.click(); } catch { }
        }
      }
    }
    const scrollTops = saved.scrollTops || {};
    const restoreScrolls = () => {
      if (state.disposed) return;
      for (const [sId, topVal] of Object.entries(scrollTops)) {
        const node = el(sId) || (sId === 'quota-view-body' && !scrollTops['view-quota'] ? el('view-quota') : null);
        if (node && Number(topVal) > 0) node.scrollTop = Number(topVal);
      }
    };
    restoreScrolls();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(restoreScrolls);
    }
    setTimeout(restoreScrolls, 40);
    setTimeout(restoreScrolls, 140);
  }

  globalThis.__AGContextMeter = {
    buildId: '__AG_RENDER_BUILD_ID__',
    version: METER_RENDERER_VERSION,
    ensureAlive: () => {
      if (state.disposed) return false;
      ensureHostDocked();
      render();
      return true;
    },
    theme: () => resolveTheme(),
    setTheme: mode => { currentThemeMode = mode; try { localStorage.setItem('ag_theme_mode', mode); } catch { }; applyTheme(); },
    getHeatPalette: () => getEffectiveHeatmapScale(),
    applyTokenHistoryPayload,
    setTokenHistoryForTest: payload => applyTokenHistoryPayload(payload),
    switchTokenView,
    switchHeatView: view => switchHeatView(view),
    getActiveHeatView: () => activeHeatView,
    renderHeatmapMonthly: () => renderHeatmapMonthly(),
    renderHeatmapYearly: () => renderHeatmapYearly(),
    checkUpdate: manual => checkAppUpdate(manual),
    applyUpdate: () => applyAppUpdate(),
    getLatestRelease: () => cachedLatestRelease,
    openGithubRepo: path => openGithubRepo(path),
    updateHeatTabThumb: () => updateHeatTabThumb(),
    restoreSettingsFromHost,
    syncTokenHistoryFromHost,
    getTimelineWindow: () => {
      const w = computeTimelineWindow();
      return {
        firstUseDate: w.firstStr,
        winStart: formatLocalYmd(w.winStart),
        winEnd: formatLocalYmd(w.winEnd),
        totalDays: w.totalDays,
        canPrev: w.canPrev,
        canNext: w.canNext
      };
    },
    repositionPanelsForTest: () => positionFloatingPanels(),
    getLayoutMode: () => state.layoutMode,
    setAvailableWidthForTest: width => {
      const next = computeNextLayoutMode(width, state.layoutMode);
      applyLayoutMode(next);
      return state.layoutMode;
    },
    findTopRightClusterForTest: () => findTopRightCluster(),
    syncWindowControlsOverlayForTest: () => syncWindowControlsOverlay(),
    computeWindowControlsWidthForTest: el => computeWindowControlsWidth(el),
    getContextPreferencesState: () => ({
      activeSessionModelKey,
      activeSessionProductKey,
      activeSessionEffort,
      activeSessionEffortUnknown,
      activeSessionModelUnknown,
      activeSessionModelRole,
      activeSessionModelLabel,
      activeContextTab,
      isContextSettingsView,
      needsRestartAfterApply
    }),
    extractHostSelectedModelForTest: () => extractHostSelectedModel(),
    syncContextModelSelectionForTest: (nowMs = Date.now()) => {
      syncContextModelSelectionFromState();
      if (typeof renderQuotaBoard === 'function') renderQuotaBoard(Number.isFinite(nowMs) ? nowMs : Date.now(), { animate: false });
      return {
        activeSessionModelKey,
        activeSessionProductKey,
        activeSessionEffort,
        activeSessionEffortUnknown,
        activeSessionModelUnknown,
        activeSessionModelRole,
        activeSessionModelLabel
      };
    },
    setContextLatestForTest: (latestObj, configs = []) => {
      if (Array.isArray(configs) && configs.length) state.cascadeModelConfigs = configs;
      state.latest = latestObj;
      render();
      return { activeSessionModelKey, activeSessionProductKey };
    },
    setCustomThresholdsForTest: ({ warning, critical } = {}) => {
      state.customWarnThreshold = (warning != null && Number.isFinite(Number(warning))) ? Number(warning) : 75;
      state.customDangerThreshold = (critical != null && Number.isFinite(Number(critical))) ? Number(critical) : 90;
      render();
    },
    switchContextTabForTest: (tab) => switchContextTab(tab),
    openContextSettingsForTest: (opts) => openContextSettings(opts),
    setSpeedRecordsForTest: (records, calls = []) => {
      ANTIGRAVITY_TOKEN_DATA.speedRecords = Array.isArray(records) ? records : [];
      if (Array.isArray(calls)) state.sessionCalls = calls;
    },
    refreshRehydrateStatusForTest: () => refreshRehydrateStatus(),
    getRehydrateStateForTest: () => ({
      currentRehydrateStatus: currentRehydrateStatus ? { ...currentRehydrateStatus } : null
    }),
    getPanelLanguage: () => 'zh-CN',
    setPanelLanguage: () => Promise.resolve('zh-CN'),
    restoreSettingsForTest: () => restoreSettingsFromHost(),
    translateForTest: (key, vars) => t(key, vars),
    applyStaticTranslationsForTest: (rootNode) => applyStaticPanelTranslations(rootNode),
    getModelQuotaStateForTest: (nowMs) => ({
      state: {
        accountScopeKey: quotaState.accountScopeKey,
        collectorVersion: quotaState.collectorVersion,
        browsePoolKey: quotaState.browsePoolKey,
        busy: quotaState.busy,
        lastFetchedAtMs: quotaState.lastFetchedAtMs,
        lastSuccessAtMs: quotaState.lastSuccessAtMs,
        nextRefreshAtMs: quotaState.nextRefreshAtMs,
        error: quotaState.error,
        errorKind: quotaState.errorKind,
        activeSessionModelKey
      },
      view: computeEffectiveQuotaView(Number.isFinite(nowMs) ? nowMs : Date.now())
    }),
    setPendingUpdateRestartForTest: (val) => {
      pendingUpdateRestart = Boolean(val);
      renderQuotaBoard(Date.now(), { animate: false });
    },
    setQuotaSnapshotForTest: (payload, nowMs) => {
      const tNow = Number.isFinite(nowMs) ? nowMs : Date.now();
      if (!payload) {
        resetQuotaState({ clearAccountScope: true });
        return computeEffectiveQuotaView(tNow);
      }
      const prevSig = computeQuotaVisualSignature(computeEffectiveQuotaView(tNow));
      if (payload.accountSwitched || (payload.accountScopeKey && quotaState.accountScopeKey && payload.accountScopeKey !== quotaState.accountScopeKey)) {
        resetQuotaState({ clearAccountScope: true });
      }
      if (payload.accountScopeKey) quotaState.accountScopeKey = payload.accountScopeKey;
      quotaState.error = payload.error || null;
      quotaState.errorKind = payload.errorKind || (payload.error ? 'network' : null);
      if (payload.fetchedAtMs !== undefined) quotaState.lastFetchedAtMs = payload.fetchedAtMs;
      if (payload.lastSuccessAtMs !== undefined) quotaState.lastSuccessAtMs = payload.lastSuccessAtMs;
      if (payload.nextRefreshAtMs !== undefined) quotaState.nextRefreshAtMs = payload.nextRefreshAtMs;
      if (payload.userStatusRes || payload.quotaSummaryRes || payload.cascadeModelConfigs) {
        const fallbackCfgs = (Array.isArray(state.cascadeModelConfigs) && state.cascadeModelConfigs.length > 0)
          ? state.cascadeModelConfigs
          : null;
        quotaState.rawInput = {
          userStatusRes: payload.userStatusRes || null,
          quotaSummaryRes: payload.quotaSummaryRes || null,
          cascadeModelConfigs: (Array.isArray(payload.cascadeModelConfigs) && payload.cascadeModelConfigs.length > 0)
            ? payload.cascadeModelConfigs
            : fallbackCfgs,
          planStatus: payload.planStatus || ANTIGRAVITY_TOKEN_DATA.planStatus || null
        };
        quotaState.snapshot = null;
        if (!payload.error && payload.lastSuccessAtMs === undefined) quotaState.lastSuccessAtMs = tNow;
      } else if (payload.snapshot !== undefined) {
        quotaState.snapshot = payload.snapshot;
        quotaState.rawInput = null;
        if (!payload.error && payload.lastSuccessAtMs === undefined && payload.snapshot?.fetchedAtMs) {
          quotaState.lastSuccessAtMs = payload.snapshot.fetchedAtMs;
        }
      }
      const nextSig = computeQuotaVisualSignature(computeEffectiveQuotaView(tNow));
      const shouldAnimate = Boolean(prevSig !== 'empty' && nextSig !== prevSig && !quotaState.error);
      renderQuotaBoard(tNow, { animate: shouldAnimate });
      return computeEffectiveQuotaView(tNow);
    },
    refreshQuotaForTest: (force = false, meta = {}) => syncQuotaFromHost(Boolean(force), meta),
    selectQuotaPoolBrowseForTest: (poolKey) => {
      quotaState.browsePoolKey = poolKey || null;
      if (poolKey) quotaExpandedPoolKeys.add(poolKey);
      renderQuotaBoard();
      return { browsePoolKey: quotaState.browsePoolKey, activeSessionModelKey };
    },
    getQuotaPaceStateForTest: (nowMs = Date.now()) => {
      const view = computeEffectiveQuotaView(nowMs);
      return {
        badgeTier: el('badge-quota')?.getAttribute?.('data-quota-pace-tier') || null,
        badgeDotHidden: Boolean(el('quota-ring-pace-dot')?.hidden),
        badgeDotCx: el('quota-ring-pace-dot')?.getAttribute?.('cx') || null,
        badgeDotCy: el('quota-ring-pace-dot')?.getAttribute?.('cy') || null,
        expandedPoolKeys: Array.from(quotaExpandedPoolKeys),
        pools: (view.pools || []).map(p => ({
          poolKey: p.poolKey,
          compact: el('quota-pools-list')?.children?.find?.(c => c.getAttribute?.('data-pool-key') === p.poolKey)?.getAttribute?.('data-compact') || null,
          buckets: (p.buckets || []).map(b => ({ bucketId: b.bucketId, windowKey: b.windowKey, pace: b.pace || null }))
        }))
      };
    },
    getComposerQuotaSummaryStateForTest: (nowMs = Date.now()) => {
      renderComposerQuotaSummary(computeEffectiveQuotaView(nowMs), nowMs);
      return {
        enabled: showComposerQuotaSummary,
        groupHidden: Boolean(el('csb-group-quota')?.hidden),
        widthMode: el('composer-status-bar')?.getAttribute?.('data-csb-width') || 'normal',
        win5hHidden: Boolean(el('csb-quota-5h')?.hidden),
        win5hSecondary: el('csb-quota-5h')?.getAttribute?.('data-secondary') || 'false',
        win5hTier: el('csb-quota-5h')?.getAttribute?.('data-pace-tier') || null,
        win5hText: el('csb-quota-text-5h')?.textContent || '',
        win5hDotHidden: Boolean(el('csb-quota-dot-5h')?.hidden),
        win7dHidden: Boolean(el('csb-quota-7d')?.hidden),
        win7dSecondary: el('csb-quota-7d')?.getAttribute?.('data-secondary') || 'false',
        win7dTier: el('csb-quota-7d')?.getAttribute?.('data-pace-tier') || null,
        win7dText: el('csb-quota-text-7d')?.textContent || '',
        win7dDotHidden: Boolean(el('csb-quota-dot-7d')?.hidden),
        singleHidden: Boolean(el('csb-quota-single')?.hidden),
        singleText: el('csb-quota-text-single')?.textContent || '',
        altWarnHidden: Boolean(el('csb-quota-alt-warn')?.hidden),
        altWarnText: el('csb-quota-alt-warn')?.textContent || '',
        altWarnTier: el('csb-quota-alt-warn')?.getAttribute?.('data-pace-tier') || null,
        moreHidden: Boolean(el('csb-quota-more')?.hidden),
        moreText: el('csb-quota-more')?.textContent || ''
      };
    },
    setComposerQuotaSummaryEnabledForTest: (enabled) => {
      showComposerQuotaSummary = Boolean(enabled);
      const chk = el('chk-show-composer-quota');
      if (chk) chk.checked = showComposerQuotaSummary;
      renderComposerQuotaSummary(lastComputedQuotaView || null, Date.now());
      return showComposerQuotaSummary;
    },
    showQuotaPanelForTest: (open = true) => {
      showPanel(open ? 'quota' : 'none');
      return !el('panel-quota')?.hidden;
    },
    snapshot: () => ({ route: state.route, count: state.count, latest: state.latest, sessionAvgSpeed: getSessionAverageSpeed(state.lastSpeedEval || null), scan: state.scan, compacting: state.compacting, hostContextWindowUsage: state.hostContextWindowUsage, requestError: state.requestError, scanError: state.scanError, scanBusy: state.scanBusy, layoutMode: state.layoutMode, sessionCalls: state.sessionCalls, sessionCostTotal: state.sessionCostTotal }),
    simulateHostWsMessageForTest: (rawFrame) => handlePassiveHostWsMessage({ data: typeof rawFrame === 'string' ? rawFrame : JSON.stringify(rawFrame) }),
    checkHostDomCompactionForTest: () => checkHostDomCompactionSignals({ force: true }),
    captureHotReloadState,
    verifyHotReloadAndRefreshQuota,
    getBackendStatusForTest: () => ({
      ...backendStatus,
      collectorVersion: quotaState.collectorVersion,
      pendingUpdateRestart,
      hasLiveHttpBridge: hasLiveHttpBridge(),
      shouldPreferLiveHost: shouldPreferLiveHost(typeof window?.contextMeterAPI?.getQuota === 'function', '/quota')
    }),
    getRuntimeVersionReport: () => ({
      rendererVersion: METER_RENDERER_VERSION,
      backendSource: backendStatus.backendSource,
      backendVersion: backendStatus.backendVersion,
      backendPid: backendStatus.backendPid,
      ipcBackendVersion: backendStatus.ipcBackendVersion,
      liveHostVersion: backendStatus.liveHostVersion,
      hotReloadFallback: backendStatus.hotReloadFallback,
      backendVersionMismatch: backendStatus.backendVersionMismatch,
      lastQuotaDurationMs: backendStatus.lastQuotaDurationMs
    }),
    getLatestCallCardStateForTest: () => ({
      route: state.route,
      displayedCall: state.displayedCallRecord,
      pendingLatestCall: state.pendingLatestCallRecord,
      pinnedCall: state.pinnedCallRecord,
      detailOpen: state.latestCallDetailOpen,
      historyOpen: state.historyDrawerOpen,
      bannerVisible: Boolean(el('latest-call-new-banner') && !el('latest-call-new-banner').hidden),
      isEntering: Boolean(el('latest-call-body')?.classList?.contains?.('is-entering'))
    }),
    setSessionCallsForTest: (calls, opts = {}) => {
      if (opts.route && state.route !== opts.route) {
        state.route = opts.route;
        state.displayedCallRecord = null;
        state.displayedCallSig = '';
        state.pendingLatestCallRecord = null;
        state.pinnedCallRecord = null;
        state.latestCallDetailOpen = false;
        state.lastAnimatedCallSig = '';
      }
      if (!state.sessionCallsMap) state.sessionCallsMap = new Map();
      if (opts.replace) state.sessionCallsMap.clear();
      for (const c of (Array.isArray(calls) ? calls : [])) {
        if (c && c.callId) state.sessionCallsMap.set(c.callId, c);
      }
      state.sessionCalls = Array.from(state.sessionCallsMap.values());
      render();
      return {
        displayedCall: state.displayedCallRecord,
        pendingLatestCall: state.pendingLatestCallRecord,
        bannerVisible: Boolean(el('latest-call-new-banner') && !el('latest-call-new-banner').hidden)
      };
    },
    setSessionTimelineForTest: (tl) => {
      state.sessionTimeline = tl;
      if (state.historyDrawerOpen) renderSessionTimeline();
    },
    toggleSessionHistoryForTest: (open) => {
      state.historyDrawerOpen = open !== undefined ? Boolean(open) : !state.historyDrawerOpen;
      renderSessionTimeline();
      return state.historyDrawerOpen;
    },
    setSpeedEvaluationForTest: (mockInput, opts = {}) => {
      state.speedOverrideForTest = mockInput || null;
      if (opts.openBreakdown !== undefined) {
        state.timingDiagExpanded = Boolean(opts.openBreakdown);
        state.speedBreakdownOpen = state.timingDiagExpanded;
      }
      if (typeof evaluateGenerationExperience === 'function') {
        const res = evaluateGenerationExperience(resolveSpeedEvaluationInput(), currentPanelLanguage);
        renderSpeedExperienceInPlace(res);
        return res;
      }
      return null;
    },
    formatReqSpeedForTest: (rec) => formatReqSpeed(rec),
    resolveReqSpeedDisplayForTest: (rec) => resolveReqSpeedDisplayInfo(rec),
    resolveRequestedModelForTest: (rec) => formatReqRequestedModel(rec, formatReqActualModel(rec)),
    startPendingRequestForTest: (cascadeId, opts = {}) => startLivePendingRequestWait(cascadeId || state.route, opts),
    promoteQueuedRequestForTest: (cascadeId, nowMs) => promoteQueuedPendingRequestToDispatched(cascadeId || state.route, nowMs),
    cancelOrEditQueuedRequestForTest: (reason) => cancelOrEditQueuedPendingRequest(reason),
    getPendingRequestStateForTest: () => state.livePendingRequest ? { ...state.livePendingRequest } : null,
    getSpeedPanelStateForTest: () => ({      badgeText: el('speed-badge')?.textContent || '',
      badgeColor: el('speed-badge')?.style?.color || '',
      boltColor: el('badge-speed-icon')?.style?.color || '',
      summaryBoltColor: el('speed-summary-bolt')?.style?.color || '',
      speedAvgVal: el('speed-avg-val')?.textContent || '',
      speedVal: el('speed-val')?.textContent || '',
      durationVal: el('speed-duration')?.textContent || '',
      ttftVal: el('speed-ttft')?.textContent || '',
      tokensVal: el('speed-tokens')?.textContent || '',
      subLabel: el('speed-sub-label')?.textContent || '',
      takeaway: el('speed-takeaway')?.textContent || '',
      topSpeedText: el('speed-amount')?.textContent || '',
      topSpeedPhase: el('badge-speed')?.getAttribute?.('data-speed-phase') || null,
      topWaitSvgVisible: Boolean(el('badge-speed-wait-svg') && !el('badge-speed-wait-svg').hidden),
      breakdownOpen: state.speedBreakdownOpen,
      lastEval: state.lastSpeedEval
    }),
    setDockPosition: (mode, opts = {}) => setDockPosition(mode, opts),
    getDockPosition: () => ({ dockPosition, actualDock: host.getAttribute('data-dock'), fallbackReason: dockFallbackReason }),
    setTopbarMode: (mode, opts = {}) => setTopbarMode(mode, opts),
    getTopbarMode: () => topbarMode,
    setPanelDockMode: (mode, opts = {}) => setPanelDockMode(mode, opts),
    getPanelDockMode: () => panelDockMode,
    setAutoHideTopbarOnDockedPanel: (enable, opts = {}) => setAutoHideTopbarOnDockedPanel(enable, opts),
    getAutoHideTopbarOnDockedPanel: () => autoHideTopbarOnDockedPanel,
    setQuotaBadgeWindowMode: (mode, opts = {}) => setQuotaBadgeWindowMode(mode, opts),
    getQuotaBadgeWindowMode: () => quotaBadgeWindowMode,
    getTokenCacheBreakdownForTest: () => ({
      input: el('tcb-input-val')?.textContent || '',
      cacheRead: el('tcb-cache-val')?.textContent || '',
      totalInput: el('tcb-total-input-val')?.textContent || '',
      output: el('tcb-output-val')?.textContent || '',
      ratio: el('tcb-ratio-val')?.textContent || '',
      ratioBarWidth: el('tcb-ratio-bar-fill')?.style?.width || '',
      note: el('tcb-note')?.textContent || ''
    }),
    getModelUsageScaleForTest: () => ({
      scaleMode: modelUsageScaleMode,
      lockedKey: modelUsageLockedKey,
      setScaleMode: (m) => { modelUsageScaleMode = m === 'linear' ? 'linear' : 'mixed'; renderModelUsageView(); },
      setLockedKey: (k) => { modelUsageLockedKey = k || null; renderModelUsageView(); }
    }),
    getRequestsViewStateForTest: () => {
      const tbody = el('req-live-tbody');
      const pTokens = el('panel-tokens');
      const clsStr = pTokens?.getAttribute?.('class') || '';
      const rowNodes = Array.from(tbody?.children || []);
      const readNodeText = (node) => {
        if (!node) return '';
        const kids = Array.isArray(node.children) ? node.children : (node.children ? Array.from(node.children) : []);
        if (kids.length > 0 && !node.textContent) {
          return kids.map(readNodeText).join('').trim();
        }
        return String(node.textContent || '').trim();
      };
      return {
        activeView: activeTokenView,
        wideClass: Boolean(pTokens?.classList?.contains?.('requests-wide-view') || clsStr.includes('requests-wide-view')),
        filterStatus: reqLogStatusFilter,
        summaryText: el('req-live-summary')?.textContent || '',
        emptyVisible: el('req-live-empty')?.style?.display === 'block',
        moreVisible: el('req-live-more-wrap')?.style?.display === 'flex',
        rowCount: rowNodes.length,
        rows: rowNodes.map(tr => Array.from(tr.children || []).map(readNodeText))
      };
    },
    switchTokenViewForTest: (v) => switchTokenView(v),
    toggle: (open) => toggle(open),
    setComposerStateForTest: (customState = {}) => {
      if ('route' in customState) state.route = customState.route;
      else if (customState.scan?.conversation) state.route = customState.scan.conversation;
      if ('scan' in customState) state.scan = customState.scan;
      if ('latest' in customState) state.latest = customState.latest;
      if (customState.allTurns) state.allTurns = customState.allTurns;
      if ('sessionTimeline' in customState) state.sessionTimeline = customState.sessionTimeline;
      if (customState.sessionCalls) {
        state.sessionCalls = customState.sessionCalls;
        if (!state.sessionCallsMap) state.sessionCallsMap = new Map();
        state.sessionCallsMap.clear();
        for (const c of customState.sessionCalls) {
          if (c && c.callId) state.sessionCallsMap.set(c.callId, c);
        }
      }
      if (customState.lastSpeedEval) {
        state.lastSpeedEval = customState.lastSpeedEval;
        state.speedOverrideForTest = customState.lastSpeedEval;
      } else if ('scan' in customState || 'latest' in customState) {
        state.speedOverrideForTest = null;
        syncSpeedBadgeText();
      }
      if (customState.sessionStats) state.sessionStats = customState.sessionStats;
      renderComposerStatusBar();
      renderTurnFooterStats();
    },
    ensureComposerStatusBarMountedForTest: () => ensureComposerStatusBarMounted(),
    getComposerStatusBarStateForTest: () => {
      renderComposerStatusBar();
      const collectNodeText = (n) => {
        if (!n) return '';
        const kids = Array.isArray(n.children) ? n.children : (n.children ? Array.from(n.children) : []);
        if (kids.length > 0 && !n.textContent) return kids.map(collectNodeText).join(' ').trim();
        return String(n.textContent || '').trim();
      };
      return {
        speedText: el('csb-speed-text')?.textContent || '',
        tokensText: el('csb-tokens-text')?.textContent || '',
        contextText: el('csb-context-text')?.textContent || '',
        runtimeState: el('csb-group-status')?.getAttribute?.('data-runtime-state') || 'idle',
        runtimeText: el('csb-runtime-text')?.textContent || '',
        cardHidden: el('token-five-line-card')?.hidden !== false,
        cardPinned: tflCardPinned,
        cardPinText: el('tfl-pin-badge')?.textContent || '',
        segThreshold: el('tfl-seg-bar')?.getAttribute?.('data-threshold') || 'normal',
        segLegend: collectNodeText(el('tfl-seg-legend')),
        runtimeNote: el('tfl-runtime-note')?.textContent || '',
        cardTotal: el('tfl-val-total')?.textContent || '',
        cardHit: el('tfl-val-hit')?.textContent || '',
        cardUncached: el('tfl-val-uncached')?.textContent || '',
        cardCached: el('tfl-val-cached')?.textContent || '',
        cardOutput: el('tfl-val-output')?.textContent || '',
        tokensTooltip: el('csb-group-tokens')?.getAttribute?.('data-tooltip') || ''
      };
    },
    resolveFocusedSessionTargetForTest: () => resolveFocusedSessionTarget(),
    openDashboardInRightPanelForTest: () => openDashboardInRightPanel(),
    getTurnFooterStatsForTest: () => {
      const footerNodes = Array.from(document.querySelectorAll?.('.ag-cm-turn-footer') || []);
      return {
        enabled: showTurnFooterStats,
        nodes: footerNodes.map(n => n.textContent || ''),
        items: footerNodes.map(n => ({
          text: n.textContent || '',
          scope: n.getAttribute?.('data-scope') || null,
          turnKey: n.getAttribute?.('data-turn-key') || null,
          callId: n.getAttribute?.('data-call-id') || null,
          multiCall: n.getAttribute?.('data-multi-call') === 'true',
          title: n.title || ''
        }))
      };
    },
    toggleTurnFooterScopeForTest: (turnKey) => {
      const cur = turnFooterScopeState.get(turnKey) || 'turn';
      const next = cur === 'turn' ? 'request' : 'turn';
      turnFooterScopeState.set(turnKey, next);
      renderTurnFooterStats();
      return next;
    },
    getPanelPickerStateForTest: () => {
      const om = el('overflow-menu');
      return {
        open: Boolean(om && !om.hidden),
        anchorId: activePickerAnchorId,
        currentTarget: getCurrentPickerTarget(),
        placement: om?.getAttribute?.('data-placement') || null,
        items: Array.from(om?.children || []).map(btn => ({
          id: btn.id || '',
          target: btn.getAttribute?.('data-picker-target') || '',
          active: btn.getAttribute?.('data-active') === 'true',
          hidden: Boolean(btn.hidden)
        }))
      };
    },
    getQuotaChargeDetailForTest: () => ({
      playing: quotaBarChargePlaying,
      detail: quotaLastChargeDetail
    }),
    setTurnFooterStatsEnabledForTest: (enabled) => {
      showTurnFooterStats = Boolean(enabled);
      renderTurnFooterStats();
      return showTurnFooterStats;
    },
    getCumulativeViewStateForTest: () => ({
      summary: _lastCumSummary,
      lockedKey: cumLockedKey,
      expandedWeekKey: cumExpandedWeekKey,
      linkedDailyDate: cumLinkedDailyDate,
      pressEscape: () => escape({ key: 'Escape' })
    }),
    getSettingsRouteStateForTest: () => ({
      ...settingsRouteState,
      hostState: hostSettingsCtrl?.getStateForTest?.() || null
    }),
    getConversationScopeStateForTest: () => ({
      layout: state.layout || parseConversationLayout(),
      activeRoute: state.route,
      pinnedViewRoute: state.pinnedViewRoute,
      isFollowingFocus: !state.pinnedViewRoute,
      badgeScopeTag: el('badge-scope-tag')?.textContent || '',
      badgeScopeTagHidden: Boolean(el('badge-scope-tag')?.hidden),
      badgeScopeLocked: el('badge-scope-tag')?.getAttribute?.('data-scope-locked') || null,
      scopeBarHidden: Boolean(el('ctx-scope-bar')?.hidden),
      keyScopeChip: el('key-scope-chip')?.textContent || '',
      keyScopeChipHidden: Boolean(el('key-scope-chip')?.hidden),
      followLabel: el('ctx-scope-follow-label')?.textContent || '',
      followAttr: el('btn-ctx-scope-follow')?.getAttribute?.('data-following') || null,
      pills: Array.from(el('ctx-scope-pills')?.children || []).map(btn => ({
        id: btn.getAttribute?.('data-scope-id') || '',
        role: btn.getAttribute?.('data-scope-role') || '',
        selected: btn.getAttribute?.('aria-selected') === 'true',
        label: btn.children?.[btn.children.length - 1]?.textContent || btn.textContent || ''
      })),
      cachedRoutes: Array.from(sessionSnapshotCache.keys())
    }),
    selectConversationScopeForTest: id => selectConversationScopeView(id),
    resumeFollowFocusForTest: () => resumeFollowFocusView(),
    findHostTitlebarForTest: () => findHostTitlebar(),
    getContextTrendStateForTest: () => ({
      mode: state.contextTrendMode,
      granularity: state.contextTrendGranularity,
      selectedTrendCallId: state.selectedTrendCallId,
      basis: el('ctx-trend-basis-badge')?.getAttribute?.('data-basis') || 'empty',
      basisText: el('ctx-trend-basis-badge')?.textContent || '',
      inspectText: el('ctx-trend-inspect')?.textContent || '',
      truncText: el('ctx-trend-trunc-note')?.textContent || '',
      series: state.lastTrendSeries || null,
      pinnedCallId: state.pinnedCallRecord?.callId || null,
      pinnedCallStepIndex: state.pinnedCallRecord?.stepIndex ?? null,
      latestDetailOpen: Boolean(state.latestCallDetailOpen),
      detailGridCells: Array.from(el('latest-call-detail-grid')?.children || []).map(c => ({
        k: c.children?.[0]?.textContent || '',
        v: c.children?.[1]?.textContent || ''
      })),
      timelineSortOrder: state.timelineSortOrder
    }),
    setPanelWidthForTest: (w) => {
      state.forcedPanelWidthForTest = w == null ? null : Number(w);
      const tier = syncContextPanelContainerWidthTier();
      renderContextTrendCard();
      renderSessionBentoSections();
      return { width: state.forcedPanelWidthForTest, tier };
    },
    jumpToStepOrTurnForTest: (opts) => jumpToStepOrTurn(opts),
    getRadialMenuStateForTest: () => ({
      quickMenuStyle,
      radialOrbEnabled: Boolean(radialOrbEnabled),
      radialTopbarEnabled: Boolean(radialTopbarEnabled),
      radialBottombarEnabled: Boolean(radialBottombarEnabled),
      radialModesAttr: host.getAttribute?.('data-radial-modes') || null,
      radialOrbPos: radialOrbPos ? { ...radialOrbPos } : null,
      open: Boolean(state.radialMenuOpen),
      closing: Boolean(state.radialClosing),
      anchorMode: state.radialAnchorMode,
      topLayerMounted: Boolean(radialHost && radialShadow),
      topLayerHostId: radialHost?.id || null,
      topLayerParentTag: radialHost?.parentElement?.tagName || null,
      topLayerZIndex: radialHost?.style?.zIndex || null,
      radialOrbHidden: Boolean(radialOrbHidden),
      showOrbMenuBtnHidden: Boolean(el('overflow-show-orb-btn')?.hidden),
      orbHidden: Boolean(el('ctx-radial-orb')?.hidden),
      layerHidden: Boolean(el('ctx-radial-layer')?.hidden),
      layerState: el('ctx-radial-layer')?.getAttribute?.('data-state') || null,
      centerCloseHidden: Boolean(el('ctx-radial-center-close')?.hidden),
      badgeRadialOpen: el('badge')?.getAttribute?.('data-radial-open') === 'true',
      badgeAriaExpanded: el('badge')?.getAttribute?.('aria-expanded') === 'true',
      csbRadialOpen: el('csb-group-context')?.getAttribute?.('data-radial-open') === 'true',
      csbAriaExpanded: el('csb-group-context')?.getAttribute?.('aria-expanded') === 'true',
      marketplaceActive: host.getAttribute?.('data-marketplace-active') === 'true',
      constants: {
        STAGGER_MS: RADIAL_STAGGER_MS,
        R_REST_360: RADIAL_R_REST_360,
        R_REST_180: RADIAL_R_REST_180,
        R_FAR_MULTIPLIER: RADIAL_R_FAR_MULTIPLIER,
        R_CLOSE_MULTIPLIER: RADIAL_R_CLOSE_MULTIPLIER,
        BLUR_START_PX: RADIAL_BLUR_START_PX
      }
    }),
    getFloatingOrbStateForTest: () => {
      const snap = syncFloatingOrbState();
      const orbEl = el('ctx-radial-orb');
      const pctEl = el('ctx-orb-pct');
      const fillEl = el('ctx-orb-ring-fill');
      return {
        ...snap,
        hidden: Boolean(orbEl?.hidden),
        modeAttr: orbEl?.getAttribute?.('data-orb-mode') || null,
        toneAttr: orbEl?.getAttribute?.('data-orb-tone') || null,
        linkedPanel: state.orbLinkedPanel || null,
        text: pctEl?.textContent || '',
        compact: pctEl?.getAttribute?.('data-compact') === 'true',
        dashArray: fillEl?.getAttribute?.('stroke-dasharray') || '',
        ariaExpanded: orbEl?.getAttribute?.('aria-expanded') === 'true'
      };
    },
    setFloatingOrbLiveOverrideForTest: (ov) => {
      state.orbOverrideForTest = (ov && typeof ov === 'object') ? { ...ov } : null;
      return syncFloatingOrbState();
    },
    syncFloatingOrbStateForTest: () => syncFloatingOrbState(),
    setQuickMenuStyleForTest: (mode, opts) => setQuickMenuStyle(mode, opts),
    setRadialOrbEnabledForTest: (enabled, opts) => setRadialOrbEnabled(enabled, opts),
    setRadialTopbarEnabledForTest: (enabled, opts) => setRadialTopbarEnabled(enabled, opts),
    setRadialBottombarEnabledForTest: (enabled, opts) => setRadialBottombarEnabled(enabled, opts),
    setRadialOrbHiddenForTest: (hidden, opts) => setRadialOrbHidden(hidden, opts),
    openRadialMenuForTest: (mode, anchorNode) => openRadialMenu(mode, anchorNode),
    snapCockpitSpanForTest: (raw, tier) => (typeof snapCockpitSpan === 'function' ? snapCockpitSpan(raw, tier) : null),
    applyCockpitLayoutForTest: () => (typeof applyCockpitLayoutToDom === 'function'
      ? applyCockpitLayoutToDom({ renderManager: false })
      : null),
    normalizeCockpitLayoutForTest: (raw) => (typeof normalizeCockpitLayout === 'function'
      ? normalizeCockpitLayout(raw)
      : null),
    getCockpitLayoutForTest: () => (typeof getCockpitLayout === 'function' ? getCockpitLayout() : null),
    getCockpitResizeGuidesForTest: (drag, boxes, index, width, height, x, y) =>
      cockpitResizeMagnets({ ...drag, fitGuides: cockpitSideFitGuides(drag, boxes, index) }, width, height, x, y),
    getResizeBadgeNodeCountForTest: () => {
      const root = host?.shadowRoot;
      if (!root?.querySelectorAll) return 0;
      let n = 0;
      try { n += root.querySelectorAll('.ag-widget-resize-badge').length; } catch { }
      try { n += document.querySelectorAll('.ag-widget-resize-badge').length; } catch { }
      return n;
    },
    computeContextUsageTierForTest: (pct, opts) => computeContextUsageTier(pct, null, opts || {}),
    getContextUsageThresholdsForTest: () => getContextUsageThresholds(),
    legalCockpitSpansForTest: (tier) => (typeof legalCockpitSpans === 'function' ? [...legalCockpitSpans(tier)] : []),
    packSkylineBoxesForTest: (boxes, containerWidth, gap) => (typeof packSkylineBoxes === 'function'
      ? packSkylineBoxes(boxes, containerWidth, gap)
      : null),
    resolveSkylineCardWidthForTest: (widget, containerWidth, gap) => (typeof resolveSkylineCardWidth === 'function'
      ? resolveSkylineCardWidth(widget, containerWidth, gap)
      : null),
    getRefreshFeedbackStateForTest: () => ({
      state: refreshFeedbackState,
      inFlight: refreshFeedbackInFlight,
      minSpinMs: REFRESH_MIN_SPIN_MS,
      holdMs: REFRESH_TERMINAL_HOLD_MS,
      shimmerActive: el('ctx-main-track')?.getAttribute?.('data-refresh-shimmer') === 'on'
    }),
    triggerOverviewTrackShimmerForTest: () => triggerOverviewTrackShimmer(),
    toggleRadialMenuForTest: (mode, anchorNode) => toggleRadialMenu(mode, anchorNode),
    closeRadialMenuForTest: (immediate) => closeRadialMenu(Boolean(immediate)),
    computeRadialGeometryForTest: (mode, rect, vw, vh) => computeRadialGeometry(mode, rect, vw, vh),
    getSessionDashboardStateForTest: () => ({
      widthTier: el('panel')?.getAttribute?.('data-ctx-width-tier') || state.ctxWidthTier,
      ovTitle: el('ctx-ov-title')?.textContent || '',
      ovModel: el('ctx-ov-model')?.textContent || '',
      ovCache: el('ctx-ov-cache')?.textContent || '',
      ovTotal: el('ctx-ov-total')?.textContent || '',
      pinnedBannerHidden: Boolean(el('ctx-ov-pinned-banner')?.hidden),
      returnLatestHidden: Boolean(el('btn-ctx-return-latest')?.hidden),
      subtrackMode: state.ctxSubtrackMode || (el('key-seg-track')?.hidden === false ? 'cache' : 'comp'),
      subtrackCompHidden: Boolean(el('ctx-subtrack-comp')?.hidden),
      keySegTrackHidden: Boolean(el('key-seg-track')?.hidden),
      zerosExpanded: Boolean(state.ctxZerosExpanded),
      mainSegmentsCount: el('ctx-main-segments')?.children?.length || 0,
      unaccountedHidden: Boolean(el('ctx-main-unaccounted')?.hidden),
      compareBase: state.ctxCompareBase,
      marketplaceActive: host.getAttribute?.('data-marketplace-active') === 'true'
    }),
    getCockpitLayoutStateForTest: () => (typeof getCockpitLayout === 'function' ? getCockpitLayout() : null),
    applyCockpitPresetForTest: (pid, opts) => (typeof applyCockpitPreset === 'function' ? applyCockpitPreset(pid, opts) : null),
    reorderCockpitWidgetForTest: (dragId, targetId, insertAfter) => (typeof reorderCockpitWidget === 'function' ? reorderCockpitWidget(dragId, targetId, insertAfter) : null),
    setCockpitWidgetSpanForTest: (wId, span) => (typeof setCockpitWidgetSpan === 'function' ? setCockpitWidgetSpan(wId, span) : null),
    setCockpitWidgetHeightForTest: (wId, heightMode, px) => (typeof setCockpitWidgetHeight === 'function' ? setCockpitWidgetHeight(wId, heightMode, px) : null),
    toggleCockpitWidgetVisibleForTest: (wId, vis) => (typeof toggleCockpitWidgetVisibility === 'function' ? toggleCockpitWidgetVisibility(wId, vis) : null),
    revealCockpitWidgetForTest: (wId) => (typeof revealAndScrollToCockpitWidget === 'function' ? revealAndScrollToCockpitWidget(wId, { flash: false }) : null),
    reorderCockpitPresetsForTest: (srcId, tgtId, after = false) => (typeof reorderCockpitPresets === 'function' ? reorderCockpitPresets(srcId, tgtId, after, { persist: true }) : null),
    moveCockpitPresetForTest: (pid, delta) => (typeof moveCockpitPresetByOffset === 'function' ? moveCockpitPresetByOffset(pid, delta, { persist: true }) : null),
    togglePresetSortModeForTest: (enabled) => {
      if (typeof presetSortMode !== 'undefined') {
        presetSortMode = enabled !== undefined ? Boolean(enabled) : !presetSortMode;
        if (typeof renderCockpitPresetsTrack === 'function') renderCockpitPresetsTrack(getCockpitLayout());
        return presetSortMode;
      }
      return false;
    },
    createCustomCockpitPresetForTest: (name) => (typeof updateCustomCockpitPreset === 'function' ? updateCustomCockpitPreset('save', name) : null),
    getPresetTrackStateForTest: () => {
      const track = el('ctx-cockpit-presets-track');
      const layout = typeof getCockpitLayout === 'function' ? getCockpitLayout() : null;
      return {
        sortMode: typeof presetSortMode !== 'undefined' ? Boolean(presetSortMode) : false,
        presetOrder: layout?.presetOrder || [],
        domOrder: Array.from(track?.querySelectorAll?.('[data-cockpit-preset]') || []).map(b => b.getAttribute?.('data-cockpit-preset')),
        customPresets: layout?.customPresets || []
      };
    },
    getModule3WidgetsStateForTest: () => ({
      tokenDonutSegs: el('ctx-token-donut-svg')?.children?.length || 0
    }),
    getCrossSessionInsightsStateForTest: () => ({
      selectedDate: state.csiSelectedDate,
      workspaceFilter: state.csiWorkspaceFilter,
      sortBy: state.csiSortBy,
      dateFilterText: el('csi-date-filter-pill')?.textContent || '',
      archiveCount: el('csi-archive-list')?.children?.length || 0,
      chartNodesCount: el('csi-7d-chart-svg')?.children?.length || 0
    }),
    selectHeatmapDateForTest: (dateStr) => (typeof handleHeatmapDaySelected === 'function' ? handleHeatmapDaySelected(dateStr) : false),
    setSessionTimelineForTest: (tl) => {
      state.sessionTimeline = tl || null;
      renderContextTrendCard({ force: true });
      renderSessionBentoSections({ force: true });
      renderSessionTimeline();
    },
    getDefaultViewPrefsStateForTest: () => ({
      current: collectCurrentViewPrefs(),
      defaultViewPrefs: { ...defaultViewPrefs },
      reqLogSortBy
    }),
    saveCurrentViewAsDefaultForTest: (btnId) => saveCurrentViewAsDefault(btnId || 'btn-save-default-view-ctx'),
    getAuxDockStateForTest: () => ({
      dockPosition,
      fallbackReason: dockFallbackReason,
      actualDock: host.getAttribute('data-dock'),
      panelHidden: Boolean(el('panel')?.hidden),
      auxBarHidden: Boolean(el('dock-aux-context-bar')?.hidden),
      auxViewTab,
      auxCollapsed,
      auxWidthPx,
      auxResizerHidden: Boolean(el('dock-aux-resizer')?.hidden),
      auxSessionLabel: el('dock-aux-session-label')?.textContent || '',
      feedbackText: el('dock-open-feedback')?.textContent || '',
      fallbackActionsHidden: Boolean(el('dock-fallback-actions')?.hidden),
      auxContainerFound: Boolean(findAuxSidebarContainer())
    }),
    setAuxViewTabForTest: (tab, opts = {}) => setAuxViewTab(tab, opts),
    setAuxCollapsedForTest: (col, opts = {}) => setAuxCollapsed(col, opts),
    resizeAuxPanelForTest: (px, opts = {}) => applyAuxWidthPx(px, opts),
    cleanupLegacyModelPickerForTest: () => cleanupLegacyModelPickerArtifacts(),
    setAllowBetaUpdatesForTest: (enabled) => setAllowBetaUpdatesState(enabled === true, { persist: false }),
    getStrictUpdateState: () => recomputeStrictUpdateState(),
    getUpdateStateForTest: () => ({
      ...recomputeStrictUpdateState(),
      allowBetaUpdates: Boolean(allowBetaUpdates),
      hasCachedRelease: Boolean(cachedLatestRelease)
    }),
    setBackendStatusForTest: (patch = {}) => {
      if (patch && typeof patch === 'object') {
        Object.assign(backendStatus, patch);
        backendStatus.backendVersionMismatch = Boolean(
          backendStatus.backendVersion &&
          backendStatus.backendVersion !== METER_RENDERER_VERSION
        );
        if (!backendStatus.backendVersionMismatch && backendStatus.backendVersion === METER_RENDERER_VERSION) {
          if (lastApplyUpdateResult?.liveInjected || (updateActivatedTarget && lastApplyUpdateResult?.diskInstalled !== false)) {
            pendingUpdateRestart = false;
          }
        }
      }
      const strict = recomputeStrictUpdateState();
      syncHostSettingsUi();
      return strict;
    },
    getHostSettingsStateForTest: () => (hostSettingsCtrl ? hostSettingsCtrl.getStateForTest() : null),
    syncHostSettingsForTest: () => (hostSettingsCtrl ? hostSettingsCtrl.syncModalMount() : false),
    applyInheritedHotReloadStateForTest: (saved) => applyInheritedHotReloadState(saved),
    isDisposedForTest: () => Boolean(state.disposed),
    dispose() {
      cancelClosePanelPicker();
      if (state.radialCloseTimer) { clearTimeout(state.radialCloseTimer); state.radialCloseTimer = null; }
      if (state.radialAlignTimer) { clearTimeout(state.radialAlignTimer); state.radialAlignTimer = null; }
      if (state.orbSwapAnimTimer) { clearTimeout(state.orbSwapAnimTimer); state.orbSwapAnimTimer = null; }
      state.orbLinkedPanel = null;
      state.orbOverrideForTest = null;
      clearBadgeLongPress();
      for (const tm of saveDefaultFeedbackTimers.values()) clearTimeout(tm);
      saveDefaultFeedbackTimers.clear();
      earlyForceDispose();
      clearQuotaTimers();
      if (nsHostToastTimer) { clearTimeout(nsHostToastTimer); nsHostToastTimer = null; }
      clearInterval(timer);
      sessionSnapshotCache.clear();
      state.lastRequestedModelByCascade?.clear?.();
      clearLivePendingRequestWait();
      restoreAuxHostSiblings();
      if (timelineFetchController) {
        try { timelineFetchController.abort(); } catch { }
        timelineFetchController = null;
      }
      if (state.callRenderTimer) { clearTimeout(state.callRenderTimer); state.callRenderTimer = null; }
      if (state.callEnterAnimTimer) { clearTimeout(state.callEnterAnimTimer); state.callEnterAnimTimer = null; }
      try { globalThis.removeEventListener?.('popstate', scheduleImmediateRouteTick); } catch { }
      try {
        if (wrappedPushState && globalThis.history?.pushState === wrappedPushState && origPushState) {
          globalThis.history.pushState = origPushState;
        }
        if (wrappedReplaceState && globalThis.history?.replaceState === wrappedReplaceState && origReplaceState) {
          globalThis.history.replaceState = origReplaceState;
        }
      } catch { }
      syncHostStackingElevation(false);
      try { uninstallRequestInterceptor(); } catch { }
      try { themeObserver?.disconnect(); } catch { }
      try {
        window.removeEventListener?.('mousemove', onPointerMove);
        window.removeEventListener?.('mouseup', onPointerUp);
      } catch { }
      document.removeEventListener('click', outside);
      document.removeEventListener('keydown', escape, true);
      try { document.getElementById('ag-wco-spacer')?.remove?.(); } catch { }
      try { document.getElementById('ag-topbar-host-fix')?.remove?.(); } catch { }
      turnFooterScopeState.clear();
      cleanupLegacyModelPickerArtifacts();
      disposeRadialTopLayer();
      composerSummary?.remove?.();
      host.remove();
    }
  };
  if (el('v-tokens')) el('v-tokens').textContent = formatDisplayVersion(METER_RENDERER_VERSION);
  syncDockPositionUi();
  syncQuotaWindowModeUi();
  syncAllViewPrefControlsUi();
  syncRadialOrbHiddenUi();
  if (el('chk-show-composer-quota')) el('chk-show-composer-quota').checked = showComposerQuotaSummary;
  cleanupLegacyModelPickerArtifacts();
  if (el('chk-show-turn-footer-stats')) el('chk-show-turn-footer-stats').checked = showTurnFooterStats;
  applyStaticPanelTranslations(shadow);
  if (radialShadow) {
    applyStaticPanelTranslations(radialShadow);
  }
  if (composerSummary && composerSummary.parentElement !== shadow) {
    applyStaticPanelTranslations(composerSummary);
  }
  renderComposerStatusBar();
  const onComposerResize = () => {
    syncWindowControlsOverlay();
    syncComposerStatusBarWidth();
    if (typeof renderTurnFooterStats === 'function') renderTurnFooterStats();
  };
  try {
    if (typeof window?.addEventListener === 'function') {
      window.addEventListener('resize', onComposerResize);
      activeDisposers.add(() => window?.removeEventListener?.('resize', onComposerResize));
    }
  } catch { }
  if (typeof initSessionCockpitGrid === 'function') initSessionCockpitGrid();
  if (typeof initTrendPulseControls === 'function') initTrendPulseControls();
  if (typeof initCrossSessionInsightsControls === 'function') initCrossSessionInsightsControls();
  hostSettingsCtrl?.start?.();
  if (inheritedHotReloadState) {
    applyInheritedHotReloadState(inheritedHotReloadState);
  }
  startupRestorePromise = restoreSettingsFromHost().finally(() => {
    hasCompletedStartupRestore = true;
    startupRestorePromise = null;
    if (inheritedHotReloadState) {
      applyInheritedHotReloadState(inheritedHotReloadState);
      inheritedHotReloadState = null;
    }
  });
  installRequestInterceptor();
  __chartsReady = true;
  render();
  tick();
})();
