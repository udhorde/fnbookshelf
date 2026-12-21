/* 飞牛书屋阅读器 1.9.15
   界面与交互整体重做（.reader-refined 全新设计体系）；
   保留本项目自身能力：EPUB / PDF / MOBI / TXT / CBZ / PPTX(浏览器内直接渲染)、
   书内 AI 阅读助手、TTS 朗读、书签高亮笔记。不包含任何 OCR 入口。
*/
'use strict';

(function () {
  // ---------------- 常量 ----------------
  const BG_PRESETS = [
    { id: 'paper', name: '纸白', bg: '#ffffff', fg: '#1f2328' },
    { id: 'ink', name: '墨黑', bg: '#000000', fg: '#c9ccd1' },
    { id: 'cream', name: '米黄', bg: '#f7f1e3', fg: '#4a3f35' },
    { id: 'mint', name: '豆绿', bg: '#dcecd9', fg: '#2f4436' },
    { id: 'sky', name: '雾蓝', bg: '#e3eef8', fg: '#27394d' },
    { id: 'rose', name: '藕粉', bg: '#fbe6e9', fg: '#54383d' },
    { id: 'gray', name: '浅灰', bg: '#eceef1', fg: '#33383f' },
    { id: 'coal', name: '深灰', bg: '#1b1d21', fg: '#c2c6cc' },
    { id: 'navy', name: '藏青', bg: '#182538', fg: '#c3cfe0' },
    { id: 'sand', name: '沙色', bg: '#efe3cd', fg: '#4b3d2a' },
    { id: 'coffee', name: '深咖', bg: '#33261e', fg: '#dfcdb8' },
    { id: 'pearl', name: '珍珠', bg: '#f4f4f2', fg: '#2c2f33' }
  ];
  const TEXTURES = [
    { id: 'none', name: '无' },
    { id: 'paper', name: '纸张' },
    { id: 'grid', name: '网格' },
    { id: 'dots', name: '点阵' },
    { id: 'stripe', name: '条纹' }
  ];
  const FONTS = [
    { id: 'serif', name: '宋体 / 衬线', css: '"Noto Serif SC", "Songti SC", SimSun, Georgia, serif' },
    { id: 'sans', name: '黑体 / 无衬线', css: '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif' },
    { id: 'kai', name: '楷体', css: '"Kaiti SC", KaiTi, STKaiti, serif' }
  ];
  // 四套书页背景：浅色 / 暖纸 / 夜间 / 跟随阅读背景
  const THEME_MODES = [
    { id: 'light', name: '浅色', preset: 'paper' },
    { id: 'warm', name: '暖纸', preset: 'cream' },
    { id: 'dark', name: '夜间', preset: 'ink' },
    { id: 'system', name: '系统', preset: '' }
  ];
  // 排版预设
  // 1.9.15：排版预设精简为 3 档——删除「小说」，原「经管」改名「标准」、原「技术」改名「紧密」
  // （id 保持不变，已保存的偏好与旧版兼容）
  const TYPE_PRESETS = [
    { id: 'biz', name: '标准', cfg: { font: 'serif', fontSize: 20, lineHeight: 1.68, margin: 28, letterSpacing: 0.012, paraSpace: 0.8, fontWeight: 400 } },
    { id: 'tech', name: '紧密', cfg: { font: 'sans', fontSize: 18, lineHeight: 1.5, margin: 20, letterSpacing: 0, paraSpace: 0.6, fontWeight: 400 } },
    { id: 'big', name: '大字', cfg: { font: 'sans', fontSize: 26, lineHeight: 1.85, margin: 18, letterSpacing: 0.03, paraSpace: 1, fontWeight: 500 } }
  ];
  const TEXT_WIDTHS = [
    { id: 'auto', name: '自适应（默认）', px: 800 },
    { id: '640', name: '紧凑 · 640px', px: 640 },
    { id: '800', name: '舒适 · 800px', px: 800 },
    { id: '1040', name: '宽屏 · 1040px', px: 1040 },
    { id: 'fill', name: '铺满阅读区', px: 0 }
  ];
  const PAPER_EFFECTS = [
    { id: 'flat', name: '无阴影' },
    { id: 'soft', name: '轻纸张' },
    { id: 'book', name: '仿真书籍' }
  ];
  const DEFAULT_CFG = {
    fontSize: 19, lineHeight: 1.9, theme: 'paper', themeMode: 'light', texture: 'none',
    font: 'serif', paraSpace: 0.6, margin: 36, letterSpacing: 0.012, fontWeight: 400,
    textWidth: 'auto', paperEffect: 'soft', chapterInfo: 'screens',
    tapToTurn: true, swipeToTurn: true, keepAwake: false,
    rate: 1, ttsEngine: 'browser', ttsVoice: ''
  };

  function loadCfg() {
    let cfg = Object.assign({}, DEFAULT_CFG);
    try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem('fb_reader2') || '{}')); } catch (_) {}
    const site = (state.site && state.site.reader) || {};
    for (const k of Object.keys(site)) if (cfg[k] === DEFAULT_CFG[k] && site[k] !== undefined) cfg[k] = site[k];
    // 旧版没有 themeMode：按当时的背景色推断浅色 / 暖纸 / 夜间
    if (!cfg.themeMode) {
      if (['ink', 'coal', 'navy', 'coffee'].includes(cfg.theme)) cfg.themeMode = 'dark';
      else if (cfg.theme === 'cream' || cfg.theme === 'sand') cfg.themeMode = 'warm';
      else cfg.themeMode = 'light';
    }
    return cfg;
  }
  function saveCfg(cfg) { try { localStorage.setItem('fb_reader2', JSON.stringify(cfg)); } catch (_) {} }
  const presetOf = id => BG_PRESETS.find(b => b.id === id) || BG_PRESETS[0];
  const isDarkBg = id => ['ink', 'coal', 'navy', 'coffee'].includes(id);
  const darkQuery = (() => { try { return window.matchMedia('(prefers-color-scheme: dark)'); } catch (_) { return null; } })();
  function resolveThemeMode(cfg) {
    let m = cfg.themeMode || 'light';
    if (m === 'system') m = (darkQuery && darkQuery.matches) ? 'dark' : 'light';
    return m;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------- 工具 ----------------
  const h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; n.append(kid.nodeType ? kid : document.createTextNode(kid)); }
    return n;
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------------- 主入口 ----------------
  // 当前打开的阅读器实例的关闭句柄（路由跳转时需要强制关闭遮罩）
  let liveClose = null;
  // 1.9.0：卡顿时连点不同版本，会叠出好几层阅读器，要按好几次返回才回到书库。
  // 这里用两个开关兜住：opening 挡住「还没打开完又点一次」，histPushed 让多层复用同一条历史记录。
  let opening = false;
  let histPushed = false;

  async function open(b, opts) {
    opts = opts || {};
    if (opening) return;   // 正在打开过程中又点了一次（卡顿时的连点）：忽略，等第一次打开完成
    if (liveClose) {
      // 已经有阅读器开着：静默收掉旧实例，保证屏幕上永远只有一层
      try { liveClose(true); } catch (_) {}
      document.querySelectorAll('.reader').forEach(n => n.remove());
    }
    opening = true;
    // 兜底：万一中途抛错没走到结尾，8 秒后也要解锁，否则阅读器再也打不开
    setTimeout(() => { opening = false; }, 8000);
    let data;
    try {
      data = await api(`/books/${b.id}/read${tokenQ()}`);
    } catch (e) {
      opening = false;
      throw e;
    }
    // 每次打开都拉取站点配置，保证管理员刚切换的 TTS 开关立即生效
    try { state.site = await api('/site'); } catch (_) { state.site = state.site || {}; }
    const cfg = loadCfg();
    document.body.style.overflow = 'hidden';

    const root = h('div', { class: 'reader reader-refined reader-desk', 'data-theme': cfg.theme, 'data-texture': cfg.texture });
    const header = h('header', { class: 'reader-header' });
    const body = h('div', { class: 'reader-body' });
    const footer = h('footer', { class: 'reader-footer' });
    const titleEl = h('div', { class: 'reader-title', title: data.title }, data.title);
    const posEl = h('span', { class: 'reader-pos' }, '');
    const subEl = h('span', { class: 'reader-sub' }, '');
    const fmtEl = h('span', { class: 'reader-format' }, '');
    const footerLoc = h('span', { class: 'reader-location-label' }, '正文');
    const footerPct = h('span', { class: 'reader-percent' }, '0%');
    const footerRange = h('input', { class: 'reader-progress-range', type: 'range', min: '0', max: '100', step: '0.1', value: '0', 'aria-label': '快速跳转阅读进度' });
    const pageInput = h('input', { class: 'reader-page-input', type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', value: '1', 'aria-label': '跳转页码' });
    const pageTotal = h('span', { class: 'reader-page-total' }, ' / 1');
    const prevPageBtn = h('button', { class: 'icon-button', title: '上一页', 'aria-label': '上一页' }, '‹');
    const nextPageBtn = h('button', { class: 'icon-button', title: '下一页', 'aria-label': '下一页' }, '›');
    const syncEl = h('span', { class: 'sync-state' }, '阅读位置自动保存');

    let closed = false;
    let anns = [];
    let curLoc = {};
    let pendingSel = null;
    let rendition = null, book = null;
    let pdfDoc = null, pdfPage = 1, pdfZoom = 0, pdfMode = 'single', pdfRendered = new Set();
    let mobiFrames = [], mobiSections = [], mobiLoaded = 0;
    let toc = Array.isArray(data.toc) ? data.toc.slice() : [];
    let txtView = null, txtParas = [], txtBase = 0, txtTotal = 0, txtGotoLine = null;
    let pptViewer = null;   // PPT 查看器实例（1.9.14：提前声明，applyTheme/refreshChapterInfo 可能早于 PPT 初始化调用）
    // 1.9.3：页面级 __fnbBack 的备份，必须与 close() 同作用域（open() 里赋值、close() 里还原）
    let prevFnbBack = null;
    let activeFormat = String(data.type || '');
    // 1.9.14：按格式声明能力边界——只显示真正生效的设置项/按钮
    //   text=字号/行距等文字排版；layout=版式页签；paper=书页外观；texture=底纹；tone=PDF 亮度对比度；scale=文字缩放条；theme=背景与配色；tts=朗读
    const CAP = (() => {
      // 1.9.15：新增 wake=保持屏幕常亮是否可真正生效（需浏览器 Wake Lock API，且内容不是 iframe —— 整页 iframe 拿不到用户激活，申请不到）
      const base = { text: false, layout: false, paper: false, texture: false, tone: false, scale: false, theme: false, tts: true, wake: true };
      if (activeFormat === 'epub') return Object.assign(base, { text: true, layout: true, texture: true, scale: true, theme: true });
      if (activeFormat === 'pdf') return Object.assign(base, { texture: true, tone: true, theme: true });
      if (activeFormat === 'text') return Object.assign(base, { text: true, layout: true, paper: true, scale: true, theme: true });
      if (activeFormat === 'mobi') return Object.assign(base, { text: true, layout: true, texture: true, scale: true, theme: true });
      if (activeFormat === 'cbz') return Object.assign(base, { texture: true, theme: true, tts: false });
      if (activeFormat === 'ppt-convert') return Object.assign(base, { tts: false, wake: false });
      return Object.assign(base, { tts: false });
    })();
    let wakeLock = null;
    // ---------------- 1.9.15：保持屏幕常亮 ----------------
    // 以前只在切换开关那一刻申请一次：重新打开书、切到别的标签再回来（浏览器会自动释放）都不会重新申请，
    // 「开了常亮却没生效」。现在统一走这里：按 cfg.keepAwake 申请/释放，并监听可见性变化自动补申请。
    async function syncWakeLock(force) {
      if (!('wakeLock' in navigator)) return;
      if (!CAP.wake || !cfg.keepAwake) {
        if (wakeLock) { try { await wakeLock.release(); } catch (_) {} wakeLock = null; }
        return;
      }
      if (document.visibilityState !== 'hidden') { /* visible：正常申请 */ } else return;
      if (!force && wakeLock && !wakeLock.released) return;
      try {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } catch (_) { wakeLock = null; }
    }
    function onWakeVisibility() {
      if (closed) return;
      if (document.visibilityState === 'hidden') return;
      if (CAP.wake && cfg.keepAwake) syncWakeLock(true);
    }
    document.addEventListener('visibilitychange', onWakeVisibility);
    window.addEventListener('pageshow', onWakeVisibility);
    let searchHits = [], searchIdx = -1, searchQuery = '';

    const prev = data.progress || {};
    pdfPage = prev.page || 1;
    if (prev.zoom) pdfZoom = prev.zoom;

    try { anns = (await api(`/books/${b.id}/annotations`)).annotations || []; } catch (_) { anns = []; }

    // ---------------- 主题 ----------------
    // 1.9.14：统一按「模式解析后的有效配色」取色（以前 PDF/MOBI 直接用 cfg.theme，夜间/暖纸/系统模式下颜色不对）
    function effPalette() {
      const mode = resolveThemeMode(cfg);
      const effTheme = mode === 'dark' ? 'ink' : mode === 'warm' ? 'cream' : (isDarkBg(cfg.theme) || cfg.theme === 'cream' || cfg.theme === 'sand' ? 'paper' : cfg.theme);
      return { mode, effTheme, p: presetOf(effTheme) };
    }
    // EPUB 的附加排版（段距/页边距/阅读宽度）由 epub.js themes.default.rules 注入，这里只做覆盖项
    function applyRenditionStyle() {
      if (!rendition) return;
      const p = effPalette().p;
      const fs = clamp(Number(cfg.fontSize) || 19, 12, 42) + 'px';
      const lh = String(clamp(Number(cfg.lineHeight) || 1.9, 1.3, 2.4));
      const ls = (cfg.letterSpacing == null ? 0.012 : cfg.letterSpacing) + 'em';
      const fw = String(cfg.fontWeight || 400);
      const fontCss = (FONTS.find(f => f.id === cfg.font) || FONTS[0]).css;
      try {
        rendition.themes.override('color', p.fg);
        rendition.themes.override('background', 'transparent');
        rendition.themes.fontSize(fs);
        rendition.themes.override('line-height', lh);
        rendition.themes.font(fontCss);
        rendition.themes.override('font-weight', fw);
        rendition.themes.override('letter-spacing', ls);
        // 1.9.14：EPUB 段距 / 页边距 / 阅读宽度（以前对 EPUB 完全不生效）。
        // 用有序的对象规则写入默认主题：epub.js 只注入一次样式表，新章节自动带上。
        const m = clamp(Number(cfg.margin == null ? 36 : cfg.margin), 0, 120);
        const para = (Number(cfg.paraSpace == null ? 0.6 : cfg.paraSpace) * 1.4).toFixed(2) + 'em';
        const w = TEXT_WIDTHS.find(x => x.id === String(cfg.textWidth || 'auto')) || TEXT_WIDTHS[0];
        const maxW = w.id === 'fill' ? null : Math.max(360, w.px - m * 2) + 'px';
        const rules = {
          'html, body': { background: 'transparent !important' },
          'body': {
            'font-family': fontCss + ' !important', 'font-size': fs + ' !important',
            'line-height': lh + ' !important', 'font-weight': fw + ' !important',
            'letter-spacing': ls + ' !important', 'color': p.fg + ' !important',
            'padding-left': m + 'px !important', 'padding-right': m + 'px !important', 'box-sizing': 'border-box !important',
          },
          'body p': { 'margin-top': '0em !important', 'margin-bottom': para + ' !important' },
          'body blockquote, body li, body dd, body dt': { 'margin-bottom': para + ' !important' },
        };
        if (maxW) {
          rules['body > *'] = { 'max-width': maxW + ' !important', 'margin-left': 'auto !important', 'margin-right': 'auto !important' };
          rules['body > div, body > section'] = { 'max-width': maxW + ' !important', 'margin-left': 'auto !important', 'margin-right': 'auto !important' };
        }
        const def = rendition.themes && rendition.themes._themes && rendition.themes._themes.default;
        if (def) def.rules = rules;
        // 已渲染章节：直接补写一个可重复更新的 <style>，并把旧的内联覆盖清干净
        for (const c of (rendition.getContents() || [])) {
          const doc = c && c.document;
          if (!doc || !doc.head) continue;
          let st = doc.getElementById('rd-epub-style');
          if (!st) { st = doc.createElement('style'); st.id = 'rd-epub-style'; doc.head.append(st); }
          st.textContent = serializeRules(rules);
        }
      } catch (_) {}
    }
    function serializeRules(rules) {
      let out = '';
      for (const sel of Object.keys(rules)) {
        const decl = Object.keys(rules[sel]).map(k => `${k}: ${rules[sel][k]};`).join(' ');
        out += `${sel} { ${decl} }\n`;
      }
      return out;
    }
    function applyTheme() {
      const { mode, effTheme, p } = effPalette();
      root.dataset.theme = cfg.theme;
      root.dataset.effTheme = effTheme;
      root.dataset.themeMode = mode;
      root.dataset.texture = cfg.texture || 'none';
      root.classList.remove('theme-light', 'theme-warm', 'theme-dark');
      root.classList.add('theme-' + (['light', 'warm', 'dark'].includes(mode) ? mode : 'light'));
      root.classList.toggle('theme-dark', mode === 'dark');
      root.classList.toggle('theme-warm', mode === 'warm');
      root.dataset.paper = cfg.paperEffect || 'soft';
      root.style.setProperty('--rd-bg', p.bg);
      root.style.setProperty('--rd-fg', p.fg);
      root.style.setProperty('--paper', p.bg);
      root.style.setProperty('--paper-ink', p.fg);
      root.style.setProperty('--rd-fs', cfg.fontSize + 'px');
      root.style.setProperty('--rd-lh', String(cfg.lineHeight));
      root.style.setProperty('--rd-font', (FONTS.find(f => f.id === cfg.font) || FONTS[0]).css);
      root.style.setProperty('--rd-para', cfg.paraSpace + 'em');
      root.style.setProperty('--reading-font', (FONTS.find(f => f.id === cfg.font) || FONTS[0]).css);
      root.style.setProperty('--reading-size', cfg.fontSize + 'px');
      root.style.setProperty('--reading-line', String(cfg.lineHeight));
      root.style.setProperty('--reading-margin', (cfg.margin == null ? 36 : cfg.margin) + 'px');
      root.style.setProperty('--reading-tracking', (cfg.letterSpacing == null ? 0.012 : cfg.letterSpacing) + 'em');
      root.style.setProperty('--reading-weight', String(cfg.fontWeight || 400));
      const w = TEXT_WIDTHS.find(x => x.id === String(cfg.textWidth || 'auto')) || TEXT_WIDTHS[0];
      root.style.setProperty('--reading-measure', w.id === 'fill' ? '100%' : (w.px + 'px'));
      // 1.9.0：PDF/扫描版的亮度与对比度（老扫描件的底色发灰、字发虚，调一下能舒服很多）
      root.style.setProperty('--rd-pdf-b', String(cfg.pdfBright ?? 1));
      root.style.setProperty('--rd-pdf-c', String(cfg.pdfContrast ?? 1));
      // 1.9.14：界面浮层颜色按「主题模式」判定（以前用 cfg.theme，切到夜间/跟随系统时界面浮层还是亮色）
      const uiDark = mode === 'dark' || (mode === 'light' && isDarkBg(effTheme));
      root.style.setProperty('--rd-surface', uiDark ? 'rgba(28,30,34,.96)' : 'rgba(255,255,255,.97)');
      root.style.setProperty('--rd-line', uiDark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.1)');
      root.style.setProperty('--rd-muted', uiDark ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.5)');
      if (rendition) applyRenditionStyle();
      mobiFrames.forEach(decorateFrame);
      if (pdfDoc && pdfMode === 'scroll') relayoutPdf();
      if (pdfDoc && pdfMode === 'single') renderPdfPage().catch(() => {});
      refreshChapterInfo();
    }

    // ---------------- 进度 / 心跳 ----------------
    const saveProgress = p => {
      Object.assign(curLoc, p);
      api(`/progress/${b.id}`, { method: 'POST', body: JSON.stringify(p) }).catch(() => {});
    };
    api('/reading/heartbeat', { method: 'POST', body: JSON.stringify({ bookId: b.id, opened: true, seconds: 0 }) }).catch(() => {});
    let lastBeat = Date.now();
    const beatTimer = setInterval(() => {
      if (closed) return;
      const now = Date.now();
      const sec = Math.min(60, Math.round((now - lastBeat) / 1000));
      lastBeat = now;
      if (sec > 0) api('/reading/heartbeat', { method: 'POST', body: JSON.stringify({ bookId: b.id, seconds: sec }) }).catch(() => {});
    }, 15000);

    // ---------------- 图标 ----------------
    const ICONS = {
      back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
      prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
      next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
      list: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
      ai: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>',
      gear: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
      bookmark: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12v17l-6-4-6 4z"/></svg>',
      volume: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 010 7"/><path d="M19 6a8.5 8.5 0 010 12"/></svg>',
      focus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
      close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
      check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>',
      book: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5z"/><path d="M12 6v13"/></svg>',
      search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
      minus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 12h14"/></svg>',
      plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'
    };
    const iconBtn = (svg, title, onclick, cls) => {
      const btn = h('button', { class: 'icon-button ' + (cls || ''), title, 'aria-label': title, type: 'button', html: svg });
      if (onclick) btn.addEventListener('click', onclick);
      return btn;
    };

    // ---------------- 顶栏 ----------------
    const backBtn = iconBtn(ICONS.back, '返回 (Esc)', () => close());
    const tocBtn = iconBtn(ICONS.list, '阅读导航：目录 / 搜索 / 书签 / 笔记 (T)', () => toggleDrawer(tocPanel));
    const aiBtn = iconBtn(ICONS.ai, '阅读助手（AI）', () => toggleAi());
    const setBtn = iconBtn(ICONS.gear, '排版与背景', () => toggleSheet());
    // 1.9.14：顶栏不再单独放「添加书签」按钮，统一并入「书签与笔记」面板（面板内有「＋ 添加当前页书签」）
    const noteBtn = iconBtn(ICONS.bookmark, '书签与笔记', () => { navTab = 'bookmarks'; toggleDrawer(tocPanel, true); });
    const ttsBtn = iconBtn(ICONS.volume, '朗读 (P)', () => { if (ttsState.active) stopTts(); else startTts(); });
    const fullBtn = iconBtn(ICONS.focus, '沉浸阅读 (F)', toggleFullscreen);

    const identity = h('div', { class: 'reader-identity' },
      titleEl,
      h('span', { class: 'reader-meta' }, subEl, posEl, fmtEl));

    // 中间操作区：上一页/下一页 + 导航 + 书签与笔记 + 朗读 + AI + 设置 + 沉浸
    const actionNav = h('nav', { class: 'reader-actions' },
      h('span', { class: 'reader-pager' },
        iconBtn(ICONS.prev, '上一页 (←)', () => prevPage()),
        iconBtn(ICONS.next, '下一页 (→)', () => nextPage())),
      tocBtn, noteBtn, ttsBtn, aiBtn, setBtn, fullBtn);

    header.append(backBtn, identity, actionNav);
    const restoreBtn = h('button', { class: 'reader-restore-chrome', type: 'button', title: '显示工具栏', onclick: () => root.classList.toggle('chrome-visible') }, '☰ 工具栏');
    const immersProg = h('div', { class: 'reader-immersive-progress' }, h('span', {}));

    // ---------------- 侧栏：导航（目录 / 搜索 / 书签 / 笔记） ----------------
    const tocPanel = h('aside', { class: 'reader-panel toc-panel reader-navigator' });
    const navTabs = h('div', { class: 'reader-nav-tabs' });
    const tocList = h('div', { class: 'rd-drawer-body chapter-list' });
    const searchBox = h('input', { type: 'search', class: 'reader-search-input', placeholder: '输入关键词搜索本书内容', maxlength: '80', 'aria-label': '搜索本书内容' });
    const searchStatus = h('div', { class: 'reader-search-status' });
    const searchResults = h('div', { class: 'chapter-list reader-search-results' });
    const navContent = h('div', { class: 'reader-nav-content' });
    const aiPanel = h('aside', { class: 'reader-panel rd-ai' });
    const annPanel = h('aside', { class: 'reader-panel note-panel rd-ann' });
    const annList = h('div', { class: 'rd-drawer-body' });
    const annCount = h('span', { class: 'rd-badge' }, '');

    let navTab = 'toc';
    const NAV_TABS = [['toc', '目录'], ['search', '搜索'], ['bookmarks', '书签'], ['notes', '笔记']];
    function renderNavTabs() {
      navTabs.innerHTML = '';
      for (const [id, label] of NAV_TABS) {
        navTabs.append(h('button', { type: 'button', 'aria-selected': navTab === id ? 'true' : 'false', class: navTab === id ? 'selected' : '', onclick: () => { navTab = id; renderNavTabs(); renderNavContent(); } }, label));
      }
    }
    function renderNavContent() {
      navContent.innerHTML = '';
      if (navTab === 'toc') {
        renderToc();
        navContent.append(tocList);
      } else if (navTab === 'search') {
        renderSearch();
        navContent.append(searchBox, searchStatus, searchResults);
      } else if (navTab === 'bookmarks' || navTab === 'notes') {
        renderAnnList();
        // 1.9.14：原顶栏「添加书签」并入「书签与笔记」面板
        if (navTab === 'bookmarks') {
          navContent.append(
            h('button', { class: 'btn sm', style: 'width:100%;margin-bottom:10px', onclick: () => addBookmark() }, '＋ 添加当前页书签'),
            annList);
        } else {
          navContent.append(
            annList,
            h('button', { class: 'btn ghost sm', style: 'width:100%;margin-top:10px', onclick: () => addWholeBookNote() }, '＋ 添加整书备注'));
        }
      } else {
        renderAnnList();
        navContent.append(annList);
      }
    }
    function refreshAnnBadge() {
      annCount.textContent = anns.length ? String(anns.length) : '';
      if (navTab === 'bookmarks' || navTab === 'notes') renderNavListOnly();
    }
    function renderNavListOnly() {
      if (navTab !== 'bookmarks' && navTab !== 'notes') return;
      annList.innerHTML = '';
      fillAnnList();
    }
    function addWholeBookNote() {
      const text = prompt('写下整本书的想法：', '');
      if (text == null || !text.trim()) return;
      api(`/books/${b.id}/annotations`, { method: 'POST', body: JSON.stringify({ type: 'note', quote: '', note: text.trim(), pos: Math.round(body.scrollTop) }) })
        .then(r => { anns.push(r.annotation); refreshAnnBadge(); renderNavContent(); }).catch(e => alert(e.message));
    }

    function renderToc() {
      tocList.innerHTML = '';
      const count = tocPanel.querySelector('.rd-toc-count');
      if (count) count.textContent = toc.length ? String(toc.length) : '';
      if (!toc.length) {
        tocList.append(h('div', { class: 'rd-empty' },
          h('p', {}, '这本书还没有目录。'),
          h('button', { class: 'btn sm', onclick: async e => {
            e.target.disabled = true; e.target.textContent = '生成中…';
            try { const r = await api(`/books/${b.id}/toc`, { method: 'POST', body: '{}' }); toc = r.toc || []; renderToc(); }
            catch (err) { alert(err.message); }
            e.target.disabled = false; e.target.textContent = '为本书建立目录';
          } }, '为本书建立目录')));
        return;
      }
      toc.forEach((t) => {
        const item = h('button', { type: 'button', class: 'rd-toc-item lv' + (t.level || 1), onclick: () => { goToc(t); if (window.innerWidth <= 760) toggleDrawer(null, false); } },
          h('span', { class: 'rd-toc-label' }, t.label));
        tocList.append(item);
      });
    }

    function goToc(t) {
      if (rendition) {
        // 目录 href 可能带锚点（c2.xhtml#note1），先带锚点试、找不到再退回章节本身
        const raw = t.href ? String(t.href) : '';
        const bare = raw.split('#')[0];
        const spine = book && book.spine;
        const valid = (c) => {
          try {
            if (!c) return false;
            if (typeof c === 'string' && c.indexOf('/skip/') === 0) return false; // 跳过章节
            if (spine && typeof spine.get === 'function') {
              const it = spine.get(c);
              if (it && (it.linear === false || it.linear === 'no')) return false;
            }
          } catch (_) {}
          return true;
        };
        // 目录里存在「指向非正文节点（如封面/版权页以外、或 spine 标记 linear=no）」的条目时，
        // epub.js 直接报 No Section Found。逐个候选试，且只尝试 spine 里真实存在的 href。
        const candidates = [];
        const push = (c) => { if (c && valid(c) && !candidates.includes(c)) candidates.push(c); };
        if (raw) push(raw);
        if (bare && bare !== raw) push(bare);
        if (t.cfi) push(t.cfi);
        if (t.idx != null && spine) {
          const it = typeof spine.get === 'function' ? spine.get(t.idx) : spine[t.idx];
          if (it && it.href) push(it.href);
        }
        (async () => {
          for (const c of candidates) {
            try { await rendition.display(c); return; } catch (_) {}
          }
          // 最后兜底：按目录顺序在 spine 里的位置直接显示
          try {
            const i = Math.max(0, toc.indexOf(t));
            const it = spine && (typeof spine.get === 'function' ? spine.get(i) : spine[i]);
            if (it && it.href) await rendition.display(it.href);
          } catch (_) {}
        })();
        return;
      }
      if (pdfDoc && t.page) { pdfPage = t.page; if (pdfMode === 'scroll') scrollToPdfPage(t.page); else renderPdfPage(); return; }
      if (txtView && t.line != null) {
        if (txtGotoLine) txtGotoLine(t.line);
        else { const p = txtParas[t.line - txtBase]; if (p) p.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
        return;
      }
    }

    // ---- 书内搜索（「搜索」页签） ----
    function renderSearch() {
      searchStatus.innerHTML = '';
      searchResults.innerHTML = '';
      const q = searchQuery.trim();
      if (!q) { searchStatus.append(h('small', { class: 'muted' }, '按关键词查找本书内容')); return; }
      if (!searchHits.length) { searchStatus.append(h('small', { class: 'muted' }, '没有找到匹配的文字')); return; }
      if (searchHits.length >= 300) searchStatus.append(h('small', { class: 'muted' }, '显示前 300 处命中'));
      searchHits.forEach((hit, i) => {
        const pre = hit.text.slice(Math.max(0, hit.i - 18), hit.i);
        const match = hit.text.slice(hit.i, hit.i + hit.term.length);
        const post = hit.text.slice(hit.i + hit.term.length, hit.i + hit.term.length + 22);
        searchResults.append(h('button', { type: 'button', class: 'rd-toc-item' + (i === searchIdx ? ' on' : ''), onclick: () => { searchIdx = i; goSearchHit(hit); renderSearch(); } },
          h('strong', {}, hit.label),
          h('span', {}, pre, h('mark', {}, match), post)));
      });
    }
    function goSearchHit(hit) {
      if (hit.page && pdfDoc) { pdfPage = hit.page; if (pdfMode === 'scroll') scrollToPdfPage(hit.page); else renderPdfPage(); return; }
      if (hit.line != null && txtGotoLine) { txtGotoLine(hit.line); return; }
      if (hit.cfi && rendition) { rendition.display(hit.cfi); return; }
      if (hit.node) { try { hit.node.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} }
    }
    async function runSearch() {
      const q = searchBox.value.trim();
      searchQuery = q; searchHits = []; searchIdx = -1;
      if (!q) { renderSearch(); return; }
      searchStatus.innerHTML = ''; searchStatus.append(h('small', { class: 'muted' }, '正在搜索…'));
      const term = q.toLowerCase();
      try {
        if (rendition) {
          const all = [];
          const bookObj = book || rendition.book;
          let rendContents = [];
          try { rendContents = rendition.getContents() || []; } catch (_) { rendContents = []; }
          const spine = bookObj.spine || [];
          for (let si = 0; si < spine.length && all.length < 300; si++) {
            const item = typeof spine.get === 'function' ? spine.get(si) : spine[si];
            if (!item) continue;
            try {
              // 章节正文：已经渲染过的章节（rendition 内容）优先，没渲染的用 book.load 拿文档
              let text = '';
              try {
                const el = rendContents[si];
                const d = el && el.document;
                if (d && d.body) text = String(d.body.textContent || '');
              } catch (_) {}
              let doc = null;
              if (!text) {
                try { doc = await bookObj.load(item.href); } catch (_) { doc = null; }
                if (doc && doc.body) text = String(doc.body.textContent || '');
              }
              text = text.replace(/\s+/g, ' ').trim();
              if (!text) continue;
              const lower = text.toLowerCase();
              let idx = lower.indexOf(term);
              while (idx >= 0 && all.length < 300) {
                all.push({ href: item.href, idx, text: text.slice(Math.max(0, idx - 30), idx + term.length + 30).trim(), i: 30, term: q, label: (doc && doc.querySelector && doc.querySelector('h1,h2,h3')) ? doc.querySelector('h1,h2,h3').textContent : '' });
                idx = lower.indexOf(term, idx + term.length);
              }
            } catch (_) {}
          }
          searchHits = all;
          searchResults.innerHTML = '';
          if (!all.length) { renderSearch(); return; }
          searchHits.forEach((hit, i) => {
            searchResults.append(h('button', { type: 'button', class: 'rd-toc-item' + (i === searchIdx ? ' on' : ''), onclick: async () => {
              searchIdx = i;
              goToc(hit);
              renderSearch();
              setTimeout(() => {
                try {
                  const c = rendition.getContents()[0];
                  if (c && c.document) {
                    const walker = c.document.createTreeWalker(c.document.body, NodeFilter.SHOW_TEXT);
                    let n;
                    while ((n = walker.nextNode())) {
                      if ((n.textContent || '').toLowerCase().includes(term)) {
                        const range = c.document.createRange();
                        range.selectNodeContents(n);
                        const sel = c.window.getSelection();
                        sel.removeAllRanges(); sel.addRange(range);
                        n.parentElement.scrollIntoView({ block: 'center' });
                        break;
                      }
                    }
                  }
                } catch (_) {}
              }, 300);
            } }, h('span', {}, (hit.label ? hit.label + ' · ' : '') + hit.text)));
          });
          if (navTab === 'search') searchStatus.innerHTML = '';
          searchStatus.append(h('small', { class: 'muted' }, `找到 ${all.length} 处`));
          return;
        }
        if (pdfDoc) {
          const pages = [];
          for (let p = 1; p <= pdfDoc.numPages && pages.length < 300; p++) {
            const pg = await pdfDoc.getPage(p);
            const tc = await pg.getTextContent();
            const text = (tc.items || []).map(x => x.str || '').join(' ');
            let idx = text.toLowerCase().indexOf(term);
            while (idx >= 0 && pages.length < 300) {
              pages.push({ page: p, text: text.slice(Math.max(0, idx - 30), idx + term.length + 30), i: 30, term: q, label: '第 ' + p + ' 页' });
              idx = text.toLowerCase().indexOf(term, idx + term.length);
            }
          }
          searchHits = pages;
          renderSearch();
          return;
        }
        if (txtView) {
          const hits = [];
          txtParas.forEach(p => {
            const text = p.innerText || '';
            let idx = text.toLowerCase().indexOf(term);
            while (idx >= 0 && hits.length < 300) {
              hits.push({ line: Number(p.getAttribute('data-line')), text, i: idx, term: q, label: '第 ' + p.getAttribute('data-line') + ' 段', node: p });
              idx = text.toLowerCase().indexOf(term, idx + term.length);
            }
          });
          searchHits = hits;
          renderSearch();
          return;
        }
        renderSearch();
      } catch (_) { searchStatus.innerHTML = ''; searchStatus.append(h('small', { class: 'muted' }, '搜索失败，请重试')); }
    }
    let searchTimer = null;
    searchBox.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 300); });

    // ---------------- 侧栏：笔记 ----------------
    function fillAnnList() {
      const types = navTab === 'bookmarks' ? ['bookmark'] : (navTab === 'notes' ? ['note', 'highlight'] : ['bookmark', 'highlight', 'note']);
      if (!anns.length) {
        annList.append(h('div', { class: 'rd-empty' }, h('p', {}, '还没有书签和笔记。'), h('p', { class: 'sm' }, '选中正文可高亮或记笔记。')));
        return;
      }
      const group = { bookmark: '书签', highlight: '高亮', note: '笔记' };
      let shown = 0;
      for (const type of types) {
        const list = anns.filter(a => a.type === type).sort((x, y) => y.createdAt - x.createdAt);
        if (!list.length) continue;
        shown += list.length;
        annList.append(h('div', { class: 'rd-ann-group' }, group[type] + ' · ' + list.length));
        for (const a of list) {
          const del = h('button', { class: 'rd-ann-del', title: '删除', onclick: async e => {
            e.stopPropagation();
            try {
              await api(`/books/${b.id}/annotations/${a.id}`, { method: 'DELETE' });
              anns = anns.filter(x => x.id !== a.id);
              if (rendition && a.cfi) { try { rendition.annotations.remove(a.cfi, 'highlight'); } catch (_) {} }
              refreshAnnBadge(); renderNavContent();
            } catch (err) { alert(err.message); }
          } }, '✕');
          const item = h('div', { class: 'note-item rd-ann-item', onclick: () => jumpTo(a) },
            h('div', { class: 'rd-ann-meta' }, a.page ? `第 ${a.page} 页` : (a.percent != null ? Math.round(a.percent * 100) + '%' : (a.pos != null ? '位置记录' : ''))),
            a.quote ? h('blockquote', { class: 'rd-ann-quote' }, a.quote) : null,
            a.note ? h('p', { class: 'rd-ann-note' }, a.note) : null, del);
          annList.append(item);
        }
      }
      if (!shown) annList.append(h('div', { class: 'rd-empty' }, h('p', {}, '这里还没有内容。')));
    }
    function renderAnnList() { annList.innerHTML = ''; fillAnnList(); }
    function jumpTo(a) {
      if (rendition && a.cfi) { rendition.display(a.cfi); return; }
      if (pdfDoc && a.page) { pdfPage = a.page; if (pdfMode === 'scroll') scrollToPdfPage(a.page); else renderPdfPage(); return; }
      if (a.pos != null) body.scrollTop = a.pos;
    }
    const exportBtn = h('button', { class: 'btn sm ghost' }, '导出笔记');
    exportBtn.addEventListener('click', exportNotes);
    tocPanel.append(
      h('div', { class: 'section-heading' }, h('h2', {}, '阅读导航'), h('span', { class: 'rd-toc-count' }, ''), iconBtn(ICONS.close, '关闭面板', () => toggleDrawer(null, false))),
      navTabs, navContent);
    annPanel.append(
      h('div', { class: 'section-heading' }, h('h2', {}, '书签与笔记'), annCount, h('div', { class: 'rd-grow' }), exportBtn, iconBtn(ICONS.close, '关闭面板', () => toggleDrawer(annPanel, false))),
      annList);

    function exportNotes() {
      if (!anns.length) return alert('还没有书签或笔记');
      const lines = [`# 《${data.title}》 阅读笔记`, '', `- 作者：${b.author || '未知'}`, `- 导出时间：${new Date().toLocaleString('zh-CN')}`, ''];
      const names = { bookmark: '## 书签', highlight: '## 高亮', note: '## 笔记' };
      for (const type of ['bookmark', 'highlight', 'note']) {
        const list = anns.filter(a => a.type === type);
        if (!list.length) continue;
        lines.push(names[type], '');
        for (const a of list.sort((x, y) => x.createdAt - y.createdAt)) {
          lines.push(`- ${new Date(a.createdAt).toLocaleDateString('zh-CN')}${a.page ? `（第 ${a.page} 页）` : ''}`);
          if (a.quote) lines.push(`  > ${a.quote.replace(/\n/g, ' ')}`);
          if (a.note) lines.push(`  ${a.note.replace(/\n/g, ' ')}`);
          lines.push('');
        }
      }
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${data.title}-笔记.md`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    }

    // ---------------- 设置面板（常用 / 版式 / 更多 三页签） ----------------
    const sheet = h('aside', { class: 'reader-panel settings-panel', 'aria-label': '排版与背景' });
    let settingsTab = 'common';
    const sheetBody = h('div', { class: 'settings-body' });
    const settingsTabsBar = h('div', { class: 'reader-tabs' });

    function saveCfgAndApply(patch) {
      Object.assign(cfg, patch);
      saveCfg(cfg);
      applyTheme();
    }

    function labelRow(title, control, hint) {
      return h('label', { class: 'setting-row' }, h('span', { class: 'setting-name' }, title, hint ? h('small', {}, hint) : null), control);
    }
    function rangeRow(title, min, max, step, val, fmt, oninput) {
      const out = h('span', { class: 'setting-val' }, fmt(val));
      const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(val), 'aria-label': title });
      input.addEventListener('input', () => { const v = +input.value; out.textContent = fmt(v); oninput(v); });
      return labelRow(title, h('span', { class: 'setting-range' }, out, input));
    }
    function selectRow(title, opts, val, onchange) {
      const sel = h('select', { 'aria-label': title });
      for (const [v, t] of opts) sel.append(h('option', { value: v }, t));
      sel.value = String(val);
      sel.addEventListener('change', () => onchange(sel.value));
      return labelRow(title, sel);
    }
    function toggleRow(title, checked, onchange) {
      const inp = h('input', { type: 'checkbox' });
      inp.checked = !!checked;
      inp.addEventListener('change', () => onchange(inp.checked));
      return h('label', { class: 'reader-toggle setting-row' }, h('span', { class: 'setting-name' }, title), inp);
    }

    // 顶部缩放条（字号 − 百分比 + 双栏切换），对标 .reader-scale-bar
    const scaleVal = h('output', { class: 'reader-scale-value' }, '');
    const scaleMinus = iconBtn(ICONS.minus, '缩小文字', () => bumpFont(-1));
    const scalePlus = iconBtn(ICONS.plus, '放大文字', () => bumpFont(1));
    const scaleReset = h('button', { class: 'btn sm ghost', type: 'button' }, '恢复默认字号');
    const scaleBar = h('div', { class: 'reader-scale-bar' }, h('span', { class: 'reader-scale-label' }, '文字缩放'), scaleMinus, scaleVal, scalePlus, scaleReset);

    // 1.9.14：按格式显示设置页签——「版式」只在支持文字排版的格式显示；「更多」仅 PDF 时补亮度对比度
    function settingTabsForFormat() {
      const out = [];
      if (CAP.theme || CAP.text || CAP.tone) out.push(['common', '常用']);
      if (CAP.layout) out.push(['layout', '版式']);
      out.push(['more', '更多']);
      return out;
    }
    function renderSettings() {
      const tabs = settingTabsForFormat();
      if (!tabs.some(([id]) => id === settingsTab)) settingsTab = tabs[0][0];
      settingsTabsBar.innerHTML = '';
      for (const [id, label] of tabs) {
        settingsTabsBar.append(h('button', { type: 'button', 'aria-pressed': settingsTab === id ? 'true' : 'false', class: settingsTab === id ? 'selected' : '', onclick: () => { settingsTab = id; renderSettings(); } }, label));
      }
      sheetBody.innerHTML = '';

      if (settingsTab === 'common') {
        let any = false;
        if (CAP.theme) {
          any = true;
          // 书页背景
          const themePicker = h('fieldset', { class: 'reader-theme-picker' }, h('legend', {}, '书页背景'));
          const curMode = cfg.themeMode || 'light';
          for (const t of THEME_MODES) {
            const sw = h('button', { type: 'button', class: 'theme-swatch swatch-' + t.id + (curMode === t.id ? ' active' : ''), 'aria-pressed': curMode === t.id ? 'true' : 'false',
              onclick: () => {
                if (t.preset) { cfg.theme = t.preset; }
                cfg.themeMode = t.id;
                saveCfg(cfg); applyTheme(); renderSettings();
              } }, h('span', { class: 'swatch-ic', html: curMode === t.id ? ICONS.check : ICONS.book }), t.name);
            themePicker.append(sw);
          }
          sheetBody.append(themePicker);
        }

        if (CAP.text) {
          any = true;
          // 排版预设
          const presets = h('div', { class: 'type-presets' });
          for (const p of TYPE_PRESETS) {
            const active = Object.entries(p.cfg).every(([k, v]) => cfg[k] === v);
            presets.append(h('button', { type: 'button', class: active ? 'selected' : '', 'aria-pressed': active ? 'true' : 'false',
              onclick: () => { saveCfgAndApply(p.cfg); renderSettings(); } }, p.name));
          }
          sheetBody.append(h('div', { class: 'reading-section-label' }, '排版预设'), presets);

          sheetBody.append(
            rangeRow('字号', 12, 42, 1, cfg.fontSize, v => v + 'px', v => { cfg.fontSize = v; saveCfg(cfg); applyTheme(); scaleVal.textContent = Math.round(v / 20 * 100) + '%'; }),
            rangeRow('行距', 1.3, 2.4, 0.05, cfg.lineHeight, v => v.toFixed(2) + ' 倍', v => { cfg.lineHeight = v; saveCfg(cfg); applyTheme(); }),
            rangeRow('段距', 0.5, 2, 0.1, cfg.paraSpace, v => v.toFixed(1) + ' 倍', v => { cfg.paraSpace = v; saveCfg(cfg); applyTheme(); })
          );
        }

        if (CAP.theme) {
          // 背景色板
          const bgRow = h('div', { class: 'rd-bg-row' });
          for (const p of BG_PRESETS) {
            bgRow.append(h('button', { type: 'button', class: 'rd-bg' + (cfg.theme === p.id ? ' on' : ''), title: p.name, style: `background:${p.bg};color:${p.fg}`,
              onclick: () => { cfg.theme = p.id; cfg.themeMode = isDarkBg(p.id) ? 'dark' : (p.id === 'cream' || p.id === 'sand' ? 'warm' : 'light'); saveCfg(cfg); applyTheme(); renderSettings(); } }));
          }
          sheetBody.append(h('div', { class: 'rd-sec-sub' }, '更多背景色'), bgRow);
        }
        if (CAP.texture) {
          const txRow = h('div', { class: 'rd-tx-row' });
          for (const t of TEXTURES) {
            txRow.append(h('button', { type: 'button', class: 'rd-tx' + (cfg.texture === t.id ? ' on' : ''), onclick: () => { cfg.texture = t.id; saveCfg(cfg); applyTheme(); renderSettings(); } }, t.name));
          }
          sheetBody.append(h('div', { class: 'rd-sec-sub' }, '底纹'), txRow);
        }
        if (!any) sheetBody.append(h('div', { class: 'rd-empty' }, h('p', {}, '当前格式以原始版式呈现，没有可调整的外观项。')));
      }

      if (settingsTab === 'layout' && CAP.layout) {
        const rows = [];
        rows.push(
          selectRow('字体', FONTS.map(f => [f.id, f.name]), cfg.font, v => { cfg.font = v; saveCfg(cfg); applyTheme(); }),
          selectRow('字重', [['400', '常规'], ['500', '中等'], ['600', '加粗']], cfg.fontWeight || 400, v => { cfg.fontWeight = +v; saveCfg(cfg); applyTheme(); }),
          rangeRow('页边距', 16, 80, 1, cfg.margin == null ? 36 : cfg.margin, v => v + 'px', v => { cfg.margin = v; saveCfg(cfg); applyTheme(); }),
          rangeRow('字距', 0, 0.15, 0.002, cfg.letterSpacing == null ? 0.012 : cfg.letterSpacing, v => (v * 100).toFixed(1) + '%', v => { cfg.letterSpacing = v; saveCfg(cfg); applyTheme(); }),
          selectRow('阅读宽度', TEXT_WIDTHS.map(w => [w.id, w.name]), cfg.textWidth || 'auto', v => { cfg.textWidth = v; saveCfg(cfg); applyTheme(); })
        );
        // 书页外观（纸张阴影）只对 TXT 的白色纸页生效；EPUB/MOBI 是透明底叠在主题底色上，不显示
        if (CAP.paper) rows.push(selectRow('书页外观', PAPER_EFFECTS.map(p => [p.id, p.name]), cfg.paperEffect || 'soft', v => { cfg.paperEffect = v; saveCfg(cfg); applyTheme(); }));
        // 章节提示：按格式显示为可用的提示项（见 refreshChapterInfo）
        if (activeFormat === 'pdf') rows.push(selectRow('提示内容', [['off', '关闭'], ['screens', '当前页码']], cfg.chapterInfo === 'off' ? 'off' : 'screens', v => { cfg.chapterInfo = v; saveCfg(cfg); applyTheme(); refreshChapterInfo(); }));
        else rows.push(selectRow('章节提示', [['off', '关闭'], ['screens', '章节 / 页码']], cfg.chapterInfo === 'off' ? 'off' : 'screens', v => { cfg.chapterInfo = v; saveCfg(cfg); applyTheme(); refreshChapterInfo(); }));
        sheetBody.append(...rows);
      }

      if (settingsTab === 'more') {
        // ---------- 1.9.15：更多页签逐格式核对，只显示该格式真实生效的项 ----------
        // 可翻页的格式（EPUB/PDF/TXT/MOBI/CBZ）：点击左右两侧翻页、左右滑动翻页都真实生效
        //   （EPUB/MOBI 的正文在 iframe 里，1.9.15 起在内容文档内也补绑了监听）
        // PPT：原生查看器自己管翻页（底栏按钮 / 方向键 / 悬浮条），点击与滑动翻页无效 → 不显示
        // 其他（仅下载）：不显示
        const canTurn = ['epub', 'pdf', 'text', 'mobi', 'cbz'].includes(activeFormat);
        let moreAny = false;
        // 保持屏幕常亮：必须由 Wake Lock API 驱动，且整页 iframe（PPT）申请不到 → 只在能生效的格式显示
        if (CAP.wake && 'wakeLock' in navigator) {
          moreAny = true;
          sheetBody.append(toggleRow('保持屏幕常亮', cfg.keepAwake, async on => {
            cfg.keepAwake = on; saveCfg(cfg);
            if (on) {
              await syncWakeLock();
              if (!wakeLock) { cfg.keepAwake = false; saveCfg(cfg); rdToast('当前环境不支持保持常亮'); renderSettings(); }
            } else {
              await syncWakeLock();
            }
          }));
        }
        if (canTurn) {
          moreAny = true;
          sheetBody.append(
            toggleRow('点击左右两侧翻页', cfg.tapToTurn !== false, on => { cfg.tapToTurn = on; saveCfg(cfg); }),
            toggleRow('左右滑动翻页', cfg.swipeToTurn !== false, on => { cfg.swipeToTurn = on; saveCfg(cfg); })
          );
        }
        if (CAP.tone) {
          moreAny = true;
          // PDF 亮度 / 对比度（只在 PDF 显示）
          sheetBody.append(
            h('h3', { class: 'reading-section-label' }, 'PDF 亮度 / 对比度'),
            h('div', { class: 'rd-tone-row' },
              h('span', { class: 'rd-tone-l' }, '亮度'),
              h('input', { type: 'range', min: '0.5', max: '1.8', step: '0.02', class: 'rd-range', value: String(cfg.pdfBright ?? 1), oninput: e => { cfg.pdfBright = +e.target.value; saveCfg(cfg); root.style.setProperty('--rd-pdf-b', String(cfg.pdfBright)); e.target.nextSibling.textContent = Math.round(cfg.pdfBright * 100) + '%'; } }),
              h('span', { class: 'rd-range-v' }, Math.round((cfg.pdfBright ?? 1) * 100) + '%')),
            h('div', { class: 'rd-tone-row' },
              h('span', { class: 'rd-tone-l' }, '对比度'),
              h('input', { type: 'range', min: '0.6', max: '2.2', step: '0.02', class: 'rd-range', value: String(cfg.pdfContrast ?? 1), oninput: e => { cfg.pdfContrast = +e.target.value; saveCfg(cfg); root.style.setProperty('--rd-pdf-c', String(cfg.pdfContrast)); e.target.nextSibling.textContent = Math.round(cfg.pdfContrast * 100) + '%'; } }),
              h('span', { class: 'rd-range-v' }, Math.round((cfg.pdfContrast ?? 1) * 100) + '%')),
            h('button', { type: 'button', class: 'btn ghost sm', onclick: () => { cfg.pdfBright = 1; cfg.pdfContrast = 1; saveCfg(cfg); root.style.setProperty('--rd-pdf-b', '1'); root.style.setProperty('--rd-pdf-c', '1'); renderSettings(); rdToast('已恢复默认'); } }, '恢复默认')
          );
        }
        // 快捷键：按该格式真实可用的键位列出（朗读 P 只在支持朗读的格式显示，文字放大/缩小只在有缩放条的格式显示）
        const ttsKeyOn = CAP.tts && !ttsOffByAdmin;
        const keyItems = [
          ['上一页 / 下一页', '← / →、PageUp / PageDown'],
          ['目录', 'T'],
          ['书签', 'B']
        ];
        if (ttsKeyOn) keyItems.push(['朗读', 'P']);
        if (CAP.scale) keyItems.push(['放大 / 缩小文字', '+ / −']);
        keyItems.push(['沉浸阅读', 'F'], ['退出', 'Esc']);
        const kdl = h('dl', {});
        for (const [k, v] of keyItems) kdl.append(h('dt', {}, k), h('dd', {}, v));
        if (!moreAny) {
          // 没有可生效的外观/行为开关时（理论上只剩「仅下载」格式），明确说明而不是留一片空白
          sheetBody.append(h('div', { class: 'rd-empty', style: 'padding:14px 0 0' }, h('p', {}, '当前格式没有可调整的更多设置。')));
        }
        // 恢复默认设置：把阅读偏好恢复默认，并同步释放/恢复常亮（以前只改配置，屏幕还一直亮着）
        sheetBody.append(
          h('div', { class: 'reader-shortcuts' },
            h('div', { class: 'reading-section-label' }, '快捷键'),
            kdl),
          h('button', { type: 'button', class: 'btn ghost sm', style: 'margin-top:12px', onclick: async () => {
            Object.assign(cfg, DEFAULT_CFG); saveCfg(cfg); applyTheme();
            await syncWakeLock();
            renderSettings(); rdToast('已恢复默认设置');
          } }, '恢复默认设置')
        );
      }
    }

    sheet.append(h('div', { class: 'section-heading' }, settingsTabsBar, iconBtn(ICONS.close, '关闭设置', () => toggleSheet(false))), sheetBody);

    // ---- 底栏/进度公共辅助 ----
    function curPageNo() {
      if (pdfDoc) return pdfPage;
      if (rendition) { const loc = rendition.currentLocation && rendition.currentLocation(); return loc && loc.start ? Math.round((loc.start.percentage || 0) * 100) : 1; }
      if (txtView) return txtTotal ? Math.max(1, Math.min(100, Math.round((firstTxtLine() / txtTotal) * 100) || 1)) : 1;
      if (mobiFrames.length) { const max = Math.max(1, body.scrollHeight - body.clientHeight); return Math.max(1, Math.min(100, Math.round(body.scrollTop / max * 100) + 1)); }
      if (activeFormat === 'cbz') return cbzPageNo();
      if (pptViewer && pptViewer.pages) return Math.max(1, (curLoc.page || prev.page || 1));
      return 1;
    }
    // TXT 当前首行（依据 txtParas 中第一个进入视口的段落）
    function firstTxtLine() {
      if (!txtParas || !txtParas.length) return txtBase || 0;
      const top = body.getBoundingClientRect().top;
      for (let i = 0; i < txtParas.length; i++) {
        if (txtParas[i].getBoundingClientRect().top >= top + 4) return txtBase + i;
      }
      return txtBase + txtParas.length - 1;
    }
    // CBZ 当前第几张图（视口上半部分进入的第一张）
    function cbzPageNo() {
      try {
        const imgs = [...body.querySelectorAll('.rd-imgview img')];
        const top = body.getBoundingClientRect().top + 4;
        for (let i = 0; i < imgs.length; i++) {
          const r = imgs[i].getBoundingClientRect();
          if (r.bottom > top) return i + 1;
        }
        return Math.max(1, imgs.length);
      } catch (_) { return 1; }
    }
    function setPosText(txt) { posEl.textContent = txt || ''; }
    // 1.9.14：章节提示——EPUB 用当前目录条目、TXT 用目录行号、PDF/MOBI/CBZ 用页码；关闭时不改副标题
    function refreshChapterInfo() {
      const mode = cfg.chapterInfo || 'screens';
      if (mode === 'off') {
        if (activeFormat !== 'ppt-convert') subEl.textContent = b.author || '';
        return;
      }
      const author = b.author ? b.author + ' · ' : '';
      if (activeFormat === 'pdf' && pdfDoc) { subEl.textContent = author + '原书第 ' + pdfPage + ' 页'; return; }
      if (activeFormat === 'cbz') { subEl.textContent = author + '第 ' + cbzPageNo() + ' / ' + Math.max(1, data.pages || 0) + ' 幅'; return; }
      if (activeFormat === 'mobi' && mobiFrames.length) {
        const c = aiChapter('', null);
        subEl.textContent = author + (c || ('MOBI · ' + Math.round(body.scrollTop / Math.max(1, body.scrollHeight - body.clientHeight) * 100) + '%'));
        return;
      }
      if (activeFormat === 'ppt-convert' && pptViewer && pptViewer.pages) {
        subEl.textContent = author + '第 ' + Math.max(1, curLoc.page || 1) + ' / ' + pptViewer.pages + ' 页';
        return;
      }
      if (activeFormat === 'text' && txtView) {
        const line = firstTxtLine();
        const c = aiChapter('', line);
        const pct = txtTotal ? Math.round(line / txtTotal * 100) : 0;
        subEl.textContent = author + (c ? c + ' · ' : '') + pct + '%';
        return;
      }
      if (rendition) {
        try {
          const st = (rendition.currentLocation() || {}).start || {};
          const c = aiChapter(st.href, null);
          const pct = Math.round((st.percentage || 0) * 100);
          subEl.textContent = author + (c ? c + ' · ' : '') + pct + '%';
        } catch (_) {}
      }
    }
    function updateFooter(percent, label) {
      const pct = clamp(Math.round(percent || 0), 0, 100);
      footerPct.textContent = pct + '%';
      footerRange.value = String(pct);
      const bar = immersProg.firstChild;
      if (bar) bar.style.width = pct + '%';
      if (label) footerLoc.textContent = label;
    }
    function jumpByPageInput() {
      const n = parseInt(pageInput.value, 10);
      if (!n || n < 1) { pageInput.value = String(curPageNo()); return; }
      if (pdfDoc) { pdfPage = clamp(n, 1, pdfDoc.numPages || 1); if (pdfMode === 'scroll') scrollToPdfPage(pdfPage); else renderPdfPage(); pageInput.blur(); return; }
      if (rendition) {
        try { const pct = clamp(n, 1, 100) / 100; const inv = rendition.book && rendition.book.locations; if (inv && inv.length) rendition.display(inv.cfiFromPercentage(pct)); } catch (_) {}
        pageInput.blur(); return;
      }
      if (txtView && txtTotal) {
        const line = clamp(Math.round((n - 1) / 100 * txtTotal), 0, txtTotal);
        if (txtGotoLine) txtGotoLine(line);
        pageInput.blur(); return;
      }
      if (pptViewer && pptViewer.goTo) { pptViewer.goTo(clamp(n, 1, pptViewer.pages || 1) - 1); pageInput.blur(); return; }
      if (activeFormat === 'cbz') { seekPercent(n); pageInput.blur(); return; }
      if (mobiFrames.length) { body.scrollTop = ((clamp(n, 1, 100) - 1) / 100) * Math.max(1, body.scrollHeight - body.clientHeight); pageInput.blur(); return; }
      pageInput.blur();
    }
    function seekPercent(pct) {
      if (pdfDoc) { pdfPage = clamp(Math.round((pct / 100) * (pdfDoc.numPages || 1)) || 1, 1, pdfDoc.numPages || 1); if (pdfMode === 'scroll') scrollToPdfPage(pdfPage); else renderPdfPage(); return; }
      if (rendition) { try { const inv = rendition.book && rendition.book.locations; if (inv && inv.length) rendition.display(inv.cfiFromPercentage(clamp(pct, 0, 100) / 100)); } catch (_) {} return; }
      if (txtView && txtTotal) { const line = clamp(Math.round((pct / 100) * txtTotal), 0, txtTotal); if (txtGotoLine) txtGotoLine(line); return; }
      if (pptViewer && pptViewer.goTo && pptViewer.pages) { pptViewer.goTo(clamp(Math.round((pct / 100) * (pptViewer.pages - 1)), 0, pptViewer.pages - 1)); return; }
      if (activeFormat === 'cbz') {
        const imgs = [...body.querySelectorAll('.rd-imgview img')];
        const idx = clamp(Math.round((pct / 100) * Math.max(0, imgs.length - 1)), 0, Math.max(0, imgs.length - 1));
        if (imgs[idx]) imgs[idx].scrollIntoView({ block: 'start' });
        return;
      }
      const max = Math.max(1, body.scrollHeight - body.clientHeight);
      body.scrollTop = (pct / 100) * max;
    }

    function bumpFont(d) {
      if (!CAP.scale) return;
      cfg.fontSize = clamp(cfg.fontSize + d, 12, 42);
      saveCfg(cfg); applyTheme();
      scaleVal.textContent = Math.round(cfg.fontSize / 20 * 100) + '%';
      if (sheet.classList.contains('open')) renderSettings();
    }
    function toggleSheet(show) {
      const on = show === undefined ? !sheet.classList.contains('open') : show;
      sheet.classList.toggle('open', on);
      if (on) { closeAllDrawers(); renderSettings(); }
      root.classList.toggle('has-panel', on || document.querySelector('.reader-panel.open'));
    }
    function closeAllDrawers() {
      for (const p of [tocPanel, annPanel, aiPanel]) { if (p) p.classList.remove('open'); }
    }
    function toggleAdv() {}

    // ---------------- 抽屉 ----------------
    function toggleDrawer(panel, show) {
      const panels = [tocPanel, annPanel];
      let any = false;
      for (const p of panels) {
        if (!p) continue;
        const on = p === panel && (show === undefined ? !p.classList.contains('open') : show);
        p.classList.toggle('open', on);
        if (on) any = true;
      }
      // AI 面板与导航/笔记互斥（由 toggleDrawer 统一管理，不再单独判定）
      const aiOpen = panel === aiPanel && (show === undefined ? !aiPanel.classList.contains('open') : show);
      aiPanel.classList.toggle('open', aiOpen);
      if (aiOpen) any = true;
      if (any) { if (panel === tocPanel) { navTab = navTab || 'toc'; renderNavTabs(); renderNavContent(); } if (sheet.classList.contains('open')) toggleSheet(false); }
      root.classList.toggle('has-panel', any || sheet.classList.contains('open'));
      setTimeout(() => { if (pdfDoc) relayoutPdf(); if (rendition) { try { rendition.resize(); } catch (_) {} } }, 260);
    }

    // ---------------- AI 面板 ----------------
    const aiLog = h('div', { class: 'rd-ai-log' });
    const aiInput = h('textarea', { class: 'rd-ai-input', rows: '2', placeholder: '就这本书提问，例如：这一章想表达什么？' });
    const aiQuota = h('span', { class: 'rd-ai-quota' }, '');
    const aiSend = h('button', { class: 'btn sm' }, '发送');
    let aiHistory = [];
    let aiEnabled = false;

    aiPanel.append(
      h('div', { class: 'section-heading' },
        h('h2', {}, '✦ 阅读助手'), aiQuota,
        h('div', { class: 'rd-grow' }),
        iconBtn(ICONS.close, '关闭阅读助手', () => toggleDrawer(aiPanel, false))),
      h('div', { class: 'rd-ai-tip' },
        '会带上书籍信息、当前章节与段落附近的文字（≤1200 字）；这一页没有可提取的文字时改发当前页面截图，不会上传整本书'),
      aiLog,
      h('div', { class: 'rd-ai-foot' },
        h('div', { class: 'rd-ai-tips' },
          h('button', { class: 'rd-chip', onclick: () => askAi('用三句话概括这一页/这一章的内容') }, '概括本页'),
          h('button', { class: 'rd-chip', onclick: () => askAi('这一页里有哪些关键概念？简单解释一下') }, '解释概念'),
          h('button', { class: 'rd-chip', onclick: () => translatePage() }, '翻译本页')),
        aiInput, aiSend)
    );
    aiSend.addEventListener('click', () => askAi(aiInput.value));
    aiInput.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) askAi(aiInput.value); });

    function aiSay(role, text, extra) {
      const row = h('div', { class: 'rd-ai-msg ' + role },
        h('div', { class: 'rd-ai-who' }, role === 'user' ? '我' : (role === 'ai' ? '助手' : '提示')),
        h('div', { class: 'rd-ai-text' }, text));
      if (extra) row.append(h('div', { class: 'rd-ai-extra' }, extra));
      aiLog.append(row);
      aiLog.scrollTop = aiLog.scrollHeight;
      return row;
    }

    const AI_CTX_LIMIT = 1200; // 只发送当前位置片段，绝不上传整本书
    const clipCtx = t => String(t || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, AI_CTX_LIMIT);

    // 目录里按当前 href（EPUB）或行号（TXT）找章节名
    function aiChapter(href, line) {
      try {
        if (href) {
          const h = String(href).split('#')[0];
          let hit = '';
          toc.forEach(t => {
            const th = String(t.href || '').split('#')[0];
            if (!th) return;
            if (th === h || h.endsWith('/' + th) || th.endsWith('/' + h)) hit = t.label;
          });
          if (hit) return hit;
        }
        if (line != null && Number.isFinite(Number(line))) {
          let hit = '';
          toc.forEach(t => { const l = Number(t.line); if (Number.isFinite(l) && l <= Number(line)) hit = t.label; });
          if (hit) return hit;
        }
      } catch (_) {}
      return '';
    }

    // PDF 内置大纲 → 当前页所属章节
    async function aiPdfChapter(n) {
      try {
        const ol = await pdfDoc.getOutline();
        if (!ol || !ol.length) return '';
        let best = '';
        for (const it of ol) {
          let pgNo = 0;
          try {
            if (typeof it.dest === 'string') {
              const d = await pdfDoc.getDestination(it.dest);
              if (d && d[0]) pgNo = (await pdfDoc.getPageIndex(d[0])) + 1;
            } else if (Array.isArray(it.dest) && it.dest.length) {
              pgNo = (await pdfDoc.getPageIndex(it.dest[0])) + 1;
            }
          } catch (_) {}
          if (pgNo && pgNo <= n) best = it.title || best;
        }
        return best;
      } catch (_) { return ''; }
    }

    /**
     * 1.9.5：定位当前阅读位置，返回 { context, chapter, paragraph, page }
     * context 过短说明这一页没有文字层（扫描版 PDF / 漫画 / 图片页），调用方应改发截图。
     */
    async function aiLocate() {
      const out = { context: '', chapter: '', paragraph: null, page: null };
      try {
        if (rendition) {
          const contents = rendition.getContents()[0];
          const doc = contents && contents.document;
          const st = (rendition.currentLocation() || {}).start || {};
          out.chapter = aiChapter(st.href);
          if (doc && doc.body) {
            // 当前视口里的第一个段落 → 段落序号 + 附近几段（比整页 innerText 更贴合「我看到的这段」）
            const nodes = [...doc.body.querySelectorAll('p,li,blockquote,dd,dt,h1,h2,h3,h4,h5,h6,pre')]
              .filter(n => (n.textContent || '').trim().length > 1);
            if (nodes.length) {
              let idx = nodes.findIndex(n => n.getBoundingClientRect().bottom > 0);
              if (idx < 0) idx = 0;
              out.paragraph = idx + 1;
              out.context = clipCtx(nodes.slice(Math.max(0, idx - 1), idx + 6).map(n => n.textContent.trim()).join('\n'));
            }
            if (!out.context) out.context = clipCtx(doc.body.innerText);
          }
          return out;
        }
        if (pdfDoc) {
          out.page = pdfPage;
          const parts = [];
          for (let p = pdfPage; p < pdfPage + 2 && p <= pdfDoc.numPages; p++) {
            try {
              const pg = await pdfDoc.getPage(p);
              const tc = await pg.getTextContent();
              parts.push(tc.items.map(i => i.str).join(' '));
            } catch (_) {}
          }
          out.context = clipCtx(parts.join('\n').replace(/\s+/g, ' '));
          out.chapter = await aiPdfChapter(pdfPage);
          return out;
        }
        if (txtView) {
          const idx = Math.max(0, txtParas.findIndex(p => p.getBoundingClientRect().top > 0));
          const abs = txtBase + idx + 1;
          out.paragraph = abs;
          out.context = clipCtx(txtParas.slice(Math.max(0, idx - 1), idx + 10).map(p => p.textContent.trim()).join('\n'));
          out.chapter = aiChapter('', abs);
          return out;
        }
        if (mobiFrames.length) {
          const vis = mobiFrames.find(f => {
            try { const r = f.getBoundingClientRect(); return r.bottom > 0 && r.top < (window.innerHeight || 800); } catch (_) { return false; }
          }) || mobiFrames[0];
          try { out.context = clipCtx(vis.contentDocument.body.innerText); } catch (_) {}
          if (!out.context && body.innerText) out.context = clipCtx(body.innerText);
          return out;
        }
        // 其它（docx 片段、图片版降级等）：先抓容器文字
        if (body.innerText) out.context = clipCtx(body.innerText);
      } catch (_) {}
      return out;
    }

    // ---- 定位不到文字时：把当前页面截成一张图（只截一页，≤1280px 宽，JPEG） ----
    const SHOT_MAX_W = 1280;
    function canvasToShot(cv) {
      try {
        if (!cv || !cv.width || !cv.height) return '';
        const scale = Math.min(1, SHOT_MAX_W / cv.width);
        const c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(cv.width * scale));
        c2.height = Math.max(1, Math.round(cv.height * scale));
        const cx = c2.getContext('2d');
        cx.fillStyle = '#fff';
        cx.fillRect(0, 0, c2.width, c2.height);
        cx.drawImage(cv, 0, 0, c2.width, c2.height);
        return c2.toDataURL('image/jpeg', 0.72);
      } catch (_) { return ''; }
    }
    function imgToShot(img) {
      try {
        const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) return '';
        const scale = Math.min(1, SHOT_MAX_W / w);
        const c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(w * scale));
        c2.height = Math.max(1, Math.round(h * scale));
        c2.getContext('2d').drawImage(img, 0, 0, c2.width, c2.height);
        return c2.toDataURL('image/jpeg', 0.72);
      } catch (_) { return ''; }
    }
    async function svgToShot(svg) {
      try {
        const vb = svg.viewBox && svg.viewBox.baseVal;
        const w = (vb && vb.width) || svg.clientWidth || 960;
        const h = (vb && vb.height) || svg.clientHeight || 540;
        const clone = svg.cloneNode(true);
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', String(w));
        clone.setAttribute('height', String(h));
        const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
        const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        const scale = Math.min(1, SHOT_MAX_W / w);
        const c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(w * scale));
        c2.height = Math.max(1, Math.round(h * scale));
        const cx = c2.getContext('2d');
        cx.fillStyle = '#fff';
        cx.fillRect(0, 0, c2.width, c2.height);
        cx.drawImage(im, 0, 0, c2.width, c2.height);
        return c2.toDataURL('image/jpeg', 0.75);
      } catch (_) { return ''; }
    }
    async function capturePageImage() {
      try {
        // PDF：当前页 canvas（滚动模式带 data-page，单页模式取第一块）
        if (pdfDoc) {
          const cv = body.querySelector(`canvas.rd-page[data-page="${pdfPage}"]`) || body.querySelector('canvas.rd-page');
          const shot = canvasToShot(cv);
          if (shot) return shot;
        }
        // PPT：当前页是 SVG，先栅格化（视觉模型不认 SVG）
        const svg = body.querySelector('.ppv-page svg') || body.querySelector('svg');
        if (svg) {
          const shot = await svgToShot(svg);
          if (shot) return shot;
        }
        // 漫画 / 图片页：取视口里那张图
        const imgs = [...body.querySelectorAll('img')].filter(im => {
          try { const r = im.getBoundingClientRect(); return r.bottom > 0 && r.top < (window.innerHeight || 800) && r.width > 120; } catch (_) { return false; }
        });
        if (imgs.length) {
          const shot = imgToShot(imgs[0]);
          if (shot) return shot;
        }
      } catch (_) {}
      return '';
    }

    // 翻译等只需要纯文字的调用方
    async function aiContext() { const l = await aiLocate(); return l.context || ''; }

    async function askAi(q) {
      q = String(q || '').trim();
      if (!q) return;
      if (!aiEnabled) { aiSay('sys', '管理员尚未开启 AI 阅读助手。可在「管理后台 → AI 设置」中配置接口后使用。'); return; }
      aiSay('user', q);
      aiInput.value = '';
      const thinking = aiSay('ai', '思考中…');
      thinking.classList.add('thinking');
      try {
        const loc = await aiLocate();
        const payload = {
          bookId: b.id, question: q,
          context: (loc.context || '').slice(0, AI_CTX_LIMIT),
          history: aiHistory.slice(-4)
        };
        if (loc.chapter) payload.chapter = String(loc.chapter).slice(0, 100);
        if (loc.page) payload.page = loc.page;
        if (loc.paragraph) payload.paragraph = loc.paragraph;
        // 1.9.5：定位不到正文（扫描版 PDF / 漫画 / 图片页）→ 改发当前页面截图
        if (!payload.context || payload.context.length < 24) {
          const shot = await capturePageImage();
          if (shot) {
            payload.image = shot;
            aiSay('sys', '这一页没有可提取的文字，已把当前页面截图发给 AI（只发这一页）。');
          }
        }
        const r = await api('/ai/ask', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        thinking.remove();
        if (r.refused) {
          aiSay('sys', r.answer);
        } else {
          aiSay('ai', r.answer);
          aiHistory.push({ role: 'user', content: q }, { role: 'assistant', content: r.answer });
          if (r.quota) aiQuota.textContent = `今日 ${r.quota.left}/${r.quota.limit}`;
        }
      } catch (e) {
        thinking.remove();
        aiSay('sys', e.message);
      }
    }

    async function translatePage() {
      if (!aiEnabled) { aiSay('sys', '管理员尚未开启 AI 功能。'); return; }
      const ctx = await aiContext();
      if (!ctx) return aiSay('sys', '当前页面没有可提取的文字（可能是扫描件或图片）。');
      const row = aiSay('user', '翻译本页');
      const thinking = aiSay('ai', '翻译中…');
      try {
        const r = await api('/ai/translate', { method: 'POST', body: JSON.stringify({ text: ctx.slice(0, 1500), target: 'zh' }) });
        thinking.remove();
        aiSay('ai', r.text);
        if (r.quota) aiQuota.textContent = `今日 ${r.quota.left}/${r.quota.limit}`;
      } catch (e) { thinking.remove(); aiSay('sys', e.message); }
    }

    // ---------------- 轻提示 ----------------
    function rdToast(msg) {
      const t = h('div', { class: 'rd-toast' }, msg);
      root.append(t);
      setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, 1900);
    }

    /**
     * 禁止打开书籍内部指向外部网站的链接（1.5.0）
     * 只放行书内相对跳转（如 chapter3.xhtml#sec2）与页内锚点；http/https、mailto、tel、
     * javascript: 等一律拦截，避免读者在阅读器里被带到站外页面。
     */
    function guardExternalLinks(doc) {
      if (!doc || doc.__fbLinkGuard) return;
      doc.__fbLinkGuard = true;
      const block = e => {
        const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        const href = String(a.getAttribute('href') || '').trim();
        if (!href || href.startsWith('#')) return;
        const external = /^(?:https?:)?\/\//i.test(href) || /^[a-z][a-z0-9+.-]*:/i.test(href);
        if (!external) return;   // 书内相对链接交给 epub.js 自己处理
        e.preventDefault();
        e.stopPropagation();
        rdToast('已禁止打开外部链接');
      };
      doc.addEventListener('click', block, true);
      doc.addEventListener('auxclick', block, true);
    }

    // ---------------- 选区工具条 ----------------
    const selBar = h('div', { class: 'rd-sel' });
    selBar.style.display = 'none';
    const selTextEl = h('span', { class: 'rd-sel-text' }, '');
    let selTranslating = false;
    function showSel(text, extra) {
      pendingSel = Object.assign({ text }, extra || {});
      selTextEl.textContent = '“' + text.slice(0, 28) + (text.length > 28 ? '…' : '') + '”';
      selBar.style.display = '';
      clearTimeout(showSel._t);
      showSel._t = setTimeout(() => { selBar.style.display = 'none'; }, 9000);
    }
    const doHighlight = async () => {
      if (!pendingSel) return;
      try {
        const r = await api(`/books/${b.id}/annotations`, {
          method: 'POST',
          body: JSON.stringify({ type: 'highlight', cfi: pendingSel.cfi, page: pendingSel.page, pos: pendingSel.pos, quote: pendingSel.text, color: '#fde68a' })
        });
        anns.push(r.annotation); refreshAnnBadge(); renderAnnList();
        if (rendition && pendingSel.cfi) applyEpubHighlight(r.annotation);
      } catch (e) { alert(e.message); }
      pendingSel = null; selBar.style.display = 'none';
    };
    const doNote = async () => {
      if (!pendingSel) return;
      const note = prompt('写下你的想法：', '');
      if (note === null) return;
      try {
        const r = await api(`/books/${b.id}/annotations`, {
          method: 'POST',
          body: JSON.stringify({ type: note.trim() ? 'note' : 'highlight', cfi: pendingSel.cfi, page: pendingSel.page, pos: pendingSel.pos, quote: pendingSel.text, note: note.trim(), color: '#fde68a' })
        });
        anns.push(r.annotation); refreshAnnBadge(); renderAnnList();
        if (rendition && pendingSel.cfi) applyEpubHighlight(r.annotation);
      } catch (e) { alert(e.message); }
      pendingSel = null; selBar.style.display = 'none';
    };
    const doTranslateSel = async () => {
      if (!pendingSel || selTranslating) return;
      if (!aiEnabled) return alert('管理员尚未开启 AI 功能');
      selTranslating = true;
      const text = pendingSel.text;
      toggleDrawer(aiPanel, true);
      aiSay('user', '翻译：' + text.slice(0, 40));
      const thinking = aiSay('ai', '翻译中…');
      try {
        const r = await api('/ai/translate', { method: 'POST', body: JSON.stringify({ text: text.slice(0, 1500), target: 'zh' }) });
        thinking.remove();
        aiSay('ai', r.text);
      } catch (e) { thinking.remove(); aiSay('sys', e.message); }
      selTranslating = false;
      selBar.style.display = 'none';
    };
    selBar.append(selTextEl,
      h('button', { class: 'rd-sel-btn', onclick: doHighlight }, '高亮'),
      h('button', { class: 'rd-sel-btn', onclick: doNote }, '笔记'),
      h('button', { class: 'rd-sel-btn', onclick: doTranslateSel }, '翻译'),
      h('button', { class: 'rd-sel-btn', onclick: () => { const t = pendingSel && pendingSel.text; selBar.style.display = 'none'; if (t) { toggleDrawer(aiPanel, true); askAi('请解释这段话的意思：「' + t.slice(0, 120) + '」'); } } }, 'AI 解释'));

    function applyEpubHighlight(a) {
      try { rendition.annotations.highlight(a.cfi, { id: a.id }, null, 'user-hl', { fill: a.color || '#fde68a', 'fill-opacity': '0.45' }); } catch (_) {}
    }

    // ---------------- TTS ----------------
    const ttsBar = h('div', { class: 'rd-tts' });
    ttsBar.style.display = 'none';
    const ttsState = {
      active: false, paused: false, chunks: [], idx: 0, audio: null, watchdog: null,
      engine: 'browser', voice: '', voiceName: '', rate: cfg.rate || 1
    };
    const ttsPlay = h('button', { class: 'tts-btn', title: '播放/暂停' }, '⏸');
    const ttsInfo = h('span', { class: 'tts-info' }, '');
    const ttsRateBtn = h('button', { class: 'tts-chip' }, (ttsState.rate).toFixed(1) + '×');
    const ttsModelBtn = h('button', { class: 'tts-chip' }, '本地语音');
    const ttsPrev = h('button', { class: 'tts-btn sm', title: '上一段' }, '⏮');
    const ttsNext = h('button', { class: 'tts-btn sm', title: '下一段' }, '⏭');
    const ttsClose = h('button', { class: 'tts-btn sm', title: '停止' }, '✕');

    ttsBar.append(h('span', { class: 'tts-dot' }), ttsInfo, ttsPrev, ttsPlay, ttsNext, ttsRateBtn, ttsModelBtn, ttsClose);

    async function ttsInit() {
      const en = await api('/tts/config').catch(() => null);
      if (!en) return;
      ttsState.engine = en.engine;
      const map = { browser: '本地语音', openai: '在线语音', azure: 'Azure 语音' };
      ttsModelBtn.textContent = map[en.engine] || en.engine;
      ttsState.voice = (en.models && en.models[0]) || '';
      ttsModelBtn.title = '当前语音引擎：' + en.engine;
    }
    ttsModelBtn.addEventListener('click', async () => {
      const cfgSrv = await api('/tts/config').catch(() => null);
      if (!cfgSrv) { alert('无法获取语音配置'); return; }
      openTtsMenu(cfgSrv);
    });

    // 语音引擎/音色弹出菜单（替代浏览器原生 prompt）
    function openTtsMenu(cfgSrv) {
      const old = document.querySelector('.tts-menu');
      if (old) old.remove();
      const menu = h('div', { class: 'tts-menu' });
      const title = h('div', { class: 'tts-menu-t' }, '语音引擎');
      menu.append(title);
      for (const e of cfgSrv.engines) {
        const row = h('button', { class: 'tts-menu-i' + (e.id === ttsState.engine ? ' on' : '') },
          h('span', { class: 'tts-menu-n' }, e.name),
          e.ready === false ? h('span', { class: 'tts-menu-b' }, '未配置') : null);
        row.addEventListener('click', () => {
          ttsState.engine = e.id;
          ttsModelBtn.textContent = e.name;
          menu.querySelectorAll('.tts-menu-i').forEach(x => x.classList.remove('on'));
          row.classList.add('on');
          if (ttsState.active) { stopTts(); startTts(); }
        });
        menu.append(row);
      }
      if (ttsState.engine === 'browser' && 'speechSynthesis' in window) {
        const voices = (window.speechSynthesis.getVoices() || []).filter(v => /^zh/i.test(v.lang));
        if (voices.length > 1) {
          menu.append(h('div', { class: 'tts-menu-t' }, '系统音色'));
          for (const v of voices.slice(0, 8)) {
            const row = h('button', { class: 'tts-menu-i' + (ttsState.voiceName === v.name ? ' on' : '') }, v.name);
            row.addEventListener('click', () => {
              ttsState.voiceName = v.name;
              menu.querySelectorAll('.tts-menu-i').forEach(x => x.classList.remove('on'));
              row.classList.add('on');
              if (ttsState.active) { stopTts(); startTts(); }
            });
            menu.append(row);
          }
        }
      }
      const close = h('button', { class: 'tts-menu-x' }, '完成');
      close.addEventListener('click', () => menu.remove());
      menu.append(close);
      document.body.append(menu);
      setTimeout(() => document.addEventListener('click', function off(ev) {
        if (!menu.contains(ev.target) && ev.target !== ttsModelBtn) { menu.remove(); document.removeEventListener('click', off); }
      }), 0);
    }

    ttsRateBtn.addEventListener('click', () => {
      const opts = [0.75, 1, 1.25, 1.5, 1.75, 2];
      const i = opts.indexOf(ttsState.rate);
      ttsState.rate = opts[(i + 1) % opts.length];
      ttsRateBtn.textContent = ttsState.rate.toFixed(2).replace(/0$/, '') + '×';
      if (ttsState.engine === 'browser' && window.speechSynthesis.speaking) { window.speechSynthesis.cancel(); speakCurrent(); }
    });
    ttsPlay.addEventListener('click', () => {
      if (!ttsState.active) { startTts(); return; }
      if (ttsState.engine === 'browser') {
        if (ttsState.paused) { window.speechSynthesis.resume(); ttsState.paused = false; ttsPlay.textContent = '⏸'; }
        else { window.speechSynthesis.pause(); ttsState.paused = true; ttsPlay.textContent = '▶'; }
      } else if (ttsState.audio) {
        if (ttsState.audio.paused) { ttsState.audio.play(); ttsPlay.textContent = '⏸'; }
        else { ttsState.audio.pause(); ttsPlay.textContent = '▶'; }
      }
    });
    ttsNext.addEventListener('click', () => { ttsState.idx++; playChunk(); });
    ttsPrev.addEventListener('click', () => { ttsState.idx = Math.max(0, ttsState.idx - 1); playChunk(); });
    ttsClose.addEventListener('click', () => stopTts());

    function ttsChunksFromText(text) {
      const raw = String(text || '').replace(/\r/g, '').split(/\n+/).map(s => s.trim()).filter(Boolean);
      const out = [];
      for (const para of raw) {
        if (para.length <= 110) { out.push(para); continue; }
        const parts = para.split(/(?<=[。！？!?；;…])/);
        let buf = '';
        for (const p of parts) {
          if ((buf + p).length > 110 && buf) { out.push(buf); buf = p; }
          else buf += p;
        }
        if (buf) out.push(buf);
      }
      return out;
    }

    /**
     * 1.9.2：判断一段取到的文字是不是「真正文」。
     * PDF 扫描件的页面上只有图片，但阅读器的翻页按钮、页码、提示语也是文字，
     * 直接整块取进来就会出现「能朗读，但读的是 ◀ ▶ 6/120」这种怪事。
     */
    function meaningfulText(s) {
      let t = String(s || '').replace(/[\s\u3000]+/g, '');
      if (!t) return '';
      // 纯符号 / 页码 / 图标
      if (!/[\u4e00-\u9fa5A-Za-z\u3040-\u30ff\uac00-\ud7af]{2,}/.test(t)) return '';
      // 形如 6/120、第 6 页、- 6 -
      if (/^(第)?\d+(\/\d+)?(页)?$/.test(t)) return '';
      // 去掉只有一两个汉字的碎块（多为 UI 标签）
      if (t.length < 8) return '';
      return String(s).trim();
    }

    // 按当前视图收集正文；返回值带 kind，供 startTts 给出针对性提示
    async function currentPageText() {
      const parts = [];
      const add = t => { const v = meaningfulText(t); if (v) parts.push(v); };
      let kind = '';
      try {
        if (rendition) {
          kind = 'epub';
          const c = rendition.getContents()[0];
          add(c && c.content && c.content.body ? c.content.body.innerText : '');
        } else if (pdfDoc) {
          kind = 'pdf';
          const pg = await pdfDoc.getPage(pdfPage);
          const tc = await pg.getTextContent();
          // 只拼有内容的字符串项；图片页 items 为空 → parts 仍为空 → 走「无文本层」提示
          const pageText = (tc.items || []).map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join('');
          add(pageText);
        } else if (txtView) {
          kind = 'txt';
          // 分块阅读时 txtView 里只有当前一屏附近的段落，先取全部已加载段落
          if (txtParas && txtParas.length) add(txtParas.map(n => n.innerText).join('\n'));
          else add(txtView.innerText);
        } else if (mobiFrames.length) {
          kind = 'mobi';
          const f = mobiFrames[mobiLoaded - 1] || mobiFrames[0];
          try { add(f.contentDocument.body.innerText); } catch (_) {}
        } else if (slideCards.length) {
          kind = 'ppt';
          // PPT：一页里可能多个文本框，逐个取
          const card = slideCards[Math.min(slideIdx, slideCards.length - 1)];
          if (card) add(card.innerText || card.textContent || '');
        }
        // 兜底：正文容器整体取一次（覆盖 cbz 文字页、docx 片段等）
        if (!parts.length && !kind && body) { kind = 'other'; add(body.innerText); }
      } catch (_) {}
      currentPageText.kind = kind;
      return parts.join('\n');
    }

    async function startTts() {
      const text = await currentPageText();
      const kind = currentPageText.kind || '';
      const chunks = ttsChunksFromText(text);
      if (!chunks.length) {
        // 1.9.2：把「为什么没有文字」说清楚——扫描版 PDF / 图片页根本没有文本层，
        // 光说「当前页面没有可朗读的文字」用户会以为是功能坏了。
        let why = '当前页面没有可朗读的文字';
        if (kind === 'pdf') {
          why = '这一页没有文本层（多半是扫描件或图片页），无法朗读。\n可以翻到有文字的页面试试，或用支持 OCR 的版本。';
        } else if (kind === 'ppt') {
          why = '这一页幻灯片里只有图片或图形，没有可朗读的文字。';
        } else if (kind === 'epub') {
          why = '这一页没有可朗读的文字（可能是纯图片排版）。';
        }
        return alert(why);
      }
      ttsState.chunks = chunks;
      ttsState.idx = 0;
      ttsState.active = true;
      ttsState.paused = false;
      ttsBar.style.display = '';
      ttsPlay.textContent = '⏸';
      ttsBtn.classList.add('on');
      playChunk();
    }

    async function playChunk() {
      if (!ttsState.active) return;
      const chunk = ttsState.chunks[ttsState.idx];
      if (chunk == null) return stopTts();
      ttsInfo.textContent = `${ttsState.idx + 1}/${ttsState.chunks.length}`;
      ttsInfo.title = chunk;
      if (ttsState.engine === 'browser') {
        if (!('speechSynthesis' in window)) { alert('浏览器不支持本地语音合成'); return stopTts(); }
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(chunk);
        u.lang = 'zh-CN';
        u.rate = ttsState.rate;
        const voices = window.speechSynthesis.getVoices();
        const v = (ttsState.voiceName && voices.find(x => x.name === ttsState.voiceName)) || voices.find(x => /zh[-_]CN/i.test(x.lang) && x.localService) || voices.find(x => /^zh/i.test(x.lang));
        if (v) u.voice = v;
        u.onend = () => { if (!ttsState.active || ttsState.paused) return; ttsState.idx++; playChunk(); };
        u.onerror = () => { if (ttsState.active) { ttsState.idx++; playChunk(); } };
        window.speechSynthesis.speak(u);
      } else {
        try {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.token },
            body: JSON.stringify({ text: chunk, rate: ttsState.rate, engine: ttsState.engine })
          });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '语音合成失败');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          if (ttsState.audio) { ttsState.audio.pause(); URL.revokeObjectURL(ttsState.audio.src); }
          const audio = new Audio(url);
          ttsState.audio = audio;
          audio.onended = () => { if (ttsState.active) { ttsState.idx++; playChunk(); } };
          await audio.play();
        } catch (e) { alert(e.message); stopTts(); }
      }
    }

    function stopTts() {
      ttsState.active = false;
      try { window.speechSynthesis.cancel(); } catch (_) {}
      if (ttsState.audio) { try { ttsState.audio.pause(); } catch (_) {} }
      ttsBar.style.display = 'none';
      ttsBtn.classList.remove('on');
    }

    // ---------------- 通用操作 ----------------
    async function addBookmark() {
      try {
        const r = await api(`/books/${b.id}/annotations`, {
          method: 'POST',
          body: JSON.stringify({
            type: 'bookmark', cfi: curLoc.cfi, page: pdfDoc ? pdfPage : curLoc.page,
            pos: Math.round(body.scrollTop), quote: (curLoc.percent != null ? Math.round(curLoc.percent * 100) + '%' : '')
          })
        });
        anns.push(r.annotation); refreshAnnBadge(); renderNavContent();
        rdToast('已添加书签');
        return r.annotation;
      } catch (e) { alert(e.message); }
    }

    function toggleFullscreen() {
      root.classList.toggle('immersive');
      root.classList.toggle('chrome-visible', root.classList.contains('immersive'));
      if (!root.classList.contains('immersive')) {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      } else {
        if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
      }
      setTimeout(() => { if (pdfDoc) relayoutPdf(); if (rendition) try { rendition.resize(); } catch (_) {} }, 300);
    }

    function close(fromHistory) {
      if (closed) return;
      closed = true;
      liveClose = null;
      clearInterval(beatTimer);
      const sec = Math.min(180, Math.round((Date.now() - lastBeat) / 1000));
      if (sec >= 3) {
        try {
          // 1.7.0：写操作不再把令牌拼进 URL，改用带 Authorization 的 keepalive 请求
          fetch('/api/reading/heartbeat', {
            method: 'POST', keepalive: true,
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.token },
            body: JSON.stringify({ bookId: b.id, seconds: sec })
          }).catch(() => {});
        } catch (_) {
          try {
            navigator.sendBeacon(`/api/reading/heartbeat?token=${encodeURIComponent(state.token)}`,
              new Blob([JSON.stringify({ bookId: b.id, seconds: sec })], { type: 'application/json' }));
          } catch (_) {}
        }
      }
      stopTts();
      try { if (wakeLock) wakeLock.release(); } catch (_) {}
      wakeLock = null;
      // 1.9.3：destroy 系列各自 try 包住，但**绝不能因为某一项报错就跳过后面的移除**。
      // 之前的 ReferenceError 就发生在 root.remove() 之前，结果外框留在屏幕上、内容已被清空、页面卡死。
      try { if (rendition) rendition.destroy(); } catch (_) {}
      try { if (pdfDoc) pdfDoc.destroy(); } catch (_) {}
      try { if (book) book.destroy && book.destroy(); } catch (_) {}
      try { if (pptViewer) pptViewer.destroy(); } catch (_) {}
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (_) {}
      if (fitOnResize) {
        try {
          window.removeEventListener('resize', fitOnResize);
          window.removeEventListener('orientationchange', fitOnResize);
        } catch (_) {}
        fitOnResize = null;
      }
      try { window.removeEventListener('hashchange', onHashChange); } catch (_) {}
      try { window.removeEventListener('popstate', onPopState); } catch (_) {}
      // 1.9.2：阅读器关闭后要「还原」页面级的返回处理器，而不是留个 null——
      // 以前这里置 null，APP 返回键就退化成 web.goBack()，于是变成回「上一个页面」而不是「上一层」。
      try { if (prevFnbBack) window.__fnbBack = prevFnbBack; } catch (_) {}
      // ---- 以下三步是「一定要执行」的收尾：移除外框、清掉残留工具条、恢复页面滚动 ----
      try { root.remove(); } catch (_) {}
      root.style.display = 'none';   // 万一 remove 因宿主环境异常失败，至少别挡住下层页面
      try { document.querySelectorAll('.ppv-hud, .rd-pdfbar, .rd-tts').forEach(n => n.remove()); } catch (_) {}
      document.body.style.overflow = '';
      try { document.removeEventListener('visibilitychange', onWakeVisibility); } catch (_) {}
      try { window.removeEventListener('pageshow', onWakeVisibility); } catch (_) {}
      try { document.removeEventListener('keydown', onKey); } catch (_) {}
      try { document.removeEventListener('mousedown', onDocDown); } catch (_) {}
      try { window.removeEventListener('resize', onResize); } catch (_) {}
      // 主动关闭（不是按返回触发的）时，把刚才压的那条历史记录弹掉，
      // 否则遥控器再按返回会「原地不动」看着像失灵。
      // 注意：如果 hash 已经变了（用户是点了别处导航进来的），就不要再 back 了，否则会来回跳。
      if (pushed) {
        pushed = false;
        if (!fromHistory && location.hash === openHash) {
          histPushed = false;
          try { history.back(); } catch (_) {}
        }
      }
      opening = false;
    }
    liveClose = close;

    function onKey(e) {
      const k = e.key;
      if (k === 'Escape') {
        if (tocPanel.classList.contains('open') || annPanel.classList.contains('open') || aiPanel.classList.contains('open')) { try { e.preventDefault(); } catch (_) {} return toggleDrawer(null, false); }
        if (sheet.classList.contains('open')) return toggleSheet(false);
        close(); return;
      }
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (k === 't' || k === 'T') return toggleDrawer(tocPanel);
      if (k === 'b' || k === 'B') return addBookmark();
      if (k === 'f' || k === 'F') return toggleFullscreen();
      if (k === 'p' || k === 'P') { if (CAP.tts && !(state.site && state.site.tts && state.site.tts.enabled === false)) { if (ttsState.active) stopTts(); else startTts(); } return; }
      if (k === '+' || k === '=') { bumpFont(1); return; }
      if (k === '-') { bumpFont(-1); return; }
      // 1.9.0：TV 端方向键交给遥控器空间导航（用来在页码/缩放这些控件之间移动焦点），
      // 不再同时翻页——以前按一下方向键既挪高亮又翻一页，调页码时会连续跳好几页。
      // 例外：沉浸态下按「↑」先把顶栏叫出来，否则电视上找不到任何控件。
      if (window.__FNB_TV__ && k === 'ArrowUp' && root.classList.contains('immersive')) {
        root.classList.remove('immersive');
        return;
      }
      if (window.__FNB_TV__ && (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowUp' || k === 'ArrowDown')) return;
      if (k === 'ArrowRight' || k === 'PageDown') { nextPage(); return; }
      if (k === 'ArrowLeft' || k === 'PageUp') { prevPage(); return; }
    }
    function nextPage() {
      setImmersiveHint();
      if (rendition) return rendition.next();
      if (pdfDoc) {
        if (pdfMode === 'single' && pdfPage < pdfDoc.numPages) { pdfPage++; renderPdfPage(); }
        else if (pdfMode === 'scroll' && pdfPage < pdfDoc.numPages) { pdfPage = Math.min(pdfDoc.numPages, pdfPage + 1); scrollToPdfPage(pdfPage); }
        else if (pdfMode === 'spread' && pdfPage + 1 < pdfDoc.numPages) { pdfPage = Math.min(pdfDoc.numPages, pdfPage + 2); renderPdfPage(); }
        return;
      }
      // 1.9.14：PPT 用 goTo（0 基）；以前传的是 curLoc.page 导致翻到同一页/越界
      if (pptViewer && pptViewer.goTo) {
        const cur = Math.max(0, (curLoc.page || 1) - 1);
        try { pptViewer.goTo(Math.min((pptViewer.pages || 1) - 1, cur + 1)); } catch (_) {}
        return;
      }
      if (activeFormat === 'cbz') { stepCbzPage(1); return; }
      if (mobiFrames.length) {
        body.scrollTop = body.scrollTop + body.clientHeight * 0.9;
        return;
      }
      body.scrollTop = body.scrollTop + body.clientHeight * 0.9;
    }
    function prevPage() {
      if (rendition) return rendition.prev();
      if (pdfDoc) {
        if (pdfMode === 'single' && pdfPage > 1) { pdfPage--; renderPdfPage(); }
        else if (pdfMode === 'scroll' && pdfPage > 1) { pdfPage = Math.max(1, pdfPage - 1); scrollToPdfPage(pdfPage); }
        else if (pdfMode === 'spread' && pdfPage > 1) { pdfPage = Math.max(1, pdfPage - 2); renderPdfPage(); }
        return;
      }
      if (pptViewer && pptViewer.goTo) {
        const cur = Math.max(0, (curLoc.page || 1) - 1);
        try { pptViewer.goTo(Math.max(0, cur - 1)); } catch (_) {}
        return;
      }
      if (activeFormat === 'cbz') { stepCbzPage(-1); return; }
      body.scrollTop = body.scrollTop - body.clientHeight * 0.9;
    }
    // CBZ 逐图翻页：按当前所在图片序号 ±1 对齐到图片顶部
    function stepCbzPage(d) {
      try {
        const imgs = [...body.querySelectorAll('.rd-imgview img')];
        if (!imgs.length) return;
        const cur = cbzPageNo() - 1;
        const idx = clamp(cur + d, 0, imgs.length - 1);
        imgs[idx].scrollIntoView({ block: 'start', behavior: 'smooth' });
      } catch (_) {}
    }
    function setImmersiveHint() { /* 预留：翻页时的沉浸提示 */ }

    let resizeT = null;
    function onResize() {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => {
        if (closed) return;
        if (rendition) { try { rendition.resize(); } catch (_) {} }
        if (pdfDoc) relayoutPdf();
        syncChromeSpace();
        mobiFrames.forEach(f => { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 8) + 'px'; } catch (_) {} });
      }, 220);
    }
    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKey);

    // ================= 1.8.4：视口自检 =================
    // 老 WebView（电视、旧盒子）不支持 position:fixed 的 inset 简写时，.reader 会退化成
    // 普通块级元素被排到页面底部：正文一片空白，只有内部的 fixed 页码条还飘在屏幕上。
    // 这里打开后立刻量一次尺寸，发现没铺满就强制用内联样式兜住。
    let fitOnResize = null;
    let fittedOnce = false;
    function ensureViewport() {
      const fit = () => {
        if (closed || !root.isConnected) return;
        const vw = window.innerWidth || document.documentElement.clientWidth || 0;
        const vh = window.innerHeight || document.documentElement.clientHeight || 0;
        if (!vw || !vh) return;
        const r = root.getBoundingClientRect();
        // 已经铺满就什么都不做。注意：不能把之前写上的内联样式收回去，
        // 收回后在老 WebView 上会立刻再次塌掉，然后又被这里判成「坏了」，来回抖。
        const broken = r.width < vw * 0.9 || r.height < vh * 0.7 || r.top > 4 || r.left > 4;
        if (broken) {
          root.style.position = 'fixed';
          root.style.top = '0';
          root.style.left = '0';
          root.style.width = vw + 'px';
          root.style.height = vh + 'px';
          root.style.zIndex = '2147483000';
          root.style.display = 'flex';
          root.style.flexDirection = 'column';
          // 铺满之后要有一次 resize 通知：PDF/PPT 的缩放是挂载那一刻按容器宽度算的，
          // 那时容器还是 0 宽，不重算就会显示成很小一张。
          if (!fittedOnce) {
            fittedOnce = true;
            setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch (_) {} }, 80);
          }
        }
        // 正文区再兜一层：父级有了确定高度后 flex:1 一般就够，这里只在它仍近于 0 时动
        if (body.getBoundingClientRect().height < 80) {
          body.style.height = Math.max(120, vh - (header.offsetHeight || 56) - (footer.offsetHeight || 70)) + 'px';
        }
      };
      fit();
      requestAnimationFrame(fit);
      setTimeout(fit, 60);
      setTimeout(fit, 320);
      setTimeout(fit, 1200);
      fitOnResize = fit;
      window.addEventListener('resize', fitOnResize);
      window.addEventListener('orientationchange', fitOnResize);
      // 供客户端返回键判断「网页里是否还有一层要关」
      // 1.9.2：记住页面级的返回处理器，关闭时还原（否则 APP 返回键会退化成浏览历史）
      // 1.9.3：这里必须写在外层变量上（见 prevFnbBack 声明处）。
      //   之前用 const 声明在 open() 内部，close() 访问到的是「未定义标识符」，
      //   直接抛 ReferenceError —— 又因为它在 root.remove() 之前，于是出现
      //   「外框还在、内容已被 destroy 清空、页面卡死」的经典 bug。
      prevFnbBack = window.__fnbBack;
      window.__fnbBack = () => {
        if (closed) return false;
        const m = document.querySelector('.modal-mask');
        if (m) return false; // 弹窗自己处理
        close();
        return true;
      };
    }

    // 地址栏/侧栏切换（返回上一层）时把阅读器一起收掉，避免它留在屏幕上不消失
    const openHash = location.hash;
    let pushed = false;
    function onHashChange() {
      if (!closed && location.hash !== openHash) { pushed = false; histPushed = false; close(true); }
    }
    window.addEventListener('hashchange', onHashChange);

    // 压一条同地址的历史记录：电视遥控器按「返回」时先关阅读器，而不是直接退掉详情页
    // 1.9.0：如果上一次的阅读器已经压过一条（例如从版本列表换了一本再打开），复用那一条，
    // 否则点几次就多几条历史，遥控器要按好几次返回才出得去。
    if (!histPushed) {
      try { history.pushState({ fnbReader: 1 }, '', location.href); histPushed = true; } catch (_) {}
    }
    pushed = true;
    function onPopState() {
      if (!closed) { pushed = false; histPushed = false; close(true); }
    }
    window.addEventListener('popstate', onPopState);

    // ================= 渲染各格式 =================
    // 1.9.14：按格式显示/隐藏缩放条、朗读按钮；不支持的入口直接不出现
    if (!CAP.scale) { try { scaleBar.remove(); scaleBar.style.display = 'none'; } catch (_) {} }
    const ttsOffByAdmin = !!(state.site && state.site.tts && state.site.tts.enabled === false);
    if (!CAP.tts || ttsOffByAdmin) ttsBtn.style.display = 'none';
    // 1.9.14：CAP.scale=false 时 scaleBar 已 remove 并隐藏；这里按能力决定是否挂入，避免已移除节点又被 append 回去
    root.append(header, ...(CAP.scale ? [scaleBar] : []), body, footer, tocPanel, annPanel, aiPanel, sheet, selBar, ttsBar, restoreBtn, immersProg);
    document.body.append(root);
    opening = false;   // 已经挂上屏幕，后续允许换书再开（open 会先收掉这一层）

    // ---- 底栏组装 ----
    prevPageBtn.append(document.createRange ? (() => { const d = document.createElement('span'); d.innerHTML = ICONS.prev; return d.firstChild; })() : '');
    nextPageBtn.innerHTML = '';
    nextPageBtn.append((() => { const d = document.createElement('span'); d.innerHTML = ICONS.next; return d.firstChild; })());
    footer.append(
      h('div', { class: 'reader-progress-row' }, footerLoc, footerRange, footerPct),
      h('div', { class: 'reader-footer-row' },
        h('span', { class: 'reader-tap-hint' }, activeFormat === 'ppt-convert' ? '使用下方页码或方向键翻页' : '点击两侧或左右滑动翻页'),
        h('div', { class: 'reader-pagination' },
          prevPageBtn,
          h('form', { class: 'page-jump', onsubmit: e => { e.preventDefault(); jumpByPageInput(); } }, pageInput, pageTotal, h('button', { type: 'submit', class: 'icon-button page-jump-submit', title: '跳转', 'aria-label': '跳转' }, '→')),
          nextPageBtn),
        syncEl));
    prevPageBtn.addEventListener('click', () => prevPage());
    nextPageBtn.addEventListener('click', () => nextPage());
    pageInput.addEventListener('focus', () => pageInput.select());
    pageInput.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); pageInput.value = String(curPageNo()); pageInput.blur(); } });
    footerRange.addEventListener('change', () => seekPercent(+footerRange.value));
    footerRange.addEventListener('input', () => { footerPct.textContent = Math.round(+footerRange.value) + '%'; });

    // ---- 格式标签与副标题 ----
    const FORMAT_LABEL = { epub: 'EPUB', pdf: 'PDF', text: 'TXT/DOC', mobi: 'MOBI', cbz: 'CBZ', 'ppt-convert': (data.ext || 'ppt').toUpperCase(), download: (data.ext || '').toUpperCase() };
    fmtEl.textContent = FORMAT_LABEL[activeFormat] || (data.ext || '').toUpperCase();
    titleEl.textContent = data.title;
    subEl.textContent = b.author || '';

      renderNavTabs();
      renderNavContent();
      // 1.9.14：等这一帧根节点挂上 DOM 后再刷新副标题（章节提示取得到 layout）
      requestAnimationFrame(() => refreshChapterInfo());

    // ---- 键盘/点击翻页与沉浸交互 ----
    // 沉浸阅读：点中间显示工具栏；再点中间收起；点两侧翻页
    const INTERACTIVE_SEL = 'button,input,select,textarea,a,label,[contenteditable],.ppv-hud,.rd-pdfbar,.reader-panel,.reader-header,.reader-footer,.reader-scale-bar,.rd-tts,.rd-sel,.reader-restore-chrome';
    root.addEventListener('click', e => {
      if (!root.classList.contains('immersive')) return;
      if (e.target.closest(INTERACTIVE_SEL)) return;
      if (window.getSelection && String(window.getSelection()).trim()) return;
      // 1.9.15：内容文档（EPUB/MOBI 的 iframe）里点的左右两侧同样算数
      const ds = docTapSide(e);
      if (ds) {
        if (root.classList.contains('chrome-visible') === false) { if (ds > 0) nextPage(); else prevPage(); }
        if (lastDocTap) lastDocTap = null;
        return;
      }
      const r = body.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(1, r.width);
      const side = cfg.tapToTurn !== false && (x < 0.22 || x > 0.78);
      if (!side) root.classList.toggle('chrome-visible');
      else if (root.classList.contains('chrome-visible') === false) { if (x > 0.78) nextPage(); else prevPage(); }
    }, true);
    // 左侧/右侧点击翻页（非沉浸时也支持；不干扰选区与控件）
    body.addEventListener('click', e => {
      if (cfg.tapToTurn === false) return;
      if (window.getSelection && String(window.getSelection()).trim()) return;
      if (e.target.closest && e.target.closest('button,input,select,textarea,a,label,[contenteditable],.ppv-hud,.rd-pdfbar,.reader-panel')) return;
      // 1.9.15：EPUB 的 iframe 在 shadowRoot 里会重定向成 #epub-view 宿主，外层按 body 宽度算左右不准；
      // 内容文档内落点（lastDocTap）优先，其次是直接点到 iframe 时的兜底，最后才是外层坐标
      const ds = docTapSide(e);
      if (ds) { if (lastDocTap) lastDocTap = null; if (ds > 0) nextPage(); else prevPage(); return; }
      if (lastDocTap) lastDocTap = null;
      const r = body.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(1, r.width);
      if (x < 0.28) prevPage();
      else if (x > 0.72) nextPage();
    });
    // 1.9.15：EPUB / MOBI 的正文在 iframe（或 shadow DOM）里，点击与触摸不会冒泡到外层 body，
    // 所以「点击左右两侧翻页」「左右滑动翻页」以前对这两种格式无效。这里给内容文档本身绑同一套逻辑。
    // 位置换算：iframe 覆盖 reader-body 整宽，用 iframe 在窗口里的矩形；
    // epub.js 的连续滚动 manager 把各章 iframe 套在 shadowRoot 容器里，事件重定向后 target 是宿主 #epub-view，需要用重定向元素的矩形。
    let lastDocTap = null;   // { frame, frac, at }：内容文档内最近一次点击的落点（相对正文档宽度的比例）
    function contentDocClick(doc) {
      if (!doc || doc.__rdTapDoc) return;
      doc.__rdTapDoc = true;
      doc.addEventListener('click', e => {
        if (cfg.tapToTurn === false) return;
        const t = e.target;
        if (t && t.closest && t.closest('button,input,select,textarea,a,label,[contenteditable]')) return;
        try { const sel = doc.getSelection ? doc.getSelection() : null; if (sel && String(sel).trim()) return; } catch (_) {}
        try { if (window.getSelection && String(window.getSelection()).trim()) return; } catch (_) {}
        // 用内容文档自身视口的宽度换算左右 28%：即使 iframe 很高、顶边在屏幕外（epub.js 连续滚动）也准确
        const vw = Math.max(1, doc.documentElement ? doc.documentElement.clientWidth : 0);
        const x = e.clientX / vw;
        let frame = null;
        try { frame = doc.defaultView && doc.defaultView.frameElement ? doc.defaultView.frameElement : null; } catch (_) {}
        if (!frame) {
          // epub.js 连续滚动模式下各章 iframe 在 shadowRoot 里，frameElement 取不到：按命中节点往上找 iframe 宿主
          try { const el = t && t.closest ? t.closest('.epub-container, .epub-view, div') : null; frame = el && el.closest ? el.closest('iframe') : null; } catch (_) {}
        }
        const edge = x < 0.28 ? -1 : (x > 0.72 ? 1 : 0);
        if (!edge) return;
        lastDocTap = { frame, frac: x, at: Date.now(), done: false };
        // 普通 iframe（MOBI）里的点击不会冒泡到外层 body，这里直接翻页；
        // epub.js 连续滚动（shadowRoot 重定向）时外层 body 也会收到同一次点击，用 done 标志避免翻两次。
        setTimeout(() => {
          const t = lastDocTap;
          if (!t || t.done || t.at !== lastDocTap.at) return;
          t.done = true;
          if (cfg.tapToTurn === false) return;
          if (edge > 0) nextPage(); else prevPage();
        }, 0);
      });
      attachSwipe(doc);   // 内容文档内的左右滑动翻页（去重标志保证与外层不会重复触发）
    }
    // 判断一次点击是否落在正文左/右两侧（正文档事件与内容文档兜底事件共用）；返回 -1 左侧 / 1 右侧 / 0 中间
    function docTapSide(e) {
      if (cfg.tapToTurn === false) return 0;
      if (lastDocTap && (Date.now() - lastDocTap.at) < 80) {
        const t = lastDocTap;
        if (t.done) return 0;   // 内容文档已处理
        t.done = true;
        if (t.frac < 0.28) return -1;
        if (t.frac > 0.72) return 1;
        return 0;
      }
      // 正文档里直接命中 iframe（事件没有进入内容文档）时的兜底：能拿到 iframe 就按它自己的宽度算
      const t = e && e.target;
      if (t && t.tagName === 'IFRAME') {
        const r = t.getBoundingClientRect();
        if (r.width) {
          const frac = (e.clientX - r.left) / r.width;
          if (frac < 0.28) return -1;
          if (frac > 0.72) return 1;
        }
      }
      return 0;
    }

    // ---- 1.9.0：TV 端打开就进沉浸全屏（按「↑」可以叫出顶栏） ----
    if (window.__FNB_TV__) {
      root.classList.add('immersive');
      try {
        if (!document.fullscreenElement && root.requestFullscreen) {
          const p = root.requestFullscreen();
          if (p && p.catch) p.catch(() => {});
        }
      } catch (_) {}
    }
    // 面板定位用：顶栏/缩放条/底栏实际高度
    function syncChromeSpace() {
      try {
        const top = (header.offsetHeight || 0) + (scaleBar.offsetHeight || 0);
        const bottom = footer.offsetHeight || 0;
        root.style.setProperty('--rd-top-space', top + 'px');
        root.style.setProperty('--rd-bottom-space', bottom + 'px');
      } catch (_) {}
    }
    syncChromeSpace();
    requestAnimationFrame(syncChromeSpace);
    setTimeout(syncChromeSpace, 200);
    ensureViewport();
    applyTheme();
    scaleVal.textContent = Math.round(cfg.fontSize / 20 * 100) + '%';
    scaleReset.addEventListener('click', () => { cfg.fontSize = DEFAULT_CFG.fontSize; cfg.lineHeight = DEFAULT_CFG.lineHeight; cfg.paraSpace = DEFAULT_CFG.paraSpace; saveCfg(cfg); applyTheme(); scaleVal.textContent = Math.round(cfg.fontSize / 20 * 100) + '%'; if (sheet.classList.contains('open')) renderSettings(); });
    // 管理员关闭 TTS 时不显示朗读入口（ttsOffByAdmin 已在渲染前定义，1.9.15 改用外层变量，避免重复声明）
    if (!ttsOffByAdmin && CAP.tts) ttsInit();
    // 1.9.15：打开书就按已保存的「保持屏幕常亮」申请 Wake Lock（以前只在切换开关那一刻申请）
    if (CAP.wake && cfg.keepAwake) syncWakeLock();
    api('/ai/config').then(c => {
      aiEnabled = !!c.enabled;
      aiQuota.textContent = c.quota ? `今日 ${c.quota.left}/${c.quota.limit}` : '';
      if (!aiEnabled) aiBtn.classList.add('off');
    }).catch(() => { aiBtn.classList.add('off'); });

    function toggleAi() {
      toggleDrawer(aiPanel);
      if (!aiLog.childElementCount) {
        aiSay('sys', aiEnabled
          ? '只就当前这本书回答：情节、概念、写作手法与段落翻译。无关问题或过于复杂的请求会被拒绝，且不消耗每日额度。'
          : '管理员尚未开启 AI 功能。开启后即可结合本书上下文答疑与翻译。');
      }
    }
    // 点击面板外收起设置/抽屉
    function onDocDown(e) {
      if (closed) return;
      if (root.contains(e.target) && e.target.closest('.reader-header,.reader-panel,.rd-drawer')) return;
      if (sheet.classList.contains('open')) toggleSheet(false);
      if (tocPanel.classList.contains('open') || annPanel.classList.contains('open') || aiPanel.classList.contains('open')) toggleDrawer(null, false);
    }
    document.addEventListener('mousedown', onDocDown);

    // ---------- EPUB ----------
    let currentCfi = prev.cfi || null;

    async function buildEpub() {
      const view = h('div', { id: 'epub-view', class: 'rd-content' });
      body.append(view);
      view.innerHTML = '';
      book = ePub(data.url, { openAs: 'epub' });
      rendition = book.renderTo(view, {
        width: '100%', height: '100%',
        flow: 'scrolled',
        manager: 'continuous',
        spread: 'none',
        allowScriptedContent: true
      });
      // 书内所有指向外部网站的链接一律拦截（只允许书内章节跳转）
      try { rendition.hooks.content.register(contents => { guardExternalLinks(contents.document); contentDocClick(contents.document); }); } catch (_) {}
      rendition.on('rendered', (section, vw) => { try { guardExternalLinks(vw && vw.document); contentDocClick(vw && vw.document); } catch (_) {} });
      // epub.js 的 continuous scrolled 管理器自己管理滚动，容器必须有确定高度且不能由外层再包一层滚动
      try { view.style.height = '100%'; } catch (_) {}
      // 防御：epub.js 内部（continuous manager 的 next/prev/append）偶尔会用 -1 之类非法目标调用 display()，
      // spine.get(-1) 为空 → 未捕获的 "No Section Found" 拒绝。这里拦截非法目标，并给拒绝挂空 catch 防止冒泡成 pageerror。
      try {
        const rawDisplay = rendition.display.bind(rendition);
        rendition.display = function (target) {
          if (typeof target === 'number' && !(target >= 0 && target <= 1)) return Promise.resolve();
          if (target !== undefined && target !== null && typeof target !== 'string' && typeof target !== 'object') return Promise.resolve();
          const p = rawDisplay(target);
          if (p && typeof p.catch === 'function') p.catch(() => {});
          return p;
        };
      } catch (_) {}
      // 显示阶段（chapters 渲染/替换/销毁）epub.js 的 QoS 队列里仍可能冒出 "No Section Found"，
      // 这里统一兜底，避免未处理的 Promise 拒绝变成 pageerror 打断阅读。
      try {
        const rawDispErr = rendition._display && rendition._display.bind(rendition);
        if (rawDispErr) rendition._display = function (target) {
          if (typeof target === 'number' && !(target >= 0 && target <= 1)) return Promise.resolve();
          const p = rawDispErr(target);
          if (p && typeof p.catch === 'function') p.catch(() => {});
          return p;
        };
      } catch (_) {}
      // 兜底：如果 epub.js 的 Promise 拒绝已经逃逸到 window，静默这一条已知错误，不影响其它报错
      try {
        if (!window.__rdSecHandler) {
          window.__rdSecHandler = (ev) => {
            const msg = String((ev && ev.reason && ev.reason.message) || (ev && ev.message) || '');
            if (msg.indexOf('No Section Found') >= 0) { try { ev.preventDefault(); } catch (_) {} }
          };
          window.addEventListener('unhandledrejection', window.__rdSecHandler);
        }
      } catch (_) {}
      try {
        await rendition.display(currentCfi || undefined);
      } catch (e) {
        try { await rendition.display(); } catch (_) {
          view.append(h('div', { class: 'rd-empty' }, h('p', {}, 'EPUB 解析失败：' + (e.message || '文件结构异常'))));
        }
      }
      for (const a of anns) if (a.type !== 'bookmark' && a.cfi) applyEpubHighlight(a);

      rendition.on('relocated', loc => {
        if (!loc || !loc.start) return;
        let pct = Math.round((loc.start.percentage || 0) * 100);
        // 未生成 locations 时 percentage 恒 0：先按书内滚动位置/章节序号估一个可用值，locations 就绪后自动改用精确值
        try {
          const inv = book && book.locations;
          if (!(inv && typeof inv.length === 'function' && inv.length())) {
            let est = null;
            const cont = view.querySelector('.epub-container');
            if (cont && cont.scrollHeight > cont.clientHeight + 4) {
              est = clamp(cont.scrollTop / (cont.scrollHeight - cont.clientHeight), 0, 1);
            } else if (loc.start.displayed && loc.start.displayed.total > 1) {
              const total = (book && book.spine && book.spine.length) || 1;
              const idx = loc.start.index || 0;
              const frac = clamp(((loc.start.displayed.page || 1) - 1) / loc.start.displayed.total, 0, 1);
              est = (idx + frac) / total;
            }
            if (est != null) pct = Math.round(est * 100);
          }
        } catch (_) {}
        posEl.textContent = pct + '%';
        updateFooter(pct, data.title);
        pageTotal.textContent = ' / 100';
        currentCfi = loc.start.cfi;
        saveProgress({ cfi: loc.start.cfi, pct });
        highlightToc(loc.start.href);
        refreshChapterInfo();
      });
      rendition.on('selected', (cfiRange, contents) => {
        let text = '';
        try { text = contents.window.getSelection().toString(); } catch (_) {}
        if (!text.trim()) return;
        showSel(text.trim().slice(0, 400), { cfi: cfiRange });
      });
      // 后台生成 locations（全文位置表），让进度百分比/进度条拖动/页码直达对 EPUB 生效。
      // 不阻塞首屏；生成完用当前 CFI 刷新一次进度显示。书很大时可能耗时数秒，失败也不影响阅读。
      try {
        const inv = book && book.locations;
        if (inv && typeof inv.generate === 'function') {
          inv.generate(1600).then(() => {
            try {
              if (!rendition) return;
              const renderLoc = () => {
                const loc = rendition.currentLocation && rendition.currentLocation();
                if (!loc || !loc.start || !loc.start.cfi) return;
                const p = inv.percentageFromCfi(loc.start.cfi);
                if (p == null) return;
                const pct = Math.round(p * 100);
                posEl.textContent = pct + '%';
                updateFooter(pct, data.title);
              };
              renderLoc();
              // 生成完后 epub.js 会在下一次 moved 事件重新上报精确 percentage；主动触发一次位置刷新
              try { rendition.emit && rendition.emit('relocated', rendition.currentLocation()); } catch (_) {}
            } catch (_) {}
          }).catch(() => {});
        }
      } catch (_) {}
      // 移动端滑动翻页
      attachSwipe(view);
    }

    function rebuildEpub() {
      const keep = currentCfi;
      try { rendition && rendition.destroy(); } catch (_) {}
      body.innerHTML = '';
      buildEpub().then(() => { if (keep) { try { rendition.display(keep); } catch (_) {} } });
    }

    function highlightToc(href) {
      if (!href) return;
      const clean = String(href).split('#')[0];
      const items = [...tocList.querySelectorAll('.rd-toc-item')];
      items.forEach(i => i.classList.remove('on'));
      const idx = toc.findIndex(t => t.href && String(t.href).split('#')[0] === clean);
      if (idx >= 0 && items[idx]) {
        items[idx].classList.add('on');
        if (tocPanel.classList.contains('open')) items[idx].scrollIntoView({ block: 'center' });
      }
    }

    // ---------- PDF ----------
    const pdfWrap = h('div', { class: 'rd-pdf' });
    const pdfCtrl = h('div', { class: 'rd-pdfbar' });
    let pdfObserver = null;

    // 视图状态：pdfFit=按宽度/整页；pdfSpread=双页并排
    let pdfFit = 'width';
    let pdfSpread = false;

    function pdfMetrics() {
      const w = (body.clientWidth || 900) - 48;
      const hgt = (body.clientHeight || 700) - 28;
      const gap = pdfSpread ? 14 : 0;
      return { w: Math.max(160, (pdfSpread ? (w - gap) / 2 : w)), h: Math.max(160, hgt) };
    }

    function pdfScaleFor(page, zoom) {
      const vp1 = page.getViewport({ scale: 1 });
      const m = pdfMetrics();
      const fitW = m.w / vp1.width;
      const fitPage = Math.min(fitW, m.h / vp1.height);
      const base = pdfFit === 'page' ? fitPage : fitW;
      return zoom ? base * zoom : base;
    }

    /** 让 PDF 页面跟随阅读主题：灰度页把白底变透明（露出主题底色+底纹）、黑字变前景色；彩色页原样保留 */
    function recolorPdfCanvas(canvas) {
      if (!canvas || !canvas.width) return;
      let img;
      try {
        const c2 = canvas.getContext('2d', { willReadFrequently: true });
        img = c2.getImageData(0, 0, canvas.width, canvas.height);
        canvas.__ctx2 = c2;
      } catch (_) { return; }
      const d = img.data;
      // 采样：彩色像素比例高 = 插图/漫画页，保持原色
      const total = d.length / 4;
      const step = Math.max(1, Math.floor(total / 4000)) * 4;
      let colorful = 0, sampled = 0;
      for (let i = 0; i < d.length; i += step) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) > 26) colorful++;
        sampled++;
      }
      if (sampled && colorful / sampled > 0.02) { canvas.classList.add('pdf-colorful'); return; }
      // 1.9.14：按模式解析后的有效配色取色（夜间/暖纸/系统模式下以前用错了颜色）
      const p = effPalette().p;
      const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
      const bg = hex(p.bg), fg = hex(p.fg);
      // 灰度 → 颜色查表：v=0（黑字）→ 前景色；v=255（白纸）→ 透明（露出主题底色与底纹）
      const lut = new Uint8ClampedArray(256 * 4);
      for (let v = 0; v < 256; v++) {
        const t = v / 255;
        lut[v * 4] = Math.round(fg[0] + (bg[0] - fg[0]) * t);
        lut[v * 4 + 1] = Math.round(fg[1] + (bg[1] - fg[1]) * t);
        lut[v * 4 + 2] = Math.round(fg[2] + (bg[2] - fg[2]) * t);
        lut[v * 4 + 3] = v >= 250 ? Math.round((255 - v) / 5 * 255) : 255;
      }
      for (let i = 0; i < d.length; i += 4) {
        const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0;
        const o = v * 4;
        d[i] = lut[o]; d[i + 1] = lut[o + 1]; d[i + 2] = lut[o + 2];
        if (lut[o + 3] < d[i + 3]) d[i + 3] = lut[o + 3];
      }
      canvas.__ctx2.putImageData(img, 0, 0);
      canvas.classList.add('pdf-themed');
    }

    async function renderPdfPage() {
      if (!pdfDoc) return;
      pdfWrap.innerHTML = '';
      const ratio = window.devicePixelRatio > 1 ? Math.min(2.5, window.devicePixelRatio) : 1.4;
      const row = h('div', { class: 'rd-pdf-row' });
      pdfWrap.append(row);
      const nums = pdfSpread ? [pdfPage, pdfPage + 1] : [pdfPage];
      for (const n of nums) {
        if (n > pdfDoc.numPages) break;
        const pg = await pdfDoc.getPage(n);
        const scale = pdfScaleFor(pg, pdfZoom);
        const vp = pg.getViewport({ scale: scale * ratio });
        const canvas = h('canvas', { class: 'rd-page', 'data-page': n });
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        canvas.style.width = Math.floor(vp.width / ratio) + 'px';
        canvas.style.height = Math.floor(vp.height / ratio) + 'px';
        row.append(canvas);
        await pg.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        recolorPdfCanvas(canvas);
      }
      const shown = pdfSpread && pdfPage < pdfDoc.numPages ? `${pdfPage}-${pdfPage + 1}` : String(pdfPage);
      pdfCtrl.querySelector('.pg-no').textContent = `${shown} / ${pdfDoc.numPages}`;
      posEl.textContent = `${shown}/${pdfDoc.numPages}`;
      footerLoc.textContent = '原书第 ' + pdfPage + ' 页';
      pageTotal.textContent = ' / ' + pdfDoc.numPages;
      pageInput.value = String(pdfPage);
      updateFooter(pdfPage / pdfDoc.numPages * 100, '原书第 ' + pdfPage + ' 页');
      saveProgress({ page: pdfPage, pages: pdfDoc.numPages, pct: Math.round(pdfPage / pdfDoc.numPages * 100), zoom: pdfZoom });
    }

    function pdfPagesText(page) { return page; }  // 占位，保持接口一致

    async function renderPdfScroll() {
      pdfWrap.innerHTML = '';
      pdfRendered.clear();
      if (pdfObserver) pdfObserver.disconnect();
      const firstPage = await pdfDoc.getPage(1);
      // 连续滚动始终按显示宽度铺满（整页视图只作用于单页/双页）
      const m = pdfMetrics();
      const vp0 = firstPage.getViewport({ scale: 1 });
      const scale = (m.w / vp0.width) * (pdfZoom || 1);
      const vp1 = firstPage.getViewport({ scale });
      const ratio = window.devicePixelRatio > 1 ? Math.min(2.5, window.devicePixelRatio) : 1.4;

      pdfObserver = new IntersectionObserver(entries => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const holder = en.target;
          const p = Number(holder.dataset.page);
          if (pdfRendered.has(p)) continue;
          pdfRendered.add(p);
          (async () => {
            try {
              const pg = await pdfDoc.getPage(p);
              // 1.9.3：每页比例可能不同（A4 与横向页混排），渲染前先把占位比例改成这一页的真实比例
              const vpU = pg.getViewport({ scale: 1 });
              holder.style.paddingBottom = (vpU.height / vpU.width * 100).toFixed(3) + '%';
              const vp = pg.getViewport({ scale: scale * ratio });
              const canvas = h('canvas', { class: 'rd-page' });
              canvas.width = Math.floor(vp.width);
              canvas.height = Math.floor(vp.height);
              canvas.style.width = '100%';
              holder.innerHTML = '';
              holder.append(canvas);
              await pg.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
              // 画好之后收掉占位高度，让高度真正由 canvas 决定（避免 padding 与 canvas 叠加）
              holder.style.paddingBottom = '';
              holder.style.height = 'auto';
              recolorPdfCanvas(canvas);
            } catch (_) {}
          })();
        }
      }, { root: body, rootMargin: '600px 0px' });

      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const holder = h('div', { class: 'rd-pdf-slot', 'data-page': p });
        // 1.9.3：占位高度改用「宽高比」表达（padding-bottom 百分比相对自身宽度算），
        // 这样实际宽度被 max-width:1100px 收窄时，占位高度会同步缩小，不会在页面底部多出一大块灰底。
        // 第一页的比例先兜着，每页渲染时再用该页真实比例覆盖。
        holder.style.width = Math.round(vp1.width) + 'px';
        holder.style.paddingBottom = (vp1.height / vp1.width * 100).toFixed(3) + '%';
        holder.style.height = '0px';
        pdfWrap.append(holder);
        pdfObserver.observe(holder);
      }
      // 进度观察
      // 1.9.15：原 threshold: 0.55 是「标量」阈值——新版 Chrome 里标量阈值等价于只在该比例处跟踪，
      // 首次回调后不再触发（实测 0.55 标量在连续滚动时只回调 1 次，页码永远停在 1）；
      // 改用数组阈值 [0, 0.5, 1]，跨过 50% 附近都会回调，翻页/滚动时页码与进度恢复更新。
      const seen = new IntersectionObserver(entries => {
        for (const en of entries) {
          if (en.isIntersecting && en.intersectionRatio >= 0.5) {
            const p = Number(en.target.dataset.page);
            pdfPage = p;
            pdfCtrl.querySelector('.pg-no').textContent = `${p} / ${pdfDoc.numPages}`;
            posEl.textContent = `${p}/${pdfDoc.numPages}`;
            pageTotal.textContent = ' / ' + pdfDoc.numPages;
            pageInput.value = String(p);
            updateFooter(p / pdfDoc.numPages * 100, '原书第 ' + p + ' 页');
            saveProgress({ page: p, pages: pdfDoc.numPages, pct: Math.round(p / pdfDoc.numPages * 100) });
          }
        }
      }, { root: body, threshold: [0, 0.5, 1] });
      [...pdfWrap.children].forEach(c => seen.observe(c));
      if (pdfPage > 1) scrollToPdfPage(pdfPage, false);
    }

    function scrollToPdfPage(p, smooth) {
      const slot = pdfWrap.querySelector(`[data-page="${p}"]`);
      if (slot) slot.scrollIntoView({ block: 'start', behavior: smooth === false ? 'auto' : 'smooth' });
    }

    function switchPdfMode(mode) {
      pdfMode = mode;
      body.classList.toggle('pdf-scroll', mode === 'scroll');
      body.classList.toggle('pdf-spread', mode === 'spread');
      // 1.5.0：底部浮动条常显（它同时提供 适合宽度/整页视图/双页 三种视图切换，任何模式都要能点）
      pdfCtrl.style.display = '';
      relayoutPdf();
    }

    function relayoutPdf() {
      if (!pdfDoc) return;
      if (pdfMode === 'scroll') renderPdfScroll().catch(() => {});
      else renderPdfPage().catch(() => {});
    }

    async function buildPdf(url, isImagePdf) {
      try { pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js'; } catch (_) {}
      const loading = h('div', { class: 'rd-loading' }, isImagePdf ? '正在打开页面图片…' : '正在加载 PDF…');
      body.append(loading);
      // 1.5.0：按需分块取数据（disableAutoFetch），上百 MB 的 PDF 不再整本拉进浏览器内存
      const task = pdfjsLib.getDocument({ url, rangeChunkSize: 131072, disableAutoFetch: true, disableStream: false });
      task.onProgress = p => { if (p && p.total) loading.textContent = `正在加载 PDF… ${Math.round(p.loaded / p.total * 100)}%`; };
      pdfDoc = await task.promise;
      loading.remove();
      pdfPage = clamp(pdfPage || 1, 1, pdfDoc.numPages);

      const prevB = h('button', { class: 'rd-pz', title: '上一页' }, '◀');
      const nextB = h('button', { class: 'rd-pz', title: '下一页' }, '▶');
      const pgNo = h('span', { class: 'pg-no' }, '');

      // ---- 视图控制：− / 适合宽度 / + / 整页视图 / 双页 ----
      const zoomBy = f => { pdfZoom = clamp((pdfZoom || 1) * f, 0.4, 4); syncPdf(); };
      function setFit(kind) {
        pdfFit = kind; pdfZoom = 0;
        pdfSpread = false;
        pdfMode = kind === 'page' ? 'single' : 'scroll';
        syncPdf();
      }
      function toggleSpread() {
        pdfSpread = !pdfSpread;
        pdfFit = 'width'; pdfZoom = 0;
        pdfMode = pdfSpread ? 'spread' : 'single';
        if (pdfSpread && pdfPage % 2 === 0) pdfPage = Math.max(1, pdfPage - 1);
        syncPdf();
      }
      function makeGroup() {
        const zOut = h('button', { class: 'rd-pz', title: '缩小' }, '−');
        const zIn = h('button', { class: 'rd-pz', title: '放大' }, '＋');
        const fitW = h('button', { class: 'rd-pz wide', title: '按显示宽度缩放（点此恢复）' }, '适合宽度');
        const fitP = h('button', { class: 'rd-pz wide', title: '一次显示整页' }, '整页视图');
        const spr = h('button', { class: 'rd-pz wide', title: '两页并排显示' }, '双页');
        const pct = h('span', { class: 'zoom-pct' }, '');
        zOut.onclick = () => zoomBy(1 / 1.2);
        zIn.onclick = () => zoomBy(1.2);
        fitW.onclick = () => setFit('width');
        fitP.onclick = () => setFit('page');
        spr.onclick = () => toggleSpread();
        return { zOut, zIn, fitW, fitP, spr, pct };
      }
      const g1 = makeGroup();
      const g2 = makeGroup();
      const sepA = h('span', { class: 'rd-pz-sep' });
      const sepB = h('span', { class: 'rd-pz-sep' });
      pdfCtrl.append(prevB, pgNo, nextB, sepA, g1.zOut, g1.fitW, g1.zIn, g1.pct, sepB, g1.fitP, g1.spr);

      prevB.addEventListener('click', () => {
        const step = pdfSpread ? 2 : 1;
        if (pdfPage > 1) { pdfPage = Math.max(1, pdfPage - step); if (pdfSpread && pdfPage % 2 === 0) pdfPage--; renderPdfPage(); }
      });
      nextB.addEventListener('click', () => {
        const step = pdfSpread ? 2 : 1;
        if (pdfPage < pdfDoc.numPages) { pdfPage = Math.min(pdfDoc.numPages, pdfPage + step); if (pdfSpread && pdfPage % 2 === 0) pdfPage = Math.max(1, pdfPage - 1); renderPdfPage(); }
      });

      /** 同步按钮状态与标签，然后重新排版 */
      function syncPdf() {
        for (const g of [g1, g2]) {
          g.fitW.classList.toggle('on', !pdfZoom && pdfMode === 'scroll' && pdfFit === 'width');
          g.fitP.classList.toggle('on', !pdfZoom && pdfMode === 'single' && pdfFit === 'page');
          g.spr.classList.toggle('on', pdfSpread);
          // 按钮文案固定为“适合宽度”，缩放比例单独显示，避免按钮名随缩放变化而失去可读性
          g.pct.textContent = pdfZoom ? Math.round(pdfZoom * 100) + '%' : '';
          g.pct.style.display = pdfZoom ? '' : 'none';
        }
        switchPdfMode(pdfMode);
      }

      body.append(pdfWrap, pdfCtrl);
      pdfCtrl.classList.add('show');
      // 顶栏再放一组（手机在不便点底部浮动条时也能切换）
      const topZoom = h('div', { class: 'rd-topzoom' }, g2.zOut, g2.fitW, g2.zIn, g2.pct, g2.fitP, g2.spr);
      header.insertBefore(topZoom, actionNav);

      pdfMode = 'scroll'; pdfFit = 'width'; pdfSpread = false;
      syncPdf();
      posEl.textContent = `${pdfPage}/${pdfDoc.numPages}`;
      pageTotal.textContent = ' / ' + pdfDoc.numPages;
      // pdf.js 自带大纲 → 目录
      try {
        const outline = await pdfDoc.getOutline();
        if (outline && outline.length) {
          const flat = [];
          const walk = async (nodes, level) => {
            for (const n of nodes) {
              let page = 0;
              try {
                let dest = n.dest;
                if (typeof dest === 'string') dest = await pdfDoc.getDestination(dest);
                if (Array.isArray(dest) && dest[0]) page = (await pdfDoc.getPageIndex(dest[0])) + 1;
              } catch (_) {}
              flat.push({ label: String(n.title || '').slice(0, 80), level, page });
              if (n.items && n.items.length) await walk(n.items, level + 1);
            }
          };
          await walk(outline, 1);
          if (flat.length && (toc.length < flat.length)) {
            toc = flat;
            renderToc();
            api(`/books/${b.id}/toc`, { method: 'POST', body: JSON.stringify({ toc: flat, source: 'pdf-outline' }) }).catch(() => {});
          }
        }
      } catch (_) {}
      attachSwipe(pdfWrap);
    }

    // ---------- 纯文本 / Word（1.8.0：分块按需加载，大文件不再卡死） ----------
    // 以前是 fetch 整本 → TextDecoder 整本 → 每行一个 <p>，几十 MB 的 TXT 直接把页面卡住；
    // 现在只向服务端要「当前视口附近」的几十段，滚到边上再续，内存占用与文件大小无关。
    async function buildText() {
      const CHUNK = 80;
      const hint = h('div', { class: 'rd-doc-hint' });
      const loadingEl = h('div', { class: 'rd-loading' }, '正在读取…');
      txtView = h('div', { class: 'rd-text-content' });
      body.append(hint, txtView, loadingEl);

      let kind = 'text', base = 0, busy = false, encoding = '';

      const fetchRange = (from, count) => api(`/books/${b.id}/text?from=${from}&count=${count || CHUNK}`);

      function makePara(item, abs) {
        const lv = item.l | 0;
        const tag = kind === 'html' && lv ? 'h' + Math.min(4, lv + 1) : 'p';
        const node = kind === 'html' ? h(tag, { html: item.v }) : h(tag, {}, item.v);
        node.setAttribute('data-line', String(abs));
        node.setAttribute('data-idx', String(abs - base));
        return node;
      }

      function appendItems(items, from) {
        const frag = document.createDocumentFragment();
        items.forEach((it, i) => {
          const node = makePara(it, from + i);
          txtParas.push(node);
          frag.append(node);
        });
        txtView.append(frag);
      }

      async function loadFrom(from, scrollTo) {
        const r = await fetchRange(from);
        kind = r.kind === 'html' ? 'html' : 'text';
        txtTotal = r.total;
        encoding = r.encoding || '';
        txtView.innerHTML = '';
        txtParas = [];
        base = from;
        txtBase = from;
        appendItems(r.items, from);
        if (scrollTo != null) {
          const node = txtParas[scrollTo - from];
          if (node) node.scrollIntoView({ block: 'start' });
        }
        return r;
      }

      async function loadMore() {
        if (busy) return false;
        const next = base + txtParas.length;
        if (next >= txtTotal) return false;
        busy = true;
        try {
          const r = await fetchRange(next);
          appendItems(r.items, next);
          txtTotal = r.total;
          return r.items.length > 0;
        } catch (_) { return false; }
        finally { busy = false; }
      }

      async function loadPrev() {
        if (busy || base <= 0) return;
        const from = Math.max(0, base - CHUNK);
        busy = true;
        try {
          const r = await fetchRange(from, base - from);
          const nodes = r.items.map((it, i) => makePara(it, from + i));
          const frag = document.createDocumentFragment();
          nodes.forEach(n => frag.append(n));
          const prevH = body.scrollHeight, prevTop = body.scrollTop;
          txtView.insertBefore(frag, txtView.firstChild);
          txtParas = nodes.concat(txtParas);
          base = from;
          txtBase = from;
          body.scrollTop = prevTop + (body.scrollHeight - prevH);
        } catch (_) {}
        finally { busy = false; }
      }

      function firstVisible() {
        if (!txtParas.length) return base;
        const top = body.getBoundingClientRect().top;
        for (let i = 0; i < txtParas.length; i++) {
          if (txtParas[i].getBoundingClientRect().top >= top + 4) return base + i;
        }
        return base + txtParas.length - 1;
      }

      async function fillScreen() {
        let guard = 0;
        while (guard++ < 10 && txtParas.length && body.scrollHeight <= body.clientHeight + 240) {
          const more = await loadMore();
          if (!more) break;
        }
      }

      // 目录跳转：目标不在已加载窗口里就先按行号重载
      txtGotoLine = async (n) => {
        if (n >= base && n < base + txtParas.length) {
          const node = txtParas[n - base];
          if (node) node.scrollIntoView({ block: 'start', behavior: 'smooth' });
          return;
        }
        const from = Math.max(0, n - 5);
        await loadFrom(from, n);
        await fillScreen();
      };

      try {
        let from = 0, jump = null;
        if (prev.line != null && prev.line > 0) {
          // 新版进度直接记录段落序号
          from = Math.max(0, prev.line - 5);
          jump = prev.line;
        } else if (prev.pct) {
          // 老进度只有百分比：先问总数，再换算成段落位置
          const probe = await fetchRange(0, 1);
          txtTotal = probe.total;
          const est = Math.round((txtTotal * Math.min(100, Number(prev.pct) || 0)) / 100);
          if (est > 5) { from = Math.max(0, est - 5); jump = est; }
        }
        await loadFrom(from, jump);
        loadingEl.remove();
        if (!txtTotal) {
          hint.textContent = '这个文件里没有可显示的正文。';
        } else {
          hint.textContent = `${kind === 'html' ? 'Word 文档' : '纯文本'} · 共 ${txtTotal.toLocaleString()} 段` + (encoding ? ` · 编码 ${encoding}` : '');
        }
        await fillScreen();
      } catch (e) {
        loadingEl.textContent = '读取失败：' + e.message;
      }

      let lastSave = 0;
      body.addEventListener('scroll', () => {
        const st = body.scrollTop;
        if (st + body.clientHeight > body.scrollHeight - 700) loadMore().then(m => { if (m) fillScreen(); });
        if (st < 320) loadPrev();
        const now = Date.now();
        if (now - lastSave > 1200) {
          lastSave = now;
          const first = firstVisible();
          const pct = txtTotal ? Math.round((first / txtTotal) * 100) : 0;
          saveProgress({ line: first, pct, pos: Math.round(st) });
          updateFooter(pct, hint.textContent);
          refreshChapterInfo();
        }
      }, { passive: true });

      attachSelection(body);
      if (!toc.length) api(`/books/${b.id}/toc`, { method: 'POST', body: '{}' }).then(r => { toc = r.toc || []; renderToc(); }).catch(() => {});
    }

    // ---------- MOBI ----------
    // 1.9.14：样式改为可重复更新（以前 doc.__decorated 之后整段跳过，改字号/主题/行距对已加载章节都不生效）
    function decorateFrame(frame) {
      try {
        const doc = frame.contentDocument;
        if (!doc || !doc.head) return;
        const p = effPalette().p;
        const fs = clamp(Number(cfg.fontSize) || 19, 12, 42) + 'px';
        const lh = String(clamp(Number(cfg.lineHeight) || 1.9, 1.3, 2.4));
        const para = (Number(cfg.paraSpace == null ? 0.6 : cfg.paraSpace) * 1.4).toFixed(2) + 'em';
        const m = clamp(Number(cfg.margin == null ? 36 : cfg.margin), 0, 80);
        const w = TEXT_WIDTHS.find(x => x.id === String(cfg.textWidth || 'auto')) || TEXT_WIDTHS[0];
        const maxW = w.id === 'fill' ? '' : Math.max(360, w.px - m * 2) + 'px';
        const ls = (cfg.letterSpacing == null ? 0.012 : cfg.letterSpacing) + 'em';
        const fw = String(cfg.fontWeight || 400);
        const fontCss = (FONTS.find(f => f.id === cfg.font) || FONTS[0]).css;
        const link = isDarkBg(effPalette().effTheme) || effPalette().mode === 'dark' ? '#93c5fd' : '#2563eb';
        let style = doc.getElementById('rd-mobi-style');
        if (!style) { style = doc.createElement('style'); style.id = 'rd-mobi-style'; doc.head.append(style); }
        style.textContent = `
          html,body{background:transparent !important;color:${p.fg} !important;}
          body{font-size:${fs} !important;line-height:${lh} !important;font-weight:${fw} !important;
               letter-spacing:${ls} !important;font-family:${fontCss} !important;
               padding:0 ${m}px !important;margin:0 auto !important;${maxW ? `max-width:${maxW} !important;` : ''}box-sizing:border-box !important;}
          body p, body blockquote, body li, body dd{margin-top:0 !important;margin-bottom:${para} !important;}
          img{max-width:100% !important;height:auto !important;}
          a{color:${link} !important;}
          ::selection{background:#fde68a;color:#111;}`;
        guardExternalLinks(doc);
        const resize = () => { try { frame.style.height = Math.max(200, doc.documentElement.scrollHeight + 8) + 'px'; } catch (_) {} };
        resize();
        setTimeout(resize, 120);
        setTimeout(resize, 500);
        if (!doc.__rdSelBound) {
          doc.__rdSelBound = true;
          doc.addEventListener('mouseup', () => {
            const sel = doc.getSelection();
            const text = (sel && sel.toString().trim()) || '';
            if (text) showSel(text.slice(0, 400), { pos: Math.round(body.scrollTop) });
          });
          contentDocClick(doc);   // 1.9.15：MOBI 章节同样支持点击两侧 / 左右滑动翻页
        }
      } catch (_) {}
    }

    async function buildMobi() {
      const loading = h('div', { class: 'rd-loading' }, '正在解析 MOBI…');
      const view = h('div', { class: 'rd-mobi' });
      body.append(loading, view);
      try {
        const mod = await import('/vendor/foliate/mobi.js');
        const blob = await (await fetch(data.url)).blob();
        const unzlib = async bytes => {
          try {
            const ds = new DecompressionStream('deflate');
            return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer());
          } catch (_) { return bytes; }
        };
        const mb = await new mod.MOBI({ unzlib }).open(new File([blob], b.filename || 'book.mobi'));
        mobiSections = (mb.sections || []).filter(s => s && typeof s.load === 'function');
        // foliate toc
        try {
          const t = mb.toc || [];
          if (t.length) {
            const flat = [];
            const walk = (nodes, level) => {
              for (const n of nodes) {
                if (n.label) flat.push({ label: String(n.label).replace(/<[^>]+>/g, '').slice(0, 80), level, idx: n.href ? mobiSections.findIndex(s => s.id === n.href || s.href === n.href) : undefined });
                if (n.subitems && n.subitems.length) walk(n.subitems, level + 1);
              }
            };
            walk(t, 1);
            if (flat.length) { toc = flat; renderToc(); }
          }
        } catch (_) {}
      } catch (e) {
        loading.textContent = 'MOBI 解析失败：' + e.message;
        return;
      }
      loading.remove();
      if (!mobiSections.length) {
        view.append(h('div', { class: 'rd-empty' }, h('p', {}, '该 MOBI 未能解析出正文（可能加密或格式特殊）')));
        return;
      }
      async function loadMore(n) {
        for (let i = 0; i < n && mobiLoaded < mobiSections.length; i++, mobiLoaded++) {
          try {
            const url = await mobiSections[mobiLoaded].load();
            const frame = h('iframe', { class: 'rd-mobi-frame', scrolling: 'no' });
            frame.src = url;
            frame.addEventListener('load', () => decorateFrame(frame));
            view.append(frame);
            mobiFrames.push(frame);
          } catch (_) {}
        }
      }
      await loadMore(Math.min(3, mobiSections.length));
      let lastMobiSave = 0;
      body.addEventListener('scroll', () => {
        const max = Math.max(1, body.scrollHeight - body.clientHeight);
        const pct = Math.round(body.scrollTop / max * 100);
        const now = Date.now();
        if (now - lastMobiSave > 250) {
          lastMobiSave = now;
          posEl.textContent = pct + '%';
          updateFooter(pct, 'MOBI 正文');
          refreshChapterInfo();
        }
        saveProgress({ pos: Math.round(body.scrollTop), pct });
        if (body.scrollTop > body.scrollHeight - body.clientHeight * 2 && mobiLoaded < mobiSections.length) loadMore(2);
      });
      if (prev.pos) body.scrollTop = prev.pos;
      pageTotal.textContent = ' / 100';
      posEl.textContent = 'MOBI';
      updateFooter(Math.round(body.scrollTop / Math.max(1, body.scrollHeight - body.clientHeight) * 100) || 0, 'MOBI 正文');
      posEl.textContent = Math.round(body.scrollTop / Math.max(1, body.scrollHeight - body.clientHeight) * 100) + '%';
      refreshChapterInfo();
    }

    // ---------- CBZ ----------
    async function buildCbz() {
      const view = h('div', { class: 'rd-imgview' });
      body.append(view);
      for (let i = 0; i < data.pages; i++) view.append(h('img', { src: `/api/books/${b.id}/cbz/${i}${tokenQ()}`, loading: 'lazy' }));
      if (prev.pos) body.scrollTop = prev.pos;
      let lastCbzSave = 0;
      body.addEventListener('scroll', () => {
        const max = Math.max(1, body.scrollHeight - body.clientHeight);
        const p = Math.round(body.scrollTop / max * 100);
        const now = Date.now();
        if (now - lastCbzSave > 250) {
          lastCbzSave = now;
          posEl.textContent = cbzPageNo() + ' / ' + Math.max(1, data.pages || 0);
          updateFooter(p, '漫画 / 图片');
          refreshChapterInfo();
        }
        saveProgress({ pos: Math.round(body.scrollTop), pct: p, page: cbzPageNo() });
      });
      pageTotal.textContent = ' / ' + Math.max(1, data.pages || 0);
      posEl.textContent = cbzPageNo() + ' / ' + Math.max(1, data.pages || 0);
      updateFooter(Math.round(body.scrollTop / Math.max(1, body.scrollHeight - body.clientHeight) * 100), '漫画 / 图片');
      refreshChapterInfo();
    }

    // ---------- PPT：逐页栅格化 → 图片 PDF ----------
    let slideCards = [], slideIdx = 0;

    function wrapLines(ctx, text, maxWidth) {
      const lines = [];
      let line = '';
      for (const ch of String(text)) {
        if (ch === '\n') { lines.push(line); line = ''; continue; }
        const test = line + ch;
        if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = ch; }
        else line = test;
      }
      if (line) lines.push(line);
      return lines;
    }

    function drawSlide(canvas, slide, W, H, scale) {
      const ctx = canvas.getContext('2d');
      canvas.width = Math.round(W * scale);
      canvas.height = Math.round(H * scale);
      ctx.scale(scale, scale);
      ctx.fillStyle = slide.bg || '#ffffff';
      ctx.fillRect(0, 0, W, H);
      const imgs = [];
      for (const it of slide.items) {
        if (it.type === 'rect') {
          ctx.save();
          if (it.rot) { ctx.translate(it.x + it.w / 2, it.y + it.h / 2); ctx.rotate(it.rot * Math.PI / 180); ctx.translate(-(it.x + it.w / 2), -(it.y + it.h / 2)); }
          ctx.fillStyle = it.fill;
          if (it.ellipse) {
            ctx.beginPath();
            ctx.ellipse(it.x + it.w / 2, it.y + it.h / 2, it.w / 2, it.h / 2, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (it.round) {
            const r = Math.min(12, it.w / 2, it.h / 2);
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(it.x, it.y, it.w, it.h, r);
            else ctx.rect(it.x, it.y, it.w, it.h);
            ctx.fill();
          } else ctx.fillRect(it.x, it.y, it.w, it.h);
          if (it.stroke && it.strokeW) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.strokeW; ctx.strokeRect(it.x, it.y, it.w, it.h); }
          ctx.restore();
        } else if (it.type === 'text') {
          let y = it.y + 4;
          // 估算总高度用于垂直居中
          const est = it.paras.reduce((n, p) => n + (p.size || 18) * 1.4, 0);
          if (it.anchor === 'ctr') y = it.y + Math.max(0, (it.h - est) / 2) + 4;
          else if (it.anchor === 'b') y = it.y + Math.max(0, it.h - est) + 4;
          for (const p of it.paras) {
            const size = p.size || 18;
            ctx.font = `${p.italic ? 'italic ' : ''}${p.bold ? '700 ' : '400 '}${size}px "Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif`;
            ctx.fillStyle = p.color || '#1f2937';
            ctx.textBaseline = 'top';
            const indent = p.bullet ? '• ' : (p.level ? '    '.repeat(p.level) : '');
            const lines = wrapLines(ctx, indent + (p.text || ''), it.w);
            for (const ln of lines) {
              let x = it.x + 4;
              const w = ctx.measureText(ln).width;
              if (p.align === 'center') x += (it.w - w) / 2;
              else if (p.align === 'right') x += it.w - w;
              ctx.fillText(ln, x, y);
              y += size * 1.38;
            }
            y += size * 0.18;
          }
        } else if (it.type === 'table') {
          ctx.font = `${it.size || 14}px "Microsoft YaHei",sans-serif`;
          ctx.fillStyle = '#1f2937';
          const rows = it.rows.length, cols = Math.max(...it.rows.map(r => r.length), 1);
          const cw = it.w / cols, chh = it.h / rows;
          it.rows.forEach((row, ri) => row.forEach((cell, ci) => {
            ctx.fillStyle = ri === 0 ? 'rgba(0,0,0,.06)' : '#ffffff';
            ctx.fillRect(it.x + ci * cw, it.y + ri * chh, cw, chh);
            ctx.strokeStyle = 'rgba(0,0,0,.15)';
            ctx.strokeRect(it.x + ci * cw, it.y + ri * chh, cw, chh);
            ctx.fillStyle = '#1f2937';
            const lines = wrapLines(ctx, cell, cw - 12);
            let ty = it.y + ri * chh + 8;
            for (const ln of lines.slice(0, Math.floor((chh - 10) / ((it.size || 14) * 1.3)))) {
              ctx.fillText(ln, it.x + ci * cw + 6, ty);
              ty += (it.size || 14) * 1.3;
            }
          }));
        } else if (it.type === 'image') {
          imgs.push(it);
        }
      }
      return Promise.all(imgs.map(it => new Promise(resolve => {
        const im = new Image();
        im.onload = () => {
          try {
            ctx.save();
            if (it.rot) { ctx.translate(it.x + it.w / 2, it.y + it.h / 2); ctx.rotate(it.rot * Math.PI / 180); ctx.translate(-(it.x + it.w / 2), -(it.y + it.h / 2)); }
            ctx.drawImage(im, it.x, it.y, it.w, it.h);
            ctx.restore();
          } catch (_) {}
          resolve();
        };
        im.onerror = () => resolve();
        im.src = it.src;
      })));
    }

    /** 1.6.2 及以前的「逐页绘制」兼容模式；1.6.3 起仅在直接渲染失败时作为兜底入口 */
    async function buildPptRender() {
      const shell = h('div', { class: 'rd-slides-shell' });
      const stage = h('div', { class: 'rd-stage' });
      const tip = h('div', { class: 'rd-slides-tip' }, '正在把幻灯片逐页转换为图片…');
      const prog = h('div', { class: 'rd-progress' }, h('i', {}));
      shell.append(tip, prog, stage);
      body.append(shell);

      let model;
      try {
        const res = await fetch(data.slidesUrl, { headers: { Authorization: 'Bearer ' + state.token } });
        model = await res.json();
        if (!res.ok) {
          tip.textContent = '读取幻灯片失败：' + (model.error || ('HTTP ' + res.status));
          return false;
        }
      } catch (e) {
        tip.textContent = '读取幻灯片失败：' + e.message;
        return false;
      }
      if (!model.slides || !model.slides.length) {
        tip.textContent = '这个文件里没有可渲染的页面（可能是纯图片的旧版 .ppt，已由后台转换处理）。';
        return false;
      }

      const W = model.width || 1280, H = model.height || 720;
      const scale = 2;
      const canvas = h('canvas', { class: 'rd-stage-canvas' });
      canvas.style.width = Math.min(W, shell.clientWidth - 40) + 'px';
      canvas.style.height = 'auto';
      stage.append(canvas);

      const images = [];
      for (let i = 0; i < model.slides.length; i++) {
        tip.textContent = `正在渲染第 ${i + 1} / ${model.slides.length} 页…`;
        prog.querySelector('i').style.width = Math.round((i / model.slides.length) * 86) + '%';
        await drawSlide(canvas, model.slides[i], W, H, scale);
        images.push(canvas.toDataURL('image/jpeg', 0.9));
        await sleep(30);
      }
      prog.querySelector('i').style.width = '92%';
      tip.textContent = '正在合成图片版 PDF 并保存到书籍目录…';
      try {
        const r = await api(`/books/${b.id}/slides/pdf`, { method: 'POST', body: JSON.stringify({ images }) });
        prog.querySelector('i').style.width = '100%';
        tip.innerHTML = `已生成 <b>${r.pages}</b> 页图片版 PDF${r.fallback ? '（原目录不可写，已保存到应用数据目录）' : '，已保存到书籍所在目录'}。正在打开…`;
        await sleep(700);
        shell.remove();
        // 转成 PDF 阅读
        await buildPdf(`/api/books/${b.id}/slidepdf${tokenQ()}`, true);
        aiSay('sys', '提示：PPT 已转换为逐页图片 PDF，可直接缩放、全屏与朗读。');
        return true;
      } catch (e) {
        tip.textContent = '生成失败：' + e.message;
        return false;
      }
    }

    // ---------- 1.6.3：PPT / PPTX 直接用浏览器渲染（支持旧版二进制 .ppt） ----------

    async function buildPptNative() {
      body.innerHTML = '';
      posEl.textContent = '';
      const host = h('div', { class: 'ppv-host' });
      body.append(host);
      try {
        pptViewer = await PptViewer.mount(host, {
          url: `/api/books/${b.id}/file${tokenQ()}`,
          token: state.token || '',
          startPage: prev.page || 1,
          // 1.7.1：服务端只在「还没转换过 + 当前用户可写书库」时才给 saveUrl；
          // 已经转换过的书不再出现「存为 PDF」按钮（一个文件只转换一次）。
          pdfUrl: data.saveUrl || '',
          extraActions: data.imagePdfUrl ? [{ label: 'PDF 版', onClick: openImagePdf }] : [],
          onPage: (i, n) => {
            posEl.textContent = `${i + 1}/${n}`;
            pageInput.value = String(i + 1);
            pageTotal.textContent = ' / ' + n;
            updateFooter((i + 1) / n * 100, '第 ' + (i + 1) + ' 页 / ' + n);
            saveProgress({ page: i + 1, pages: n, pct: Math.round((i + 1) / n * 100) });
            refreshChapterInfo();
          },
          onPdfSaved: async r => {
            const go = confirm(`已生成 ${r.pages} 页 PDF，并作为本书的新版本入库。${r.fallback ? '\n（书籍目录不可写，已保存到应用数据目录）' : ''}\n\n现在打开 PDF 版本吗？`);
            if (go) await openImagePdf();
          }
        });
        if (pptViewer.pages) {
          if (data.convertedPdf) {
            aiSay('sys', `已在浏览器里直接渲染 ${pptViewer.pages} 页。这本书已经生成过 PDF（${data.convertedPdf.filename}），同一个文件只转换一次；如需重新转换，请先在版本管理里删除该 PDF 版本。`);
          } else if (data.saveUrl) {
            aiSay('sys', `已在浏览器里直接渲染 ${pptViewer.pages} 页：可左右翻页、缩放、选中文字。点右下角「存为 PDF」可把当前渲染结果生成为本书的新版本。`);
          } else {
            aiSay('sys', `已在浏览器里直接渲染 ${pptViewer.pages} 页：可左右翻页、缩放、选中文字。`);
          }
        }
      } catch (e) {
        showPptFallback(e && e.message ? e.message : String(e));
      }
    }

    async function openImagePdf() {
      try { if (pptViewer) pptViewer.destroy(); } catch (_) {}
      pptViewer = null;
      body.innerHTML = '';
      posEl.textContent = '';
      await buildPdf(`/api/books/${b.id}/slidepdf${tokenQ()}`, true);
    }

    function showPptFallback(msg) {
      body.innerHTML = '';
      const box = h('div', { class: 'rd-empty', style: 'padding-top:9vh' },
        h('div', { class: 'big' }, '📄'),
        h('p', {}, '浏览器直接渲染失败'),
        h('p', { class: 'sm' }, msg || '未知原因'),
        h('button', { class: 'btn', style: 'margin-top:14px', onclick: () => buildPptNative() }, '↻ 重试直接渲染'));
      if (data.imagePdfUrl) {
        box.append(h('button', { class: 'btn', style: 'margin-top:10px', onclick: () => openImagePdf() }, '📄 打开已生成的 PDF 版'), h('br'));
      }
      // 1.7.1：已经转换过就不再提供转换入口（同一个文件只转换一次）
      if (!data.convertedPdf && data.saveUrl) {
        box.append(
          h('button', { class: 'btn ghost', style: 'margin-top:10px', onclick: () => bgConvert(box) }, '⚙ 后台转换为 PDF'),
          h('br'),
          h('button', { class: 'btn ghost', style: 'margin-top:10px', onclick: () => { body.innerHTML = ''; buildPptRender(); } }, '🖥 逐页绘制（兼容模式）'),
          h('br'));
      } else if (data.convertedPdf) {
        box.append(h('p', { class: 'sm' }, `这本书已经生成过 PDF（${data.convertedPdf.filename}），同一个文件只转换一次。如需重新转换，请先在版本管理里删除该 PDF 版本。`));
      }
      box.append(dlBtn('⬇ 下载原文件', 'btn ghost', 'margin-top:10px'));
      body.append(box);
    }

    /** 兜底：服务端后台转换（原有链路，仍然保留） */
    async function bgConvert(box) {
      const status = h('p', { class: 'rd-conv-status' }, '正在启动后台任务…');
      box.append(status);
      try {
        const j = await api(`/books/${b.id}/convert`, { method: 'POST', body: JSON.stringify({}) });
        for (let i = 0; i < 240; i++) {
          await sleep(700);
          let s;
          try { s = await api('/convert/' + j.jobId); } catch (_) { continue; }
          status.textContent = s.message + (s.total ? `（${s.done}/${s.total}）` : '');
          if (s.state === 'done') {
            status.textContent = '✅ ' + s.message + '，正在打开…';
            await sleep(600);
            await openImagePdf();
            return;
          }
          if (s.state === 'failed') { status.textContent = '❌ ' + (s.error || '转换失败'); return; }
        }
        status.textContent = '任务仍在后台运行，稍后可在书籍详情页查看新版本。';
      } catch (e) {
        status.textContent = '启动失败：' + e.message;
      }
    }

    /** 下载原文件按钮：走 Blob 方式，避开自签名 HTTPS 下浏览器拦截 <a download>（1.6.2） */
    function dlBtn(text, cls, style) {
      return h('button', {
        class: cls, style,
        onclick: e => saveFile(`/api/books/${b.id}/file${tokenQ()}&download=1`, b.filename || '', e.currentTarget)
      }, text);
    }

    // ---------- 选区绑定（PDF 之外的容器） ----------
    function attachSelection(container) {
      container.addEventListener('mouseup', () => {
        const s = window.getSelection();
        const text = (s && s.toString().trim()) || '';
        if (!text) return;
        const node = s.anchorNode;
        if (!node || !container.contains(node.nodeType === 3 ? node.parentNode : node)) return;
        showSel(text.slice(0, 400), { page: pdfDoc ? pdfPage : undefined, pos: Math.round(body.scrollTop) });
      });
    }

    function attachSwipe(el) {
      let sx = 0, sy = 0, st = 0, settled = false;   // settled：本次触摸只在 touchstart 所在层处理，避免 body 与内层容器重复触发
      el.addEventListener('touchstart', e => {
        if (cfg.swipeToTurn === false) return;
        if (e.touches.length !== 1) return;
        if (e.__rdSwipe) return;   // 同一事件冒泡到多个已绑定容器时只处理一次
        e.__rdSwipe = true;
        settled = true;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
      }, { passive: true });
      el.addEventListener('touchend', e => {
        if (cfg.swipeToTurn === false) return;
        if (e.__rdSwipeEnd) return;
        e.__rdSwipeEnd = true;
        if (!settled) return;   // 没有对应的 touchstart（例如单指放在翻页按钮上松开），不算滑动
        settled = false;
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Date.now() - st > 700) return;
        if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy)) return;
        try { if (window.getSelection && String(window.getSelection()).trim()) return; } catch (_) {}
        try { if (el.ownerDocument && el.ownerDocument.defaultView && el.ownerDocument.defaultView.getSelection && String(el.ownerDocument.defaultView.getSelection()).trim()) return; } catch (_) {}
        if (dx < 0) nextPage(); else prevPage();
      }, { passive: true });
    }
    // 1.9.14：滑动翻页对所有可翻页格式生效（以前只绑在 EPUB / PDF 的容器上）
    // 绑定在 body 上，TXT/MOBI/CBZ 的滚动内容都包含在内
    attachSwipe(body);

    // ---------- 分发 ----------
    if (data.type === 'epub') await buildEpub();
    else if (data.type === 'pdf') await buildPdf(data.url, !!data.imagePdf);
    else if (data.type === 'text') await buildText();
    else if (data.type === 'mobi') await buildMobi();
    else if (data.type === 'cbz') await buildCbz();
    else if (data.type === 'ppt-convert') await buildPptNative();
    else {
      body.append(h('div', { class: 'rd-empty', style: 'padding-top:12vh' },
        h('div', { class: 'big' }, '📄'),
        h('p', {}, '该格式暂不支持在线阅读，可下载后用本地软件打开'),
        h('button', {
          class: 'btn',
          onclick: e => saveFile(data.url, b.filename || data.filename || '', e.currentTarget)
        }, '下载文件')));
    }
  }

  window.Reader = { open, BG_PRESETS, close: () => { if (liveClose) liveClose(); } };
})();
