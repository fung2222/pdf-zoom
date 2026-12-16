import { openDocument, warmup, engineStats, usingNative, releaseTextEngine } from './render-engine.js';

// Replaced with the commit sha when a build is published, so the phone can
// show which code it is actually running.
const BUILD = 'v57';

const stage = document.getElementById('stage');
const canvas = document.getElementById('view');   // retired: kept only as an anchor element
const emptyEl = document.getElementById('empty');
const badge = document.getElementById('badge');
const dropEl = document.getElementById('drop');
const topEl = document.getElementById('top');
const bottomEl = document.getElementById('bottom');
const pgLabel = document.getElementById('pgLabel');
const zoomLabel = document.getElementById('zoomLabel');
const fitBtn = document.getElementById('fitBtn');
const fileInput = document.getElementById('file');
const homeEl = document.getElementById('home');
const homeList = document.getElementById('homeList');
const homeTitle = document.getElementById('homeTitle');
const currentFavoriteBtn = document.getElementById('favoriteBtn');
let homeMode = 'recent';
let homeRenderSeq = 0;   // 防止重疊 render（applyLang 同啟動流程都會叫 renderHome）
let currentFileId = null;
const loadingIndicator = document.getElementById('loadingIndicator');
const loadingText = document.getElementById('loadingText');
let loadingCount = 0;
function beginLoading(label = t('load.default')) {
  loadingCount++;
  if (loadingText) loadingText.textContent = label;
  if (loadingIndicator) loadingIndicator.hidden = false;
}
// Give the browser a frame to actually paint the spinner before we block the
// main thread reading and parsing a 10 MB drawing.
const nextPaint = () => new Promise((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve, 0));
});

function endLoading() {
  loadingCount = Math.max(0, loadingCount - 1);
  if (!loadingCount && loadingIndicator) loadingIndicator.hidden = true;
}

// One switch: 明亮 / 黑暗. The exact colours live in css/app.css.
function applyTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;

  const label = document.getElementById('menuThemeLabel');
  if (label) label.textContent = next === 'dark' ? t('theme.toLight') : t('theme.toDark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = next === 'dark' ? '#0b0b0c' : '#f4f5f7';

  try { localStorage.setItem('pdf-zoom-theme', next); } catch {}
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
}
/* ---------------- language ---------------- */
// One dictionary drives both the static [data-i18n] markup in index.html and
// every UI string the JS sets at runtime. Default Chinese; EN is one tap.
const I18N = {
  zh: {
    'app.title': '快圖PDF',
    'app.tagline': '精簡 · 快速 · 小巧',
    'lang.aria': '切換至英文',
    'menu.aria': '更多選項',
    'theme.aria': '切換明亮或黑暗模式',
    'theme.toDark': '黑暗',
    'theme.toLight': '明亮',
    'home.openPdf': '開啟 PDF',
    'home.openPdfHint': '從手機選擇檔案',
    'install.badge': '加到主畫面 · 離線可用',
    'install.install': '安裝 App',
    'install.installed': '已加入主畫面',
    'install.apk': '下載 APK v1.6.5',
    'install.help': '書籤／主畫面教學',
    'privacy.link': '私隱政策',
    'install.note': 'PWA 離線可用；APK 就係獨立 Android App，兩者可以同時保留。',
    'tab.recent': '最近開啟',
    'tab.favorites': '收藏',
    'home.empty.recent': '尚未開啟 PDF。可以選擇檔案，或從 WhatsApp 分享進來。',
    'home.empty.favorites': '未有收藏的 PDF',
    'stage.drop': '放開即開',
    'stage.empty': '開啟你想放大睇嘅 PDF',
    'stage.pick': '揀檔案',
    'reader.back': '‹ 首頁',
    'reader.find': '尋找圖內文字',
    'reader.find.ph': '尋找圖內文字…',
    'reader.fav': '收藏',
    'reader.fav.add': '加入收藏',
    'reader.fav.remove': '取消收藏',
    'reader.fit': '符合闊度',
    'reader.fitShort': '符合',
    'reader.prev': '上一頁',
    'reader.next': '下一頁',
    'reader.zoomIn': '放大',
    'reader.zoomOut': '縮小',
    'find.prev': '上一個結果',
    'find.next': '下一個結果',
    'find.close': '關閉尋找',
    'find.searching': '尋找中…',
    'find.none': '冇結果',
    'load.default': '載入中…',
    'load.hd': '正在載入高清畫面',
    'load.opening': '正在開啟 PDF',
    'load.reading': '正在讀取 PDF 檔案',
    'load.doc': '正在開啟文件',
    'err.open': '開唔到呢個 PDF：',
    'err.pdfOnly': '只支援 PDF 檔案',
    'badge.partial': '部分區域未能清晰繪製，已保留預覽',
    'date.fmt': '{0} 月 {1} 日 · {2}:{3}',
    'stats.none': '未量到實測：開一次 PDF 就會自動記錄',
    'stats.pages': '{0} 頁',
    'stats.dl': '下載 {0}s',
    'stats.first': '首清 {0}s',
    'stats.nosharp': '未出清晰畫面',
    'stats.pgcost': '頁成本 {0}ms',
    'stats.err': '開檔錯誤：{0}',
    'stats.last': '上次：',
    'build.ver': '版本 ',
    'build.build': '建置 ',
    'help.ios.title': 'iPhone／iPad 加入主畫面',
    'help.ios.s1': '喺 Safari 底部撳「分享」',
    'help.ios.s2': '落去揀「加入主畫面」',
    'help.ios.s3': '撳「新增」，之後喺主畫面開「快圖 PDF」',
    'help.android.title': 'Android 加入主畫面／書籤',
    'help.android.s1': '喺 Chrome 右上角撳「⋮」',
    'help.android.s2': '揀「安裝應用程式」或「加入主畫面」',
    'help.android.s3': '只想儲存網址，就揀「新增書籤」',
    'help.desktop.title': '加入主畫面／書籤',
    'help.desktop.s1': 'Android Chrome：右上角「⋮」→「安裝應用程式」',
    'help.desktop.s2': 'iPhone／iPad Safari：底部「分享」→「加入主畫面」',
    'help.desktop.s3': '桌面瀏覽器：按 Ctrl／Cmd + D 加入書籤',
    'perf.file': '{0}  檔 {1}MB',
    'perf.dlopen': '下載 {0}ms  開檔→清 {1}ms',
    'perf.engine': '引擎 {0}ms  解析 {1}ms',
    'perf.open': '開檔 {0}ms  頁成本 {1}ms  {2}px',
    'perf.tiles': '格數 {0}  {1}MP  清晰 {2}',
    'perf.lag': '上次延遲 {0}ms  命中 {1}',
    'perf.long': '長任務 {0}ms  wasm {1}MB',
    'perf.low': '低階 {0}  重試 {1}',
  },
  en: {
    'app.title': 'PDF Zoom',
    'app.tagline': 'Light · Fast · Compact',
    'lang.aria': 'Switch to Chinese',
    'menu.aria': 'More options',
    'theme.aria': 'Toggle light or dark mode',
    'theme.toDark': 'Dark',
    'theme.toLight': 'Light',
    'home.openPdf': 'Open PDF',
    'home.openPdfHint': 'Pick a file from this device',
    'install.badge': 'Add to home screen · Works offline',
    'install.install': 'Install App',
    'install.installed': 'On home screen',
    'install.apk': 'Download APK v1.6.5',
    'install.help': 'Bookmark / home screen guide',
    'privacy.link': 'Privacy Policy',
    'install.note': 'The PWA works offline; the APK is a standalone Android app — you can keep both.',
    'tab.recent': 'Recent',
    'tab.favorites': 'Favorites',
    'home.empty.recent': 'No PDFs yet. Pick a file, or share one in from WhatsApp.',
    'home.empty.favorites': 'No favorite PDFs yet.',
    'stage.drop': 'Release to open',
    'stage.empty': 'Open the PDF you want to zoom into',
    'stage.pick': 'Pick file',
    'reader.back': '‹ Home',
    'reader.find': 'Find text in drawing',
    'reader.find.ph': 'Find text in drawing…',
    'reader.fav': 'Favorite',
    'reader.fav.add': 'Add to favorites',
    'reader.fav.remove': 'Remove from favorites',
    'reader.fit': 'Fit width',
    'reader.fitShort': 'Fit',
    'reader.prev': 'Previous page',
    'reader.next': 'Next page',
    'reader.zoomIn': 'Zoom in',
    'reader.zoomOut': 'Zoom out',
    'find.prev': 'Previous result',
    'find.next': 'Next result',
    'find.close': 'Close search',
    'find.searching': 'Searching…',
    'find.none': 'No results',
    'load.default': 'Loading…',
    'load.hd': 'Loading high-resolution image',
    'load.opening': 'Opening PDF',
    'load.reading': 'Reading PDF file',
    'load.doc': 'Opening document',
    'err.open': "Couldn't open this PDF: ",
    'err.pdfOnly': 'PDF files only',
    'badge.partial': 'Some areas kept the preview (rendering not sharp)',
    'date.fmt': '{0}/{1} · {2}:{3}',
    'stats.none': 'No measurement yet — open a PDF once and it will be recorded',
    'stats.pages': '{0} pg',
    'stats.dl': 'dl {0}s',
    'stats.first': '1st sharp {0}s',
    'stats.nosharp': 'no clear frame',
    'stats.pgcost': 'pg cost {0}ms',
    'stats.err': 'open error: {0}',
    'stats.last': 'Last: ',
    'build.ver': 'ver ',
    'build.build': 'build ',
    'help.ios.title': 'Add to Home Screen on iPhone / iPad',
    'help.ios.s1': 'Tap Share at the bottom of Safari',
    'help.ios.s2': 'Scroll down and choose "Add to Home Screen"',
    'help.ios.s3': 'Tap "Add", then open the app from your home screen',
    'help.android.title': 'Home screen / bookmark on Android',
    'help.android.s1': 'Tap ⋮ in the top right of Chrome',
    'help.android.s2': 'Choose "Install app" or "Add to Home screen"',
    'help.android.s3': 'Just want the link? Choose "Add bookmark"',
    'help.desktop.title': 'Home screen / bookmark',
    'help.desktop.s1': 'Android Chrome: ⋮ (top right) → "Install app"',
    'help.desktop.s2': 'iPhone / iPad Safari: Share → "Add to Home Screen"',
    'help.desktop.s3': 'Desktop: press Ctrl / Cmd + D to bookmark',
    'perf.file': '{0}  file {1}MB',
    'perf.dlopen': 'fetch {0}ms  open→sharp {1}ms',
    'perf.engine': 'engine {0}ms  parse {1}ms',
    'perf.open': 'open {0}ms  pgCost {1}ms  {2}px',
    'perf.tiles': 'tiles {0}  {1}MP  sharp {2}',
    'perf.lag': 'last lag {0}ms  hits {1}',
    'perf.long': 'long task {0}ms  wasm {1}MB',
    'perf.low': 'low mem {0}  retries {1}',
  },
};
let lang = 'zh';
function t(key, ...vars) {
  const table = I18N[lang] || I18N.zh;
  let s = table[key];
  if (s === undefined) s = I18N.zh[key];
  if (s === undefined) return key;
  vars.forEach((v, i) => { s = s.split('{' + i + '}').join(String(v)); });
  return s;
}
function applyLang(next) {
  lang = next === 'en' ? 'en' : 'zh';
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';
  document.title = t('app.title');
  document.querySelectorAll('[data-i18n]').forEach((el) => { const v = t(el.dataset.i18n); if (v !== undefined) el.textContent = v; });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => el.setAttribute('title', t(el.dataset.i18nTitle)));
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => el.setAttribute('placeholder', t(el.dataset.i18nPh)));
  const langLabel = document.getElementById('menuLangLabel');
  if (langLabel) langLabel.textContent = lang === 'zh' ? 'English' : '中文';
  const installBtn = document.getElementById('installBtn');
  if (installBtn) installBtn.textContent = standaloneMode() ? t('install.installed') : t('install.install');
  try { localStorage.setItem('pdf-zoom-lang', lang); } catch {}
  applyTheme(document.documentElement.dataset.theme || 'dark');   // refresh themeLabel text
  renderHome();
}
function toggleLang() { applyLang(lang === 'zh' ? 'en' : 'zh'); }
try { applyLang(localStorage.getItem('pdf-zoom-lang') || 'zh'); } catch { applyLang('zh'); }

try { applyTheme(localStorage.getItem('pdf-zoom-theme') || 'dark'); } catch { applyTheme('dark'); }



const MAX_ZOOM_RATIO = 100;    // 10000% relative to fit-to-width
function maxScale() { return fitScale * MAX_ZOOM_RATIO; }
const DPR = () => Math.min(window.devicePixelRatio || 1, 3);

let pdf = null;
let documentGeneration = 0;
let pageRequestId = 0;
let renderGeneration = 0;
let pageNum = 1;
let pageCount = 0;
let page = null;

let s = 1, tx = 0, ty = 0;              // s = CSS px per pt; tx/ty = page offset of viewport (CSS px)
let cw = 0, ch = 0;
let fitScale = 1;

let renderTask = null;
let primeGeneration = 0;
let lastRenderMs = 0;
let lastVisibleRenderMs = 0;
let lastRefineRenderMs = 0;
let rafPending = false;
let panRaf = false;
let gestureActive = false;
let lastFile = null;

/* ---------------- sizing ---------------- */

// The page is painted by previewLayer + detailLayer only, so #view never needs
// a backing store. Allocating cw×ch×DPR for it used to waste ~3.4MP (~13MB) on
// a 412×915 phone for a canvas nobody ever sees.
let resizeTimer = null;
let lastCw = 0, lastCh = 0;

function applyResize() {
  const w = stage.clientWidth || window.innerWidth;
  const h = stage.clientHeight || window.innerHeight;
  if (Math.abs(w - lastCw) < 1 && Math.abs(h - lastCh) < 1) return;   // address bar wiggle
  lastCw = w; lastCh = h;
  cw = w;
  ch = h;
  if (page) { clampView(); render(); }
}

// Android fires a burst of resize events while the address bar slides away.
function resize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(applyResize, 150);
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(applyResize, 220));

/* ---------------- view maths ---------------- */

function pageSize() {
  const v = page.view;               // [x0,y0,x1,y1]
  return { w: v[2] - v[0], h: v[3] - v[1] };
}

function clampView() {
  const { w, h } = pageSize();
  const contentW = w * s, contentH = h * s;
  if (contentW <= cw) tx = (cw - contentW) / 2;
  else tx = Math.min(0, Math.max(cw - contentW, tx));
  if (contentH <= ch) ty = (ch - contentH) / 2;
  else ty = Math.min(0, Math.max(ch - contentH, ty));
}

function fitWidth(keepY = false) {
  const { w } = pageSize();
  fitScale = cw / w;
  s = fitScale;
  tx = (cw - w * s) / 2;
  if (!keepY) {
    const { h } = pageSize();
    ty = (ch - h * s) / 2;
  }
  clampView();
}

function stagePoint(clientX, clientY) {
  const rect = stage.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}

function zoomAt(clientX, clientY, factor) {
  const p = stagePoint(clientX, clientY);
  const ns = Math.min(maxScale(), Math.max(fitScale * 0.8, s * factor));
  const k = ns / s;
  // Keep the PDF point beneath the fingers anchored beneath the same point.
  tx = p.x - (p.x - tx) * k;
  ty = p.y - (p.y - ty) * k;
  s = ns;
  clampView();
}

function zoomTo(nextS, clientX = cw / 2, clientY = ch / 2) {
  zoomAt(clientX, clientY, nextS / s);
}

/* ---------------- rendering: full-page preview + one detail canvas ---------------- */

// Phones with little RAM get a smaller pixel budget instead of being allowed to
// creep up to the desktop ceiling. 4GB is Chrome's smallest reported tier.
const LOW_MEMORY = (navigator.deviceMemory || 4) < 4;

const MAX_DETAIL_PIXELS = (LOW_MEMORY ? 6 : 8) * 1024 * 1024;
const MAX_DETAIL_DIMENSION = 8192;
const MAX_PREVIEW_PIXELS = LOW_MEMORY ? 1e6 : 1.5e6;
// One whole-page render pass, measured on the preview: our proxy for how heavy
// this drawing is. Reset per document.
let pageRenderCostMs = 0;
let lastFetchMs = 0;
const stats = { cancels: 0, gestureEndAt: 0, sharpAt: 0, sharpLatencyMs: 0, longTaskMax: 0, cacheHits: 0 };

// What actually happened on this phone, kept after the document is closed so a
// single screenshot of the panel is enough to diagnose a slow drawing.
const session = {
  fileMb: 0, fetchMs: 0, openMs: 0, firstSharpMs: 0,
  lastSharpMs: 0, zooms: [], pans: [], pages: 0,
};
// Persisted so the home screen can show the last run without the user having
// to open a console or remember a gesture.
function saveSessionSummary() {
  try {
    localStorage.setItem('pz-last-run', JSON.stringify({
      name: lastFile && lastFile.name ? lastFile.name : 'PDF',
      mb: session.fileMb,
      fetchMs: session.fetchMs,
      firstMs: session.firstSharpMs,
      pageCostMs: pageRenderCostMs,
      tilePx: TILE_PX,
      pages: session.pages,
      error: session.error || '',
      at: Date.now(),
    }));
  } catch { /* private mode */ }
}

function renderLastRun() {
  const el = document.getElementById('lastRun');
  if (!el) return;
  let rec = null;
  try { rec = JSON.parse(localStorage.getItem('pz-last-run') || 'null'); } catch { /* ignore */ }
  if (!rec || !rec.at) {
    el.textContent = t('stats.none');
    el.hidden = false;
    return;
  }
  const parts = [rec.name || 'PDF', `${rec.mb}MB`];
  if (rec.pages && rec.pages > 1) parts.push(t('stats.pages', rec.pages));
  if (rec.fetchMs) parts.push(t('stats.dl', (rec.fetchMs / 1000).toFixed(1)));
  if (rec.firstMs) parts.push(t('stats.first', (rec.firstMs / 1000).toFixed(1)));
  else parts.push(t('stats.nosharp'));
  if (rec.pageCostMs) parts.push(t('stats.pgcost', rec.pageCostMs));
  if (rec.error) parts.push(t('stats.err', rec.error));
  el.textContent = t('stats.last') + parts.join(' · ');
  el.hidden = false;
}

function recordSharp(when) {
  const ms = Math.round(when);
  session.lastSharpMs = ms;
  if (!session.firstSharpMs) session.firstSharpMs = ms;
}
try {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      stats.longTaskMax = Math.max(stats.longTaskMax, Math.round(entry.duration));
    }
  }).observe({ entryTypes: ['longtask'] });
} catch {}
const previewCache = new Map();

// A failed cell must never turn into a blank page: the preview layer stays and
// we tell the user once, quietly, instead of silently showing nothing.
let badgeTimer = null;
let failNoticeAt = 0;
function renderFailNotice() {
  const now = performance.now();
  if (now - failNoticeAt < 8000 || !badge) return;
  failNoticeAt = now;
  badge.textContent = t('badge.partial');
  badge.hidden = false;
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => { badge.hidden = true; }, 4000);
}
const previewLayer = document.createElement('canvas');
previewLayer.id = 'previewLayer';
previewLayer.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;transform-origin:0 0;will-change:transform;z-index:1;';
stage.insertBefore(previewLayer, canvas.nextSibling);
const previewCtx = previewLayer.getContext('2d', { alpha: false });
const detailLayer = document.createElement('div');
detailLayer.id = 'detailLayer';
detailLayer.style.cssText = 'position:absolute;inset:0;overflow:visible;pointer-events:none;transform-origin:0 0;will-change:transform;z-index:2;';
stage.insertBefore(detailLayer, previewLayer.nextSibling);

// Keeps the previous zoom level's canvases on screen until the new ones land, so
// a pinch never flashes black (which read as "it jumped to the final size").
const staleLayer = document.createElement('div');
staleLayer.id = 'staleLayer';
staleLayer.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;transform-origin:0 0;will-change:transform;z-index:1;';
stage.insertBefore(staleLayer, previewLayer.nextSibling);

let detailTask = null;
let detailTimer = null;
let detailGeneration = 0;

// drawImage() throws when the source canvas is 0x0. Cached frames are zeroed
// when released, so a stale cache hit used to kill the whole open.
function safeDraw(ctx, src, ...rest) {
  if (!ctx || !src) return false;
  const w = src.width || src.naturalWidth || 0;
  const h = src.height || src.naturalHeight || 0;
  if (!w || !h) return false;
  try {
    ctx.drawImage(src, ...rest);
    return true;
  } catch (err) {
    console.warn('draw skipped', err);
    return false;
  }
}

function releaseFrame(frame) {
  if (!frame || !frame.cv) return;
  try { frame.cv.width = 0; frame.cv.height = 0; } catch {}
}

function clearRenderCaches() {
  cancelHiRender();
  resetTiles();
  for (const frame of previewCache.values()) releaseFrame(frame);
  previewCache.clear();
  detailLayer.replaceChildren();
  previewLayer.width = 1;
  previewLayer.height = 1;
  previewLayer.style.display = 'none';
  if (canvas) canvas.style.display = 'none';
}

function cancelHiRender() {
  clearTimeout(detailTimer);
  detailGeneration++;
  tileToken++;
  cancelIdlePrefetch();
  if (tileTask) {
    try { tileTask.cancel(); stats.cancels++; } catch {}
    tileTask = null;
  }
}

function quantizedScale() {
  return Math.pow(2, Math.round(Math.log2(Math.max(s, 0.001)) * 8) / 8);
}

function viewPts() {
  return { x0: -tx / s, y0: -ty / s, w: cw / s, h: ch / s };
}

function applyTransient() {
  const transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
  previewLayer.style.transform = transform;
  detailLayer.style.transform = transform;
  staleLayer.style.transform = transform;
  drawFindOverlay();
}

function cachePreview(n, frame) {
  const old = previewCache.get(n);
  if (old && old !== frame) releaseFrame(old);
  previewCache.delete(n);
  previewCache.set(n, frame);
  while (previewCache.size > 2) {
    const key = previewCache.keys().next().value;
    releaseFrame(previewCache.get(key));
    previewCache.delete(key);
  }
}

async function ensurePreview(n) {
  if (previewCache.has(n)) return previewCache.get(n);
  const doc = pdf;
  const generation = documentGeneration;
  const wasCurrentPage = n === pageNum;
  const currentPageRef = wasCurrentPage ? page : null;
  let p;
  try { p = wasCurrentPage ? currentPageRef : await doc.getPage(n); } catch { return null; }
  if (!doc || doc !== pdf || generation !== documentGeneration ||
      (wasCurrentPage && (pageNum !== n || page !== currentPageRef))) return null;
  const vp1 = p.getViewport({ scale: 1 });
  const pw = vp1.width, ph = vp1.height;
  const targetWidth = Math.min(1400, Math.max(1000, cw * 2.2));
  const ps = Math.min(targetWidth / pw, Math.sqrt(MAX_PREVIEW_PIXELS / (pw * ph)));
  const vp = p.getViewport({ scale: ps });
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(vp.width));
  off.height = Math.max(1, Math.round(vp.height));
  try {
    const t0 = performance.now();
    await p.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
    // Timing one whole-page pass tells us how heavy this drawing is.
    pageRenderCostMs = Math.round(performance.now() - t0);
  } catch (err) {
    off.width = 0; off.height = 0;
    if (err && err.name !== 'RenderingCancelledException') throw err;
    return null;
  }
  if (doc !== pdf || generation !== documentGeneration ||
      (wasCurrentPage && (pageNum !== n || page !== currentPageRef))) {
    off.width = 0; off.height = 0;
    return null;
  }
  const frame = { cv: off, s: ps, page: n, w: pw, h: ph };
  cachePreview(n, frame);
  return frame;
}

function blitFrame(frame) {
  if (!page || !frame || !frame.cv) return;
  const vp = page.getViewport({ scale: 1 });
  if (!frame.cv || !frame.cv.width || !frame.cv.height) return;
  previewLayer.width = frame.cv.width;
  previewLayer.height = frame.cv.height;
  previewLayer.style.width = vp.width + 'px';
  previewLayer.style.height = vp.height + 'px';
  previewCtx.setTransform(1, 0, 0, 1, 0, 0);
  previewCtx.clearRect(0, 0, previewLayer.width, previewLayer.height);
  previewCtx.imageSmoothingEnabled = true;
  previewCtx.imageSmoothingQuality = 'high';
  if (!safeDraw(previewCtx, frame.cv, 0, 0)) return;
  previewLayer.style.display = 'block';
  canvas.style.display = 'none';
  applyTransient();
}

/* ---------------- detail layer: fixed 1024px tile grid ---------------- */
//
// Every sharp canvas is one fixed 1024×1024 device-pixel cell of the page
// (≈1MP ≈4MB). A drag only paints the cells that scroll into view; cells that
// are already on screen stay exactly where they are. That is what makes
// panning back free, and the pixel budget no longer grows with gesture length.

// Cell edge in device px. Each cell render replays the whole page operator
// list, so what costs time is the NUMBER of cells, not their pixels: a heavy
// drawing gets 1536 cells so one screen needs 1–2 renders instead of 6.
let TILE_PX = 1024;
function renderDpr() {
  // Measured on-device: halving the overview's pixel count changed the open
  // time by 0%, because PDFium is bound by executing the page's operators, not
  // by rasterising pixels. So keep the full device pixel ratio (sharp overview).
  return DPR();
}

function pageFitsScreen() {
  if (!page || !cw || !ch) return false;
  const { w, h } = pageSize();
  return w * s <= cw + 1 && h * s <= ch + 1;
}

function singleViewMode() {
  // One pass over the whole sheet costs less than several tiles that each walk
  // the same display list, so a page that fits is drawn as a single cell.
  return pageFitsScreen();
}

function chooseTilePx() {
  // PDFium rasterises a rectangle directly, so a small cell costs little and
  // keeps the cache useful; no need for the big-cell heuristics the JS engine
  // needed.
  return 1024;
}
const TILE_BLEED_PX = 2;                 // paint a hair past the edge to hide seams
const MAX_TILE_CACHE_PIXELS = (LOW_MEMORY ? 8 : 16) * 1024 * 1024;   // ≈8/16 cells ≈32/64MB

const tiles = new Map();      // key → cell record; insertion order doubles as LRU
let tilePixels = 0;
let tileBucket = 0;           // zoom bucket the grid was built for
let tileToken = 0;            // bumped whenever queued work is stale
let tileTask = null;          // current PDF.js render task
let idleHandle = 0;
let idleKind = 'idle';
let panDir = { x: 0, y: 0 };  // last gesture direction, CSS px

function tileGeom(bucket) {
  const pxPerPt = bucket * renderDpr();
  return { pxPerPt, tilePt: TILE_PX / pxPerPt };
}

function tileKeyOf(bucket, i, j) {
  return bucket.toFixed(6) + ':' + i + ':' + j;
}

let staleTimer = 0;
function clearStale() {
  clearTimeout(staleTimer);
  if (!staleLayer) return;
  for (const cv of [...staleLayer.childNodes]) {
    staleLayer.removeChild(cv);
    try { cv.width = 0; cv.height = 0; } catch {}
  }
}

function dropTile(tile) {
  if (!tile) return;
  const cv = tile.canvas;
  if (cv) {
    if (cv.parentNode) cv.parentNode.removeChild(cv);
    try { cv.width = 0; cv.height = 0; } catch {}
  }
  if (tiles.get(tile.key) === tile) tiles.delete(tile.key);
  tilePixels -= tile.pixels || 0;
  if (tilePixels < 0) tilePixels = 0;
}

function cancelIdlePrefetch() {
  if (!idleHandle) return;
  if (idleKind === 'idle' && window.cancelIdleCallback) window.cancelIdleCallback(idleHandle);
  else clearTimeout(idleHandle);
  idleHandle = 0;
}

function resetTiles() {
  tileToken++;
  if (tileTask) { try { tileTask.cancel(); } catch {} tileTask = null; }
  cancelIdlePrefetch();
  clearStale();                       // a second reset must not stack layers
  for (const tile of [...tiles.values()]) {
    if (tile.canvas && staleLayer) {
      staleLayer.appendChild(tile.canvas);       // keep the old picture visible
      tile.canvas = null;
      tilePixels -= tile.pixels || 0;
    } else {
      dropTile(tile);
    }
  }
  tiles.clear();
  clearTimeout(staleTimer);
  staleTimer = setTimeout(clearStale, 3000);
  tilePixels = 0;
  tileBucket = 0;
}

function keepTile(tile) {          // LRU touch: newest last
  tiles.delete(tile.key);
  tiles.set(tile.key, tile);
}

function evictTiles(protectedKeys) {
  if (tilePixels <= MAX_TILE_CACHE_PIXELS) return;
  for (const tile of [...tiles.values()]) {
    if (tilePixels <= MAX_TILE_CACHE_PIXELS) break;
    if (protectedKeys && protectedKeys.has(tile.key)) continue;
    dropTile(tile);
  }
}

function visibleRect(pageW, pageH) {
  const raw = viewPts();
  const x0 = Math.max(0, Math.min(pageW, raw.x0));
  const y0 = Math.max(0, Math.min(pageH, raw.y0));
  const x1 = Math.min(pageW, Math.max(x0 + 1, raw.x0 + raw.w));
  const y1 = Math.min(pageH, Math.max(y0 + 1, raw.y0 + raw.h));
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}

// Cells needed to cover `visible`, nearest-to-centre first so the area under
// the user's eyes is painted before the edges.
function cellsFor(visible, bucket, pageW, pageH) {
  const { pxPerPt, tilePt } = tileGeom(bucket);
  if (singleViewMode()) {
    // Snap the view to half-point steps so tiny finger jitter still hits cache.
    const x = Math.round(visible.x0 * 2) / 2;
    const y = Math.round(visible.y0 * 2) / 2;
    const w = Math.min(pageW - x, Math.ceil(visible.w * 2) / 2 + 1);
    const h = Math.min(pageH - y, Math.ceil(visible.h * 2) / 2 + 1);
    return [{
      key: 'view:' + bucket.toFixed(4) + ':' + x.toFixed(1) + ':' + y.toFixed(1) + ':' + w.toFixed(1) + ':' + h.toFixed(1),
      i: 0, j: 0, x, y, w, h, bucket, pxPerPt, dist: 0,
    }];
  }
  const bleed = TILE_BLEED_PX / pxPerPt;
  const cx = visible.x0 + visible.w / 2;
  const cy = visible.y0 + visible.h / 2;
  const i0 = Math.max(0, Math.floor(visible.x0 / tilePt));
  const i1 = Math.max(i0, Math.floor((visible.x0 + visible.w - 1e-3) / tilePt));
  const j0 = Math.max(0, Math.floor(visible.y0 / tilePt));
  const j1 = Math.max(j0, Math.floor((visible.y0 + visible.h - 1e-3) / tilePt));
  const out = [];
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = i * tilePt;
      const y = j * tilePt;
      if (x >= pageW - 1e-3 || y >= pageH - 1e-3) continue;
      const w = Math.min(tilePt + bleed, pageW - x);
      const h = Math.min(tilePt + bleed, pageH - y);
      out.push({
        key: tileKeyOf(bucket, i, j), i, j, x, y, w, h, bucket, pxPerPt,
        dist: Math.hypot(x + w / 2 - cx, y + h / 2 - cy),
      });
    }
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

async function paintCell(cell, ctx, quality) {
  const scale = cell.pxPerPt * quality;
  let pixelW = Math.max(1, Math.ceil(cell.w * scale));
  let pixelH = Math.max(1, Math.ceil(cell.h * scale));
  // Safety net: a cell must never grow past the single-canvas budget.
  const cap = Math.sqrt(MAX_DETAIL_PIXELS / (pixelW * pixelH));
  if (cap < 1) { pixelW = Math.max(1, Math.floor(pixelW * cap)); pixelH = Math.max(1, Math.floor(pixelH * cap)); }
  if (pixelW > MAX_DETAIL_DIMENSION || pixelH > MAX_DETAIL_DIMENSION) return null;

  const cv = document.createElement('canvas');
  cv.className = 'detail-canvas';
  cv.width = pixelW;
  cv.height = pixelH;
  cv.style.cssText = 'position:absolute;max-width:none;max-height:none;' +
    'left:' + cell.x + 'px;top:' + cell.y + 'px;' +
    'width:' + cell.w + 'px;height:' + cell.h + 'px;' +
    'z-index:' + (cell.i * 4096 + cell.j + 1) + ';';

  const viewport = ctx.pageRef.getViewport({ scale });
  let task;
  try {
    task = ctx.pageRef.render({
      canvasContext: cv.getContext('2d', { alpha: false }),
      viewport,
      transform: [1, 0, 0, 1, -cell.x * scale, -cell.y * scale],
      intent: 'display',
    });
  } catch (err) {
    cv.width = 0; cv.height = 0;
    ctx.failed = true;
    return null;
  }
  ctx.task = task;
  tileTask = task;
  try {
    await task.promise;
  } catch (err) {
    cv.width = 0; cv.height = 0;
    if (err && err.name === 'RenderingCancelledException') ctx.cancelled = true;
    else {
      ctx.failed = true;
      console.warn('tile render failed', err);
    }
    return null;
  } finally {
    if (tileTask === task) tileTask = null;
  }
  if (ctx.token !== tileToken || ctx.pageRef !== page || ctx.generation !== documentGeneration) {
    cv.width = 0; cv.height = 0;
    ctx.cancelled = true;
    return null;
  }
  return cv;
}

function registerCell(cell, cv, quality) {
  const old = tiles.get(cell.key);
  if (old && old.canvas !== cv) dropTile(old);
  detailLayer.appendChild(cv);
  const pixels = cv.width * cv.height;
  const tile = {
    key: cell.key, i: cell.i, j: cell.j, bucket: cell.bucket,
    x: cell.x, y: cell.y, w: cell.w, h: cell.h,
    canvas: cv, pixels, quality, pxPerPt: cv.width / cell.w,
  };
  tiles.set(cell.key, tile);
  tilePixels += pixels;
  return tile;
}

// Cells the current viewport still needs. Exposed for the smoke test and the
// on-device diagnostic so "is anything blank?" has a number, not a guess.
function missingCells() {
  if (!pdf || !page) return [];
  const vp = page.getViewport({ scale: 1 });
  const bucket = quantizedScale();
  const cells = cellsFor(visibleRect(vp.width, vp.height), bucket, vp.width, vp.height);
  if (Math.abs(bucket - tileBucket) > 1e-4) return cells;
  return cells.filter((c) => { const t = tiles.get(c.key); return !t || t.quality < 0.999; });
}

function noteFirstSharp(buffered, ctx, sharp) {
  if (buffered) return;
  recordSharp(stats.sharpLatencyMs || (performance.now() - session.openAt));
  saveSessionSummary();
  if (ctx.firstShown) return;
  ctx.firstShown = true;
  stats.sharpAt = performance.now();
  if (stats.gestureEndAt) {
    stats.sharpLatencyMs = Math.round(stats.sharpAt - stats.gestureEndAt);
    stats.gestureEndAt = 0;
  }
  if (sharp) lastVisibleRenderMs = Math.round(stats.sharpAt - ctx.started);
}

// One half-resolution canvas covering every cell that still has to be painted.
// It sits under the sharp cells (z-index 0) and is thrown away when the queue
// drains; it is what keeps a fresh area looking like content instead of a
// blown-up whole-page preview.
async function paintCoarseOverlay(cells, ctx) {
  const quality = 0.5;
  const scale = ctx.bucket * DPR() * quality;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of cells) {
    x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y);
    x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h);
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0);
  x1 = Math.min(ctx.pageW, x1); y1 = Math.min(ctx.pageH, y1);
  const w = x1 - x0, h = y1 - y0;
  if (!(w > 0 && h > 0)) return null;
  const pixelW = Math.max(1, Math.ceil(w * scale));
  const pixelH = Math.max(1, Math.ceil(h * scale));
  if (pixelW * pixelH > MAX_DETAIL_PIXELS) return null;

  const cv = document.createElement('canvas');
  cv.className = 'detail-canvas detail-overlay';
  cv.width = pixelW;
  cv.height = pixelH;
  cv.style.cssText = 'position:absolute;max-width:none;max-height:none;z-index:0;' +
    'left:' + x0 + 'px;top:' + y0 + 'px;' +
    'width:' + (pixelW / scale) + 'px;height:' + (pixelH / scale) + 'px;';

  const viewport = ctx.pageRef.getViewport({ scale });
  let task;
  try {
    task = ctx.pageRef.render({
      canvasContext: cv.getContext('2d', { alpha: false }),
      viewport,
      transform: [1, 0, 0, 1, -x0 * scale, -y0 * scale],
      intent: 'display',
    });
  } catch (err) {
    return null;
  }
  ctx.task = task;
  tileTask = task;
  try {
    await task.promise;
  } catch (err) {
    cv.width = 0; cv.height = 0;
    return null;
  } finally {
    if (tileTask === task) tileTask = null;
  }
  if (ctx.token !== tileToken || ctx.pageRef !== page || ctx.generation !== documentGeneration) {
    cv.width = 0; cv.height = 0;
    return null;
  }
  detailLayer.appendChild(cv);
  stats.placeholders = (stats.placeholders || 0) + 1;
  return cv;
}

function prefetchCell(pageW, pageH) {
  if (!pdf || !page || gestureActive || singleViewMode()) return null;
  if (!panDir.x && !panDir.y) return null;
  const bucket = quantizedScale();
  if (Math.abs(bucket - tileBucket) > 1e-4) return null;
  const { pxPerPt, tilePt } = tileGeom(bucket);
  const visible = visibleRect(pageW, pageH);
  const i0 = Math.floor(visible.x0 / tilePt);
  const i1 = Math.floor((visible.x0 + visible.w) / tilePt);
  const j0 = Math.floor(visible.y0 / tilePt);
  const j1 = Math.floor((visible.y0 + visible.h) / tilePt);
  const midI = Math.round((i0 + i1) / 2);
  const midJ = Math.round((j0 + j1) / 2);
  let i = midI, j = midJ;
  if (Math.abs(panDir.x) >= Math.abs(panDir.y)) {
    // Finger moved right → new page area appears on the left.
    i = panDir.x > 0 ? i0 - 1 : i1 + 1;
  } else {
    j = panDir.y > 0 ? j0 - 1 : j1 + 1;
  }
  if (i < 0 || j < 0) return null;
  const x = i * tilePt, y = j * tilePt;
  if (x >= pageW - 1e-3 || y >= pageH - 1e-3) return null;
  const key = tileKeyOf(bucket, i, j);
  if (tiles.has(key)) return null;
  const bleed = TILE_BLEED_PX / pxPerPt;
  return {
    key, i, j, x, y, bucket, pxPerPt,
    w: Math.min(tilePt + bleed, pageW - x),
    h: Math.min(tilePt + bleed, pageH - y),
  };
}

function scheduleIdlePrefetch(pageW, pageH) {
  if (idleHandle || gestureActive || tileTask) return;
  const run = () => {
    idleHandle = 0;
    if (!pdf || !page || gestureActive || tileTask) return;
    const cell = prefetchCell(pageW, pageH);
    if (!cell) return;
    // Prefetching is allowed to retire the least recently used off-screen cell,
    // never one the current viewport is showing.
    if (tilePixels + TILE_PX * TILE_PX > MAX_TILE_CACHE_PIXELS) {
      const keep = new Set(cellsFor(visibleRect(pageW, pageH), cell.bucket, pageW, pageH).map((c) => c.key));
      for (const tile of [...tiles.values()]) {
        if (tilePixels + TILE_PX * TILE_PX <= MAX_TILE_CACHE_PIXELS) break;
        if (keep.has(tile.key)) continue;
        dropTile(tile);
      }
    }
    const ctx = {
      token: tileToken, pageRef: page, generation: documentGeneration,
      pageW, pageH, started: performance.now(), firstShown: false, buffered: true,
    };
    paintCell(cell, ctx, 1).then((cv) => {
      if (!cv) return;
      registerCell(cell, cv, 1);
      const keep = new Set(cellsFor(visibleRect(pageW, pageH), cell.bucket, pageW, pageH).map((c) => c.key));
      evictTiles(keep);
      stats.prefetch = (stats.prefetch || 0) + 1;
      scheduleIdlePrefetch(pageW, pageH);
    }).catch(() => {});
  };
  if (window.requestIdleCallback) {
    idleKind = 'idle';
    idleHandle = window.requestIdleCallback(run, { timeout: 600 });
  } else {
    idleKind = 'timeout';
    idleHandle = setTimeout(run, 180);
  }
}

let softRefineTimer = 0;

async function renderDetail({ buffered = false, showLoading = true } = {}) {
  if (!pdf || !page || gestureActive) return;
  const doc = pdf;
  const pageRef = page;
  const pageNo = pageNum;
  const generation = documentGeneration;
  const vp1 = pageRef.getViewport({ scale: 1 });
  const pageW = vp1.width, pageH = vp1.height;
  const bucket = quantizedScale();

  const wantPx = chooseTilePx();
  if (wantPx !== TILE_PX) { TILE_PX = wantPx; resetTiles(); }

  if (Math.abs(bucket - tileBucket) > 1e-4) {
    // At 100% the page is a single big canvas. Repainting it on every small
    // pinch is what made the fit view feel rough: keep the canvas we already
    // have on screen (CSS stretches it a shade) and refine once the finger rests.
    const ratio = tileBucket > 0 ? bucket / tileBucket : 0;
    const softOk = singleViewMode() && tiles.size > 0 &&
      ratio > 0.80 && ratio < 1.25 &&
      [...tiles.values()].every((tl) => tl.quality >= 0.999);
    if (!softOk) {
      // A new zoom level means a new pixel grid: the old cells cannot be reused.
      resetTiles();
      tileBucket = bucket;
    } else {
      clearTimeout(softRefineTimer);
      softRefineTimer = setTimeout(() => {
        if (gestureActive || !pdf) return;
        resetTiles();
        tileBucket = quantizedScale();
        renderDetail({ showLoading: false }).catch(() => {});
      }, 900);
      return;
    }
  }

  const visible = visibleRect(pageW, pageH);
  const cells = cellsFor(visible, bucket, pageW, pageH);
  const protectedKeys = new Set(cells.map((c) => c.key));
  const missing = [];
  for (const cell of cells) {
    const tile = tiles.get(cell.key);
    if (tile && tile.quality >= 0.999) {
      if (!buffered) { keepTile(tile); stats.cacheHits++; }
    } else {
      // A half-resolution stand-in still counts as missing: it gets upgraded.
      if (tile && !buffered) stats.cacheHits++;
      missing.push(cell);
    }
  }
  if (!missing.length) {
    if (!buffered) scheduleIdlePrefetch(pageW, pageH);
    return;
  }

  const token = ++tileToken;
  if (tileTask) { try { tileTask.cancel(); stats.cancels++; } catch {} tileTask = null; }
  if (showLoading) beginLoading(t('load.hd'));
  const ctx = {
    token, pageRef, pageNo, generation, pageW, pageH, bucket,
    started: performance.now(), firstShown: false, buffered,
  };
  // One cheap half-resolution pass over everything that is missing, so a fresh
  // area shows real content (2× blur) instead of the whole-page preview while
  // the sharp cells are still queued.
  // The overlay costs one extra full operator-list walk, so only spend it when
  // the page preview is much blurrier than the target and most of the screen is
  // actually missing (opening / zooming, not a small pan strip).
  let missingArea = 0;
  let visibleArea = 0;
  for (const cell of missing) missingArea += cell.w * cell.h;
  for (const cell of cells) visibleArea += cell.w * cell.h;
  const previewFrame = previewCache.get(pageNo);
  const previewS = previewFrame && previewFrame.s ? previewFrame.s : 0;
  const previewBlur = previewS ? (bucket * DPR()) / previewS : 99;
  const hadSharp = staleLayer.childNodes.length > 0;
  // A whole-page coarse pass costs a full operator walk; only pay for it when
  // there is nothing sharp on screen to stretch in the meantime.
  const worthOverlay = !hadSharp && previewBlur > 3 && missingArea > visibleArea * 0.5;

  let overlay = null;
  if (!buffered && missing.length > 1 && worthOverlay) {
    overlay = await paintCoarseOverlay(missing, ctx);
    if (ctx.firstShown === false && overlay) {
      ctx.firstShown = true;
      stats.sharpAt = performance.now();
      if (stats.gestureEndAt) {
        stats.sharpLatencyMs = Math.round(stats.sharpAt - stats.gestureEndAt);
        stats.gestureEndAt = 0;
      }
    }
  }
  try {
    let painted = 0;
    for (const cell of missing) {
      if (token !== tileToken || gestureActive) break;
      const have = tiles.get(cell.key);
      if (have && have.quality >= 0.999) continue;
      if (!painted && !buffered && !overlay) {
        // Single missing cell: a 512px stand-in lands while the sharp one draws.
        const quick = await paintCell(cell, ctx, 0.5);
        if (quick) {
          registerCell(cell, quick, 0.5);
          stats.placeholders = (stats.placeholders || 0) + 1;
          noteFirstSharp(buffered, ctx, false);
          painted = 1;
        }
        if (token !== tileToken || gestureActive) break;
      }
      ctx.failed = false;
      let sharp = await paintCell(cell, ctx, 1);
      if (!sharp && ctx.failed && !ctx.cancelled) {
        // Complex pages can blow up a full-resolution pass. Retry the same cell
        // once at 0.7 scale instead of leaving a hole in the page.
        ctx.failed = false;
        sharp = await paintCell(cell, ctx, 0.7);
        if (sharp) stats.reducedPasses = (stats.reducedPasses || 0) + 1;
      }
      if (sharp) {
        registerCell(cell, sharp, 1);
        noteFirstSharp(buffered, ctx, true);
        ctx.failStreak = 0;
        painted++;
      } else if (ctx.failed) {
        ctx.failStreak = (ctx.failStreak || 0) + 1;
        if (ctx.failStreak >= 2) renderFailNotice();
      }
    }
  } finally {
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    evictTiles(protectedKeys);
    if (showLoading) endLoading();
  }
  if (token === tileToken) {
    if (!buffered) {
      saveSessionSummary();
      // When the page fits we skip the preview pass, so derive the page cost from
      // the first real render instead of leaving it at 0.
      if (!pageRenderCostMs) pageRenderCostMs = lastRenderMs;
    }
    if (!buffered && !snapshotSaved && pageNum === 1 && tiles.size) {
      void saveCurrentSnapshot(previewCache.get(pageNum) || null).then((ok) => {
        if (ok) snapshotSaved = true;
      });
    }
    lastRenderMs = Math.round(performance.now() - ctx.started);
    if (!buffered) lastRefineRenderMs = 0; else lastRefineRenderMs = lastRenderMs;
    scheduleIdlePrefetch(pageW, pageH);
  }
}

function scheduleDetailRender(immediate = false) {
  clearTimeout(detailTimer);
  if (gestureActive) return;
  const delay = immediate ? 0 : 120;
  detailTimer = setTimeout(() => renderDetail().catch(err => console.warn(err)), delay);
}

function schedulePaint() {
  if (panRaf) return;
  panRaf = true;
  requestAnimationFrame(() => {
    panRaf = false;
    applyTransient();
  });
}

async function render(options = {}) {
  if (!page) return;
  rafPending = false;
  if (gestureActive) { schedulePaint(); return; }
  applyTransient();
  updateHud();
  scheduleDetailRender(!!options.immediate);
}

function scheduleRender() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; render(); });
}

/* ---------------- hud ---------------- */

let hudTimer = null, chromeTimer = null, lastFlash = 0, zoomTimer = null;
function updateHud() {
  if (!pdf) return;
  pgLabel.textContent = `${pageNum} / ${pageCount}`;
  const pct = Math.round((s / fitScale) * 100);
  zoomLabel.textContent = pct + '%';
  badge.hidden = !(failNoticeAt && performance.now() - failNoticeAt < 4000);
}

function flashZoom() {
  const now = performance.now();
  if (now - lastFlash < 90) { debouncedZoomLabel(); return; }   // don't thrash the DOM mid-pinch
  lastFlash = now;
  const pct = Math.round((s / fitScale) * 100);
  badge.textContent = pct + '%';
  badge.hidden = false;
  zoomLabel.textContent = pct + '%';
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => { badge.hidden = true; }, 900);
}

function debouncedZoomLabel() {
  clearTimeout(zoomTimer);
  zoomTimer = setTimeout(() => {
    zoomLabel.textContent = Math.round((s / fitScale) * 100) + '%';
  }, 120);
}

function showChrome() {
  document.body.classList.remove('hide-chrome');
  clearTimeout(chromeTimer);
  chromeTimer = setTimeout(() => {
    if (pdf && !gestureActive) document.body.classList.add('hide-chrome');
  }, 3200);
}

/* ---------------- gestures ---------------- */

const pointers = new Map();
let dragStart = null, pinchStart = null;
let tapInfo = { t: 0, x: 0, y: 0 };
let moved = 0;
let tapChromeHidden = false;   // chrome state when the finger landed

stage.addEventListener('pointerdown', (e) => {
  if (!pdf) return;
  if (pointers.size === 0) {
    cancelHiRender();
    tapChromeHidden = document.body.classList.contains('hide-chrome');
  }
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  gestureActive = true;
  moved = 0;
  document.body.classList.remove('hide-chrome');

  if (pointers.size === 1) {
    dragStart = { x: e.clientX, y: e.clientY, tx, ty };
    pinchStart = null;
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const rect = stage.getBoundingClientRect();
    pinchStart = {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      cx: (a.x + b.x) / 2 - rect.left,
      cy: (a.y + b.y) / 2 - rect.top,
      s, tx, ty,
    };
    dragStart = null;
  }
});

stage.addEventListener('pointermove', (e) => {
  if (!pdf || !pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size === 1 && dragStart) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    moved = Math.max(moved, Math.hypot(dx, dy));
    // The drawing must follow the finger.
    panDir = { x: dx, y: dy };
    tx = dragStart.tx + dx;
    ty = dragStart.ty + dy;
    clampView();
    schedulePaint();
  } else if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const rect = stage.getBoundingClientRect();
    const cx = (a.x + b.x) / 2 - rect.left;
    const cy = (a.y + b.y) / 2 - rect.top;

    // Both fingers usually land almost on the same spot. Dividing by that tiny
    // distance is what made the first spread leap straight to a random zoom, so
    // keep re-baselining until they are clearly apart, then move in small steps.
    if (dist < 56) {
      pinchStart = { ...pinchStart, dist, cx, cy, s, tx, ty };
      return;
    }
    moved = 99;
    // Track the fingers 1:1. The guard against a tiny starting distance lives
    // above, so a wide sanity clamp is all that is needed here.
    const factor = Math.min(1.9, Math.max(0.52, dist / Math.max(56, pinchStart.dist)));
    const ns = Math.min(maxScale(), Math.max(fitScale * 0.8, pinchStart.s * factor));
    const k = ns / pinchStart.s;
    // Keep the PDF point under the pinch midpoint under the moving midpoint.
    tx = cx - (pinchStart.cx - pinchStart.tx) * k;
    ty = cy - (pinchStart.cy - pinchStart.ty) * k;
    s = ns;
    pinchStart = { dist, cx, cy, s, tx, ty };
    clampView();
    schedulePaint();
    flashZoom();
  }
});

function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);

  if (pointers.size === 1) {
    const [p] = [...pointers.values()];
    dragStart = { x: p.x, y: p.y, tx, ty };
    pinchStart = null;
  }
  if (pointers.size === 0) {
    gestureActive = false;
    stats.gestureEndAt = performance.now();
    stats.sharpLatencyMs = 0;
    dragStart = null;
    pinchStart = null;
    const isTap = moved < 7 && lastFile !== null;
    if (isTap) {
      const now = Date.now();
      const dbl = now - tapInfo.t < 320 && Math.hypot(e.clientX - tapInfo.x, e.clientY - tapInfo.y) < 40;
      if (dbl) {
        tapInfo.t = 0;
        // Each double tap zooms deeper (2x at the tapped point) until the cap;
        // one more double tap at 10000% returns to fit-width.
        if (s >= maxScale() * 0.999) { fitWidth(); render({ immediate: true }); }
        else { zoomAt(e.clientX, e.clientY, 2); render({ immediate: true }); }
        flashZoom();
        return;
      }
      tapInfo = { t: now, x: e.clientX, y: e.clientY };
      // single tap toggles chrome: hide every button, or bring them back.
      if (tapChromeHidden) {
        render({ immediate: true });
        showChrome();
      } else {
        clearTimeout(chromeTimer);
        document.body.classList.add('hide-chrome');
        render({ immediate: true });
      }
      return;
    }
    render({ immediate: true });
    showChrome();
  }
}
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);

stage.addEventListener('wheel', (e) => {
  if (!pdf) return;
  e.preventDefault();
  if (e.ctrlKey) {
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0035));
    flashZoom();
  } else {
    tx += e.deltaX; ty += e.deltaY; clampView();
  }
  scheduleRender();
}, { passive: false });

/* ---------------- open pdf ---------------- */

async function openPdf(data, name, existingFileId = null) {
  name = prettyName(name);
  const openId = ++documentGeneration;
  session.fileMb = +(data.byteLength / 1e6).toFixed(1);
  session.name = name || 'document.pdf';
  session.error = '';
  session.openStartAt = performance.now();
  currentFileKey = { name: session.name, size: data.byteLength };
  snapshotSaved = false;
  session.fetchMs = lastFetchMs;
  session.firstSharpMs = 0;
  session.lastSharpMs = 0;
  session.openAt = performance.now();
  session.firstSharpMs = 0;
  saveSessionSummary();   // even a failed or abandoned open leaves a trace
  pageRenderCostMs = 0;
  currentFileId = null;
  pageRequestId++;
  primeGeneration++;
  cancelHiRender();
  homeEl.hidden = true;
  stage.hidden = false;
  topEl.hidden = false;
  beginLoading(t('load.opening'));
  findState.matches = [];
  findState.index = -1;
  findState.token++;
  drawFindOverlay();
  emptyEl.hidden = true;
  await nextPaint();                 // let the spinner paint before we block
  // Do not copy the PDF before it has rendered: on a 40MB drawing the old
  // slice() added a second full copy at the most memory-sensitive moment.
  // IndexedDB is written after the first page is on screen instead.
  const canKeep = data.byteLength <= 40e6;
  try {
    const doc = await openDocument(data);
    if (openId !== documentGeneration) {
      try { await doc.destroy(); } catch {}
      return;
    }
    const oldPdf = pdf;
    pdf = doc;
    page = null;
    clearRenderCaches();
    if (oldPdf && oldPdf !== doc) { try { await oldPdf.destroy(); } catch {} }
    session.openCostMs = Math.round(performance.now() - session.openStartAt);
    session.engineMs = engineStats.libMs;
    session.parseMs = engineStats.lastParseMs;
    pageCount = doc.numPages;
    pageNum = 1;
    session.pages = pageCount;
    session.name = name || 'document.pdf';
    saveSessionSummary();
    await loadPage(1, { keepView: false });
    topEl.hidden = false; bottomEl.hidden = false;
    pgLabel.hidden = false; fitBtn.hidden = false;
    lastFile = { name: name || 'document.pdf' };
    homeEl.hidden = true;
    stage.hidden = false;
    topEl.hidden = false; bottomEl.hidden = false;
    pgLabel.hidden = false; fitBtn.hidden = false;
    showChrome();
    // Do not hold the first visible page behind IndexedDB writes (or a large
    // defensive copy of the PDF). The library only needs the original bytes;
    // make the persistence copy after the user already has something on screen.
    void (async () => {
      const savedId = canKeep ? await saveRecentFile(data.slice(0), lastFile.name, existingFileId) : null;
      if (openId !== documentGeneration) return;
      currentFileId = savedId;
      lastFile.id = savedId;
      if (openId === documentGeneration) updateFavoriteButton();
    })();
  } catch (err) {
    if (openId === documentGeneration) {
      console.error(err);
      session.error = (err && err.message) ? String(err.message).slice(0, 80) : String(err).slice(0, 80);
      saveSessionSummary();
      alert(t('err.open') + (err && err.message ? err.message : err));
      emptyEl.hidden = false;
    }
  } finally {
    endLoading();
  }
}

async function loadPage(n, { keepView = true } = {}) {
  if (!pdf || n < 1 || n > pageCount) return;
  const doc = pdf;
  const generation = documentGeneration;
  const requestId = ++pageRequestId;
  primeGeneration++;
  cancelHiRender();
  clearStale();
  let nextPage;
  try { nextPage = await doc.getPage(n); } catch (err) {
    if (requestId === pageRequestId) console.warn('page load failed', err);
    return;
  }
  if (doc !== pdf || generation !== documentGeneration || requestId !== pageRequestId) return;
  page = nextPage;
  pageNum = n;
  resetTiles();
  detailLayer.replaceChildren();
  if (!keepView) { fitWidth(); }
  else { clampView(); }
  // If the page fits on screen, one render covers everything: a separate
  // whole-page preview would just rasterise the same content twice.
  const fits = pageFitsScreen();
  let prev = fits ? null : previewCache.get(n);
  if (!fits && !prev) {
    // Paint a lightweight whole-page preview first; refine it to full quality
    // after the page is already visible.
    try { prev = await ensurePreview(n); } catch {}
    if (doc !== pdf || generation !== documentGeneration || requestId !== pageRequestId) return;
  }
  let snapShown = false;
  if (!prev && n === 1) {
    snapShown = await blitSnapshot();
    if (snapShown) updateHud();
  }
  if (prev) { blitFrame(prev); updateHud(); }
  await render({ immediate: !prev && !snapShown });
}

function nextPage() {
  if (!pdf || pageNum >= pageCount) return;
  loadPage(pageNum + 1);
}
function prevPage() {
  if (!pdf || pageNum <= 1) return;
  loadPage(pageNum - 1);
}

/* ---------------- files ---------------- */

// Shared links arrive percent-encoded; show the drawing's real name.
function prettyName(name) {
  let value = name || 'document.pdf';
  for (let i = 0; i < 3; i++) {
    let next = value;
    try { next = decodeURIComponent(value); } catch { break; }
    if (next === value) break;
    value = next;
  }
  return value.replace(/\+/g, ' ');
}

async function handleFile(file) {
  if (!file) return;
  if (!/pdf$/i.test(file.name || '') && file.type !== 'application/pdf') {
    alert(t('err.pdfOnly'));
    return;
  }
  beginLoading(t('load.reading'));
  try {
    const buf = await file.arrayBuffer();
    await openPdf(new Uint8Array(buf), prettyName(file.name));
  } finally { endLoading(); }
}

fileInput.addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  fileInput.value = '';
  handleFile(f);
});

/* PWA install + browser bookmark guidance. Browsers only allow a real install
 * prompt when they fire beforeinstallprompt; otherwise the button opens exact
 * platform instructions instead of doing nothing. */
let deferredInstallPrompt = null;
function standaloneMode() {
  return window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
}
function installHelpSteps() {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return {
      title: t('help.ios.title'),
      steps: [t('help.ios.s1'), t('help.ios.s2'), t('help.ios.s3')]
    };
  }
  if (/Android/.test(ua)) {
    return {
      title: t('help.android.title'),
      steps: [t('help.android.s1'), t('help.android.s2'), t('help.android.s3')]
    };
  }
  return {
    title: t('help.desktop.title'),
    steps: [t('help.desktop.s1'), t('help.desktop.s2'), t('help.desktop.s3')]
  };
}
function showInstallHelp(show) {
  const panel = document.getElementById('installHelp');
  const toggle = document.getElementById('bookmarkHelpBtn');
  if (!panel || !toggle) return;
  const next = show === undefined ? panel.hidden : !!show;
  panel.hidden = !next;
  toggle.setAttribute('aria-expanded', String(next));
  if (!next) return;
  const help = installHelpSteps();
  panel.innerHTML = [
    `<p>${help.title}</p>`,
    `<ol>${help.steps.map((step) => `<li>${step}</li>`).join('')}</ol>`,
    `<div class="install-note">${t('install.note')}</div>`,
  ].join('');
}
async function requestInstall() {
  showInstallHelp(false);
  if (!deferredInstallPrompt) {
    showInstallHelp(true);
    return;
  }
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice && choice.outcome !== 'accepted') showInstallHelp(true);
  } catch {
    showInstallHelp(true);
  }
}
function wireInstallCard() {
  const button = document.getElementById('installBtn');
  const toggle = document.getElementById('bookmarkHelpBtn');
  if (window.NativePdf) {
    const card = document.querySelector('.install-card');
    if (card) card.hidden = true;
    return;
  }
  if (!button || !toggle) return;
  const setInstalled = () => {
    button.textContent = standaloneMode() ? t('install.installed') : t('install.install');
  };
  setInstalled();
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    button.textContent = t('install.install');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setInstalled();
    showInstallHelp(false);
  });
  button.addEventListener('click', requestInstall);
  toggle.addEventListener('click', () => showInstallHelp());
}
wireInstallCard();

document.getElementById('openBtn').addEventListener('click', () => openFind(findBar.hidden));
document.getElementById('homeOpen').addEventListener('click', () => fileInput.click());
document.getElementById('homeRecent').addEventListener('click', () => { homeMode='recent'; renderHome(); });
document.getElementById('homeFavorites').addEventListener('click', () => { homeMode='favorites'; renderHome(); });
/* home "..." menu: theme + language in one dropdown */
const homeMenu = document.getElementById('homeMenu');
const menuBtn = document.getElementById('menuBtn');
menuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const open = homeMenu.hidden;
  homeMenu.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  if (!homeMenu.hidden && !homeMenu.contains(e.target) && e.target !== menuBtn) {
    homeMenu.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
  }
});
document.getElementById('menuTheme').addEventListener('click', () => { toggleTheme(); homeMenu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); });
document.getElementById('menuLang').addEventListener('click', () => { toggleLang(); homeMenu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); });
document.getElementById('backHome').addEventListener('click', closeReaderToHome);
currentFavoriteBtn.addEventListener('click', toggleCurrentFavorite);
document.getElementById('pick').addEventListener('click', () => fileInput.click());
document.getElementById('zoomIn').addEventListener('click', () => { zoomAt(cw / 2, ch / 2, 1.5); render({ immediate: true }); flashZoom(); });
document.getElementById('zoomOut').addEventListener('click', () => { zoomAt(cw / 2, ch / 2, 1 / 1.5); render({ immediate: true }); flashZoom(); });
fitBtn.addEventListener('click', () => { fitWidth(); render({ immediate: true }); flashZoom(); });

window.addEventListener('keydown', (e) => {
  if (!pdf) return;
  if (e.target && e.target.closest && e.target.closest('input,textarea,[contenteditable]')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') nextPage();
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') prevPage();
  if (e.key === '+' || e.key === '=') { zoomAt(cw / 2, ch / 2, 1.4); render({ immediate: true }); }
  if (e.key === '-' || e.key === '_') { zoomAt(cw / 2, ch / 2, 1 / 1.4); render({ immediate: true }); }
  if (e.key === '0') { fitWidth(); render({ immediate: true }); }
});

/* debug/automation hook (harmless in production) */
window.__pz = {
  state: () => ({ s, tx, ty, fitScale, pageNum, pageCount, cw, ch }),
  pan: (dx, dy) => { panDir = { x: dx, y: dy }; tx -= dx; ty -= dy; clampView(); render(); },
  zoomAt, fit: () => { fitWidth(); render(); }, nextPage, prevPage,
  text: async (n) => {
    const idx = n === undefined ? pageNum : n;
    const pg = idx === pageNum ? page : (pdf ? await pdf.getPage(idx) : null);
    if (!pg || !pg.getText) return null;
    const layer = await pg.getText();
    return { chars: layer.text.length, sample: layer.text.slice(0, 140) };
  },
  perf: () => {
    const canvases = [...detailLayer.querySelectorAll('canvas')];
    let mpx = 0;
    canvases.forEach((c) => { mpx += (c.width * c.height) / 1e6; });
    const needed = quantizedScale() * renderDpr();
    let sharpness = 0;
    if (page) {
      const v = viewPts();
      const cx = v.x0 + v.w / 2, cy = v.y0 + v.h / 2;
      for (const t of tiles.values()) {
        if (t.quality < 0.9) continue;
        if (cx >= t.x && cx <= t.x + t.w && cy >= t.y && cy <= t.y + t.h) {
          sharpness = Math.max(sharpness, t.pxPerPt / needed);
        }
      }
    }
    return {
      detailReady: tiles.size > 0,
      detailScale: tileBucket ? +tileBucket.toFixed(3) : 0,
      previews: previewCache.size,
      lastRenderMs, lastVisibleRenderMs, lastRefineRenderMs,
      tileCount: tiles.size,
      detailMpx: +mpx.toFixed(2),
      detailCanvases: canvases.length,
      sharpness: +sharpness.toFixed(2),
      sharpLatencyMs: stats.sharpLatencyMs,
      cancels: stats.cancels,
      longTaskMaxMs: stats.longTaskMax,
      cacheHits: stats.cacheHits,
      tileCacheMpx: +(tilePixels / 1e6).toFixed(2),
      placeholders: stats.placeholders || 0,
      prefetch: stats.prefetch || 0,
      reducedPasses: stats.reducedPasses || 0,
      lowMemory: LOW_MEMORY,
      budgetMpx: +(MAX_TILE_CACHE_PIXELS / 1e6).toFixed(0),
    };
  },
  benchReset: () => {
    stats.cancels = 0; stats.longTaskMax = 0; stats.sharpLatencyMs = 0;
    stats.gestureEndAt = 0; stats.sharpAt = 0;
  },
  buttonZoom: (f) => { zoomAt(cw / 2, ch / 2, f); render({ immediate: true }); },
  gestureEnd: () => { stats.gestureEndAt = performance.now(); stats.sharpLatencyMs = 0; render({ immediate: true }); },
  zoom: (f) => { zoomAt(cw / 2, ch / 2, f); render(); },
  zoomTo: (target) => { zoomTo(target); render(); },

  prime: () => render(),
  dbg: { render, page: () => page, previews: () => [...previewCache.keys()],
    tiles: () => [...tiles.values()].map((t) => ({
      i: t.i, j: t.j, scale: +t.bucket.toFixed(3), q: t.quality,
      mpx: +(t.pixels / 1e6).toFixed(2),
      css: (+t.canvas.style.left.replace('px', '')).toFixed(0) + ',' + (+t.canvas.style.top.replace('px', '')).toFixed(0),
    })),
    missing: () => missingCells().length,
    panel: () => togglePerfPanel(),
    overlay: () => !!detailLayer.querySelector('.detail-overlay'),
    coverage: () => {
      const miss = missingCells();
      if (!miss.length) return 1;
      const need = cellsFor(visibleRect(page.getViewport({ scale: 1 }).width, page.getViewport({ scale: 1 }).height),
        quantizedScale(), page.getViewport({ scale: 1 }).width, page.getViewport({ scale: 1 }).height);
      const total = need.reduce((a, c) => a + c.w * c.h, 0) || 1;
      const gone = miss.reduce((a, c) => a + c.w * c.h, 0);
      return +((1 - gone / total).toFixed(3));
    },
    visible: () => { const v = viewPts(); return { x0: +v.x0.toFixed(1), y0: +v.y0.toFixed(1), w: +v.w.toFixed(1), h: +v.h.toFixed(1) }; },
  },
};

/* drag & drop (desktop) */
['dragenter', 'dragover'].forEach((ev) =>
  stage.addEventListener(ev, (e) => { e.preventDefault(); dropEl.hidden = false; }));
['dragleave', 'drop'].forEach((ev) =>
  stage.addEventListener(ev, (e) => { e.preventDefault(); dropEl.hidden = true; }));
stage.addEventListener('drop', (e) => {
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) handleFile(f);
});


/* ---------------- home library ---------------- */

function makeFileId() {
  return (crypto && crypto.randomUUID) ? crypto.randomUUID() : 'f-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

async function pruneLibrary(count) {
  try {
    const db = await idb();
    const all = await new Promise((resolve) => {
      const req = db.transaction('files', 'readonly').objectStore('files').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
    const victims = all.filter((item) => !item.favorite)
      .sort((a, b) => (a.openedAt || 0) - (b.openedAt || 0))
      .slice(0, count);
    if (!victims.length) return 0;
    const tx = db.transaction('files', 'readwrite');
    const store = tx.objectStore('files');
    for (const victim of victims) store.delete(victim.id);
    return victims.length;
  } catch (err) {
    console.warn('library prune failed', err);
    return 0;
  }
}

async function saveRecentFile(data, name, existingId = null, retried = false) {
  try {
    const db = await idb();
    const id = existingId || makeFileId();
    const tx = db.transaction('files', 'readwrite');
    const store = tx.objectStore('files');
    const previous = await new Promise(resolve => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    store.put({
      id, name, blob: new Blob([data], {type:'application/pdf'}),
      favorite: !!(previous && previous.favorite),
      openedAt: Date.now(), page: pageNum || 1
    });
    const allReq = store.getAll();
    allReq.onsuccess = () => {
      const recent = (allReq.result || [])
        .filter(item => !item.favorite)
        .sort((a,b)=>(b.openedAt||0)-(a.openedAt||0));
      for (const stale of recent.slice(20)) store.delete(stale.id);
    };
    return id;
  } catch (err) {
    // A full storage bucket should not stop the user opening a drawing: drop
    // the oldest non-favourite entries and try exactly once more.
    if (!retried && err && (err.name === 'QuotaExceededError' || /quota/i.test(err.message || ''))) {
      const removed = await pruneLibrary(3);
      console.warn(`library full, pruned ${removed} old file(s) and retrying`);
      if (removed) return saveRecentFile(data, name, existingId, true);
    }
    console.warn('library save failed', err);
    return existingId;
  }
}

async function getLibraryFiles() {
  const db = await idb();
  const tx = db.transaction('files', 'readonly');
  const req = tx.objectStore('files').getAll();
  return await new Promise(resolve => {
    req.onsuccess = () => resolve((req.result || []).sort((a,b)=>(b.openedAt||0)-(a.openedAt||0)));
    req.onerror = () => resolve([]);
  });
}

async function renderHome() {
  if (!homeList) return;
  const seq = ++homeRenderSeq;
  const mode = homeMode;
  homeTitle.textContent = t(mode === 'favorites' ? 'tab.favorites' : 'tab.recent');
  document.getElementById('homeRecent').classList.toggle('active', mode === 'recent');
  document.getElementById('homeFavorites').classList.toggle('active', mode === 'favorites');
  homeList.replaceChildren();
  const files = await getLibraryFiles();
  if (seq !== homeRenderSeq) return;   // 有更新嘅 render 接手，唔好疊多一份
  const shown = mode === 'favorites' ? files.filter(f=>f.favorite) : files;
  if (!shown.length) {
    const empty = document.createElement('div');
    empty.className = 'home-empty';
    empty.textContent = t(homeMode === 'favorites' ? 'home.empty.favorites' : 'home.empty.recent');
    homeList.appendChild(empty);
    return;
  }
  for (const file of shown.slice(0, 30)) {
    const item = document.createElement('article');
    item.className = 'file-card';
    const open = document.createElement('button');
    open.className = 'file-open';
    open.type = 'button';
    const title = document.createElement('span');
    title.className = 'file-name';
    title.textContent = file.name || 'document.pdf';
    const sub = document.createElement('span');
    sub.className = 'file-date';
    const when = new Date(file.openedAt || Date.now());
    sub.textContent = t('date.fmt', when.getMonth() + 1, when.getDate(), String(when.getHours()).padStart(2, '0'), String(when.getMinutes()).padStart(2, '0'));
    open.append(title, sub);
    open.addEventListener('click', async () => {
      if (!file.blob) return;
      beginLoading(t('load.doc'));
      try {
        const buf = await file.blob.arrayBuffer();
        await openPdf(new Uint8Array(buf), file.name, file.id);
      } finally { endLoading(); }
    });
    const fav = document.createElement('button');
    fav.className = 'file-favorite' + (file.favorite ? ' selected' : '');
    fav.type = 'button';
    fav.setAttribute('aria-label', t(file.favorite ? 'reader.fav.remove' : 'reader.fav.add'));
    fav.textContent = file.favorite ? '★' : '☆';
    fav.addEventListener('click', async () => {
      const db = await idb();
      const tx = db.transaction('files','readwrite');
      const store = tx.objectStore('files');
      const req = store.get(file.id);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec) { rec.favorite = !rec.favorite; store.put(rec); }
      };
      tx.oncomplete = renderHome;
    });
    item.append(open, fav);
    homeList.appendChild(item);
  }
}

function updateFavoriteButton() {
  if (!currentFavoriteBtn) return;
  currentFavoriteBtn.hidden = !pdf;
  currentFavoriteBtn.textContent = '☆';
  if (!currentFileId) return;
  getLibraryFiles().then(files => {
    const rec = files.find(f=>f.id===currentFileId);
    currentFavoriteBtn.textContent = rec && rec.favorite ? '★' : '☆';
    currentFavoriteBtn.classList.toggle('selected', !!(rec && rec.favorite));
  });
}

async function toggleCurrentFavorite() {
  if (!currentFileId) return;
  const db = await idb();
  const tx = db.transaction('files','readwrite');
  const store = tx.objectStore('files');
  const req = store.get(currentFileId);
  req.onsuccess = () => {
    const rec = req.result;
    if (rec) { rec.favorite = !rec.favorite; store.put(rec); }
  };
  tx.oncomplete = updateFavoriteButton;
}

async function closeReaderToHome() {
  resetTiles();
  previewCache.clear();
  findState.matches = [];
  findState.index = -1;
  findState.token++;
  findState.query = '';
  drawFindOverlay();
  const doc = pdf;
  pdf = null;
  page = null;
  if (doc && doc.destroy) { try { await doc.destroy(); } catch {} }
  document.body.classList.remove('hide-chrome');
  cancelHiRender();
  stage.hidden = true;
  topEl.hidden = true;
  bottomEl.hidden = true;
  homeEl.hidden = false;
  renderLastRun();
  renderHome();
}

/* ---------------- tiny idb ---------------- */

function kvGet(key) {
  return new Promise((resolve) => {
    idb().then((db) => {
      const req = db.transaction('kv', 'readonly').objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    }).catch(() => resolve(null));
  });
}

function kvPut(key, value) {
  return idb().then((db) => {
    db.transaction('kv', 'readwrite').objectStore('kv').put(value, key);
  }).catch(() => {});
}

// A small JPEG of the page, kept per file, so reopening a drawing shows
// something immediately while the engine wakes up.
let currentFileKey = { name: '', size: 0 };
let snapshotSaved = false;

function snapshotKey() {
  return 'snap:' + currentFileKey.name + ':' + currentFileKey.size;
}

// The stored thumbnail must be the WHOLE page. A detail canvas is usually one
// 1024px cell, so it only qualifies when that cell happens to cover the page.
function coversWholePage(canvas) {
  if (!canvas || !page) return false;
  const vp = page.getViewport({ scale: 1 });
  const w = parseFloat(canvas.style.width) || 0;
  const h = parseFloat(canvas.style.height) || 0;
  return w >= vp.width - 1 && h >= vp.height - 1;
}

async function saveCurrentSnapshot(previewFrame) {
  let source = null;
  let pw = 0;
  let ph = 0;
  const drawn = detailLayer.querySelector('canvas');
  if (coversWholePage(drawn)) {
    source = drawn;
    pw = page.getViewport({ scale: 1 }).width;
    ph = page.getViewport({ scale: 1 }).height;
  } else if (previewFrame && previewFrame.cv && previewFrame.cv.width) {
    source = previewFrame.cv;
    pw = previewFrame.w;
    ph = previewFrame.h;
  } else if (previewLayer.width > 1) {
    source = previewLayer;
    pw = page.getViewport({ scale: 1 }).width;
    ph = page.getViewport({ scale: 1 }).height;
  }
  if (!source || !pw || !ph) return false;
  return saveSnapshotFrom(source, pw, ph);
}

async function pruneSnapshots() {
  try {
    const db = await idb();
    const keys = await new Promise((res) => {
      const q = db.transaction('kv', 'readonly').objectStore('kv').getAllKeys();
      q.onsuccess = () => res(q.result || []);
      q.onerror = () => res([]);
    });
    const snaps = keys.filter((k) => typeof k === 'string' && k.startsWith('snap:'));
    if (snaps.length <= 30) return;
    const withAge = [];
    for (const key of snaps) {
      const rec = await kvGet(key);
      withAge.push({ key, at: (rec && rec.at) || 0 });
    }
    withAge.sort((a, b) => a.at - b.at);
    const db2 = await idb();
    const tx = db2.transaction('kv', 'readwrite');
    const store = tx.objectStore('kv');
    for (const victim of withAge.slice(0, snaps.length - 30)) store.delete(victim.key);
  } catch { /* ignore */ }
}

async function saveSnapshotFrom(cv, pw, ph) {
  try {
    if (!cv || !cv.width) return false;
    const ratio = Math.min(1, 700 / cv.width);
    const w = Math.max(1, Math.round(cv.width * ratio));
    const h = Math.max(1, Math.round(cv.height * ratio));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    if (!safeDraw(c.getContext('2d'), cv, 0, 0, w, h)) return false;
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.6));
    if (!blob) return false;
    await kvPut(snapshotKey(), { blob, pw, ph, at: Date.now() });
    void pruneSnapshots();
    return true;
  } catch {
    return false;
  }
}

async function blitSnapshot() {
  try {
    const rec = await kvGet(snapshotKey());
    if (!rec || !rec.blob) return false;
    const bmp = await createImageBitmap(rec.blob);
    previewLayer.width = bmp.width;
    previewLayer.height = bmp.height;
    previewLayer.style.width = rec.pw + 'px';
    previewLayer.style.height = rec.ph + 'px';
    previewCtx.setTransform(1, 0, 0, 1, 0, 0);
    previewCtx.clearRect(0, 0, previewLayer.width, previewLayer.height);
    previewCtx.imageSmoothingEnabled = true;
    previewCtx.imageSmoothingQuality = 'high';
    if (!safeDraw(previewCtx, bmp, 0, 0)) return;
    previewLayer.style.display = 'block';
    canvas.style.display = 'none';
    applyTransient();
    return true;
  } catch {
    return false;
  }
}

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('pdf-zoom', 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* ---------------- build stamp ---------------- */

// So "which version am I looking at?" has an answer on the phone itself: the
// service-worker cache name plus a short hash of the exact app.js being run.
let buildInfoShown = false;
let buildSwName = '';
async function showBuildInfo() {
  const el = document.getElementById('menuVersion');
  if (!el) return;
  if (!buildInfoShown) {
    buildInfoShown = true;
    watchLongPress(zoomLabel);
  }
  let sw = '';
  let hash = '';
  try {
    const res = await fetch('sw.js', { cache: 'no-store' });
    if (res.ok) sw = ((await res.text()).match(/const V = '([^']+)'/) || [])[1] || '';
  } catch { /* offline */ }
  hash = BUILD;
  buildSwName = sw || buildSwName;
  const parts = [];
  if (sw) parts.push(sw.replace('pdf-zoom-', t('build.ver')));
  if (hash) parts.push(t('build.build') + hash);
  if (!parts.length) return;
  el.textContent = parts.join(' · ');
  el.hidden = false;
}

/* ---------------- on-device diagnostics ---------------- */

// Long-press the version line (or the zoom percentage) for 1.2s: a small panel
// shows what the phone is actually doing, no cable or console needed.
let perfPanel = null;
let perfTimer = null;
let lastPanelToggle = 0;
function togglePerfPanel() {
  const now = performance.now();
  if (now - lastPanelToggle < 250) return;   // guard against a double fire
  lastPanelToggle = now;
  if (perfPanel) {
    perfPanel.remove();
    perfPanel = null;
    clearInterval(perfTimer);
    return;
  }
  perfPanel = document.createElement('pre');
  perfPanel.style.cssText = 'position:fixed;left:8px;bottom:10px;z-index:99;max-width:74vw;' +
    'margin:0;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.8);color:#8f8;' +
    'font:11px/1.45 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none;';
  document.body.appendChild(perfPanel);
  perfTimer = setInterval(() => {
    if (!perfPanel || !window.__pz) return;
    const p = __pz.perf();
    perfPanel.textContent = [
      t('perf.file', buildSwName || '?', session.fileMb),
      t('perf.dlopen', session.fetchMs, session.firstSharpMs),
      t('perf.engine', session.engineMs || 0, session.parseMs || 0),
      t('perf.open', session.openCostMs || 0, pageRenderCostMs, TILE_PX),
      t('perf.tiles', p.tileCount, p.tileCacheMpx, p.sharpness),
      t('perf.lag', session.lastSharpMs, p.cacheHits),
      t('perf.long', p.longTaskMaxMs, engineStats.wasmHeapMb),
      t('perf.low', p.lowMemory, p.reducedPasses),
    ].join('\n');
  }, 500);
}
function watchLongPress(el, ms = 900) {
  if (!el || el.dataset.longPressWired) return;
  el.dataset.longPressWired = '1';
  let timer = null;
  const start = (e) => {
    if (e && e.pointerType === 'mouse' && e.button !== 0) return;
    clearTimeout(timer);
    timer = setTimeout(togglePerfPanel, ms);
  };
  const stop = () => { clearTimeout(timer); timer = null; };
  // Android fires pointercancel as soon as it thinks you might be scrolling, and
  // shows its own context menu on a long press of text. Both would eat the
  // gesture, so listen to touch events too, ignore cancel, and suppress the menu.
  el.addEventListener('pointerdown', start);
  el.addEventListener('touchstart', start, { passive: true });
  el.addEventListener('pointerup', stop);
  el.addEventListener('touchend', stop);
  el.addEventListener('pointerleave', stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.style.userSelect = 'none';
  el.style.webkitUserSelect = 'none';
  el.style.webkitTouchCallout = 'none';
}

/* ---------------- share target ---------------- */

async function tryShared() {
  if (!new URLSearchParams(location.search).has('shared')) return false;
  try {
    if (!('caches' in window)) return false;
    const cache = await caches.open('pdf-zoom-shared');
    const res = await cache.match('/__shared__');
    if (!res) return false;
    const blob = await res.blob();
    const name = res.headers.get('x-filename') || 'shared.pdf';
    await cache.delete('/__shared__');
    const buf = await blob.arrayBuffer();
    await openPdf(new Uint8Array(buf), name);
    return true;
  } catch (e) {
    console.warn('share failed', e);
    return false;
  }
}

/* ---------------- files opened from another app ---------------- */

// WhatsApp / Files pass a content:// URI to the Android shell; it stages the
// bytes in cache and calls this. We pull them in 512KB chunks (a 10MB base64
// string in one go would be a 13MB JS string).
window.__pzOpenPending = async () => {
  if (window.__pzOpening) return false;      // native side may retry
  const np = window.NativePdf;
  if (!np || !np.pendingSize) return false;
  window.__pzOpening = true;
  try {
    return await openPendingFile(np);
  } finally {
    window.__pzOpening = false;
  }
};

async function openPendingFile(np) {
  const size = Number(np.pendingSize()) || 0;
  if (!size) return false;
  const name = (np.pendingName && np.pendingName()) || 'document.pdf';

  // The shell streams the staged file, so this is a normal download instead of
  // ~20 synchronous base64 bridge calls.
  let bytes = null;
  try {
    const res = await fetch('/incoming/file.pdf', { cache: 'no-store' });
    if (res.ok) bytes = new Uint8Array(await res.arrayBuffer());
  } catch { /* fall back below */ }

  if (!bytes || !bytes.length) {
    bytes = new Uint8Array(size);
    let off = 0;
    while (off < size) {
      const b64 = np.pendingChunk(off, Math.min(512 * 1024, size - off));
      if (!b64) break;
      const bin = atob(b64);
      for (let i = 0; i < bin.length; i++) bytes[off + i] = bin.charCodeAt(i);
      off += bin.length;
    }
    bytes = bytes.subarray(0, off);
  }
  if (np.clearPending) np.clearPending();
  if (!bytes.length) return false;
  await handleFile(new File([bytes], name, { type: 'application/pdf' }));
  return true;
};

/* ---------------- find in document ---------------- */

const findBar = document.getElementById('findBar');
const findInput = document.getElementById('findInput');
const findCountEl = document.getElementById('findCount');
const findOverlay = document.getElementById('findOverlay');
const findState = { matches: [], index: -1, query: '', token: 0, busy: false };

function mergeRects(boxes, start, end) {
  const rects = [];
  let run = null;
  for (let i = start; i < end; i++) {
    const x0 = boxes[i * 4], y0 = boxes[i * 4 + 1];
    const x1 = boxes[i * 4 + 2], y1 = boxes[i * 4 + 3];
    if (!(x1 > x0) || !(y1 > y0)) continue;
    const sameLine = run && Math.abs(run.y1 - y1) < Math.max(3, (y1 - y0) * 0.6);
    if (sameLine && x0 - run.x1 < Math.max(14, (y1 - y0) * 2)) {
      run.x1 = Math.max(run.x1, x1);
      run.y0 = Math.min(run.y0, y0);
      run.y1 = Math.max(run.y1, y1);
    } else {
      if (run) rects.push(run);
      run = { x0, y0, x1, y1 };
    }
  }
  if (run) rects.push(run);
  return rects;
}

function matchesInText(text, boxes, pageIndex, needle) {
  const hay = text.toLowerCase();
  const found = [];
  let from = 0;
  for (;;) {
    const at = hay.indexOf(needle, from);
    if (at < 0) break;
    const rects = mergeRects(boxes, at, at + needle.length);
    if (rects.length) found.push({ page: pageIndex, at, rects });
    from = at + Math.max(1, needle.length);
    if (found.length > 400) break;
  }
  return found;
}

function searchPageOrder(total, start) {
  // A user looking for a grid reference is almost always working around the
  // page already on screen. Searching page 1 first makes a common multi-page
  // plan jump away before the useful match is even checked.
  const order = [];
  for (let n = start; n <= total; n++) order.push(n);
  for (let n = 1; n < start; n++) order.push(n);
  return order;
}

async function runFind(rawQuery) {
  const query = (rawQuery || '').trim().toLowerCase();
  findState.query = query;
  findState.matches = [];
  findState.index = -1;
  const token = ++findState.token;
  drawFindOverlay();
  if (!query || !pdf) { updateFindCount(); return; }

  findState.busy = true;
  updateFindCount(t('find.searching'));
  const total = pageCount;
  const startPage = Math.max(1, Math.min(total, pageNum));
  for (const n of searchPageOrder(total, startPage)) {
    if (token !== findState.token) return;      // a newer search took over
    let pg;
    try { pg = n === pageNum ? page : await pdf.getPage(n); } catch { continue; }
    if (!pg || !pg.getText) break;
    let layer;
    try { layer = await pg.getText(); } catch { continue; }
    if (layer && layer.text) {
      findState.matches.push(...matchesInText(layer.text, layer.boxes, n, query));
    }
    await nextPaint();                           // keep the UI alive on big files
    if (findState.matches.length > 400) break;
  }
  if (token !== findState.token) return;
  findState.busy = false;
  if (page && page.isDisposed && page.isDisposed()) {
    await loadPage(pageNum);                    // engine evicted the page we were on
  }
  updateFindCount();
  if (findState.matches.length) gotoMatch(0);
  else drawFindOverlay();
}

function updateFindCount(text) {
  if (text) {
    findCountEl.textContent = text;
    findCountEl.hidden = false;
    return;
  }
  if (!findState.query) { findCountEl.hidden = true; return; }
  if (!findState.matches.length) {
    findCountEl.textContent = t('find.none');
    findCountEl.hidden = false;
    return;
  }
  findCountEl.textContent = `${findState.index + 1} / ${findState.matches.length}`;
  findCountEl.hidden = false;
}

async function gotoMatch(index) {
  const list = findState.matches;
  if (!list.length) return;
  const i = ((index % list.length) + list.length) % list.length;
  findState.index = i;
  const m = list[i];
  if (m.page !== pageNum) {
    await loadPage(m.page);
    if (findState.index !== i) return;
  }
  const r = m.rects[0];
  const cx = (r.x0 + r.x1) / 2;
  const cy = (r.y0 + r.y1) / 2;
  // Move the view, never re-zoom: the canvas already covers the page, so the
  // jump is instant and can never land on an empty frame.
  // Keep the current zoom: the canvas on screen already covers the page, so the
  // jump is instant. Pinch in for a closer look.
  tx = cw / 2 - cx * s;
  ty = ch / 2 - cy * s;
  clampView();
  applyTransient();
  updateHud();
  drawFindOverlay();
  updateFindCount();
  scheduleDetailRender(true);
}

let findOverlayBlank = true;

function drawFindOverlay() {
  if (!findOverlay) return;
  if (!findState.matches.length && findOverlayBlank) return;
  const dpr = DPR();
  const w = Math.max(1, Math.round(cw * dpr));
  const h = Math.max(1, Math.round(ch * dpr));
  if (findOverlay.width !== w || findOverlay.height !== h) {
    findOverlay.width = w;
    findOverlay.height = h;
  }
  const g = findOverlay.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  if (!findState.matches.length || !pdf) {
    findOverlayBlank = true;
    return;
  }
  findOverlayBlank = false;
  g.scale(dpr, dpr);
  for (let i = 0; i < findState.matches.length; i++) {
    const m = findState.matches[i];
    if (m.page !== pageNum) continue;
    const current = i === findState.index;
    g.fillStyle = current ? 'rgba(255, 93, 59, .30)' : 'rgba(255, 176, 32, .22)';
    g.strokeStyle = current ? '#ff5d3b' : '#ffb020';
    g.lineWidth = current ? 2 : 1.5;
    for (const r of m.rects) {
      const x = tx + r.x0 * s;
      const y = ty + r.y0 * s;
      const w2 = Math.max(2, (r.x1 - r.x0) * s);
      const h2 = Math.max(2, (r.y1 - r.y0) * s);
      g.fillRect(x, y, w2, h2);
      g.strokeRect(x, y, w2, h2);
    }
  }
}

function openFind(open) {
  findBar.hidden = !open;
  if (!open && usingNative && releaseTextEngine) releaseTextEngine();
  if (!open) {
    findState.matches = [];
    findState.index = -1;
    findState.query = '';
    findState.token++;
    findInput.value = '';
    findCountEl.hidden = true;
    drawFindOverlay();
    return;
  }
  findInput.focus();
  if (findInput.value) runFind(findInput.value);
}

let findTimer = 0;
findInput.addEventListener('input', () => {
  clearTimeout(findTimer);
  findTimer = setTimeout(() => runFind(findInput.value), 260);
});
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!findState.matches.length) runFind(findInput.value);
    else gotoMatch(findState.index + (e.shiftKey ? -1 : 1));
  }
  if (e.key === 'Escape') openFind(false);
});
document.getElementById('findNext').addEventListener('click', () => gotoMatch(findState.index + 1));
document.getElementById('findPrev').addEventListener('click', () => gotoMatch(findState.index - 1));
document.getElementById('findClose').addEventListener('click', () => openFind(false));

/* ---------------- boot ---------------- */

(async function boot() {
  applyResize();
  void warmup();
  watchLongPress(document.querySelector('#home h1'));
  void showBuildInfo();
  // The Android shell serves everything from the APK; a service worker would
  // only add a second cache layer there.
  if ('serviceWorker' in navigator && !window.NativePdf) {
    const hadController = !!navigator.serviceWorker.controller;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;   // don't reload on first install
      if (pdf) return;                            // never reload mid-document
      refreshing = true;
      location.reload();
    });
    navigator.serviceWorker.register('sw.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
  const shared = await tryShared();
  if (shared) return;
  const qs = new URLSearchParams(location.search);
  const urlFile = qs.get('file');
  if (urlFile) {
    try {
      const fetchStart = performance.now();
      const r = await fetch(urlFile);
      if (r.ok) {
        const buf = await r.arrayBuffer();
        lastFetchMs = Math.round(performance.now() - fetchStart);
        await openPdf(new Uint8Array(buf), prettyName(urlFile.split('/').pop()));
        return;
      }
    } catch (e) { console.warn('url open failed', e); }
  }
  // A normal app launch starts on the library home screen. Manifest app
  // shortcuts land here as ?tab=recent or ?tab=favorites.
  const launchTab = qs.get('tab');
  if (launchTab === 'recent' || launchTab === 'favorites') homeMode = launchTab;
  stage.hidden = true;
  topEl.hidden = true; bottomEl.hidden = true;
  homeEl.hidden = false;
  renderLastRun();
  await renderHome();
})();
