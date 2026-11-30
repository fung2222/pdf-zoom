# Android 外殼（Google Play 版）

同一個網頁 UI，但 PDF 光柵化改用 **Android 內建 `PdfRenderer`**（Google PDF 檢視器用嘅同一個原生 PDFium），唔再用 4.6MB WebAssembly。另加 **AdMob 橫幅廣告**。

## 為何要外殼

| | PWA（wasm） | 外殼（原生） |
|---|---|---|
| 首次開 10MB 重圖 | 約 5 秒 | 目標 0.5–1 秒（待真機驗證） |
| wasm 記憶體 | 曾見 419MB | 原生，低一個數量級 |
| 縮放／平移 | 快 | 快（原本已達標） |

## 架構

```
WebView（assets/web，即 repo 根目錄嘅網頁）
   ↓ window.NativePdf（@JavascriptInterface）
PdfBridge.kt → PdfRenderer（原生 PDFium）
   ↑ 每格回傳 base64 JPEG，canvas 分塊邏輯完全不變
```

- `js/render-engine.js`：有 `window.NativePdf` 就用原生，否則 lazy import `pdfium-engine.js`（wasm）。網頁版行為不變。
- 原生模式下唔註冊 service worker（資產已在 APK 內）。
- 原生同時最多開 4 頁，關文件即釋放 page／bitmap／暫存檔。

## 第一次建置（新手用 Android Studio）

1. 安裝 **Android Studio**（`developer.android.com/studio`），安裝時一併裝 SDK/JDK。
2. `File → Open` → 揀 `pdf-zoom/android` 資料夾。
3. 等右下角 Gradle sync 完成（第一次 5–15 分鐘）。
4. 手機開「USB 偵錯」→ 插線 → 允許。
5. 頂部揀你部手機 → 按綠色 **▶ Run**。

命令列版本：

```powershell
cd android
gradle wrapper --gradle-version 8.7
.\gradlew assembleDebug
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

Web 資產會在 `preBuild` 自動由 repo 根目錄複製到 `app/src/main/assets/web/`（已 gitignore）。

## AdMob 設定（上架前必做）

1. 開 <https://apps.admob.com> → Apps → 新增 app（未上架可先揀「未在商店列出」）。
2. 建立兩個廣告單元：**Banner** 同 **Interstitial**。
3. 換走三個測試 ID：
   - `app/src/main/res/values/strings.xml` → `banner_ad_unit_id`、`interstitial_ad_unit_id`
   - `app/src/main/AndroidManifest.xml` → `com.google.android.gms.ads.APPLICATION_ID`
4. 測試期間**保留測試 ID**，唔好玩自己嘅真廣告（會被停權）。

### 廣告擺位原則

- Banner 喺 WebView **下面**，唔會蓋住圖則（已實作）。
- Interstitial 只喺「關閉文件返回首頁」時顯示，每次開檔最多一次（**未實作**）。
- 縮放／平移期間絕不彈廣告（避免誤點）。

### 同意（EEA／英國）

已接 Google UMP：開 app 先問同意，唔同意就唔載入廣告。`MainActivity.requestConsentThenStartAds()`。

## 上架前仍要做

- [ ] 用真機測 10MB 地盤圖：首次開、縮放、平移、翻頁
- [ ] 大檔（>100MB）記憶體
- [ ] 「開啟方式／分享」intent 接收 PDF（manifest 已宣告，Activity 未實作）
- [ ] Interstitial 廣告（關檔時）
- [ ] 正式 App icon（現時係向量佔位）
- [ ] Play Console：簽署、資料安全表格（勾「廣告」「裝置 ID」）、隱私政策 URL
- [ ] 隱私政策：Play 版用 <https://fung2222.github.io/pdf-zoom/PRIVACY.md>

## 已知未驗證

呢個外殼喺**冇 Android SDK 嘅機器上寫成**，未經編譯或真機測試。第一次建置可能需要修正 Gradle／Kotlin 版本細節。
