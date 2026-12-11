# Android 外殼（Google Play 方向）

同一個 Web UI，但 PDF 光柵化改用 Android 內建 **`PdfRenderer`**（原生 PDFium）。WebView 只負責手勢、tile cache、首頁、尋找同埋 UI；每一格由 native 回傳 JPEG 後照舊貼上 canvas。

> 目前 source 版本：`1.6.0 (8)`  
> 已更新：v46 新線條 launcher icon、adaptive icon、Play 512 icon。  
> 注意：必須重新 build，先會有新 icon APK／AAB。

## 架構

```text
MainActivity.kt
 ├─ WebView 讀 assets/web（build 時由 repo root 複製）
 ├─ WebChromeClient 開系統檔案選擇器
 ├─ WebViewAssetLoader：
 │   /assets/    → APK assets
 │   /incoming/  → 分享入嚟嘅暫存 PDF（direct stream）
 └─ UMP consent → AdMob banner

PdfBridge.kt
 ├─ beginDocument / appendChunk / endDocument
 ├─ PdfRenderer openPage，LRU 4 pages
 └─ renderTile(...) → base64 JPEG
```

## 點解要外殼

| | PWA WASM | Android native |
|---|---|---|
| 首次下載引擎 | 4.6MB wasm | 0MB，系統已有 PdfRenderer |
| PDF 光柵化 | WebAssembly | 原生 |
| 記憶體 | 較高 | 較低 |
| Google Play | 唔可以直接上架 | 可以 |

## 已知限制

1. **檔案選擇器路徑**仍然係整份 PDF 經 JS base64 chunk 傳入 bridge；大型圖會慢。分享／open-with 路徑已改用 `/incoming/` direct stream，之後應統一做法。
2. **廣告未決定**：現時全部係 Google test ID。上架前要決定移除廣告，定換正式 AdMob ID。
3. **release build 未設定 minify**：上架前開 `isMinifyEnabled`／`shrinkResources` 並加 ProGuard keep rule。
4. 目前 source 已 bump 1.6.0，但仍要用 Android SDK 正式 build 同簽署。

## 建置

### Android Studio（最穩陣）

1. 安裝 Android Studio＋Android SDK。
2. `File → Open` → 揀 `pdf-zoom/android`。
3. 等 Gradle sync 完成。
4. 揀裝置 → Run。
5. 產生 release 時用 `Build → Generate Signed Bundle / APK`。

### 命令列（如有 SDK）

```bash
cd android
bash gradlew assembleDebug
bash gradlew assembleRelease
```

Web assets 會由 repo root 自動複製到 `app/src/main/assets/web/`（`syncWebAssets`）。

## Icon 資源

- Legacy PNG：`res/mipmap-mdpi|hdpi|xhdpi|xxhdpi|xxxhdpi/ic_launcher.png`
- Adaptive icon：`res/mipmap-anydpi-v26/ic_launcher.xml`
- Foreground vector：`res/drawable/ic_launcher_foreground.xml`
- Background colour：`res/values/colors.xml`
- Play 512 icon：`app/src/main/ic_launcher-playstore.png`

## 廣告設定

而家係測試 ID：

- `AndroidManifest.xml`：`com.google.android.gms.ads.APPLICATION_ID`
- `res/values/strings.xml`：`banner_ad_unit_id`、`interstitial_ad_unit_id`

### 建議

- 首版上架先移除 AdMob：最容易過 Data safety，用戶體驗都更乾淨。
- 如要保留：開正式 AdMob app／units，換 ID，完成 ads declaration＋Data safety。

## 上架前 checklist

- [ ] 重新 build 1.6.0 (8)
- [ ] 驗證新 icon 喺 launcher／recent apps／adaptive mask 正常
- [ ] 真機測檔案選擇器、分享、open-with、旋轉、背景切換
- [ ] 大型／掃描／多頁 PDF 壓力測試
- [ ] 決定廣告去留
- [ ] minify／shrinkResources／ProGuard
- [ ] 正式 signing／Play App Signing
- [ ] 產生 AAB
- [ ] 更新 repo `release/` 同網頁下載連結

詳細 Play 流程睇 [../GOOGLE-PLAY-HANDOFF.md](../GOOGLE-PLAY-HANDOFF.md)。
