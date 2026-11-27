// =========================================================================
// 模块: 12 列自适应自由拖拽驾驶舱引擎 (5 套预设 · 长按/手柄拖拽 · 尺寸持久化)
// =========================================================================
const SESSION_COCKPIT_STORAGE_KEY = 'ag_session_cockpit_layout_v1';

const COCKPIT_WIDGET_DEFS = Object.freeze([
  { id: 'token-breakdown', titleKey: 'session.widget.tokenBreakdown', defaultSpan: 6, defaultHeight: 'standard', fixedCompact: false },
  { id: 'timing-speed', titleKey: 'session.widget.timingSpeed', defaultSpan: 6, defaultHeight: 'standard', fixedCompact: false }
]);

const COCKPIT_VALID_WIDGET_IDS = new Set(COCKPIT_WIDGET_DEFS.map(d => d.id));
const COCKPIT_VALID_SPANS = [4, 6, 8, 12];
const COCKPIT_VALID_HEIGHTS = ['compact', 'standard', 'expanded'];
const COCKPIT_MIN_WIDTH = 200;
const COCKPIT_MIN_HEIGHT = 180;
const COCKPIT_MAX_HEIGHT = 680;
const COCKPIT_FLIP_EASING = 'cubic-bezier(0.2, 1.08, 0.32, 1)';
// 2D Skyline 自动排版参数
const COCKPIT_SKYLINE_GAP = 10;
const COCKPIT_SINGLE_COLUMN_BREAKPOINT = 520;
const COCKPIT_ROW_SLIVER_PX = 24;
const COCKPIT_CARD_COMPACT_MAX = 360;
const COCKPIT_CARD_WIDE_MIN = 560;
const COCKPIT_MAGNET_DISTANCE = 8;
const COCKPIT_MAGNET_PREVIEW_DISTANCE = 32;

function nearestCockpitGuide(proposals, preview = false) {
  let best = null;
  for (const proposal of proposals) {
    const distance = Math.abs(proposal.delta);
    if (distance > (preview && proposal.pair ? COCKPIT_MAGNET_PREVIEW_DISTANCE : COCKPIT_MAGNET_DISTANCE)) continue;
    const priority = distance <= COCKPIT_MAGNET_DISTANCE ? (proposal.pair ? 0 : 1) : 2;
    if (!best || priority < best.priority || (priority === best.priority && distance < best.distance)) {
      best = { ...proposal, distance, priority, snapped: distance <= COCKPIT_MAGNET_DISTANCE };
    }
  }
  return best;
}

function cockpitResizeMagnets(drag, width, height, left, top) {
  const { gridW, fromLeft, fromTop, singleColumn, neighbors = [], fitGuides = [] } = drag;
  const right = left + width;
  const bottom = top + height;
  const edgeX = fromLeft ? left : right;
  const edgeY = fromTop ? top : bottom;
  const x = [], y = [];
  const addX = (at, pair = false, pairWidth = null, labelY = 0) => {
    const delta = pairWidth == null ? at - edgeX : (fromLeft ? width - pairWidth : pairWidth - width);
    const w = pairWidth ?? width + (fromLeft ? -delta : delta);
    if (w >= COCKPIT_MIN_WIDTH && w <= gridW) {
      x.push({ at, delta, pair, size: w, labelY });
    }
  };
  const addY = (at) => {
    const delta = at - edgeY;
    const h = height + (fromTop ? -delta : delta);
    if (h >= COCKPIT_MIN_HEIGHT && h <= COCKPIT_MAX_HEIGHT) y.push({ at, delta, size: h });
  };
  if (!singleColumn) {
    addX(fromLeft ? 0 : gridW);
    for (const guide of fitGuides) addX(guide.at, true, guide.width, guide.labelY);
  }
  addY(0);
  for (const neighbor of neighbors) {
    const { x: nx, y: ny, w: nw, h: nh } = neighbor;
    const nr = nx + nw;
    const nb = ny + nh;
    if (!singleColumn) {
      addX(nx);
      addX(nr);
      if (top < nb + COCKPIT_SKYLINE_GAP && ny < bottom + COCKPIT_SKYLINE_GAP) {
        addX(fromLeft ? nr + COCKPIT_SKYLINE_GAP : nx - COCKPIT_SKYLINE_GAP);
      }
    }
    if (left <= nr + COCKPIT_SKYLINE_GAP && nx <= right + COCKPIT_SKYLINE_GAP) {
      addY(ny);
      addY(nb);
      addY(fromTop ? nb + COCKPIT_SKYLINE_GAP : ny - COCKPIT_SKYLINE_GAP);
    }
  }
  return { x: nearestCockpitGuide(x, true), y: nearestCockpitGuide(y) };
}

function cockpitSideFitGuides(drag, boxes, index) {
  const { gridW, gridLeft, gridTop, startW, startH, fromLeft } = drag;
  const gap = COCKPIT_SKYLINE_GAP;
  const pack = width => packSkylineBoxes(boxes.map((box, i) => i === index ? { ...box, w: width } : box), gridW, gap);
  const guides = [];
  for (let i = 0; i < boxes.length; i++) {
    const neighbor = boxes[i];
    if (i === index || Math.abs(neighbor.y - gridTop) > Math.max(startH, neighbor.h) + gap) continue;
    const fits = [gridW - neighbor.w - gap, gridW - neighbor.x - neighbor.w - gap, neighbor.x - gridLeft - gap, gridLeft + startW - neighbor.x - neighbor.w - gap];
    for (const width of fits.map(Math.round)) {
      if (width < COCKPIT_MIN_WIDTH || width >= gridW || guides.some(guide => guide.width === width)) continue;
      const sideBySide = (placed) => {
        const card = placed[index];
        const other = placed[i];
        return card.y === other.y && card.y <= gridTop + gap;
      };
      const placed = pack(width);
      if (!sideBySide(placed) || sideBySide(pack(width + 1))) continue;
      const card = placed[index];
      const other = placed[i];
      const at = fromLeft ? card.x : card.x + card.w;
      guides.push({ at: Math.min(gridW - 1, at), width, labelY: Math.max(card.y, other.y) + 6 });
    }
  }
  return guides;
}

const COCKPIT_PRESET_LAYOUTS = Object.freeze({
  cockpit: {
    id: 'cockpit',
    labelKey: 'session.preset.cockpit',
    items: [
      { id: 'token-breakdown', span: 6, height: 'standard', visible: true },
      { id: 'timing-speed', span: 6, height: 'standard', visible: true }
    ]
  },
  minimal: {
    id: 'minimal',
    labelKey: 'session.preset.minimal',
    items: [
      { id: 'timing-speed', span: 6, height: 'standard', visible: true },
      { id: 'token-breakdown', span: 6, height: 'standard', visible: true }
    ]
  },
  speed_cost: {
    id: 'speed_cost',
    labelKey: 'session.preset.speedCost',
    items: [
      { id: 'timing-speed', span: 6, height: 'expanded', visible: true },
      { id: 'token-breakdown', span: 6, height: 'expanded', visible: true }
    ]
  }
});

let sessionCockpitLayout = null;
let cockpitManagerOpen = false;
let cockpitDragCleanup = null;
let cancelCockpitManagerDrag = null;
let stopCockpitManagerPositioning = null;

const BUILTIN_COCKPIT_PRESET_IDS = Object.freeze(['cockpit', 'minimal', 'speed_cost']);

function normalizeCockpitPresetOrder(rawOrder, customPresets = []) {
  const customIds = Array.isArray(customPresets) ? customPresets.map(p => String(p?.id || '').trim()).filter(Boolean) : [];
  const validIds = new Set([...BUILTIN_COCKPIT_PRESET_IDS, ...customIds]);
  const seen = new Set();
  const out = [];
  for (const rawId of (Array.isArray(rawOrder) ? rawOrder : [])) {
    const pid = typeof rawId === 'string' ? rawId.trim() : '';
    if (!pid || !validIds.has(pid) || seen.has(pid)) continue;
    seen.add(pid);
    out.push(pid);
  }
  for (const bId of BUILTIN_COCKPIT_PRESET_IDS) {
    if (!seen.has(bId)) { seen.add(bId); out.push(bId); }
  }
  for (const cId of customIds) {
    if (!seen.has(cId)) { seen.add(cId); out.push(cId); }
  }
  return out;
}

function buildDefaultCockpitLayout(presetId = 'cockpit') {
  const safeId = Object.prototype.hasOwnProperty.call(COCKPIT_PRESET_LAYOUTS, presetId) ? presetId : 'cockpit';
  const base = COCKPIT_PRESET_LAYOUTS[safeId];
  return {
    version: 1,
    presetId: safeId,
    presetOrder: [...BUILTIN_COCKPIT_PRESET_IDS],
    widgets: [...base.items, ...COCKPIT_WIDGET_DEFS.filter(def => !base.items.some(it => it.id === def.id))
      .map(def => ({ id: def.id, span: def.defaultSpan, height: def.defaultHeight, visible: false }))].map(it => ({
      id: it.id,
      span: COCKPIT_VALID_SPANS.includes(Number(it.span)) ? Number(it.span) : 12,
      height: COCKPIT_VALID_HEIGHTS.includes(it.height) ? it.height : 'standard',
      visible: it.visible !== false,
      customHeightPx: null
    }))
  };
}

function normalizeCockpitLayout(raw, includePresets = true) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return buildDefaultCockpitLayout('cockpit');
  }
  const presetId = Object.prototype.hasOwnProperty.call(COCKPIT_PRESET_LAYOUTS, raw.presetId)
    ? raw.presetId
    : 'cockpit';
  const base = buildDefaultCockpitLayout(presetId);
  let srcList = Array.isArray(raw.widgets) ? raw.widgets : [];
  if (srcList.length === 0 && Array.isArray(raw.order) && raw.order.length > 0) {
    const hiddenSet = new Set(Array.isArray(raw.hiddenIds) ? raw.hiddenIds : []);
    srcList = raw.order.map(id => ({
      id,
      span: raw.spans?.[id],
      height: raw.heights?.[id],
      visible: !hiddenSet.has(id),
      customHeightPx: raw.heightPx?.[id] ?? null
    }));
  }
  if (srcList.length === 0) srcList = base.widgets;

  const baseMap = new Map(base.widgets.map(w => [w.id, w]));
  const seen = new Set();
  const normalized = [];

  for (const item of srcList) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim();
    if (!COCKPIT_VALID_WIDGET_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    const fb = baseMap.get(id) || { span: 12, height: 'standard', visible: true };
    const spanNum = Number(item.span);
    const customWidth = item.customWidth === true && Number.isInteger(spanNum) && spanNum >= 1 && spanNum <= 12;
    const span = customWidth || COCKPIT_VALID_SPANS.includes(spanNum) ? spanNum : fb.span;
    const height = COCKPIT_VALID_HEIGHTS.includes(item.height) ? item.height : fb.height;
    const visible = typeof item.visible === 'boolean' ? item.visible : fb.visible;
    const rawPx = Number(item.customHeightPx ?? item.heightPx);
    const customHeightPx = Number.isFinite(rawPx) && rawPx >= 100
      ? Math.max(COCKPIT_MIN_HEIGHT, Math.min(COCKPIT_MAX_HEIGHT, Math.round(rawPx)))
      : null;
    // P1-1：自由缩放宽度必须原样保留（有限数值且落在 (0, 1]），否则重载后退回 span 推导
    const rawRatio = Number(item.widthRatio);
    const widthRatio = Number.isFinite(rawRatio) && rawRatio > 0 && rawRatio <= 1
      ? rawRatio
      : null;
    normalized.push({
      id,
      span,
      height,
      visible,
      customHeightPx,
      ...(customWidth ? { customWidth } : {}),
      ...(widthRatio != null ? { widthRatio } : {}),
      ...(customHeightPx != null ? { heightPx: customHeightPx } : {})
    });
  }

  for (const fb of base.widgets) {
    if (!seen.has(fb.id)) {
      normalized.push({ ...fb });
    }
  }
  const result = {
    version: 1,
    presetId,
    widgets: normalized
  };
  if (!includePresets) return result;
  const seenPresets = new Set();
  const customPresets = [];
  if (Array.isArray(raw.customPresets)) {
    for (const item of raw.customPresets) {
      const id = String(item?.id || '');
      const name = String(item?.name || '').replace(/[（）()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!/^custom-[\w-]{1,72}$/.test(id) || !name || seenPresets.has(id)) continue;
      seenPresets.add(id);
      customPresets.push({ ...normalizeCockpitLayout(item, false), id, name });
    }
    if (customPresets.length) result.customPresets = customPresets;
    if (seenPresets.has(raw.activeCustomId)) result.activeCustomId = raw.activeCustomId;
  }
  result.presetOrder = normalizeCockpitPresetOrder(raw.presetOrder, customPresets);
  return result;
}

let presetSortMode = false;

function renderCockpitPresetsTrack(layout) {
  const track = el('ctx-cockpit-presets-track') || el('ctx-cockpit-toolbar')?.querySelector?.('.ctx-cockpit-presets');
  const sortToggleBtn = el('btn-ctx-preset-sort');
  if (sortToggleBtn) {
    sortToggleBtn.setAttribute('aria-pressed', presetSortMode ? 'true' : 'false');
    sortToggleBtn.classList?.toggle?.('active', presetSortMode);
    sortToggleBtn.textContent = presetSortMode ? t('session.preset.sortDone') : t('session.preset.sort');
  }
  const activeId = layout.activeCustomId || layout.presetId;
  if (track) {
    const customList = Array.isArray(layout.customPresets) ? layout.customPresets : [];
    const customMap = new Map(customList.map(c => [c.id, c]));
    const order = normalizeCockpitPresetOrder(layout.presetOrder, customList);
    const sig = JSON.stringify([activeId, presetSortMode, order, customList.map(c => [c.id, c.name])]);
    if (track._presetTrackSignature !== sig) {
      track._presetTrackSignature = sig;
      const builtinBtnIdMap = {
        cockpit: 'btn-preset-cockpit',
        minimal: 'btn-preset-minimal',
        speed_cost: 'btn-preset-speed-cost'
      };
      const existingById = new Map();
      if (typeof track.querySelectorAll === 'function') {
        for (const btn of Array.from(track.querySelectorAll('[data-cockpit-preset]'))) {
          const pid = btn.getAttribute?.('data-cockpit-preset');
          if (pid && !existingById.has(pid)) existingById.set(pid, btn);
        }
      }
      for (const [pid, domId] of Object.entries(builtinBtnIdMap)) {
        if (!existingById.has(pid)) {
          const found = el(domId);
          if (found) {
            found.setAttribute?.('data-cockpit-preset', pid);
            existingById.set(pid, found);
          }
        }
      }
      track.setAttribute?.('data-sort-mode', presetSortMode ? 'true' : 'false');
      const items = [];
      for (let i = 0; i < order.length; i++) {
        const pid = order[i];
        const meta = COCKPIT_PRESET_LAYOUTS[pid];
        const customMeta = customMap.get(pid);
        if (!meta && !customMeta) continue;
        let btn = existingById.get(pid);
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ctx-preset-btn';
          btn.setAttribute('data-cockpit-preset', pid);
        }
        if (customMeta) {
          btn.textContent = customMeta.name;
          btn.title = customMeta.name;
          btn.setAttribute?.('data-custom-preset', 'true');
        } else if (meta) {
          btn.removeAttribute?.('data-custom-preset');
          btn.textContent = t(meta.labelKey);
        }
        const isAct = pid === activeId;
        btn.setAttribute?.('aria-pressed', isAct ? 'true' : 'false');
        btn.classList?.toggle?.('active', isAct);

        if (presetSortMode) {
          const wrap = document.createElement('span');
          wrap.className = 'ctx-preset-chip-group';
          wrap.setAttribute('data-preset-chip-id', pid);
          const leftBtn = document.createElement('button');
          leftBtn.type = 'button';
          leftBtn.className = 'ctx-preset-sort-step';
          leftBtn.setAttribute('data-preset-move', '-1');
          leftBtn.setAttribute('data-preset-move-id', pid);
          leftBtn.setAttribute('aria-label', t('session.preset.moveLeftAria'));
          leftBtn.textContent = '‹';
          leftBtn.disabled = i === 0;
          const rightBtn = document.createElement('button');
          rightBtn.type = 'button';
          rightBtn.className = 'ctx-preset-sort-step';
          rightBtn.setAttribute('data-preset-move', '1');
          rightBtn.setAttribute('data-preset-move-id', pid);
          rightBtn.setAttribute('aria-label', t('session.preset.moveRightAria'));
          rightBtn.textContent = '›';
          rightBtn.disabled = i === order.length - 1;
          wrap.appendChild(leftBtn);
          wrap.appendChild(btn);
          wrap.appendChild(rightBtn);
          items.push(wrap);
        } else {
          items.push(btn);
        }
      }
      if (typeof track.replaceChildren === 'function') {
        track.replaceChildren(...items);
      }
    }
  }
  const actions = el('ctx-custom-preset-actions');
  if (actions) actions.hidden = !layout.activeCustomId;
}

function renderCustomCockpitPresets(layout) {
  renderCockpitPresetsTrack(layout);
}

function updateCustomCockpitPreset(action, name = '') {
  const layout = getCockpitLayout();
  const presets = layout.customPresets || [];
  const active = presets.find(item => item.id === layout.activeCustomId);
  const curOrder = normalizeCockpitPresetOrder(layout.presetOrder, presets);
  if (action === 'delete' && active) {
    const nextCustoms = presets.filter(item => item !== active);
    const nextOrder = curOrder.filter(id => id !== active.id);
    return applyCockpitPreset('cockpit', { customPresets: nextCustoms, presetOrder: nextOrder });
  }
  if (action === 'save') {
    const id = `custom-${window.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
    const entry = { id, name, presetId: layout.presetId, widgets: layout.widgets };
    const nextCustoms = [...presets, entry];
    const nextOrder = normalizeCockpitPresetOrder([...curOrder, id], nextCustoms);
    persistCockpitLayout({ ...layout, activeCustomId: id, customPresets: nextCustoms, presetOrder: nextOrder });
  } else if (active) {
    const entry = action === 'rename' ? { ...active, name } : { ...active, widgets: layout.widgets };
    persistCockpitLayout({ ...layout, customPresets: presets.map(item => item === active ? entry : item), presetOrder: curOrder });
  }
  applyCockpitLayoutToDom();
  return getCockpitLayout();
}

function reorderCockpitPresets(sourceId, targetId, insertAfter = false, { persist = true } = {}) {
  const layout = getCockpitLayout();
  const customs = layout.customPresets || [];
  const order = normalizeCockpitPresetOrder(layout.presetOrder, customs).slice();
  const fromIdx = order.indexOf(sourceId);
  const toIdxOrig = order.indexOf(targetId);
  if (fromIdx < 0 || toIdxOrig < 0 || sourceId === targetId) return layout;
  order.splice(fromIdx, 1);
  let targetIdx = order.indexOf(targetId);
  if (targetIdx < 0) return layout;
  if (insertAfter) targetIdx += 1;
  order.splice(targetIdx, 0, sourceId);
  const saved = persistCockpitLayout({ ...layout, presetOrder: order }, { persistHost: persist });
  renderCockpitPresetsTrack(saved);
  return saved;
}

function moveCockpitPresetByOffset(presetId, offset, { persist = true } = {}) {
  const layout = getCockpitLayout();
  const customs = layout.customPresets || [];
  const order = normalizeCockpitPresetOrder(layout.presetOrder, customs).slice();
  const idx = order.indexOf(presetId);
  const delta = Number(offset) || 0;
  const nextIdx = idx + delta;
  if (idx < 0 || delta === 0 || nextIdx < 0 || nextIdx >= order.length) return layout;
  order.splice(idx, 1);
  order.splice(nextIdx, 0, presetId);
  const saved = persistCockpitLayout({ ...layout, presetOrder: order }, { persistHost: persist });
  renderCockpitPresetsTrack(saved);
  return saved;
}

function getCockpitLayout() {
  if (!sessionCockpitLayout) {
    try {
      const savedRaw = typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_COCKPIT_STORAGE_KEY) : null;
      if (savedRaw) {
        sessionCockpitLayout = normalizeCockpitLayout(JSON.parse(savedRaw));
      }
    } catch { }
  }
  if (!sessionCockpitLayout) {
    sessionCockpitLayout = buildDefaultCockpitLayout('cockpit');
  }
  return sessionCockpitLayout;
}

function persistCockpitLayout(layoutObj, { persistHost = true } = {}) {
  const clean = normalizeCockpitLayout(layoutObj);
  sessionCockpitLayout = clean;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_COCKPIT_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch { }
  if (typeof window !== 'undefined' && window.__AGContextMeterSettings?.ok) {
    window.__AGContextMeterSettings = {
      ...window.__AGContextMeterSettings,
      sessionCockpitLayout: clean,
      uiPreferences: {
        ...(window.__AGContextMeterSettings.uiPreferences || {}),
        sessionCockpitLayout: clean
      }
    };
  }
  if (persistHost && (typeof window?.contextMeterAPI?.saveSettings === 'function' || (typeof hasLiveHttpBridge === 'function' && hasLiveHttpBridge()))) {
    if (typeof saveSettingsPayloadBridge === 'function') {
      void saveSettingsPayloadBridge({ sessionCockpitLayout: clean });
    }
  }
  return clean;
}

function measureCockpitGrid(grid) {
  const style = window.getComputedStyle?.(grid);
  const clientWidth = grid.clientWidth || grid.getBoundingClientRect?.()?.width || 0;
  const cssWidth = Number.parseFloat(style?.width);
  const width = Number.isFinite(cssWidth) ? Math.min(clientWidth, cssWidth) : clientWidth;
  const gap = Number.parseFloat(style?.columnGap) || 0;
  const track = (width + gap) / 12;
  return {
    width,
    gap,
    track,
    minSpan: width > 0 ? Math.min(12, Math.ceil((COCKPIT_MIN_WIDTH + gap) / track)) : 1
  };
}

// 严格锁死合法吸格列数：xl 仅 4/6/8/12，wide 与 medium 仅 6/12，narrow 锁死 12 列仅调高度
const COCKPIT_LEGAL_SPANS = Object.freeze({
  xl: [4, 6, 8, 12],
  wide: [6, 12],
  medium: [6, 12],
  narrow: [12],
  compact: [12],
  minimal: [12],
  'ring-only': [12]
});

function resolveCockpitWidthTier() {
  try {
    const tier = el('panel')?.getAttribute?.('data-ctx-width-tier');
    if (tier && COCKPIT_LEGAL_SPANS[tier]) return String(tier);
  } catch { }
  const w = Number(window.innerWidth) || 1280;
  if (w >= 1180) return 'xl';
  if (w >= 860) return 'wide';
  if (w >= 560) return 'medium';
  return 'narrow';
}

function legalCockpitSpans(tier = resolveCockpitWidthTier()) {
  return COCKPIT_LEGAL_SPANS[tier] || COCKPIT_LEGAL_SPANS.wide;
}

/**
 * 把任意原始列数吸附到当前断点的合法档位；等距时优先更大一档，杜绝 5 列 / 7 列 / 9 列等畸形碎列
 */
function snapCockpitSpan(rawSpan, tier = resolveCockpitWidthTier()) {
  const pool = legalCockpitSpans(tier);
  const raw = Number(rawSpan);
  if (!Number.isFinite(raw)) return pool[pool.length - 1];
  let best = pool[0];
  let bestDist = Infinity;
  for (const n of pool) {
    const dist = Math.abs(n - raw);
    if (dist < bestDist || (dist === bestDist && n > best)) {
      best = n;
      bestDist = dist;
    }
  }
  return best;
}

function applyCockpitCardWidth(card, widget, metrics) {
  const container = metrics.width || 0;
  const ratio = Number(widget.widthRatio);
  const hasRatio = Number.isFinite(ratio) && ratio > 0;
  if (hasRatio && container > 0) {
    // 真·自由缩放：按相对比例算精确像素宽，向下兼容旧 span 配置
    const px = Math.max(Math.min(COCKPIT_MIN_WIDTH, container), Math.min(container, Math.round(ratio * container)));
    const span = Math.max(1, Math.min(12, Math.ceil((px / container) * 12)));
    const column = `span ${span}`;
    if (card.style.gridColumn !== column) card.style.gridColumn = column;
    const widthCss = `${px}px`;
    if (card.style.width !== widthCss) card.style.width = widthCss;
    if (card.style.justifySelf !== 'start') card.style.justifySelf = 'start';
  } else {
    if (card.style.width) card.style.width = '';
    if (card.style.justifySelf) card.style.justifySelf = '';
    const column = widget.customWidth ? `span ${snapCockpitSpan(widget.span, resolveCockpitWidthTier())}` : '';
    if (card.style.gridColumn !== column) card.style.gridColumn = column;
  }
  const spanBtn = card.querySelector?.('[data-widget-action="cycle-span"]');
  if (spanBtn) {
    const effectiveSpan = hasRatio
      ? Math.max(1, Math.min(12, Math.round(ratio * 12)))
      : snapCockpitSpan(widget.span, resolveCockpitWidthTier());
    const label = t('session.widget.spanLabel', { n: effectiveSpan });
    if (spanBtn.textContent !== label) spanBtn.textContent = label;
    spanBtn.title = t('session.widget.spanTitle');
  }
}

// ============================================================================
// 轻量 2D Skyline 紧凑自动排版（确定性、无重叠、可单测）
// ============================================================================

/** 窄容器（< 520px）收敛为单列 100% 宽 */
function isSkylineSingleColumn(containerWidth) {
  return !(Number(containerWidth) >= COCKPIT_SINGLE_COLUMN_BREAKPOINT);
}

/** 由 widthRatio / span 解析出该卡在给定容器宽下的像素宽 */
function resolveSkylineCardWidth(widget, containerWidth, gap = 10) {
  const container = Number(containerWidth) || 0;
  if (container <= 0) return 0;
  if (isSkylineSingleColumn(container)) return container;
  const ratio = Number(widget?.widthRatio);
  if (Number.isFinite(ratio) && ratio > 0) {
    return Math.max(Math.min(COCKPIT_MIN_WIDTH, container), Math.min(container, Math.round(ratio * container)));
  }
  const span = Math.max(1, Math.min(12, Number(widget?.span) || 12));
  return Math.max(COCKPIT_MIN_WIDTH, Math.min(container, Math.floor((container + gap) * span / 12 - gap)));
}

/**
 * Skyline 紧凑装箱：按顺序为每个盒子找「最高（y 最小）且能放下」的水平空位。
 * 候选 y 取 0 与所有已放置盒子的底边 + 间距；候选 x 取 0 与所有已放置盒子的右边缘 + 间距。
 * 结果确定性、绝不纵向重叠。
 */
function packSkylineBoxes(boxes, containerWidth, gap = 10, { fillSlivers = true } = {}) {
  const container = Number(containerWidth) || 0;
  const safeGap = Number.isFinite(Number(gap)) ? Math.max(0, Number(gap)) : 10;
  const list = Array.isArray(boxes) ? boxes : [];
  if (container <= 0) return list.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  const single = isSkylineSingleColumn(container);
  const placed = [];
  const out = [];
  for (const box of list) {
    const w = single ? container : Math.max(1, Math.min(container, Math.round(Number(box?.w) || container)));
    const h = Math.max(1, Math.ceil(Number(box?.h) || 0));
    const above = !single && Number.isInteger(box?.alignBelow) ? placed[box.alignBelow] : null;
    const align = above && above.x + w <= container ? above : null;
    const minY = align ? align.y + align.h + safeGap : 0;
    const candidateYs = [minY];
    for (const p of placed) candidateYs.push(p.y + p.h + safeGap);
    const ys = Array.from(new Set(candidateYs)).sort((a, b) => a - b);
    let chosen = null;
    for (const y of ys) {
      if (y < minY) continue;
      const candidateXs = align ? [align.x] : [0];
      if (!align) for (const p of placed) candidateXs.push(p.x + p.w + safeGap);
      const xs = Array.from(new Set(candidateXs)).sort((a, b) => a - b);
      for (const x of xs) {
        if (x + w > container + 0.5) continue;
        const collides = placed.some(p =>
          x < p.x + p.w + safeGap - 0.01 &&
          x + w + safeGap - 0.01 > p.x &&
          y < p.y + p.h + safeGap - 0.01 &&
          y + h + safeGap - 0.01 > p.y);
        if (!collides) {
          chosen = { x, y, w, h };
          break;
        }
      }
      if (chosen) break;
    }
    if (!chosen) {
      const maxBottom = placed.reduce((m, p) => Math.max(m, p.y + p.h + safeGap), 0);
      chosen = { x: 0, y: maxBottom, w, h };
    }
    placed.push(chosen);
    out.push({ ...chosen });
  }
  // 行尾极小缝隙（< 24px）微调贴齐右缘，彻底消除自由缩放后的右侧碎缝
  if (fillSlivers && !single) {
    const rows = new Map();
    for (const p of out) {
      const key = `${p.y}`;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(p);
    }
    for (const rowBoxes of rows.values()) {
      const rightMost = rowBoxes.reduce((m, p) => Math.max(m, p.x + p.w), 0);
      const leftover = container - rightMost;
      if (leftover > 0.5 && leftover < COCKPIT_ROW_SLIVER_PX) {
        const target = rowBoxes.reduce((best, p) => (p.x + p.w === rightMost && (!best || p.w > best.w) ? p : best), null);
        if (target) target.w = Math.min(container - target.x, target.w + leftover);
      }
    }
  }
  return out;
}

function aabbOverlaps(a, b, gap = 0) {
  return a.x < b.x + b.w + gap - 0.01
    && a.x + a.w + gap - 0.01 > b.x
    && a.y < b.y + b.h + gap - 0.01
    && a.y + a.h + gap - 0.01 > b.y;
}


function applyCockpitLayoutToDom({ renderManager = true } = {}) {
  const layout = getCockpitLayout();
  const grid = el('ctx-bento-grid');
  if (!grid) return layout;

  grid.removeAttribute?.('data-layout-engine');
  grid.removeAttribute?.('data-widget-gesture');
  if (grid.style) grid.style.height = '';

  const cardsById = new Map();
  Array.from(grid.children || []).forEach(node => {
    const wId = node.getAttribute?.('data-widget-id');
    if (wId) cardsById.set(wId, node);
  });

  // 固定顺序与静态 CSS Grid 排版：两个卡片始终展示，不启用拖拽/缩放/绝对定位
  for (let i = 0; i < COCKPIT_WIDGET_DEFS.length; i++) {
    const def = COCKPIT_WIDGET_DEFS[i];
    const card = cardsById.get(def.id);
    if (!card) continue;

    if (grid.children?.[i] !== card) {
      if (typeof grid.insertBefore === 'function') grid.insertBefore(card, grid.children?.[i] || null);
      else grid.appendChild?.(card);
    }

    card.hidden = false;
    card.style.display = '';
    card.style.position = '';
    card.style.left = '';
    card.style.top = '';
    card.style.width = '';
    card.style.height = '';
    card.style.gridColumn = '';
    card.style.justifySelf = '';
    card.setAttribute?.('data-span', String(def.defaultSpan));
    card.setAttribute?.('data-height-mode', def.defaultHeight || 'standard');
    card.classList?.remove?.('is-height-compact', 'is-height-standard', 'is-height-expanded', 'is-custom-height', 'is-resizing', 'is-dragging', 'is-settling');
    card.classList?.add?.(`is-height-${def.defaultHeight || 'standard'}`);
  }

  return layout;
}

/**
 * 落地 2D Skyline 排版：先定宽并量自然高，再装箱、写 left/top/容器总高。
 * 宽网格保留自由缩放预览的位置，单列网格在预览时同步下移后续卡片。
 */
function applySkylineLayout(grid, items, metrics) {
  const containerW = Math.floor(metrics?.width || 0);
  const gap = COCKPIT_SKYLINE_GAP;
  grid.setAttribute?.('data-layout-engine', 'skyline');
  if (!containerW || !items.length) {
    // 容器尚未量出宽度（首屏 / 面板隐藏）时绝不落到绝对定位，否则卡片会塌成一条细缝
    grid.removeAttribute?.('data-layout-engine');
    if (grid.style) grid.style.height = '';
    // 面板随后展开时宽度才会出现，这里做有限次 rAF 重试让 2D 排版真正接管
    const retryKey = '__agSkylineRetry';
    const attempt = Number(grid[retryKey] || 0);
    if (containerW <= 0 && items.length && attempt < 20 && typeof requestAnimationFrame === 'function') {
      grid[retryKey] = attempt + 1;
      requestAnimationFrame(() => { try { applyCockpitLayoutToDom({ renderManager: false }); } catch { } });
    } else if (containerW > 0) {
      grid[retryKey] = 0;
    }
    return [];
  }

  grid.__agSkylineRetry = 0;
  const singleColumn = isSkylineSingleColumn(containerW);
  const sizeCard = (card, width) => {
    card.style.width = `${width}px`;
    card.setAttribute?.('data-card-size', width < COCKPIT_CARD_COMPACT_MAX
      ? 'compact'
      : (width < COCKPIT_CARD_WIDE_MIN ? 'regular' : 'wide'));
  };
  const measureCardHeight = (card) => {
    // offsetHeight ignores transforms and includes borders and CSS min-height.
    const height = card.offsetHeight || card.getBoundingClientRect?.()?.height || 0;
    return Math.max(COCKPIT_MIN_HEIGHT, Math.ceil(height));
  };
  // Install widths before reading heights, so wrapping and container queries are current.
  for (const item of items) {
    const { cfg, card } = item;
    item.width = resolveSkylineCardWidth(cfg, containerW, gap);
    item.resizing = card.classList?.contains?.('is-resizing');
    if (item.resizing) continue;
    card.style.position = 'absolute';
    card.style.gridColumn = '';
    card.style.justifySelf = '';
    sizeCard(card, item.width);
  }
  for (const item of items) {
    if (item.resizing && !singleColumn) {
      item.width = item.card.offsetWidth || item.card.getBoundingClientRect?.()?.width || item.width;
    }
    item.height = measureCardHeight(item.card);
  }
  const boxes = () => items.map((item, index) => ({
    w: item.width, h: item.height,
    alignBelow: null
  }));
  let placements = packSkylineBoxes(boxes(), containerW, gap);
  const widened = [];
  items.forEach((item, index) => {
    const width = placements[index].w;
    if (item.resizing || width === item.width) return;
    item.width = width;
    sizeCard(item.card, width);
    widened.push(item);
  });
  if (widened.length) {
    for (const item of widened) item.height = measureCardHeight(item.card);
    placements = packSkylineBoxes(boxes(), containerW, gap, { fillSlivers: false });
  }
  let maxBottom = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const place = placements[i];
    if (!place) continue;
    maxBottom = Math.max(maxBottom, place.y + place.h);
    if (item.resizing && !singleColumn) continue;
    item.card.style.left = `${place.x}px`;
    item.card.style.top = `${place.y}px`;
    if (item.resizing) continue;
    // 列数按钮文案必须跟随实测宽度并走三语词条，杜绝英文界面泄漏「12列」这类硬编码
    const spanBtn = item.card.querySelector?.('[data-widget-action="cycle-span"]');
    if (spanBtn) {
      const spine = Math.max(1, Math.min(12, Math.round((place.w / containerW) * 12)));
      const label = t('session.widget.spanLabel', { n: spine });
      if (spanBtn.textContent !== label) spanBtn.textContent = label;
      spanBtn.title = t('session.widget.spanTitle');
    }
  }
  grid.style.height = `${Math.max(0, maxBottom)}px`;
  grid.setAttribute?.('data-layout-height', String(Math.max(0, maxBottom)));
  return placements;
}

function applyCockpitPreset(presetId, { persist = true, customPresets = getCockpitLayout().customPresets, presetOrder = getCockpitLayout().presetOrder } = {}) {
  const custom = customPresets?.find(item => item.id === presetId);
  const safeId = custom?.presetId || (Object.prototype.hasOwnProperty.call(COCKPIT_PRESET_LAYOUTS, presetId) ? presetId : 'cockpit');
  const nextOrder = normalizeCockpitPresetOrder(presetOrder, customPresets);
  const next = custom
    ? { presetId: safeId, widgets: custom.widgets, activeCustomId: custom.id, customPresets, presetOrder: nextOrder }
    : { ...buildDefaultCockpitLayout(safeId), customPresets, presetOrder: nextOrder };
  persistCockpitLayout(next, { persistHost: persist });

  if (safeId === 'speed_cost') {
    state.timingDiagExpanded = true;
    state.contextTrendMode = 'delta';
  } else {
    state.timingDiagExpanded = false;
  }
  applyCockpitLayoutToDom();
  if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
  if (typeof renderSessionBentoSections === 'function') renderSessionBentoSections();
  if (typeof positionFloatingPanels === 'function') positionFloatingPanels();
  return next;
}

function reorderCockpitWidget(dragId, targetId, insertAfter = false, { renderManager = true } = {}) {
  if (!dragId || !targetId || dragId === targetId) return getCockpitLayout();
  const cur = getCockpitLayout();
  const nextWidgets = cur.widgets.map(w => ({ ...w }));
  const fromIdx = nextWidgets.findIndex(w => w.id === dragId);
  const toIdx = nextWidgets.findIndex(w => w.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return cur;
  const [moved] = nextWidgets.splice(fromIdx, 1);
  let insertIdx = nextWidgets.findIndex(w => w.id === targetId);
  if (insertAfter) insertIdx += 1;
  if (insertIdx === fromIdx) return cur;
  nextWidgets.splice(Math.max(0, Math.min(nextWidgets.length, insertIdx)), 0, moved);
  const saved = persistCockpitLayout({ ...cur, widgets: nextWidgets });
  applyCockpitLayoutToDom({ renderManager });
  return saved;
}

function moveCockpitWidgetStep(widgetId, direction = 1, includeHidden = false) {
  const cur = getCockpitLayout();
  const visible = includeHidden ? cur.widgets : cur.widgets.filter(w => w.visible);
  const curVisIdx = visible.findIndex(w => w.id === widgetId);
  if (curVisIdx < 0) return cur;
  const nextVisIdx = Math.max(0, Math.min(visible.length - 1, curVisIdx + (direction < 0 ? -1 : 1)));
  if (nextVisIdx === curVisIdx) return cur;
  const targetWidget = visible[nextVisIdx];
  return reorderCockpitWidget(widgetId, targetWidget.id, nextVisIdx > curVisIdx);
}

function setCockpitWidgetSpan(widgetId, nextSpan = null) {
  const cur = getCockpitLayout();
  const nextWidgets = cur.widgets.map(w => {
    if (w.id !== widgetId) return { ...w };
    const isXl = state.ctxWidthTier === 'xl';
    const cyclePool = isXl ? [4, 6, 8, 12] : [6, 12];
    let target = Number(nextSpan);
    if (!COCKPIT_VALID_SPANS.includes(target)) {
      const idx = cyclePool.indexOf(w.span);
      target = cyclePool[(idx + 1) % cyclePool.length];
    }
    return { ...w, span: target, customWidth: false };
  });
  const saved = persistCockpitLayout({ ...cur, widgets: nextWidgets });
  applyCockpitLayoutToDom();
  if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
  if (typeof positionFloatingPanels === 'function') positionFloatingPanels();
  return saved;
}

function setCockpitWidgetHeight(widgetId, nextHeight = null, customHeightPx = undefined) {
  const cur = getCockpitLayout();
  const nextWidgets = cur.widgets.map(w => {
    if (w.id !== widgetId) return { ...w };
    let target = nextHeight;
    if (!COCKPIT_VALID_HEIGHTS.includes(target)) {
      const idx = COCKPIT_VALID_HEIGHTS.indexOf(w.height);
      target = COCKPIT_VALID_HEIGHTS[(idx + 1) % COCKPIT_VALID_HEIGHTS.length];
    }
    const px = customHeightPx !== undefined ? customHeightPx : null;
    return { ...w, height: target, customHeightPx: px };
  });
  const saved = persistCockpitLayout({ ...cur, widgets: nextWidgets });
  applyCockpitLayoutToDom();
  if (typeof positionFloatingPanels === 'function') positionFloatingPanels();
  return saved;
}

function toggleCockpitWidgetVisibility(widgetId, forceVisible = null) {
  const cur = getCockpitLayout();
  const nextWidgets = cur.widgets.map(w => {
    if (w.id !== widgetId) return { ...w };
    const nextVis = typeof forceVisible === 'boolean' ? forceVisible : !w.visible;
    return { ...w, visible: nextVis };
  });
  if (!nextWidgets.some(w => w.visible)) {
    const first = nextWidgets[0];
    if (first) first.visible = true;
  }
  const saved = persistCockpitLayout({ ...cur, widgets: nextWidgets });
  applyCockpitLayoutToDom();
  if (typeof renderContextTrendCard === 'function') renderContextTrendCard();
  if (typeof renderSessionBentoSections === 'function') renderSessionBentoSections();
  if (typeof positionFloatingPanels === 'function') positionFloatingPanels();
  return saved;
}

function revealAndScrollToCockpitWidget(widgetId, { flash = true } = {}) {
  if (!COCKPIT_VALID_WIDGET_IDS.has(widgetId)) return null;
  const cur = getCockpitLayout();
  const target = cur.widgets.find(w => w.id === widgetId);
  if (target && !target.visible) {
    toggleCockpitWidgetVisibility(widgetId, true);
  }
  const grid = el('ctx-bento-grid');
  const card = grid?.querySelector?.(`[data-widget-id="${widgetId}"]`);
  if (!card) return null;
  try {
    card.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  } catch { }
  if (flash && card.classList) {
    card.classList.remove('is-widget-flash');
    try { void card.offsetWidth; } catch { }
    card.classList.add('is-widget-flash');
    setTimeout(() => card.classList?.remove?.('is-widget-flash'), 1100);
  }
  return card;
}

function closeCockpitWidgetManager() {
  if (el('btn-ctx-widget-mgr')?.getAttribute('aria-expanded') !== 'true') return;
  cockpitManagerOpen = false;
  renderCockpitWidgetManagerPopover();
}

function positionCockpitWidgetManagerPopover() {
  const button = el('btn-ctx-widget-mgr');
  if (button?.getAttribute('aria-expanded') !== 'true') return;
  const pop = el('ctx-widget-mgr-popover');
  const panelRect = el('panel')?.getBoundingClientRect();
  if (!pop || !panelRect?.width || !panelRect.height) return;

  const buttonRect = button.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewportLeft = viewport?.offsetLeft || 0;
  const viewportTop = viewport?.offsetTop || 0;
  const inset = 8;
  const gap = 6;
  const left = Math.ceil(Math.max(panelRect.left, viewportLeft) + inset);
  const right = Math.floor(Math.min(panelRect.right, viewportLeft + (viewport?.width || window.innerWidth)) - inset);
  const top = Math.ceil(Math.max(panelRect.top, viewportTop) + inset);
  const bottom = Math.floor(Math.min(panelRect.bottom, viewportTop + (viewport?.height || window.innerHeight)) - inset);
  if (right <= left || bottom <= top || buttonRect.bottom <= top || buttonRect.top >= bottom) {
    closeCockpitWidgetManager();
    return;
  }

  const below = Math.max(0, bottom - Math.ceil(buttonRect.bottom + gap));
  const above = Math.max(0, Math.floor(buttonRect.top - gap) - top);
  pop.style.setProperty('--ctx-widget-mgr-max-width', `${right - left}px`);
  pop.style.setProperty('--ctx-widget-mgr-max-height', `${Math.max(below, above) || bottom - top}px`);
  const { width, height } = pop.getBoundingClientRect();
  const openRight = right - buttonRect.left >= buttonRect.right - left;
  const openBelow = height <= below || below >= above;
  const anchorX = openRight ? Math.ceil(buttonRect.left) : Math.floor(buttonRect.right) - width;
  const anchorY = openBelow ? Math.ceil(buttonRect.bottom + gap) : Math.floor(buttonRect.top - gap) - height;
  pop.style.left = `${Math.max(left, Math.min(anchorX, right - width))}px`;
  pop.style.top = `${Math.max(top, Math.min(anchorY, bottom - height))}px`;
}

function trackCockpitManagerPosition() {
  if (stopCockpitManagerPositioning) return;
  let frame = null;
  const update = () => {
    if (typeof window.requestAnimationFrame !== 'function') {
      positionCockpitWidgetManagerPopover();
    } else if (frame == null) {
      frame = window.requestAnimationFrame(() => {
        frame = null;
        positionCockpitWidgetManagerPopover();
      });
    }
  };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
  for (const id of ['panel', 'ctx-cockpit-toolbar', 'btn-ctx-widget-mgr']) {
    const node = el(id);
    if (node) observer?.observe(node);
  }
  const viewport = window.visualViewport;
  const listeners = [[window, 'resize'], [window, 'scroll'], [shadow, 'scroll'], [viewport, 'resize'], [viewport, 'scroll']];
  for (const [target, event] of listeners) target?.addEventListener?.(event, update, { capture: true, passive: true });
  stopCockpitManagerPositioning = () => {
    observer?.disconnect();
    if (frame != null) window.cancelAnimationFrame?.(frame);
    for (const [target, event] of listeners) target?.removeEventListener?.(event, update, true);
    stopCockpitManagerPositioning = null;
  };
}

function renderCockpitWidgetManagerPopover() {
  const pop = el('ctx-widget-mgr-popover');
  const btn = el('btn-ctx-widget-mgr');
  if (btn) btn.setAttribute?.('aria-expanded', cockpitManagerOpen ? 'true' : 'false');
  if (!pop) return;
  cancelCockpitManagerDrag?.();
  if (!cockpitManagerOpen) {
    stopCockpitManagerPositioning?.();
    if (pop.matches?.(':popover-open')) pop.hidePopover();
    pop.hidden = true;
    return;
  }

  pop.hidden = false;
  if (typeof pop.showPopover === 'function' && !pop.matches(':popover-open')) {
    pop.setAttribute('popover', 'manual');
    pop.showPopover();
  }

  const list = el('ctx-widget-mgr-list');
  if (!list) return;
  const scrollTop = list.scrollTop;
  list.replaceChildren();
  const layout = getCockpitLayout();

  for (const w of layout.widgets) {
    const def = COCKPIT_WIDGET_DEFS.find(d => d.id === w.id);
    if (!def) continue;
    const row = document.createElement('div');
    row.className = 'ctx-widget-mgr-row';
    row.setAttribute('data-mgr-order-id', w.id);

    const grip = document.createElement('span');
    grip.className = 'ctx-widget-mgr-grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.textContent = '⠿';
    grip.title = t('session.widget.holdToSort');

    const lbl = document.createElement('label');
    lbl.className = 'ctx-widget-mgr-check';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = w.visible;
    chk.setAttribute('data-mgr-widget', w.id);
    chk.addEventListener('change', () => {
      toggleCockpitWidgetVisibility(w.id, Boolean(chk.checked));
    });
    const nameSp = document.createElement('span');
    nameSp.textContent = t(def.titleKey);
    lbl.appendChild(chk);
    lbl.appendChild(nameSp);

    const mvWrap = document.createElement('span');
    mvWrap.className = 'ctx-widget-mgr-moves';
    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'ctx-widget-mini-btn';
    upBtn.textContent = '↑';
    upBtn.title = t('session.widget.moveUp');
    upBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      moveCockpitWidgetStep(w.id, -1, true);
    });
    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'ctx-widget-mini-btn';
    downBtn.textContent = '↓';
    downBtn.title = t('session.widget.moveDown');
    downBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      moveCockpitWidgetStep(w.id, 1, true);
    });
    mvWrap.appendChild(upBtn);
    mvWrap.appendChild(downBtn);

    row.appendChild(grip);
    row.appendChild(lbl);
    row.appendChild(mvWrap);
    list.appendChild(row);
  }
  list.scrollTop = scrollTop;
  trackCockpitManagerPosition();
  positionCockpitWidgetManagerPopover();
}

function bindCockpitManagerReorder(list) {
  if (!list || list._cockpitReorderBound) return;
  list._cockpitReorderBound = true;
  const pop = el('ctx-widget-mgr-popover');
  const settleEasing = 'cubic-bezier(0.22, 1.28, 0.36, 1)';
  const settleDuration = 220;
  const rowAnimations = new Map();
  let gesture = null;
  let ignoredPointerId = null;

  const translate = (x, y) => `translate3d(${x}px, ${y}px, 0)`;
  const moveRow = (container, row, before = null) => {
    if (container.moveBefore) container.moveBefore(row, before);
    else container.insertBefore(row, before);
  };
  const capture = (drag) => {
    try { list.setPointerCapture?.(drag.pointerId); } catch { }
  };
  const cancelFrames = (drag) => {
    if (drag.moveFrame != null) window.cancelAnimationFrame?.(drag.moveFrame);
    if (drag.scrollFrame != null) window.cancelAnimationFrame?.(drag.scrollFrame);
    drag.moveFrame = null;
    drag.scrollFrame = null;
  };

  const cancel = () => {
    const drag = gesture;
    if (!drag) return;
    gesture = null;
    cancelCockpitManagerDrag = null;
    clearTimeout(drag.pressTimer);
    cancelFrames(drag);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', cancelPointer);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('keydown', escape, true);
    if (list.hasPointerCapture?.(drag.pointerId)) list.releasePointerCapture(drag.pointerId);
    for (const animation of rowAnimations.values()) animation.cancel();
    rowAnimations.clear();

    if (drag.slot) {
      ignoredPointerId = drag.pointerId;
      drag.flight?.cancel();
      drag.landing?.cancel();
      if (drag.float.matches?.(':popover-open')) drag.float.hidePopover();
      moveRow(list, drag.row, drag.dropped ? drag.slot : drag.originalNext);
      drag.row.classList.remove('is-lifted', 'is-landing');
      drag.row.inert = false;
      drag.slot.remove();
      drag.float.remove();
      list.classList.remove('is-sorting');
    }
  };

  const moveSlot = (drag, listRect, rowCenter) => {
    const center = rowCenter - listRect.top + list.scrollTop;
    const next = drag.rows.find(row => center < row.offsetTop + row.offsetHeight / 2) || null;
    const siblings = Array.from(list.children);
    if (next === (siblings[siblings.indexOf(drag.slot) + 1] || null)) return;

    if (drag.reducedMotion) {
      list.insertBefore(drag.slot, next);
      return;
    }
    // Start each FLIP at the current painted position so reversing direction does not jump.
    const first = drag.rows.map(row => row.getBoundingClientRect().top);
    for (const animation of rowAnimations.values()) animation.cancel();
    rowAnimations.clear();
    list.insertBefore(drag.slot, next);
    const last = drag.rows.map(row => row.getBoundingClientRect().top);
    drag.rows.forEach((row, index) => {
      const dy = first[index] - last[index];
      if (dy && row.animate) {
        rowAnimations.set(row, row.animate(
          [{ transform: translate(0, dy) }, { transform: translate(0, 0) }],
          { duration: settleDuration, easing: settleEasing }
        ));
      }
    });
  };

  const update = (drag) => {
    const rect = list.getBoundingClientRect();
    const left = rect.left + drag.listOffsetX;
    const x = Math.max(-6, Math.min(6, (drag.x - drag.startX) * 0.08));
    const y = drag.y - drag.grabOffsetY;
    moveSlot(drag, rect, y + drag.height / 2);
    drag.float.style.transform = translate(left + x, y);
  };

  const edgeScroll = (time) => {
    const drag = gesture;
    if (!drag?.slot || drag.dropped) return;
    drag.scrollFrame = null;
    const { top, bottom } = list.getBoundingClientRect();
    const edge = Math.min(32, (bottom - top) / 2);
    const distance = drag.y < top + edge ? drag.y - top - edge : Math.max(0, drag.y - bottom + edge);
    if (!distance || edge <= 0) {
      drag.scrollTime = null;
      return;
    }
    const elapsed = Math.min(32, time - (drag.scrollTime ?? time - 16));
    drag.scrollTime = time;
    const speed = Math.max(-1, Math.min(1, distance / edge));
    const before = list.scrollTop;
    list.scrollTop += Math.sign(speed) * Math.max(1, elapsed * 0.42 * Math.abs(speed));
    if (list.scrollTop !== before) {
      update(drag);
      drag.scrollFrame = window.requestAnimationFrame(edgeScroll);
    }
  };

  const queueEdgeScroll = (drag) => {
    if (drag.scrollFrame == null && window.requestAnimationFrame) {
      drag.scrollTime = null;
      drag.scrollFrame = window.requestAnimationFrame(edgeScroll);
    }
  };

  const lift = (drag) => {
    if (gesture !== drag || drag.slot) return;
    clearTimeout(drag.pressTimer);
    const rowRect = drag.row.getBoundingClientRect();
    const rows = Array.from(list.children);
    drag.rows = rows.filter(row => row !== drag.row);
    drag.originalNext = rows[rows.indexOf(drag.row) + 1] || null;
    drag.height = rowRect.height;
    drag.grabOffsetY = drag.startY - rowRect.top;
    drag.listOffsetX = rowRect.left - list.getBoundingClientRect().left;
    drag.reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const slot = document.createElement('div');
    slot.className = 'ctx-widget-mgr-slot';
    slot.style.height = `${rowRect.height}px`;
    slot.setAttribute('aria-hidden', 'true');
    const floating = document.createElement('div');
    floating.className = 'ctx-widget-mgr-float';
    floating.style.width = `${rowRect.width}px`;
    floating.style.transform = translate(rowRect.left, rowRect.top);
    floating.setAttribute('aria-hidden', 'true');
    drag.slot = slot;
    drag.float = floating;

    list.insertBefore(slot, drag.row);
    pop.appendChild(floating);
    capture(drag);
    moveRow(floating, drag.row);
    drag.row.inert = true;
    drag.row.classList.add('is-lifted');
    if (typeof floating.showPopover === 'function') {
      floating.setAttribute('popover', 'manual');
      floating.showPopover();
    }
    list.classList.add('is-sorting');
    window.getSelection?.()?.removeAllRanges();
    update(drag);
    queueEdgeScroll(drag);
  };

  const move = (event) => {
    const drag = gesture;
    if (!drag || drag.dropped || event.pointerId !== drag.pointerId) return;
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      cancel();
      return;
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.slot) {
      const distance = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
      if (drag.fromGrip && distance > 3) lift(drag);
      else if (!drag.fromGrip && distance > 6) cancel();
      if (!drag.slot) return;
    }

    event.preventDefault();
    if (list.hasPointerCapture && !list.hasPointerCapture(drag.pointerId)) capture(drag);
    if (typeof window.requestAnimationFrame !== 'function') {
      update(drag);
    } else if (drag.moveFrame == null) {
      drag.moveFrame = window.requestAnimationFrame(() => {
        drag.moveFrame = null;
        update(drag);
      });
    }
    queueEdgeScroll(drag);
  };

  const finish = (event) => {
    const drag = gesture;
    if (!drag || drag.dropped || event.pointerId !== drag.pointerId) return;
    if (!drag.slot) {
      cancel();
      return;
    }
    event.preventDefault();
    ignoredPointerId = drag.pointerId;
    cancelFrames(drag);
    drag.x = event.clientX;
    drag.y = event.clientY;
    update(drag);
    drag.dropped = true;

    const siblings = Array.from(list.children);
    const index = siblings.indexOf(drag.slot);
    const next = siblings[index + 1];
    const neighbor = next || siblings[index - 1];
    if (neighbor) {
      reorderCockpitWidget(drag.row.getAttribute('data-mgr-order-id'),
        neighbor.getAttribute('data-mgr-order-id'), !next, { renderManager: false });
    }

    if (drag.reducedMotion || !drag.float.animate) {
      cancel();
      return;
    }
    const { left, top } = drag.slot.getBoundingClientRect();
    const from = drag.float.style.transform;
    const to = translate(left, top);
    const scale = window.getComputedStyle?.(drag.row)?.transform || 'scale(1.028)';
    drag.row.classList.add('is-landing');
    drag.float.style.transform = to;
    drag.flight = drag.float.animate([{ transform: from }, { transform: to }],
      { duration: settleDuration, easing: settleEasing });
    drag.landing = drag.row.animate(
      [{ transform: scale }, { transform: 'scale(1.02, 0.98)', offset: 0.78 }, { transform: 'scale(1, 1)' }],
      { duration: settleDuration }
    );
    drag.flight.onfinish = cancel;
  };

  const cancelPointer = (event) => {
    if (event.pointerId === gesture?.pointerId && !gesture.dropped) cancel();
  };

  const escape = (event) => {
    if (event.key !== 'Escape' || !gesture) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    cancel();
  };

  list.addEventListener('click', event => {
    if (ignoredPointerId == null || event.detail === 0 ||
      (event.pointerId != null && event.pointerId !== ignoredPointerId)) return;
    ignoredPointerId = null;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  list.addEventListener('pointerdown', event => {
    if (event.isPrimary === false || event.button !== 0) return;
    if (gesture?.dropped) cancel();
    if (gesture) return;
    ignoredPointerId = null;
    if (event.target?.closest?.('button') || event.target?.closest?.('input') || event.target?.closest?.('a')) return;
    const row = event.target?.closest?.('[data-mgr-order-id]');
    if (!row) return;

    const fromGrip = Boolean(event.target.closest('.ctx-widget-mgr-grip'));
    const pending = {
      row, fromGrip, pointerId: event.pointerId,
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY
    };
    gesture = pending;
    cancelCockpitManagerDrag = cancel;
    pending.pressTimer = setTimeout(() => lift(pending), fromGrip ? 120 : 180);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancelPointer);
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape, true);
  });
  activeDisposers.add(() => {
    cancel();
    stopCockpitManagerPositioning?.();
  });
}

function initSessionCockpitGrid() {
  // 固定卡片排版：不绑定拖拽重排、长按浮起、四角缩放或预设工具栏事件
  applyCockpitLayoutToDom();
}
