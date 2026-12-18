# 快圖PDF — 交接文件（2026-12-18）

> 寫畀下一位接手嘅 AI（同埋第二位審核 AI）。先讀呢份，再讀 `docs/ARCHITECTURE.md` 嘅架構細節。
> 注意：`HANDOVER.md`（2026-12-11）同 `GOOGLE-PLAY-HANDOFF.md` 部分內容已過時（見「過時 correction」一節）。

## 0. 一句話現況

- App 名：**快圖PDF**（package `com.fung2222.pdfzoom`）
- 版本：**1.6.6（versionCode 14）** — `release/快圖PDF-v1.6.6.aab` 已 build，**Play 封閉測試已發布（2026-12-18 00:21 生效）**
- Live：https://fung2222.github.io/pdf-zoom/ （純靜態 PWA，SW 版本 `pdf-zoom-v57`）
- Repo：`/opt/data/repos/pdf-zoom`（remote `fung2222/pdf-zoom`，`main` 一 push 即上線）
- 路線：**首版無廣告**（無 AdMob、無網絡權限）；Play 個人開發者帳戶 → 要 **12 位測試員連續 14 日** 才可申請正式版

## 1. 架構（實際）

- `index.html` / `js/app.js` / `css/app.css` / `sw.js`：Web PWA（PDFium WASM、1024px tile cache、10000% 上限、雙語、尋找）
- `preview/`：預覽版（**會 drift，改完 root 要記得 synced**；`tools/sync-preview.py`）
- `android/`：Capacitor 以外嘅 **WebView 外殼（Gradle 專案）**，`android/app/build.gradle.kts`（versionCode／versionName 喺第 17–18 行）
  - `android/manual-build/src/` = 實際 build 用嘅 Java PdfRenderer bridge（Kotlin 版未 build 過）
  - `window.NativePdf` bridge：openPage（LRU 4 頁）／renderTile → base64 JPEG
- `release/`：`快圖PDF-v1.6.5.apk`（舊）、`快圖PDF-v1.6.6.aab`（最新）
- `store-listing/`：商店文案（短/長描述中英）、feature graphic、5 張手機截圖、whats-new、data-safety.md、content-rating.md、privacy-url.txt
- `tools/ship.sh`（**唯一 push 途徑**）：快閘 `check.sh` → 真 Chromium `ui-test.py` → commit → push → live md5 對比
  - 用法：`sh tools/ship.sh "commit 訊息"`（要喺 `main` 分支、有改動）
- `docs/ARCHITECTURE.md`：架構＋實測數據（寫於 2026-12-14，部分同實際有出入，見下）

## 2. 建置（Android AAB）

```bash
cd /opt/data/repos/pdf-zoom
# 先改 android/app/build.gradle.kts：versionCode +1、versionName
./gradlew --no-daemon :app:bundleRelease
# 產物：android/app/build/outputs/bundle/release/app-release.aab
cp android/app/build/outputs/bundle/release/app-release.aab "release/快圖PDF-v<version>.aab"
# 刪舊 AAB、更新交接文件，然後：
sh tools/ship.sh "AAB v<version> (<code>)：…"
```

- signing：`android/keystore.properties` 係本機檔（已在 `.gitignore`，唔在 repo）；keystore 密碼只由 Roy 私下保存，唔准入 git、唔准貼 chat。正式 release keystore alias `pdfzoom`（2026-12-12 生成，有效期至 2056）
- Play Console 上載由 **Windows Hermes（A2A `windows-roy`, http://192.168.68.69:9900）** 用已登入 Chrome（computer_use）做；每次只做一項，等 Roy 截圖／確認。

## 3. Play 現況（2026-12-18）

| 項目 | 狀態 |
|---|---|
| App record | 已建（開發者帳戶「港式風味」，聯絡電郵 fung22222@gmail.com） |
| 封閉測試 track | 「親友測試」名單；**1.6.6 (14) 已發布（12-18 00:21）** |
| 名單人數 | **7 個 email**（包括 fung22222@gmail.com；另加 7 個 internal testers，可能重複）→ **距離 12 人仲差 5 個** |
| 14 日連續要求 | 未開始計算（要 12 位真 Google 帳戶各自 opt-in 並留 14 日） |
| Opt-in 連結 | https://play.google.com/apps/testing/com.fung2222.pdfzoom |
| 商店連結 | https://play.google.com/store/apps/details?id=com.fung2222.pdfzoom |
| 監察 cron | `~/.hermes/profiles/apps/scripts/pdfzoom_review_watch.py`，每 30 分鐘查狀態，狀態檔 `cache/pdfzoom_play_review_state.txt`（現值：已發布） |
| 正式版申請 | **未做**（要等 14 日） |

## 4. 下一步（按次序）

1. **搵夠 12 位測試員**（真 Google 帳戶）加入「親友測試」名單，全部撳 opt-in → 10 天內唔好移除／退出（否則 14 日重新計）
2. 期間：Play Console 完成其餘 declaration（Data safety＝不收集資料、Ads＝No ads、Content rating、App access、支援電郵/網站）
3. 14 日後：Play Console 申請 **正式版（Production access）** → 等審核
4. 審核過後：上傳新 AAB、設地區、發布正式版
5. 之後可做（Roy 已定「上架後」）：PDFium WASM 圖層模式、file picker direct stream（P1 效能）、廣告評估（首版唔加）

## 5. 紅線（唔准犯）

- 唔准未經 Roy 同意 bump version／tag／改 Play Console 設定（尤其 12×14 日封測期間唔好撳 Exit Pack／改封測設定）
- 首版 **無廣告**：唔准加 AdMob／網絡權限／追蹤
- 密碼／keystore 內容 **唔准入 git、唔准貼 chat**
- 只准經 `sh tools/ship.sh` push；唔准直接 git push
- 改完要**自己用真 Chromium 390px 截圖＋自己睇圖**（黑夜＋日光）、量 getComputedStyle 生效值
- 用戶報 bug：當佢係報圖中嗰個位，用像素定位，唔好反問係邊
- 事實唔確定 → 查證，唔好估
- Play 嘢：用戶截圖 → 我話撳邊粒 → 先郁

## 6. 過時 correction（睇舊文件時要知）

- `docs/ARCHITECTURE.md` 話「冇測試／冇出貨閘」→ **錯**，`tools/check.sh`、`tools/ui-test.py`、`tools/ship.sh` 已經存在（2026-12 加入）
- `HANDOVER.md` 提 AdMob test ID、debug-signed APK → **已過時**；現時無廣告、release signing、v1.6.6 (14)
- `GOOGLE-PLAY-HANDOFF.md` 講「未建 app record」→ 已建、封測已上線

## 7. 請第二位 AI 覆核清單（唯讀）

1. 跑 `bash tools/check.sh`、`tools/ui-test.py` 是否全綠
2. 對 `android/app/build.gradle.kts` versionCode/Name 同 `release/` 檔名是否一致（14 / 1.6.6）
3. 檢查 `preview/` 同 root 有無 drift
4. 檢查 repo 有無密碼／keystore／token 入 git（`git log -p -- android/keystore.properties`）
5. 檢查 store-listing 文案同實際 App 功能一致（無廣告、唔收資料）
6. 確認 `sw.js` V 號、`manifest.webmanifest` 版本同頁面顯示一致
7. 檢查有無任何改動會影響封測中嘅 1.6.6 (14) 用戶（例如再推新版）

**唔准改 repo、唔准 push／tag／改版本號；用 Issue 或新文件寫報告。**
