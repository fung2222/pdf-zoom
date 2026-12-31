# Android 外殼（Google Play）

同一個 Web UI，但 PDF 光柵化改用 Android 內建 **`PdfRenderer`**。WebView 只負責手勢、tile cache、首頁、尋找同 UI；每一格由 native 回傳 base64 JPEG 貼上 canvas。

- 版本：`1.6.6 (14)`（`app/build.gradle.kts`）｜產物：`../release/快圖PDF-v1.6.6.aab`
- 無廣告、無 INTERNET 權限、不收集資料（AdMob 已清）
- release：`isMinifyEnabled`／`isShrinkResources` 已開；簽名讀 `android/keystore.properties`（gitignored）

## 架構

```text
MainActivity.kt
 ├─ WebView 讀 assets/web（build 時由 repo root 複製：syncWebAssets）
 ├─ WebChromeClient 開系統檔案選擇器
 └─ WebViewAssetLoader：
     /assets/    → APK assets
     /incoming/  → 分享入嚟嘅暫存 PDF（direct stream）

PdfBridge.kt
 ├─ beginDocument / appendChunk / endDocument
 ├─ PdfRenderer openPage，LRU 4 pages
 └─ renderTile(...) → base64 JPEG
```

## 建置 AAB

```bash
cd android
./gradlew --no-daemon :app:bundleRelease
cp app/build/outputs/bundle/release/app-release.aab "../release/快圖PDF-v<版>.aab"
```

Web assets 由 repo root 自動複製去 `app/src/main/assets/web/`（`syncWebAssets`，preBuild 執行；gitignored）。

## 已知限制

1. 檔案選擇器路徑仍然係整份 PDF 經 JS base64 chunk 傳入 bridge；分享／open-with 已用 `/incoming/` direct stream。
2. Android `PdfRenderer` 畫唔到 annotation／OCG 圖層（web PDFium 開咗 `FPDF_ANNOT` 所以顯示到）。
3. `android/manual-build/`（舊 Java port）已於 2026-12-31 刪除；而家只有 Gradle／Kotlin。

## Icon 資源

- Legacy PNG：`res/mipmap-*/ic_launcher.png`
- Adaptive icon：`res/mipmap-anydpi-v26/ic_launcher.xml`＋`res/drawable/ic_launcher_foreground.xml`
- 背景色：`res/values/colors.xml`
- Play 512 icon：`app/src/main/ic_launcher-playstore.png`

## 上架

睇 [../HANDOVER.md](../HANDOVER.md) 第 6 節（Play 狀態、測試員 12×14、下一步）。
