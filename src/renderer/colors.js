// =========================================================================
// 模块 1: 主题跟随（深色 / 浅色 / 跟随系统）、宿主强调色与默认紫系热力图色阶
// =========================================================================
const DEFAULT_HEAT_SCALE = Object.freeze({
  dark: Object.freeze(['#27272a', '#3f1e6b', '#652ab7', '#9053f8', '#c084fc']),
  light: Object.freeze(['#e4e4e7', '#e9d5ff', '#c084fc', '#9333ea', '#6b21a8'])
});

function restoreAppearancePreferences(prefs) {
  if (!prefs || typeof prefs !== 'object') return;
  if (['auto', 'light', 'dark'].includes(prefs.themeMode) && prefs.themeMode !== currentThemeMode) {
    currentThemeMode = prefs.themeMode;
    applyTheme();
  }
}

function clampNum(n, min, max) {
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));
}

function rgbToHex(r, g, b) {
  const to2 = v => clampNum(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

function hexToRgb(hexStr) {
  if (!hexStr || typeof hexStr !== 'string') return null;
  const clean = hexStr.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(clean)) return null;
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return null;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function hslToRgb(h, s, l) {
  const hn = ((Number(h) % 360) + 360) % 360;
  const sn = clampNum(Number(s), 0, 100) / 100;
  const ln = clampNum(Number(l), 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (hn < 60) { r1 = c; g1 = x; }
  else if (hn < 120) { r1 = x; g1 = c; }
  else if (hn < 180) { g1 = c; b1 = x; }
  else if (hn < 240) { g1 = x; b1 = c; }
  else if (hn < 300) { r1 = x; b1 = c; }
  else { r1 = c; b1 = x; }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255)
  };
}

function splitTopLevelCssArgs(expr) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function evalColorMixSrgb(input) {
  const m = String(input || '').trim().match(/^color-mix\(\s*in\s+srgb\s*,\s*([\s\S]+)\)$/i);
  if (!m) return null;
  const args = splitTopLevelCssArgs(m[1]);
  if (args.length !== 2) return null;
  const parseStop = (part) => {
    const pctMatch = part.match(/\s+([\d.]+)%\s*$/);
    const pct = pctMatch ? Number(pctMatch[1]) : null;
    const colorExpr = pctMatch ? part.slice(0, pctMatch.index).trim() : part.trim();
    const hex = normalizeHex(colorExpr);
    const rgb = hex ? hexToRgb(hex) : null;
    return rgb ? { rgb, pct } : null;
  };
  const s1 = parseStop(args[0]);
  const s2 = parseStop(args[1]);
  if (!s1 || !s2) return null;
  let w1 = s1.pct;
  let w2 = s2.pct;
  if (w1 == null && w2 == null) { w1 = 50; w2 = 50; }
  else if (w1 != null && w2 == null) { w2 = 100 - w1; }
  else if (w1 == null && w2 != null) { w1 = 100 - w2; }
  const sum = w1 + w2;
  if (!Number.isFinite(sum) || sum <= 0) return null;
  const p1 = w1 / sum;
  const p2 = w2 / sum;
  return rgbToHex(
    s1.rgb.r * p1 + s2.rgb.r * p2,
    s1.rgb.g * p1 + s2.rgb.g * p2,
    s1.rgb.b * p1 + s2.rgb.b * p2
  );
}

function normalizeHex(input) {
  if (!input || typeof input !== 'string') return null;
  const s = input.trim();
  if (!s || /^transparent$/i.test(s)) return null;
  const direct = hexToRgb(s);
  if (direct) return rgbToHex(direct.r, direct.g, direct.b);
  if (/^color-mix\(/i.test(s)) {
    const mixed = evalColorMixSrgb(s);
    if (mixed) return mixed;
  }
  const mColorSrgb = s.match(/^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i);
  if (mColorSrgb) {
    if (mColorSrgb[4] !== undefined) {
      const alphaRaw = mColorSrgb[4].endsWith('%') ? Number(mColorSrgb[4].slice(0, -1)) / 100 : Number(mColorSrgb[4]);
      if (!Number.isNaN(alphaRaw) && alphaRaw <= 0.01) return null;
    }
    return rgbToHex(Number(mColorSrgb[1]) * 255, Number(mColorSrgb[2]) * 255, Number(mColorSrgb[3]) * 255);
  }
  const mRgb = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*[,/]\s*([\d.]+%?))?/i);
  if (mRgb) {
    if (mRgb[4] !== undefined) {
      const alphaRaw = mRgb[4].endsWith('%') ? Number(mRgb[4].slice(0, -1)) / 100 : Number(mRgb[4]);
      if (!Number.isNaN(alphaRaw) && alphaRaw <= 0.01) return null;
    }
    return rgbToHex(Number(mRgb[1]), Number(mRgb[2]), Number(mRgb[3]));
  }
  const mHsl = s.match(/hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%?\s*,\s*([\d.]+)%?(?:\s*[,/]\s*([\d.]+%?))?/i);
  if (mHsl) {
    if (mHsl[4] !== undefined) {
      const alphaRaw = mHsl[4].endsWith('%') ? Number(mHsl[4].slice(0, -1)) / 100 : Number(mHsl[4]);
      if (!Number.isNaN(alphaRaw) && alphaRaw <= 0.01) return null;
    }
    const rgb = hslToRgb(Number(mHsl[1]), Number(mHsl[2]), Number(mHsl[3]));
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }
  return null;
}

let currentThemeMode = 'auto';
try {
  currentThemeMode = (typeof localStorage !== 'undefined' && localStorage.getItem('ag_theme_mode')) || 'auto';
} catch { }

function parseRgbLuminance(colorStr) {
  if (!colorStr || typeof colorStr !== 'string') return null;
  const rgb = hexToRgb(normalizeHex(colorStr));
  if (rgb) return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return null;
}

function getHostZeroLevelBg(isLight) {
  const fallback = isLight ? '#ffffff' : '#181818';
  try {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const rootEl = document.body || document.documentElement;
      if (rootEl) {
        const cs = window.getComputedStyle(rootEl);
        const candidates = [
          cs.getPropertyValue('--background')?.trim(),
          cs.backgroundColor?.trim()
        ].filter(Boolean);
        for (const raw of candidates) {
          const norm = normalizeHex(raw);
          if (!norm) continue;
          const lum = parseRgbLuminance(norm);
          const normIsLight = lum != null ? lum > 0.55 : Boolean(isLight);
          if (normIsLight === Boolean(isLight)) return norm;
          return fallback;
        }
      }
    }
  } catch { }
  return fallback;
}

function getSystemTheme() {
  try {
    const body = document.body;
    const doc = document.documentElement;
    if (body?.classList?.contains('theme-light') || body?.classList?.contains('light') || doc?.classList?.contains('light') || body?.classList?.contains('vscode-light')) return 'light';
    if (body?.classList?.contains('theme-dark') || body?.classList?.contains('dark') || doc?.classList?.contains('dark') || body?.classList?.contains('vscode-dark')) return 'dark';
    if (doc?.style?.colorScheme === 'light') return 'light';
    if (doc?.style?.colorScheme === 'dark') return 'dark';
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && (body || doc)) {
      const cs = window.getComputedStyle(body || doc);
      const bgVar = cs.getPropertyValue('--background') || cs.backgroundColor;
      const lum = parseRgbLuminance(bgVar);
      if (lum != null) return lum > 0.55 ? 'light' : 'dark';
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    }
  } catch { }
  return 'dark';
}

function resolveTheme() {
  if (currentThemeMode === 'light') return 'light';
  if (currentThemeMode === 'dark') return 'dark';
  return getSystemTheme();
}

function getEffectiveHeatmapScale() {
  return (resolveTheme() === 'light' ? DEFAULT_HEAT_SCALE.light : DEFAULT_HEAT_SCALE.dark).slice();
}

function applyHeatmapPalette() {
  const scale = getEffectiveHeatmapScale();
  for (let i = 0; i < 5; i++) {
    host.style.setProperty(`--ag-heat-lvl-${i}`, scale[i]);
    const legEl = el(`heat-leg-${i}`);
    if (legEl) {
      legEl.style.background = scale[i];
      legEl.style.setProperty('--swatch-color', scale[i]);
    }
  }
}

function getContinuousScaleStops() {
  const scale = getEffectiveHeatmapScale();
  if (resolveTheme() !== 'light') {
    return ['#2E1A47', '#6D28D9', '#9333EA', '#D8B4FE'];
  }
  return [scale[1], scale[2], scale[3], scale[4]].filter(Boolean);
}

function getContinuousHeatColor(value, modeOrAnchor = 'heat') {
  const v = Number(value) || 0;
  if (v <= 0) return null;
  const core = globalThis.__AGContextMeterCore || {};
  let resp = 0;
  if (typeof modeOrAnchor === 'string') {
    resp = typeof core.computeColorScaleResponse === 'function'
      ? core.computeColorScaleResponse(v, modeOrAnchor)
      : (typeof core.computeMixedScaleResponse === 'function' ? core.computeMixedScaleResponse(v, 100e6) : 0.5);
  } else {
    const anchor = Number(modeOrAnchor) || 100e6;
    resp = typeof core.computeMixedScaleResponse === 'function'
      ? core.computeMixedScaleResponse(v, anchor)
      : Math.max(0, Math.min(1, Math.pow(Math.min(v, anchor) / anchor, 0.42)));
    try {
      if (typeof syncHostSettingsThemeAttrs === 'function') syncHostSettingsThemeAttrs();
    } catch { }
  }
  const stops = getContinuousScaleStops();
  if (typeof core.interpolateScaleColorHsl === 'function') {
    return core.interpolateScaleColorHsl(resp, stops);
  }
  return stops[stops.length - 1] || '#9333ea';
}

let __chartsReady = false;

function refreshActiveChartViews() {
  if (!__chartsReady) return;
  if (activeHeatView === 'daily' && typeof renderHeatmapGrid === 'function') renderHeatmapGrid(true);
  else if (activeHeatView === 'weekly' && typeof renderHeatmapWeekly === 'function') renderHeatmapWeekly();
  else if (activeHeatView === 'monthly' && typeof renderHeatmapMonthly === 'function') renderHeatmapMonthly();
  else if (activeHeatView === 'yearly' && typeof renderHeatmapYearly === 'function') renderHeatmapYearly();
  else if (activeHeatView === 'cum' && typeof renderHeatmapCum === 'function') renderHeatmapCum();
  const modelViewEl = el('model-usage-view');
  if (modelViewEl && modelViewEl.style && modelViewEl.style.display === 'block' && typeof renderModelUsageView === 'function') {
    renderModelUsageView();
  }
}

function resolveHostAccentColor() {
  const isNeutralOrInvalid = (hex) => {
    if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return true;
    const h = hex.toLowerCase();
    if (h === '#000000' || h === '#ffffff') return true;
    const r = parseInt(h.slice(1, 3), 16);
    const g = parseInt(h.slice(3, 5), 16);
    const b = parseInt(h.slice(5, 7), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return (max - min) < 18;
  };
  try {
    if (typeof getComputedStyle === 'function' && typeof document !== 'undefined') {
      const modalNode = typeof document.querySelector === 'function'
        ? document.querySelector('.settings-modal-container, [role="dialog"]')
        : null;
      const probeStyles = [
        modalNode && !modalNode.closest?.('#ag-context-meter, #ag-cm-host-settings-page') ? getComputedStyle(modalNode) : null,
        document.documentElement ? getComputedStyle(document.documentElement) : null,
        document.body ? getComputedStyle(document.body) : null
      ].filter(Boolean);
      const varNames = [
        '--ag-accent-override',
        '--accent',
        '--primary',
        '--color-accent',
        '--vscode-button-background',
        '--vscode-focusBorder',
        '--brand-accent',
        '--vscode-textLink-foreground',
        '--ring'
      ];
      for (const st of probeStyles) {
        for (const vName of varNames) {
          const raw = st?.getPropertyValue?.(vName) || '';
          const hex = normalizeHex(raw) || resolveCssColorToHex(raw, 'color') || (raw.trim() ? resolveCssColorToHex(`var(${vName})`, 'color') : '');
          if (hex && !isNeutralOrInvalid(hex)) return hex;
        }
      }
      if (typeof document.querySelectorAll === 'function') {
        const nativeToggles = document.querySelectorAll('button[role="switch"][aria-checked="true"], [role="switch"][aria-checked="true"], input[type="checkbox"]:checked, [data-testid*="settings"] button[aria-pressed="true"], .settings-modal-container button[aria-checked="true"]');
        for (const node of Array.from(nativeToggles || [])) {
          if (!node || node.id?.startsWith?.('ag-') || node.closest?.('#ag-context-meter, #ag-context-meter-radial-host, #ag-cm-host-settings-page')) continue;
          const st = getComputedStyle(node);
          const hex = normalizeHex(st?.backgroundColor || '') || resolveCssColorToHex(st?.backgroundColor || '', 'backgroundColor');
          if (hex && !isNeutralOrInvalid(hex)) return hex;
          const child = node.firstElementChild;
          if (child) {
            const cst = getComputedStyle(child);
            const cHex = normalizeHex(cst?.backgroundColor || '') || resolveCssColorToHex(cst?.backgroundColor || '', 'backgroundColor');
            if (cHex && !isNeutralOrInvalid(cHex)) return cHex;
          }
        }
      }
    }
  } catch { }
  return '#7748CF';
}

function syncHostAccentCssVar() {
  const accent = resolveHostAccentColor();
  try {
    host?.style?.setProperty?.('--ag-host-accent', accent);
    host?.style?.setProperty?.('--ag-accent', accent);
    if (typeof syncHostSettingsThemeAttrs === 'function') {
      syncHostSettingsThemeAttrs();
    }
  } catch { }
  return accent;
}

function applyTheme() {
  const activeTheme = resolveTheme();
  host.setAttribute('data-theme', activeTheme);
  const hostBg = getHostZeroLevelBg(activeTheme === 'light');
  host.style.setProperty('--ag-host-bg', hostBg);
  syncHostAccentCssVar();
  const btns = [el('theme-toggle'), el('theme-toggle-tokens')].filter(Boolean);
  btns.forEach(btn => {
    if (currentThemeMode === 'auto') {
      btn.textContent = activeTheme === 'light' ? '🌗' : '🌓';
      btn.title = t('theme.autoTitle', { mode: activeTheme === 'light' ? t('theme.light') : t('theme.dark') });
    } else if (currentThemeMode === 'light') {
      btn.textContent = '☀️';
      btn.title = t('theme.lightTitle');
    } else {
      btn.textContent = '🌙';
      btn.title = t('theme.darkTitle');
    }
  });
  applyHeatmapPalette();
  refreshActiveChartViews();
  syncNativeOverlayTheme();
}

let lastSyncedOverlayKey = '';
let overlayColorProbeEl = null;
function resolveCssColorToHex(cssExpr, prop = 'color') {
  if (!cssExpr || typeof cssExpr !== 'string') return '';
  const trimmed = cssExpr.trim();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'rgba(0, 0, 0, 0)') return '';
  const direct = normalizeHex(trimmed);
  if (direct) return direct;
  try {
    if (typeof document === 'undefined' || !document.body || typeof window?.getComputedStyle !== 'function') return '';
    if (!overlayColorProbeEl) {
      overlayColorProbeEl = document.createElement('div');
      if (overlayColorProbeEl.style) {
        overlayColorProbeEl.style.cssText = 'position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
      }
      overlayColorProbeEl.setAttribute?.('aria-hidden', 'true');
    }
    if (!overlayColorProbeEl.isConnected && typeof document.body.appendChild === 'function') {
      document.body.appendChild(overlayColorProbeEl);
    }
    if (!overlayColorProbeEl.style) return '';
    overlayColorProbeEl.style[prop] = '';
    overlayColorProbeEl.style[prop] = trimmed;
    const computed = window.getComputedStyle(overlayColorProbeEl)?.[prop] || '';
    return normalizeHex(computed) || '';
  } catch {
    return '';
  }
}

function resolveNativeTitlebarOverlayColors() {
  const pickHex = (candidates, prop = 'color') => {
    for (const raw of candidates) {
      if (!raw || typeof raw !== 'string') continue;
      const tVal = raw.trim();
      if (!tVal || tVal === 'transparent' || tVal === 'rgba(0, 0, 0, 0)') continue;
      const hex = normalizeHex(tVal) || resolveCssColorToHex(tVal, prop);
      if (hex) return hex;
    }
    return '';
  };
  const hostIsLight = getSystemTheme() === 'light';
  try {
    const nativeStyle = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
    const bodyStyle = typeof getComputedStyle === 'function' && document.body ? getComputedStyle(document.body) : null;
    const menuBarNode = typeof document.querySelector === 'function'
      ? document.querySelector('[data-testid="title-menu-bar"]')
      : null;
    const menuBarStyle = menuBarNode && typeof getComputedStyle === 'function' ? getComputedStyle(menuBarNode) : null;
    const barNode = typeof document.querySelector === 'function'
      ? (document.querySelector('[class*="@container/titlebar"]') || document.querySelector('header, nav, .titlebar'))
      : null;
    const barStyle = barNode && typeof getComputedStyle === 'function' ? getComputedStyle(barNode) : null;
    const sidebarVarRaw = nativeStyle?.getPropertyValue?.('--sidebar') || '';
    const secFgVarRaw = nativeStyle?.getPropertyValue?.('--secondary-foreground') || '';
    const bg = pickHex([
      menuBarStyle?.backgroundColor,
      nativeStyle?.getPropertyValue?.('--vscode-titleBar-activeBackground'),
      sidebarVarRaw,
      sidebarVarRaw ? 'var(--sidebar)' : '',
      barStyle?.backgroundColor,
      nativeStyle?.getPropertyValue?.('--background'),
      bodyStyle?.backgroundColor
    ], 'backgroundColor') || (hostIsLight ? '#fafafa' : '#131313');
    const fg = pickHex([
      nativeStyle?.getPropertyValue?.('--vscode-titleBar-activeForeground'),
      secFgVarRaw,
      secFgVarRaw ? 'var(--secondary-foreground)' : '',
      menuBarStyle?.color,
      barStyle?.color,
      nativeStyle?.getPropertyValue?.('--foreground'),
      bodyStyle?.color
    ], 'color') || (hostIsLight ? '#383a42' : '#fafafa');
    return { bg, fg };
  } catch {
    return { bg: hostIsLight ? '#fafafa' : '#131313', fg: hostIsLight ? '#383a42' : '#fafafa' };
  }
}

function syncNativeOverlayTheme() {
  try {
    if (typeof window === 'undefined') return;
    const { bg, fg } = resolveNativeTitlebarOverlayColors();
    if (!/^#[0-9a-f]{6}$/i.test(bg) || !/^#[0-9a-f]{6}$/i.test(fg)) return;
    const overlayKey = `${bg}|${fg}|30`;
    if (overlayKey === lastSyncedOverlayKey) return;
    lastSyncedOverlayKey = overlayKey;
    if (typeof window.contextMeterAPI?.syncOverlay === 'function') {
      void window.contextMeterAPI.syncOverlay({ color: bg, symbolColor: fg, height: 30, heightCssPx: 30 });
    } else if (typeof window.electronNative?.setTitleBarOverlay === 'function') {
      void window.electronNative.setTitleBarOverlay({ color: bg, symbolColor: fg, height: 30 });
    }
  } catch { }
}

function cycleTheme() {
  if (currentThemeMode === 'auto') currentThemeMode = 'light';
  else if (currentThemeMode === 'light') currentThemeMode = 'dark';
  else currentThemeMode = 'auto';
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem('ag_theme_mode', currentThemeMode);
  } catch { }
  applyTheme();
}

let themeObserver = null;
let overlayMediaCleanup = null;
const overlaySyncTimers = [];
try {
  if (typeof MutationObserver !== 'undefined' && document.body) {
    themeObserver = new MutationObserver(() => {
      syncHostAccentCssVar();
      if (currentThemeMode === 'auto') applyTheme();
      else syncNativeOverlayTheme();
    });
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    if (document.documentElement) {
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    }
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mqlDark = window.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => {
      if (state.disposed) return;
      if (currentThemeMode === 'auto') applyTheme();
      else syncNativeOverlayTheme();
    };
    if (typeof mqlDark?.addEventListener === 'function') {
      mqlDark.addEventListener('change', onSchemeChange);
      overlayMediaCleanup = () => { try { mqlDark.removeEventListener('change', onSchemeChange); } catch { } };
    } else if (typeof mqlDark?.addListener === 'function') {
      mqlDark.addListener(onSchemeChange);
      overlayMediaCleanup = () => { try { mqlDark.removeListener(onSchemeChange); } catch { } };
    }
  }
  for (const delayMs of [80, 600, 1800]) {
    const tid = setTimeout(() => {
      if (!state.disposed) syncNativeOverlayTheme();
    }, delayMs);
    overlaySyncTimers.push(tid);
  }
} catch { }
applyTheme();
