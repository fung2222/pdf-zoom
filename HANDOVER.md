# 快圖PDF — HANDOVER（唯一入口・2026-12-31）

> 任何 AI／開發者接手，先睇本文；再按需要睇 `android/README.md`、`store-listing/README.md`。
> Repo：`https://github.com/fung2222/pdf-zoom`（`main`）｜Live：`https://fung2222.github.io/pdf-zoom/`
> 舊文件（`GOOGLE-PLAY-HANDOFF.md`、`docs/ARCHITECTURE.md`、`docs/HANDOVER-FOR-REVIEW-*`）已刪，內容併入本文。

## 0. 一秒睇現況

| 項目 | 值 |
|---|---|
| App 名／package | **快圖PDF**／`com.fung2222.pdfzoom` |
| Android 版 | **1.6.6（versionCode 14）** — `release/快圖PDF-v1.6.6.aab` |
| Web 版 | `js/app.js` `BUILD = 'v58'`；`sw.js` `V = 'pdf-zoom-v58'` |
| Play | 封閉測試已**發布**（2026-12-18 00:21 生效）；地區香港；名單「親友測試」 |
| 測試員 | **12 名已選擇加入**（2026-12-25 記錄：只連續 2 日）→ 要連續 14 日，約 **2027-01-06 後**可申請正式版 |
| 正式版 | 未申請 |
| 廣告／權限 | **首版無廣告、無 INTERNET 權限、不收集資料** |
| 監察 cron | 每日 09:00「快圖PDF 正式版資格檢查」（`pdfzoom_prod_check.py`、state `cache/pdfzoom_prod_state.json`） |
| 商店 | https://play.google.com/store/apps/details?id=com.fung2222.pdfzoom |
| Opt-in | https://play.google.com/apps/testing/com.fung2222.pdfzoom |

## 1. 產品定位

- Roy 用嚟睇地盤大型 PDF／工程圖則；要求：快、穩、細、容易搵座標／圖內文字。
- 極簡 UI；唔加 PDF 編輯／註釋／雲端同步／登入。
- 平移跟手優先，高清漸進補上，唔可以白屏／黑屏。
- 放大上限 10000%（`MAX_ZOOM_RATIO = 100`）係既定功能，**唔好降低**。
- 全站無 emoji。

## 2. 架構

- **Web／PWA**：`index.html`、`css/app.css`、`js/app.js`（手勢、tile cache、首頁、尋找）、`js/render-engine.js`（揀 engine）、`js/pdfium-engine.js`、`manifest.webmanifest`、`sw.js`。
  - PWA 路徑：冇 `window.NativePdf` → PDFium WASM（`vendor/pdfium/pdfium.wasm`，4.6MB，lazy load）
  - Android 路徑：有 `window.NativePdf` → Android `PdfRenderer` 畫 tile（base64 JPEG）
- **渲染**：tile 1024 device px；tile LRU 16MP（低階機 8MP）；先低清後高清。
- **Android shell**：`android/`（Gradle／Kotlin）—— 只有呢一份 source；WebView 讀 `assets/web`（build 時由 repo root 複製）。
  - `MainActivity`：WebView + WebViewAssetLoader；`onShowFileChooser`；`/incoming/` direct stream（分享入嚟嘅 PDF）
  - `PdfBridge`：`beginDocument`／`appendChunk`／`endDocument`；`PdfRenderer` openPage LRU 4 頁；`renderTile()` → base64 JPEG
  - 已知：Android `PdfRenderer` 畫唔到 annotation／OCG 圖層（web PDFium 開咗 `FPDF_ANNOT` 所以得）
- **診斷 API**：`__pz.state()／perf()／zoomTo()／pan()／benchReset()／dbg.tiles()`；長按 zoom % 開 diagnostics。
- **已移除**：`preview/` 測試站、`android/manual-build/`（舊 Java port）、`vendor/` 舊 PDF.js 殘留（`pdf.min.mjs`／`pdf.worker.min.mjs`／`cmaps/`／`standard_fonts/`）、首頁「下載 APK」失效連結。

## 3. 檔案地圖

```
index.html  privacy.html  manifest.webmanifest  sw.js
js/  css/  icons/
vendor/pdfium/        # 只餘 pdfium.js + pdfium.wasm
android/              # Gradle 專案（app/ 外殼、Kotlin）
release/              # 快圖PDF-v1.6.6.aab（唯一產物）
store-listing/        # Play 文案（zh/en）、feature-graphic、screenshots、whats-new、data-safety、content-rating
tools/                # ship.sh（唯一 push 途徑）、check.sh、ui-test.py、fixtures/
```

## 4. 建置 Android AAB

```bash
cd /opt/data/repos/pdf-zoom
# 1. 改 android/app/build.gradle.kts：versionCode +1、versionName
# 2. build
cd android && ./gradlew --no-daemon :app:bundleRelease
# 3. 複製產物
cp app/build/outputs/bundle/release/app-release.aab "../release/快圖PDF-v<版>.aab"
# 4. 刪舊 AAB、更新本文、ship
cd .. && sh tools/ship.sh "AAB v<版> (<vc>)：…"
```

- Web assets：`android/app/build.gradle.kts` 的 `syncWebAssets`（preBuild 自動）由 repo root 複製 index/privacy/manifest/sw/css/js/icons/vendor/pdfium 去 `android/app/src/main/assets/web/`（gitignored）。
- 簽署：`android/keystore.properties`（本機檔、gitignored）；upload key 備份喺 `/opt/data/backups/pdf-zoom-uploadkey-20261217/`（`pdfzoom-upload.jks`，alias `pdfzoom-upload`，密碼只 Roy 保存，**唔准入 git／唔准貼 chat**）。
- 工具鏈：`/opt/data/tools/jdk-17.0.21.1+2`、`/opt/data/tools/android-sdk`（platforms 34/36、build-tools 36.0.0）。
- release 已開 `isMinifyEnabled`／`isShrinkResources`；AdMob 已清（無 INTERNET 權限、無廣告 SDK）。

## 5. 出貨閘

```bash
sh tools/ship.sh "commit 訊息"     # 快閘 → 真 Chromium → commit → push → 對 live md5
SHIP_DRY=1 sh tools/ship.sh "msg"  # 乾跑
```

- `tools/check.sh`（0.3 秒）：JS 語法、關鍵檔案、`BUILD`≡`V`、emoji、`MAX_ZOOM_RATIO = 100`、`#file` 存在。
- `tools/ui-test.py`（真 Chromium 390×844 @3x）：首頁 → 開檔 → 放大 4× → 搵字 → 返回 → 主題切換。
- ship 會逐檔對 live md5（`index.html`、`js/app.js`、`sw.js`、`css/app.css`；最多等 5 分鐘）。
- 改動流程：改 root → bump `js/app.js` `BUILD` + `sw.js` `V`（一致）→ `sh tools/ship.sh`。
- **唯一 push 途徑；唔准自己 git push。**

## 6. Play 上架狀態 + 下一步

1. 12 名測試員已選擇加入；要**連續 14 日** → 約 2027-01-06 後可申請正式版（每日 cron 09:00 檢查）。
2. 申請 Production access 問卷預備：`store-listing/production-access-answers.md`；正式版 whats-new：`store-listing/whats-new-production.txt`。
3. 審核過 → 上載 AAB、設地區（Roy 規則：全球）、發布。
4. 上架後才做（Roy 決定）：PDFium 圖層模式、file picker direct stream、廣告評估（首版唔加）。
- **12×14 期間：唔准改封測設定、唔准撳 Exit Pack、唔准 bump 版本／出新 build**（除非 Roy 明確叫）。
- 同一批 12 人可同時測 UAP（`com.fung2222.uapintel`，另一條 opt-in）。
- 商店只有 zh-HK；英文稿（`store-listing/*-en.txt`）未上 Play。

## 7. 紅線

- 未經 Roy 同意：唔准 bump version／tag／改 Play Console 設定。
- **首版無廣告**：唔准加 AdMob／網絡權限／追蹤。
- 密碼／keystore 內容唔准入 git、唔准貼 chat。
- 只經 `sh tools/ship.sh` push。
- 改 UI 要真 Chromium 390px 截圖、自己 vision 睇（黑夜＋日光）、量 `getComputedStyle` 生效值。
- 用戶報 bug（多數只傳圖）：當係報圖中嗰個位，用像素定位。
- 事實唔確定就查證，唔准估。

## 8. 俾第二位 AI 嘅審核清單（唯讀）

1. `bash tools/check.sh`、`tools/ui-test.py` 是否全綠。
2. `android/app/build.gradle.kts` versionCode/versionName 同 `release/` 檔名一致？
3. `js/app.js` `BUILD`、`sw.js` `V`、`manifest.webmanifest` 一致？
4. repo 有無密碼／keystore／token？
5. `store-listing/` 文案同實際功能一致（無廣告、唔收資料）？
6. 有無改動影響封測中 1.6.6 (14) 用戶？

## 9. 2026-12-31 清理記錄

- 刪首頁「下載 APK v1.6.5」失效連結（`release/快圖PDF-v1.6.5.apk` 已 404）＋ `install.apk` i18n key。
- 刪 `preview/`（第二個測試站）、`tools/sync-preview.py`；`tools/check.sh`／`tools/ship.sh` 同步移除 preview 檢查。
- 刪 `android/manual-build/`（舊 Java port；而家 AAB 由 Gradle/Kotlin 出）。
- 刪 `vendor/` 舊 PDF.js 殘留（`pdf.min.mjs`、`pdf.worker.min.mjs`、`cmaps/`、`standard_fonts/`；已確認 code 0 引用）＋ `sw.js` 內 cmaps cache 分支。
- 刪 `docs/ARCHITECTURE.md`（內容過時）；重寫本文、`README.md`、`android/README.md`；修正 `store-listing/README.md` 死連結。
- Web 版 bump 至 `v58`（`BUILD` / `sw.js`）。
- 清走本地 build 快取（`android/app/build`、`android/.gradle`，唔入 git）。
