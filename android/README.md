# Android 外殼（Google Play 版）

同一個網頁 UI，但 PDF 光柵化改用 **Android 內建 `PdfRenderer`**（即 Google PDF 檢視器用嘅同一個原生 PDFium），唔再用 4.6MB WebAssembly。

## 為何要外殼

| | PWA（wasm） | 外殼（原生） |
|---|---|---|
| 首次開 10MB 重圖 | 約 5 秒 | 目標 0.5–1 秒 |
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
- 檔案傳輸：JS 分 512KB 傳 base64 入原生暫存檔，再開 `PdfRenderer`。
- 記憶體：原生同時最多開 4 頁，關文件即釋放 page／bitmap／檔案。

## 建置（需要 Android Studio 或 Android SDK）

```powershell
cd android
# 第一次：產生 gradle wrapper（或用 Android Studio 直接開）
gradle wrapper --gradle-version 8.7
.\gradlew assembleDebug
# 安裝
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

Web 資產會在 `preBuild` 自動由 repo 根目錄複製到 `app/src/main/assets/web/`（已 gitignore）。

## 上架前仍要做

- [ ] 用真機測 10MB 地盤圖：首次開、縮放、平移、翻頁
- [ ] 大檔（>100MB）記憶體
- [ ] 「開啟方式／分享」intent 傳入 PDF 嘅流程（manifest 已宣告，Activity 未實作接收）
- [ ] 直向／橫向、分割畫面
- [ ] App icon 換成正式圖（現時係向量佔位）
- [ ] Play Console：簽署、隱私政策（用 repo 的 PRIVACY.md）、資料安全表格

## 已知未驗證

呢個外殼喺**冇 Android SDK 嘅機器上寫成**，未經編譯或真機測試。第一次建置可能需要修正 Gradle／Kotlin 版本細節。
