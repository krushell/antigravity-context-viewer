'use strict';
/**
 * Antigravity 统一模块注入与清洗调度引擎 (modular-installer.js)
 * 职责：
 * 1. 统一管理 ContextMeter、Chinese、ProxyNoTun 的代码注入模板与成对标识；
 * 2. 安装与卸载共用同一套原位手术刀清洗逻辑，杜绝规则分叉；
 * 3. 严格保护第三方修改与宿主固有配置，不猜测删除未确认归属的代码；
 * 4. 每次改写均通过 vm.Script 进行前置与后置 JavaScript 语法校验。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 成对标记定义
const TAGS = {
  PROXY_START: '// --- Antigravity Proxy NoTun Injection Start ---',
  PROXY_END: '// --- Antigravity Proxy NoTun Injection End ---',
  CHINESE_START: '// --- Antigravity Chinese Localization Injection Start ---',
  CHINESE_END: '// --- Antigravity Chinese Localization Injection End ---',
  METER_UTILS_START: '// --- Antigravity Context Meter utils Injection Start ---',
  METER_UTILS_END: '// --- Antigravity Context Meter utils Injection End ---',
  METER_PRELOAD_START: '// --- Antigravity Context Meter preload Injection Start ---',
  METER_PRELOAD_END: '// --- Antigravity Context Meter preload Injection End ---'
};

/**
 * 校验 JavaScript 脚本语法合法性
 */
function validateSyntax(code, filename = 'script.js') {
  if (typeof code !== 'string') return false;
  try {
    new vm.Script(code, { filename });
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * 生成上下文监控模块的 utils 挂载代码（成对标记）
 */
function generateMeterUtilsCode() {
  const storageFallbackLine = '    if (storageManager) globalThis.__agDefaultStorageManager = storageManager; else if (globalThis.__agDefaultStorageManager) storageManager = globalThis.__agDefaultStorageManager;';
  const hookLine = '    require("./meter-main").installContextMeter(win);\n';
  return {
    storageFallback: `\n${storageFallbackLine}`,
    menuBarOption: `\n        autoHideMenuBar: true,`,
    windowLoadHook: `${TAGS.METER_UTILS_START}\n${hookLine}${TAGS.METER_UTILS_END}\n`,
    focusHook: `\n        try { require("./meter-main").installContextMeter(wins[0]); require("./meter-main").ensureMeterInjected(wins[0], { force: true }); } catch {}`,
    createHook: `\n        try { require("./meter-main").installContextMeter(_mWin); require("./meter-main").ensureMeterInjected(_mWin, { force: true }); } catch {}`
  };
}

/**
 * 生成主世界语言服务客户端装饰器冷启动引导脚本（在 contextIsolation 下由 preload 注入主世界，用于只读监听 /compact 等发送事件）
 */
function generateMainWorldDecoratorScript() {
  return `(function(){
  try{
    if(globalThis.__agMeterClientDecoratorBootstrapped)return;
    globalThis.__agMeterClientDecoratorBootstrapped=true;
    var prevDec=typeof globalThis.__JETSKI_LS_CLIENT_DECORATOR__==="function"?globalThis.__JETSKI_LS_CLIENT_DECORATOR__:null;
    var wrappedSet=typeof WeakSet==="function"?new WeakSet():null;
    globalThis.__JETSKI_LS_CLIENT_DECORATOR__=function(client){
      if(!client||(typeof client!=="object"&&typeof client!=="function"))return client;
      if((wrappedSet&&wrappedSet.has(client))||client.__agMeterWrappedClient)return client;
      var target=client;
      if(prevDec){try{var out=prevDec(client);if(out)target=out;}catch(e){}}
      if(!target||(typeof target!=="object"&&typeof target!=="function"))return target;
      if((wrappedSet&&wrappedSet.has(target))||target.__agMeterWrappedClient)return target;
      if(typeof target.sendUserCascadeMessage!=="function")return target;
      var origSend=target.sendUserCascadeMessage;
      var wrappedSend=function(req,opts){
        var dispatchToken=null;
        try{
          var hook=globalThis.__AG_METER_ON_SEND_MESSAGE__;
          if(typeof hook==="function"){dispatchToken=hook(req,"client_object")||null;}
        }catch(hookErr){}
        var res;
        try{
          res=origSend.call(this,req,opts);
        }catch(syncErr){
          try{if(dispatchToken&&dispatchToken.dispatchId&&typeof globalThis.__AG_METER_ON_SEND_RESULT__==="function"){globalThis.__AG_METER_ON_SEND_RESULT__(dispatchToken.dispatchId,false,syncErr);}}catch(e2){}
          throw syncErr;
        }
        if(res&&typeof res.then==="function"){
          return res.then(function(val){
            try{if(dispatchToken&&dispatchToken.dispatchId&&typeof globalThis.__AG_METER_ON_SEND_RESULT__==="function"){globalThis.__AG_METER_ON_SEND_RESULT__(dispatchToken.dispatchId,true,null,val);}}catch(e3){}
            return val;
          },function(err){
            try{if(dispatchToken&&dispatchToken.dispatchId&&typeof globalThis.__AG_METER_ON_SEND_RESULT__==="function"){globalThis.__AG_METER_ON_SEND_RESULT__(dispatchToken.dispatchId,false,err);}}catch(e4){}
            throw err;
          });
        }
        try{if(dispatchToken&&dispatchToken.dispatchId&&typeof globalThis.__AG_METER_ON_SEND_RESULT__==="function"){globalThis.__AG_METER_ON_SEND_RESULT__(dispatchToken.dispatchId,true,null,res);}}catch(e5){}
        return res;
      };
      var proxy=new Proxy(target,{
        get:function(obj,prop){
          if(prop==="__agMeterWrappedClient")return true;
          if(prop==="sendUserCascadeMessage")return wrappedSend;
          var v=Reflect.get(obj,prop,obj);
          return typeof v==="function"?v.bind(obj):v;
        }
      });
      if(wrappedSet)wrappedSet.add(proxy);
      return proxy;
    };
  }catch(e){}
})();`;
}

/**
 * 生成上下文监控模块的 preload 注入代码（成对标记）
 */
function generateMeterPreloadCode() {
  const mainWorldScriptLiteral = JSON.stringify(generateMainWorldDecoratorScript());
  return `\n${TAGS.METER_PRELOAD_START}
// Context Meter v2: narrow read-only conversation scan API + cold-start main-world decorator bootstrap
try {
  if (typeof electron_1 !== "undefined" && electron_1.webFrame && typeof electron_1.webFrame.executeJavaScript === "function") {
    var _agDecPromise = electron_1.webFrame.executeJavaScript(${mainWorldScriptLiteral}, false);
    if (_agDecPromise && typeof _agDecPromise.catch === "function") { _agDecPromise.catch(function(){}); }
  }
} catch (_agDecErr) {}
electron_1.contextBridge.exposeInMainWorld("contextMeterAPI", { getRuntimeInfo: () => electron_1.ipcRenderer.invoke("context-meter:runtime-info"), scan: (id, force) => electron_1.ipcRenderer.invoke("context-meter:scan", id, force === true), getTurnState: (id) => electron_1.ipcRenderer.invoke("context-meter:turn-state", id), getTokenHistory: (force, knownRevision, knownAccountKey) => electron_1.ipcRenderer.invoke("context-meter:token-history", force === true, typeof knownRevision === "string" ? knownRevision : null, typeof knownAccountKey === "string" ? knownAccountKey : null), getSessionTimeline: (id, opts) => electron_1.ipcRenderer.invoke("context-meter:session-timeline", id, opts), getQuota: (opts) => electron_1.ipcRenderer.invoke("context-meter:get-quota", opts), syncOverlay: (opts) => electron_1.ipcRenderer.invoke("context-meter:sync-overlay", opts), recordCalls: (calls) => electron_1.ipcRenderer.invoke("context-meter:record-calls", calls), getSettings: (opts) => electron_1.ipcRenderer.invoke("context-meter:get-settings", opts), saveSettings: (payload) => electron_1.ipcRenderer.invoke("context-meter:save-settings", payload), checkUpdate: (opts) => electron_1.ipcRenderer.invoke("context-meter:check-update", opts), applyUpdate: (opts) => electron_1.ipcRenderer.invoke("context-meter:apply-update", opts), openExternal: (url) => electron_1.ipcRenderer.invoke("context-meter:open-external", url), restartHost: () => electron_1.ipcRenderer.invoke("context-meter:restart-host"), getRehydrateStatus: () => electron_1.ipcRenderer.invoke("context-meter:rehydrate-status"), applyRehydrate: () => electron_1.ipcRenderer.invoke("context-meter:rehydrate-apply"), disableRehydrate: () => electron_1.ipcRenderer.invoke("context-meter:rehydrate-disable"), restoreRehydrate: (opts) => electron_1.ipcRenderer.invoke("context-meter:rehydrate-restore", opts && opts.force === true ? { force: true } : {}), installRehydratePython: (opts) => electron_1.ipcRenderer.invoke("context-meter:rehydrate-install-python", opts) });
${TAGS.METER_PRELOAD_END}\n`;
}

/**
 * 原位手术刀清洗 utils.js
 * 规则：
 * 1. 优先通过成对标记精准删除 Proxy 与 Meter 注入；
 * 2. 对历史无标记的代码执行严格白名单特征清洗；
 * 3. 绝不盲目基于缩进或 titleBarStyle 猜测删除无关代码；
 * 4. 必须验证最终 JS 语法合法性。
 */
function cleanUtilsSource(source) {
  if (!source || typeof source !== 'string') return source;
  let code = source;

  // 1. 精准移除成对标记内容
  const proxyRegex = new RegExp(`\\r?\\n?[ \\t]*${TAGS.PROXY_START}[\\s\\S]*?${TAGS.PROXY_END}\\r?\\n?`, 'g');
  code = code.replace(proxyRegex, '\n');

  const meterRegex = new RegExp(`\\r?\\n?[ \\t]*${TAGS.METER_UTILS_START}[\\s\\S]*?${TAGS.METER_UTILS_END}\\r?\\n?`, 'g');
  code = code.replace(meterRegex, '\n');

  // 2. 清洗历史未打标记的 ContextMeter 注入（严格特征匹配，防止破坏第三方）
  const storageFallbackLine = '    if (storageManager) globalThis.__agDefaultStorageManager = storageManager; else if (globalThis.__agDefaultStorageManager) storageManager = globalThis.__agDefaultStorageManager;';
  code = code
    .replace(/\s*try\s*\{\s*require\("\.\/meter-main"\)\.ensureProxyEnvironment\(process\.env\);\s*\}\s*catch\s*\{\}\r?\n?/g, '')
    .replace(/\s*try\s*\{\s*require\("\.\/meter-main"\)\.ensureProxyEnvironment\(env\);\s*\}\s*catch\s*\{\}\r?\n?/g, '')
    .replace('\n' + storageFallbackLine, '')
    .replace(/[ \t]*require\("\.\/meter-main"\)\.installContextMeter\(win\);?[ \t]*\r?\n?/g, '')
    .replace(/\n\s*try\s*\{\s*require\("\.\/meter-main"\)\.installContextMeter\(wins\[0\]\);[\s\S]*?\}\s*catch\s*\{\}/g, '')
    .replace(/const _mWin = createWindow\(`\$\{constants_1\.WINDOW_ORIGIN\}:\$\{port\}\/`\);\s*\n\s*try\s*\{\s*require\("\.\/meter-main"\)\.installContextMeter\(_mWin\);[\s\S]*?\}\s*catch\s*\{\}/g, 'createWindow(`${constants_1.WINDOW_ORIGIN}:${port}/`);');

  // 仅删除带有插件特定 8 空格缩进的注入行，若宿主原有自包含 autoHideMenuBar 则保留
  code = code.replace(/\n {8}autoHideMenuBar:\s*true,/, '');

  return code;
}

/**
 * 原位手术刀清洗 preload.js
 */
function cleanPreloadSource(source) {
  if (!source || typeof source !== 'string') return source;
  let code = source;

  const chineseRegex = new RegExp(`\\n?\\s*${TAGS.CHINESE_START}[\\s\\S]*?${TAGS.CHINESE_END}\\n?`, 'g');
  code = code.replace(chineseRegex, '\n');

  const meterRegex = new RegExp(`\\n?\\s*${TAGS.METER_PRELOAD_START}[\\s\\S]*?${TAGS.METER_PRELOAD_END}\\n?`, 'g');
  code = code.replace(meterRegex, '\n');

  // 历史未标记正则
  const legacyMeterRegex = /\r?\n?\/\/ Context Meter v2: narrow read-only conversation scan API\r?\nelectron_1\.contextBridge\.exposeInMainWorld\("contextMeterAPI",\s*\{[\s\S]*?\}\);\r?\n?/g;
  code = code.replace(legacyMeterRegex, '\n');

  return code;
}

const LEGACY_WINDOW_LOAD_MARKER = '    void win.loadURL(url);';
const HUB_WINDOW_LOAD_RE = /^[ \t]+(?:(?:void|await)[ \t]+)?(?:loadHubWindowUrl|[\w$]+\.loadHubWindowUrl|\(0,\s*[\w$.]+\.loadHubWindowUrl\))\(\s*win\s*,\s*url(?:\s*,(?:[^)\r\n]*|\s*\{[^{}();]*\}))?\s*\);[ \t]*\r?$/gm;
const CREATE_WINDOW_LOAD_URL_RE = /^[ \t]+(?:void|await)[ \t]+win\.loadURL\(\s*url\s*\);[ \t]*\r?$/gm;

/**
 * 提取 dist/utils.js 中 function createWindow(...) { ... } 的函数体范围，用于受控回退匹配。
 */
function extractCreateWindowSpan(source) {
  if (!source || typeof source !== 'string') return null;
  const sigMatch = /\bfunction\s+createWindow\s*\([^)]*\)\s*\{/.exec(source);
  if (!sigMatch) return null;
  const bodyStart = sigMatch.index + sigMatch[0].length;
  let depth = 1;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;
  for (let i = bodyStart; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') { inBlockComment = false; i++; }
      continue;
    }
    if (escaped) { escaped = false; continue; }
    if (inSingle || inDouble || inTemplate) {
      if (ch === '\\') { escaped = true; continue; }
      if (inSingle && ch === '\'') inSingle = false;
      else if (inDouble && ch === '"') inDouble = false;
      else if (inTemplate && ch === '`') inTemplate = false;
      continue;
    }
    if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
    if (ch === '\'') { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '`') { inTemplate = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return { start: bodyStart, end: i };
    }
  }
  return null;
}

/**
 * 检查窗口加载锚点匹配详情（返回 unique / missing / ambiguous 状态）。
 */
function inspectWindowLoadAnchors(cleanUtils) {
  if (!cleanUtils || typeof cleanUtils !== 'string') {
    return { target: null, status: 'missing', count: 0 };
  }
  const matches = [];

  let legacyPos = cleanUtils.indexOf(LEGACY_WINDOW_LOAD_MARKER);
  while (legacyPos !== -1) {
    matches.push({ kind: 'legacy', index: legacyPos, match: LEGACY_WINDOW_LOAD_MARKER });
    legacyPos = cleanUtils.indexOf(LEGACY_WINDOW_LOAD_MARKER, legacyPos + LEGACY_WINDOW_LOAD_MARKER.length);
  }

  HUB_WINDOW_LOAD_RE.lastIndex = 0;
  let m;
  while ((m = HUB_WINDOW_LOAD_RE.exec(cleanUtils)) !== null) {
    matches.push({ kind: 'hub_loader_v234', index: m.index, match: m[0] });
  }

  if (matches.length === 1) {
    return { target: matches[0], status: 'unique', count: 1 };
  }
  if (matches.length > 1) {
    return { target: null, status: 'ambiguous', count: matches.length };
  }

  // Pass 2: 仅当无 legacy/loadHubWindowUrl 命中时，限定在 createWindow 函数体内查找 void/await win.loadURL(url);
  // 绝不全局匹配，防止误命中 loadHubWindowUrl / invokeWindowLoadUrl 等辅助函数内的 await win.loadURL(...)。
  const span = extractCreateWindowSpan(cleanUtils);
  if (span) {
    const body = cleanUtils.slice(span.start, span.end);
    const scopedMatches = [];
    CREATE_WINDOW_LOAD_URL_RE.lastIndex = 0;
    let sm;
    while ((sm = CREATE_WINDOW_LOAD_URL_RE.exec(body)) !== null) {
      scopedMatches.push({
        kind: 'create_window_load_url',
        index: span.start + sm.index,
        match: sm[0]
      });
    }
    if (scopedMatches.length === 1) {
      return { target: scopedMatches[0], status: 'unique', count: 1 };
    }
    if (scopedMatches.length > 1) {
      return { target: null, status: 'ambiguous', count: scopedMatches.length };
    }
  }

  return { target: null, status: 'missing', count: 0 };
}

/**
 * 定位 dist/utils.js 中 createWindow 末尾的唯一窗口加载语句。
 * 同时兼容历史版本（void win.loadURL(url);）与 Antigravity 2.34.0+（void loadHubWindowUrl(win, url, ...); / createWindow 内 await win.loadURL(url);）。
 * 若缺失或出现多个候选（存在歧义），严格返回 null（fail-closed）。
 */
function findWindowLoadHookTarget(cleanUtils) {
  return inspectWindowLoadAnchors(cleanUtils).target;
}

/**
 * 在唯一窗口加载语句之前插入 windowLoadHook，完整保留宿主原有加载调用（含 skipBootstrapMint 等参数）。
 */
function injectWindowLoadHook(utilsCode, windowLoadHook) {
  const target = findWindowLoadHookTarget(utilsCode);
  if (!target) {
    throw new Error('未找到唯一的宿主窗口加载锚点 (createWindow loadURL/loadHubWindowUrl)，中止写入以保护宿主环境。');
  }
  return utilsCode.slice(0, target.index) + windowLoadHook + utilsCode.slice(target.index);
}

/**
 * 分阶段诊断清洗后 utils.js 的结构合法性与 JS 语法，供 CLI 与安装器明确回报失败阶段。
 */
function diagnoseCleanStructure(cleanUtils) {
  if (!cleanUtils || typeof cleanUtils !== 'string') {
    return { ok: false, stage: 'empty_source', reason: 'dist/utils.js 内容为空或不可读' };
  }
  if (
    cleanUtils.includes('installContextMeter') ||
    cleanUtils.includes(TAGS.PROXY_START) ||
    cleanUtils.includes(TAGS.METER_UTILS_START)
  ) {
    return { ok: false, stage: 'residual_plugin_trace', reason: '清洗后仍残留旧版插件注入标记' };
  }
  const setupNodeMarker = 'function setupNodeWrapper(env) {';
  if (!cleanUtils.includes(setupNodeMarker)) {
    return { ok: false, stage: 'missing_setup_node_wrapper', reason: '未找到 setupNodeWrapper(env) 宿主入口函数' };
  }
  const anchorInfo = inspectWindowLoadAnchors(cleanUtils);
  if (!anchorInfo.target) {
    if (anchorInfo.status === 'ambiguous') {
      return {
        ok: false,
        stage: 'ambiguous_window_load_anchor',
        reason: `发现多个窗口加载锚点候选（共 ${anchorInfo.count} 处），存在注入歧义`
      };
    }
    return {
      ok: false,
      stage: 'missing_window_load_anchor',
      reason: '未找到唯一的 createWindow 窗口加载调用（loadURL / loadHubWindowUrl）'
    };
  }
  if (!validateSyntax(cleanUtils, 'dist/utils.js')) {
    return { ok: false, stage: 'syntax_error', reason: '清洗后的 dist/utils.js JavaScript 语法校验失败' };
  }
  return { ok: true, stage: 'ok', anchorKind: anchorInfo.target.kind, reason: 'ok' };
}

/**
 * 校验清洗后的 utils 结构合法性与 JavaScript 语法
 */
function verifyCleanStructure(cleanUtils) {
  return diagnoseCleanStructure(cleanUtils).ok;
}

module.exports = {
  TAGS,
  validateSyntax,
  generateMeterUtilsCode,
  generateMainWorldDecoratorScript,
  generateMeterPreloadCode,
  cleanUtilsSource,
  cleanPreloadSource,
  findWindowLoadHookTarget,
  injectWindowLoadHook,
  diagnoseCleanStructure,
  verifyCleanStructure
};
