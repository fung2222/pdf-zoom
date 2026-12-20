# 快圖PDF — HANDOVER（2026-12-18；2026-12-20 更新）

> 唯一現行交接文件。另一個 AI／工程師睇呢份就可以接手，唔使翻舊對話。
> Repo：`https://github.com/fung2222/pdf-zoom`（`main`）｜Live：`https://fung2222.github.io/pdf-zoom/`｜Preview：`/preview/`
> 舊文件（`GOOGLE-PLAY-HANDOFF.md`、`docs/HANDOVER-FOR-REVIEW-2026-12-18.md`）已合併入呢份並刪除（git history 可查）。架構深入內容睇 `docs/ARCHITECTURE.md`。

## 0. 一秒睇現況（2026-12-18）

| 項目 | 狀態 |
|---|---|
| App 名 / package | **快圖PDF**／`com.fung2222.pdfzoom` |
| 版本 | **1.6.6（versionCode 14）** — `release/快圖PDF-v1.6.6.aab` |
| Play | 封閉測試 track 已**發布**（2026-12-18 00:21 生效），地區香港，名單「親友測試」 |
| 測試員 | **7 個 email**（包 fung22222@gmail.com）→ 個人帳戶要 **12 人連續 14 日**，**仲差 5 人** |
| 正式版 | 未申請（等 14 日） |
| Web | SW `pdf-zoom-v57`；`MAX_ZOOM_RATIO = 100`（10000%）；**首版無廣告、無網絡權限** |
| 監察 cron | `pdfzoom_review_watch.py` 每 30 分鐘查 Play 狀態，狀態檔 `cache/pdfzoom_play_review_state.txt`（現值：已發布） |

## 1. 產品定位

- Roy 用嚟睇地盤大型 PDF／工程圖則；要求：快、穩、細、容易搵座標／圖內文字。
- 極簡 UI；唔加 PDF 編輯／註釋／雲端同步。
- 平移跟手優先，高清漸進補上，唔可以白屏／黑屏。
- 放大上限 10000%（`MAX_ZOOM_RATIO = 100`）係既定功能，唔好降低。

## 2. 架構

- **Web/PWA**：`index.html`、`css/app.css`、`js/app.js`（手勢、tile cache、首頁、尋找）、`js/render-engine.js`（揀 WASM 或 native bridge）、`js/pdfium-engine.js`、`manifest.webmanifest`、`sw.js`。
  - PWA 路徑：`window.NativePdf` 唔存在 → 用 PDFium WASM（`vendor/pdfium/pdfium.wasm`）
  - Android 路徑：`window.NativePdf` 存在 → 用 Android `PdfRenderer` 畫 tile（base64 JPEG）
- **渲染**：tile 1024 device px；tile LRU 16MP（低階機 8MP）；新位置先低清後高清。
- **Android shell**：`android/` Gradle 專案（WebView 外殼，bundle 網頁資產）；實際 build 用 `android/manual-build/src/` 嘅 Java port（Kotlin 版未 build 過）。
  - `MainActivity`：WebView + WebViewAssetLoader；`onShowFileChooser`；`/incoming/` direct stream 分享入嚟嘅 PDF
  - `PdfBridge`：`beginDocument`／`appendChunk`／`endDocument`；`PdfRenderer` openPage LRU 4 頁；`renderTile()` → base64 JPEG
  - 已知：Android PdfRenderer 畫唔到 annotation／OCG 圖層
- **preview/**：完整預覽版（SW `pdf-zoom-preview-57`）。**同 root 有 drift（已知，`tools/sync-preview.py` 可同步）**。
- **診斷 API**：`__pz.state()／perf()／zoomTo()／pan()／benchReset()／dbg.tiles()`；長按 zoom % 開 diagnostics。

## 3. 檔案地圖

```
index.html  privacy.html  manifest.webmanifest  sw.js
js/  css/  icons/  vendor/  preview/
android/            # Gradle（app/build.gradle.kts：versionCode L17 / versionName L18）
  manual-build/src/ # Java PdfRenderer bridge（實際 build 用）
release/            # 快圖PDF-v1.6.6.aab（最新；舊 1.6.5 APK 已刪）
store-listing/      # 短／長描述中英、feature-graphic.png、screenshots/、whats-new.txt、data-safety.md、content-rating.md、privacy-url.txt
tools/              # ship.sh（唯一 push 途徑）、check.sh、ui-test.py、sync-preview.py、fixtures/
docs/ARCHITECTURE.md
```

## 4. 建置 Android AAB

```bash
cd /opt/data/repos/pdf-zoom
# 1. 改 android/app/build.gradle.kts：versionCode +1、versionName
# 2. build
./gradlew --no-daemon :app:bundleRelease
# 3. 複製產物
cp android/app/build/outputs/bundle/release/app-release.aab "release/快圖PDF-v1.6.7.aab"   # 例子
# 4. 刪舊 AAB、更新本文件、ship
sh tools/ship.sh "AAB v1.6.7 (15)：…"
```

- 簽署：`android/keystore.properties`（本機檔，已 `.gitignore`）；release keystore alias `pdfzoom`（2026-12-12 生成，有效期至 2056）；**密碼只由 Roy 私下保存，唔准入 git、唔准貼 chat**。
- Play Console 上載：由 Windows Hermes（A2A `windows-roy`，http://192.168.68.69:9900）用已登入 Chrome（computer_use）做；**每次一項，等 Roy 截圖／確認**。

## 5. 出貨閘

```bash
sh tools/ship.sh "commit 訊息"   # 要喺 main、有改動
```
流程：`git status --short` 列檔 → `tools/check.sh` 快閘 → 真 Chromium `tools/ui-test.py`（390px、日光／黑夜、對比、觸控 ≥44px）→ commit → push → 等 Pages → live md5 對比（index.html、js/app.js、sw.js、css、preview）。
**唯一 push 途徑；唔准自己 git push。**

## 6. Play 上架狀態 + 下一步（按次序）

| 步驟 | 狀態 |
|---|---|
| 1. 搵夠 **12 位測試員**（真 Google 帳戶）加入「親友測試」名單，全部撳 opt-in，**連續 14 日**（中途退出會重新計） | **而家 7 人 → 仲差 5 人** |
| 2. 期間完成 Play Console 其餘 declaration：Data safety（不收集資料）、Ads（No ads）、Content rating、App access、支援資料 | 未做／待確認 |
| 3. 14 日後申請 **Production access（正式版）** | 未做 |
| 4. 審核過 → 上載 AAB、設地區、發布 | 未做 |
| 5. 上架後才做（Roy 決定）：PDFium WASM 圖層模式、file picker direct stream（P1 效能）、廣告評估（首版唔加） | 待做 |

- Opt-in：https://play.google.com/apps/testing/com.fung2222.pdfzoom
- 同一批 12 位測試員可以同時測埋 **UAP 機密資料庫**（`com.fung2222.uapintel`）—— 每人用同一個 Gmail 分別按兩條 opt-in 連結；兩邊都要安裝 app。
- 商店：https://play.google.com/store/apps/details?id=com.fung2222.pdfzoom
- **12×14 日期間：唔准改封測設定、唔准撳 Exit Pack、唔准 bump 版本／出新 build**（除非 Roy 明確叫）。

## 7. 紅線

- 未經 Roy 同意：唔准 bump version／tag／改 Play Console 設定。
- **首版無廣告**：唔准加 AdMob／網絡權限／追蹤；Discovery 文案唔可以講有廣告。
- 密碼／keystore 內容唔准入 git、唔准貼 chat。
- 只經 `sh tools/ship.sh` push。
- 改 UI 要**真 Chromium 390px 截圖、自己 vision 睇（黑夜＋日光）**、量 `getComputedStyle` 生效值；數字同眼見打架 → 信眼見。
- 用戶報 bug（多數只傳圖）：當係報圖中嗰個位，用像素定位，唔好反問「邊度」。
- 事實唔確定就查證，唔准估。
- Play 操作：用戶截圖 → 我話撳邊粒 → 先郁；唔好老作測試員意見。

## 8. 俾第二位 AI 嘅審核清單（唯讀，唔准改 repo／push／tag）

1. `bash tools/check.sh`、真 Chromium `tools/ui-test.py` 是否全綠。
2. `android/app/build.gradle.kts` 版本（30→14／1.6.6）同 `release/` 檔名一致？
3. `sw.js` `const V`、`manifest.webmanifest` 版本、頁面顯示版本一致？
4. repo 有無密碼／keystore／token（`git log -p -- android/keystore.properties`）？
5. `store-listing/` 文案同實際功能一致（無廣告、唔收資料）？
6. `preview/` 同 root drift 有幾大？
7. 有無改動會影響封測中嘅 1.6.6 (14) 用戶？

## 9. 舊文件去咗邊

- `GOOGLE-PLAY-HANDOFF.md`（2026-12-11 版本）— 已刪；有效內容已入本文件 §6。
- `docs/HANDOVER-FOR-REVIEW-2026-12-18.md` — 已刪；內容已入本文件。
- `docs/ARCHITECTURE.md` §7 舊稱「冇 CI／冇 ship 閘」— 已更正。
