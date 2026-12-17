# 快圖 PDF 閱讀器 — HANDOVER（2026-12-11，本地工作樹 v55）

> 目的：令另一個 AI／工程師可以即時接手，毋需翻舊對話。  
> Repo：`https://github.com/fung2222/pdf-zoom`  
> 正式網站：`https://fung2222.github.io/pdf-zoom/`  
> 測試網站：`https://fung2222.github.io/pdf-zoom/preview/`

---

## 1. 目前版本狀態（最重要）

| 項目 | 本地工作樹狀態 | 線上狀態 |
|---|---|---|
| Web build | `v55` | 未部署；推 main 及 GitHub Pages 完成後才生效 |
| 正式 SW cache | `pdf-zoom-v55` | 未部署 |
| Preview SW cache | `pdf-zoom-preview-54` | 未部署 |
| Web icon | 用戶設計「PDF」字（vtracer 由用戶原圖描邊，無框，`icons/icon.svg` + 192/512 PNG） | 未部署 |
| Android source version | `versionCode 13` / `versionName 1.6.5`（gradle 同 manual-build 一致） | 未 build 正式版 |
| Android icon | 已換無框「PDF」字 icon；adaptive foreground 淨字母 scale 0.85 | 未部署 |
| 最新測試 APK | `release/快圖PDF-v1.6.5.apk`（4,355,598 bytes） | v1.6.5 / versionCode 13，app 改名「快圖PDF」；**未真機測試**；debug-signed |
| 舊 APK | `release/快圖PDF閱讀器-v1.5.apk` 至 `v1.6.2.apk` | 留作對照，唔好再分發（v1.6 已通過真機驗收） |
| 下載入口 | 首頁及 preview 已有「下載 APK v1.6.5」 | 未部署 |

**不可混淆：** 網頁 v52、v1.6.2 測試 APK（debug-signed）、將來 Play 正式 AAB 係三件事。正式上架要用 Play App Signing 重新簽。

---

## 2. 產品定位

- 用戶 Roy 主要用嚟睇地盤大型 PDF／工程圖則。
- 核心要求：快、穩、細、容易搵座標／圖內文字。
- UI 必須保持極簡；唔加 PDF 編輯、註釋、雲端同步。
- 平移跟手優先於高清重繪；高清要漸進補上，唔可以白屏／黑屏。
- 放大上限 6000%（`MAX_ZOOM_RATIO = 60`）係既定功能，唔好擅自降低。

---

## 3. 目前架構

### 3.1 Web／PWA

```text
index.html
 ├─ css/app.css                 全部 UI 樣式
 ├─ js/app.js                   手勢、tile cache、首頁、尋找、安裝提示
 ├─ js/render-engine.js         自動揀 PWA wasm 或 Android native bridge
 ├─ js/pdfium-engine.js         PDFium WASM wrapper
 ├─ manifest.webmanifest        PWA、share_target、shortcuts
 └─ sw.js                       離線快取、share POST、cache version
```

- PWA 路徑：`window.NativePdf` 不存在 → lazy load `js/pdfium-engine.js` + `vendor/pdfium/pdfium.wasm`（4.6MB）。
- Android WebView 路徑：`window.NativePdf` 存在 → `PdfBridge.kt` 用 Android `PdfRenderer` 畫 tile。
- 兩條路共用同一套 `js/app.js` 手勢／tile UI，所以 native 模式要隱藏只屬網頁嘅安裝卡（現已處理）。
- `preview/` 係完整測試版；SW 入面 wasm 路徑用 `../../vendor/pdfium/...` 指返上層 vendor。

### 3.2 渲染／快取

- 清晰畫面固定切成 **1024 device px** 一格。
- tile LRU 上限 **16MP**；低階機自動降到 **8MP**。
- 新位置先出低清，再補高清。
- 返回已看過位置應命中 cache，理想係接近 0 render。
- 原生 Android 每 tile 由 `PdfBridge.renderTile()` 回傳 base64 JPEG；web wasm 則直接畫 canvas。

### 3.3 Android shell

```text
MainActivity.kt
 ├─ WebView + WebViewAssetLoader 讀 assets/web
 ├─ WebChromeClient.onShowFileChooser 開系統檔案選擇器
 ├─ WebViewAssetLoader /incoming/ 直接 stream 分享入嚟嘅 PDF
 └─ UMP consent → AdMob banner

PdfBridge.kt
 ├─ beginDocument / appendChunk / endDocument
 ├─ PdfRenderer openPage / LRU 4 pages
 └─ renderTile(index, x, y, scale, w, h) → base64 JPEG
```

- 網頁檔案選擇器揀嘅 PDF，現時仍會經 JS→base64→bridge 寫入 temp file。10MB 檔會有明顯成本，係下一個 Android 優化重點。
- WhatsApp／「開啟方式」分享入嚟嘅 PDF 已經改為 native 暫存後由 `/incoming/` stream，唔使成份行 base64。
- Android `PdfRenderer` 只負責畫圖；文字搜尋會另外 lazy load 同一個 wasm PDFium 讀 text layer，關閉 find bar 後釋放。

---

## 4. v44–v49 做咗乜

### v44（web 優化修正）

1. 修 Service Worker：SHELL 補漏 `js/render-engine.js`。
2. 修 preview vendor path：preview 冇自己 vendor，要指返上層。
3. 大檔開啟：只限 ≤40MB 先複製一份入 IndexedDB，避免大檔雙倍記憶體。
4. 修分享／incoming 檔案名變 `undefined`：改為 `document.pdf` fallback。
5. 尋找功能：由原本成日由第 1 頁開始，改成按目前頁向後循環。

### v45（App／bookmark／APK 下載）

1. 首頁新增安裝區塊：新 icon、`安裝 App`、`下載 APK v1.5`。
2. PWA 加入 manifest shortcuts：「最近開啟」「收藏」。
3. App 支援 `?tab=recent` / `?tab=favorites`。
4. 「書籤／主畫面教學」按裝置顯示 Android、iOS、桌面步驟。
5. 瀏覽器唔會俾網頁自動加書籤；所以按鈕一定會開教學，唔會係死掣。
6. 原生 Android shell 內會自動隱藏安裝卡。

### v46（icon 同 viewer UI 整理）

1. 重設計 icon：黑底白線、文件＋工程線＋放大鏡準星，去除舊版大面積實心鏡片。
2. Web icons 更新：`icons/icon.svg`、`icon-192.png`、`icon-512.png`；preview 同步。
3. Android icons 更新：mdpi 48、hdpi 72、xhdpi 96、xxhdpi 144、xxxhdpi 192。
4. 補上 Google 上架用資源：`ic_launcher-playstore.png`、`mipmap-anydpi-v26/ic_launcher.xml`、`drawable/ic_launcher_foreground.xml`、`values/colors.xml`。
5. 頂部 toolbar 改成左／中／右三欄：左邊返回＋尋找，中間頁碼，右邊收藏＋符合闊度；唔再用 `space-between` 散開。
6. 所有框內 icon button 改用統一 `icon-only` grid 置中；箭咀、加減、關閉全部用 SVG，避免字形基線不一。
7. `openBtn` 正名做「尋找圖內文字」，唔再叫「尋找／開啟」造成混淆。
8. Android source bump 至 `1.6.0 (8)`，準備下一次正式 build。

### v47（i18n 中英切換＋icon 簡化＋toolbar 對齊）

1. 首頁右上角新增 `EN／中` 語言切換掣（同 theme 掣並排，`localStorage` key `pdf-zoom-lang`）。
2. i18n 架構：`js/app.js` 入面一個 `I18N` dictionary（`zh`／`en` 兩張表）＋`t(key, ...vars)` helper；靜態字用 `data-i18n`／`data-i18n-title`／`data-i18n-aria`／`data-i18n-ph` attribute，`applyLang()` 會掃。動態字（頁碼標籤除外）全部行 `t()`。
3. **加新 UI 字嘅規矩**：兩邊 `I18N` 表都要加 key；HTML 靜態字加 `data-i18n-*`，JS 動態字用 `t()`；唔好再直接寫中文字串。
4. icon 再簡化：淨係文件框＋折角＋放大鏡（圓＋柄），删走三條文字線、十字準星同中心點。Web PNG、Android 五個密度、Play 512、adaptive foreground 全部重出。
5. Toolbar 對齊：`#top .icon-only` 統一 38×38（同 find-nav 一致），頂欄按鈕同 find bar 按鈕框線置中。
6. `sw.js` bump `pdf-zoom-v47`；`preview/sw.js` bump `preview-47`；preview 嘅 html/css/js 同步咗同一套 i18n 改動。

### v48（v1.6 APK 正式出咗＋網頁指向新 APK）

1. 用純 Java 手動 pipeline（aapt2＋javac＋d8＋zipalign＋apksigner，平台 android-35 jar、build-tools 34）build 出 `release/快圖PDF閱讀器-v1.6.apk`：versionCode 8／1.6.0、minSdk 24／targetSdk 34、**無廣告、無任何權限**、debug keystore 簽署。
2. 個 build 係 Kotlin source 嘅 faithful port（MainActivity／PdfBridge 逐行對譯），但**冇經過真機測試**；裝機驗收清單喺 GOOGLE-PLAY-HANDOFF.md 第 4 節。
3. 網頁 APK 下載掣（root＋preview＋中英字表）改指 v1.6；`sw.js` bump `pdf-zoom-v48`、`preview-48`。
### v49–v50（10000% 上限＋icon 縮細＋v1.6.1 APK）

1. `MAX_ZOOM_RATIO` 60 → 100（fit-to-width 計，即 10000%），wheel／pinch／雙擊全部行呢個上限。
2. icon 整體縮細約 22%：glyph 由約 300px 闊縮到約 235px，四邊留白更平均；Web PNG、Android 五密度、Play 512、adaptive foreground 重出。
3. Android gradle bump 1.6.1 (9)；重新 build `release/快圖PDF閱讀器-v1.6.1.apk`（同 v48 pipeline，classes.dex 不變，淨係換資產）。
4. `sw.js` bump `pdf-zoom-v49`、`preview-49`。
5. v50：網頁 APK 下載掣（root＋preview＋中英）改指 v1.6.1；`sw.js` bump `pdf-zoom-v50`、`preview-50`。

### v51–v52（用戶新 icon＋首頁佈局改版＋手勢重做＋v1.6.2 APK）

1. **新 icon**：用戶提供設計（黑底白框圓角方＋白粗斜體「PDF」），用 Liberation Sans Bold Italic 字體輪廓向量重製（`fontTools` 抽 glyf path，y 軋要 flip），Web SVG＋192/512、Android 五密度、Play 512、adaptive foreground（group scale 0.64）全部重出。
2. **首頁佈局**：左上角 `home-brand`（icon 46px＋app 名，h1 由 26px 縮到 20px，副標題喺下面）；右上角 `明亮`＋`EN` 兩掣合併做一個 `⋯` 三點掣（`#menuBtn`），撳開 `#homeMenu` dropdown（theme 掣＋lang 掣）；外圍 click 自動收 menu。
3. **開啟 PDF 卡靠左**：元凶係通用 `button{justify-content:center}`，`.home-open` 補 `justify-content:flex-start`。
4. **移除底部左右箭咀**：`#prev`／`#next` button 刪走（`nextPage`/`prevPage` function 保留俾 keyboard），`#bottom` 改 `justify-content:center` 淨剩 zoom wrap。
5. **手勢重做**：單擊隱藏／顯示全部掣（記住 `tapChromeHidden` 狀態，因 `pointerdown` 會即時剷 `hide-chrome`）；雙擊每次放大 2×（以撳位為中心），連續雙擊逐級 200%→400%→…→10000%，到頂再雙擊返回符合闊度。
6. **i18n 新 key**：`menu.aria`（兩表都要加）。
7. **v1.6.2 APK**：manual pipeline 重建（toolchain 重下載：aapt2 8.7.3、platform-35、build-tools 36.1、Corretto 17），Java port 已備份落 `android/manual-build/src/`（以後 /tmp 清咗都唔使重寫）；versionCode 10／1.6.2，debug 證書同 v1.6.1 一致（可直上覆蓋安裝）；**未真機測試**。
8. `sw.js` bump `pdf-zoom-v52`、`preview-52`；網頁 APK 下載掣改指 v1.6.2。

### v53（icon 跟足用戶原圖＋去框＋v1.6.4 APK）

### v54（修 adaptive icon 淨顯示 P）

1. v53 adaptive foreground 漏咗 translate(102.5,197.5) scale(0.25) transform，path 坐標仲係 crop pixel（0–1230），結果 launcher 淨睇到「P」。改成 nested group：外層 safe-zone scale 0.85，內層 translate＋scale 0.25。
2. 重建 v1.6.4 (12)；web bump v54；APK 掣指 v1.6.4。

1. 用戶指正 v52 icon 字形同原圖唔同、要去走白色外框。改用 **vtracer** 直接由用戶上傳嘅 JPG 描邊（`Config.bw()`＋spline mode）：crop 字母區（原圖 x410–1640, y790–1260）→ 高斯 blur 2 → 二值化 → 描 3 條 path → 砌返落 512 canvas（transform translate(102.5,197.5) scale(0.25)，字母自動置中）。**字形 100% 跟原圖。**
2. 新 icon：純黑底＋白「PDF」字置中，無框。Web SVG＋192/512、preview、Android 五密度、Play 512 重出；adaptive foreground 淨白字 group scale 0.85。
3. `sw.js` bump `pdf-zoom-v54`、`preview-54`；APK 下載掣（root＋preview＋中英字表）改指 v1.6.4。
4. 重建 v1.6.4 (12) APK：manual pipeline（Java 源碼喺 `android/manual-build/src/`，證書同之前一致可覆蓋安裝），**未真機測試**。

### 2026-12-17：Play 上架（無廣告 gradle 版＋upload key＋AAB）

- `android/app`（gradle）已清走 AdMob／UMP：build.gradle.kts 移除 ads/ump 依賴、AndroidManifest 移除 INTERNET／AD_ID／ACCESS_NETWORK_STATE 權限＋AdMob meta-data、layout 移除 AdView、MainActivity.kt 移除廣告／同意書程式碼；`proguard-rules.pro` 新增（keep @JavascriptInterface）；`res/mipmap-xxxhdpi/ic_launcher-playstore.png` 重複檔刪除（連字號檔名令 gradle 失敗；Play 512 icon 仍在 `app/src/main/ic_launcher-playstore.png`）。
- release build 開啟 `isMinifyEnabled`／`isShrinkResources`；release signing 讀 `android/keystore.properties`（gitignore；實際檔在 `/opt/data/backups/pdf-zoom-uploadkey-20261217/`）。
- 新 upload key：`/opt/data/backups/pdf-zoom-uploadkey-20261217/pdfzoom-upload.jks`（alias `pdfzoom-upload`，密碼同資料夾 `password.txt`，chmod 600）。Play App Signing 用。
- AAB：`release/快圖PDF-v1.6.6.aab`（3.3MB，versionCode 14 / 1.6.6，targetSdk 36、compileSdk 36、AGP 8.13.2、Gradle 8.13、Kotlin 2.1.21；無 ad 權限，內含 privacy.html）。舊 v1.6.5 (13) AAB 被 Play 擋（targetSdk 34 < 36）已移除。
- 工具鏈：JDK `/opt/data/tools/jdk-17.0.21.1+2`、Android SDK `/opt/data/tools/android-sdk`（platform 34、build-tools 36.0.0）；build 指令 `cd android && ./gradlew :app:bundleRelease`（要 `local.properties` sdk.dir）。

### v56–v57（首頁重複修正＋私隱政策正式頁）

1. v56：修 `renderHome()` 重疊（`applyLang` 同啟動流程並行呼叫）→ 首頁空狀態／檔案卡唔再重複；`tools/ui-test.py` 加守門斷言。
2. v57：新增 `privacy.html`（正式私隱頁，中英）；首頁底部「私隱政策」連結；`sw.js` SHELL 加 `privacy.html`；移除 AdMob 描述（首版無廣告）；`sync-preview.py` 加入 `privacy.html`。
3. 2026-12-16 用戶真機驗收 v1.6.5 通過；拍板首版無廣告、圖層模式上架後做。`store-listing/` 已備商店文案＋feature graphic＋5 張截圖。

### v55（改名「快圖PDF」＋版號收入 `⋯` 設定＋v1.6.5 APK）

1. **改名**：app 名由「快圖 PDF 閱讀器」改做「**快圖PDF**」——`manifest.webmanifest`（name／short_name）、`android/app/src/main/res/values/strings.xml`、首頁 h1 fallback、installTitle、I18N `app.title`（中「快圖PDF」／英「PDF Zoom」）。APK 檔名都跟住改：`release/快圖PDF-v1.6.5.apk`。
2. **版號收入設定**：刪走主頁最下面 `#buildInfo`；`showBuildInfo()` 改指 `menuVersion`（`#homeMenu` 入面 divider 下面嗰行），開 `⋯` 菜單就見到「版本 v55 · 建置 v55」。長按診斷 panel 改為淨係綁 `zoomLabel`。
3. **最近開啟排版**：`.file-open` 加 `align-items:flex-start`（同 v51 `.home-open` 置中 bug 同根源——generic `button` 規則），日期時間靠左。
4. **設定菜單排版**：`.home-menu .theme-icon`（固定 20px 置中）、`.home-menu button svg`（flex 固定）、`.menu-divider`、`.menu-version` 樣式，菜單選項圖標文字對齊。
5. **重建 v1.6.5 (13) APK**：manual pipeline；**未真機測試**；證書同之前一致（SHA-256 `08249a9a…`）可覆蓋 v1.6.4。
6. **顏色圖層問題**（已知限制）：APK 用 Android `PdfRenderer` public API，**畫唔到 annotation／OCG 顏色圖層**（Xodo 用商業引擎先畫到）；web 版 PDFium 已開 `FPDF_ANNOT`（`js/pdfium-engine.js`），annotation 會顯示。等用戶攞同一份 PDF 上 web 版試＋上傳確認係 annotation 定 OCG。

---

## 5. 檔案／目錄重點

```text
/
├─ index.html                         正式版首頁／閱讀器 DOM
├─ css/app.css                        全部樣式
├─ js/app.js                          主程式，BUILD = 'v55'（I18N 中英字表＋10000% 上限＋單擊隱藏／雙擊逐級放大）
├─ js/render-engine.js                PWA/Android 引擎選擇
├─ js/pdfium-engine.js                WASM PDFium
├─ manifest.webmanifest               PWA＋shortcuts
├─ sw.js                              正式版 cache v55
├─ release/                           畀 GitHub Pages 直接 serve APK
├─ preview/                           測試版（SW preview-55）
└─ android/                           Android WebView shell
   ├─ app/src/main/res/               launcher/adaptive icon 資源
   └─ manual-build/src/               純 Java port＋manual build 用 manifest/layout（APK 真源頭）
```

---

## 6. 開發／部署規則

1. 改 `index.html`、`css/app.css`、`js/app.js` 任何一個，都要 bump：
   - 正式版：`sw.js` 的 `const V = 'pdf-zoom-v55';`
   - 測試版：`preview/sw.js` 的 `const V = 'pdf-zoom-preview-54';`
2. 同步 `preview/`：最穩陣係將 root 改完先複製去 preview，再改 preview APK link 同 app name。
3. `preview/index.html` APK link 必須係 `../release/...`；root 係 `release/...`。
4. 每次改 UI／JS 後，至少跑：
   - `node --check js/app.js`
   - 本地 HTTP server + Playwright 開首頁
   - 開一份大型 PDF 做 smoke test
   - 檢查 console 0 error
5. GitHub Pages 部署完成，一定要 curl 線上 `js/app.js` 同 `sw.js` 確認版本，唔好只信 build success。

---

## 7. 本機測試方法

```bash
cd pdf-zoom-main
python3 -m http.server 4173
# 開 http://127.0.0.1:4173/
# preview: http://127.0.0.1:4173/preview/
```

Playwright 檢查：

```bash
playwright-cli open http://127.0.0.1:4173/
playwright-cli console warning
playwright-cli eval "window.__pz.perf()"
```

大型 PDF 測試檔目前喺：

```text
/mnt/agents/output/pdf-debug-work/testdocs/site-plan-heavy.pdf
/mnt/agents/output/pdf-debug-work/testdocs/site-plan-vector.pdf
/mnt/agents/output/pdf-debug-work/testdocs/site-plan-5pages.pdf
```

---

## 8. 已知限制／下一步（按優先次序）

### P0 — 準備 Google Play 版 Android build

1. 用 Android Studio 或完整 Android SDK build `android/`。
2. 確認新 adaptive icon 喺 Android 8+ 正常；舊裝置用 PNG fallback。
3. 產生 `1.6.0 (8)` APK／AAB 後，更新 `release/` 同首頁下載連結。
4. v1.6 APK 係 debug-signed 測試 build；正式上架要用 Play App Signing 重新簽。

### P1 — Android 開檔效能

- 檔案選擇器路徑仍有 base64 chunk 傳入 native；要改成同 `/incoming/` 一樣直接 stream。
- 目標：10MB 地盤圖首次開 0.5–1 秒，唔再等 base64。
- 同時檢查 WebView 記憶體、PdfRenderer page LRU、關檔後釋放。

### P1 — 廣告／上架設定

- 而家 AdMob 全部係 Google test ID。
- 上架前要決定：保留廣告（換正式 ID＋聲明）定移除廣告（簡化 Data safety）。
- `android/README.md` 有 AdMob 位置；`AndroidManifest.xml` 有 APPLICATION_ID。
- 建議 Google Play 首版先唔加廣告，政策風險最低。

### P1 — release build 設定

- `isMinifyEnabled = false`；上架前應開 minify／shrinkResources。
- 加 ProGuard keep rule 保住 `@JavascriptInterface`。
- 用正式 signing config／Play App Signing；唔好用 debug key 上架。

### P2 — 真機驗收

- 低／中／高階 Android 各一部。
- 10MB+ 向量工程圖、掃描圖、多頁 PDF。
- 檔案選擇器、WhatsApp 分享、開啟方式、直橫轉、背景切換。
- 連續縮放／平移 30 分鐘，記錄 sharpness、sharpLatencyMs、longTaskMaxMs。

---

## 9. 現有除錯 API

```js
__pz.state()       // 目前 scale／page／viewport
__pz.perf()        // tile、cache、sharpness、long task、記憶體指標
__pz.benchReset()  // 清指標
__pz.pan(dx, dy)   // 模擬平移
__pz.zoomTo(x)     // 模擬縮放
__pz.dbg.tiles()   // tile cache 內容
```

首頁底部版本行會顯示 SW 版本＋build。長按版本行或 zoom % 可以開 on-device diagnostics panel。

---

## 10. 交接俾下一個 AI 嘅提示

- 先確認用戶講嘅「最新」係本地 v50、線上部署版、定 v1.6.1 測試 APK；三者可能唔同。
- 未重新 build Android 前，唔好話「APK icon 已更新」。
- Google Play 上架要睇 `GOOGLE-PLAY-HANDOFF.md`。
- 最穩陣下一步：build Android 1.6.0 → 真機驗 icon／開檔／分享 → 先開始 Play Console。
