# Google Play 上架交接 — 快圖 PDF 閱讀器（2026-12-11）

> 目前基準：本地工作樹 Web `v55`；已有 debug-signed 測試 APK `release/快圖PDF-v1.6.5.apk`（1.6.5 / versionCode 13，app 名「快圖PDF」，無廣告、無網絡權限；未真機測試；v1.6 已通過真機驗收）。  
> 核心架構及最近改動請先睇 [HANDOVER.md](HANDOVER.md)。

---

> **方向（2026-12-16 用戶拍板）**：**首版無廣告**（APK 無 AdMob、無網絡權限）；私隱政策已改為 HTML 正式頁（`privacy.html`）＋首頁連結，內容為「不收集資料、無廣告」。圖層支援（APK 內改用 PDFium WASM「圖層模式」）用戶揀咗**上架後才做**。正式 release keystore 已生成（2026-12-12，alias `pdfzoom`，有效期至 2056，**密碼只由用戶私下保存，唔會入 git**）。

## 1. 上架前一句話總結

Web／PWA 已準備到 v55（10000% 上限＋無框「PDF」icon＋`⋯` 菜單中英切換＋單擊隱藏／雙擊逐級放大＋版號收入設定菜單＋APK 下載指向 v1.6.5）；Android 已有 v1.6.5 (13) 測試 APK。  
**但 Google Play 仍未完成**：需要真機驗收、正式簽名／Play App Signing、完成 Play Console／私隱流程。

---

## 2. 已完成（本地 source）

### Web／PWA v55

- [x] PDFium WASM 渲染，支援大型工程圖快速縮放／平移
- [x] 固定 1024px tile cache＋低清漸進補高清
- [x] 最近開啟、收藏、本機 IndexedDB
- [x] 分享 PDF 入 Web App（`share_target` + service worker）
- [x] 加入主畫面 PWA 安裝提示、書籤教學、APK 下載入口（已指向 v1.6）
- [x] Android long-press shortcuts：最近開啟／收藏
- [x] 中英雙語切換（首頁右上角 `EN／中`，預設中文）
- [x] 極簡線條 icon（Web＋Preview＋Android）
- [x] 頂部／底部／尋找按鈕統一框內置中
- [x] `pdf-zoom-v55`／`pdf-zoom-preview-55` cache version
- [x] 放大上限 10000%（MAX_ZOOM_RATIO = 100）

### Android v1.6.5 (13) — 2026-12-11 測試 build（v1.6 已通過真機驗收；v1.6.5 未真機測試）

- [x] WebView 外殼，bundle 網頁資產（web v48），離線可用
- [x] `window.NativePdf` bridge → Android `PdfRenderer`
- [x] 檔案選擇器開 PDF
- [x] VIEW／SEND／分享多檔取第一個 PDF
- [x] 分享入嚟嘅 PDF 改為 `/incoming/` direct stream，唔經 base64
- [x] 新簡約 launcher PNG（48–192）＋ Adaptive icon＋Play 512
- [x] versionCode 9／versionName 1.6.1（icon 縮細版＋10000% 上限）
- [x] **無廣告 build**：移除 AdMob／UMP／三項權限（INTERNET／AD_ID／ACCESS_NETWORK_STATE）
- [x] debug keystore 簽署（測試用；正式上架要用 Play App Signing）
- [ ] 真機驗收（見第 4 節）

---

> 2026-12-16：v1.6.5 (13) 已真機驗收通過（icon、改名、手勢、10000% 放大）。商店文案／feature graphic／5 張截圖／Data safety 草稿已備：見 `store-listing/`。

## 3. 未完成／必做（P0）

### A. 重新 build Android

- [x] 產生 1.6.5 測試 APK：`release/快圖PDF-v1.6.5.apk`（2026-12-11，debug-signed，無廣告，app 改名「快圖PDF」）
- [ ] 確認 launcher icon 同 adaptive icon 喺真機正常
- [ ] 真機驗收後，用 Android Studio 重新出正式 release AAB（或用 CLI pipeline 加 minify）
- [ ] 注意：v1.5／v1.6 APK 係舊版，留作歷史／對照，唔好再分發

### B. 上架 build 設定

- [ ] 開 `isMinifyEnabled = true`
- [ ] 加 `shrinkResources = true`
- [ ] 加 ProGuard keep：`@JavascriptInterface` 方法
- [ ] 使用正式 signing config／Play App Signing（現有 APK 係 debug key）
- [ ] 檢查 targetSdk／compileSdk／build-tools 符合提交當時 Play 要求

### C. 廣告決定

v1.6 測試 build 已經完全移除廣告（冇 AdMob、冇 UMP、冇網絡權限）。如果決定保留無廣告路線：

- [x] 移除 AdMob（已做）
- [ ] Data safety 照實填「唔收集資料」
- [ ] Ads declaration 填「No ads」

如果之後想加返廣告，要喺 gradle source 恢復 dependency 同 manifest 設定，再換正式 ID。

### D. 檔案選擇器效能

- [ ] 檔案選擇器路徑改做 direct native open／stream
- [ ] 目前仍然 JS→base64 chunk→bridge；10MB 圖會慢
- [ ] 同 `/incoming/` 分享路徑保持一致目標：0.5–1 秒開檔

---

## 4. 真機驗收清單

### 基本功能

- [ ] App icon 顯示新版線條 icon（launcher＋recent apps）
- [ ] 開 App 先見首頁，唔自動開舊 PDF
- [ ] 首頁：開啟 PDF、最近開啟、收藏、安裝／下載區（原生 App 內安裝區要隱藏）
- [ ] 檔案選擇器開 PDF
- [ ] WhatsApp／Files／其他 App「分享」PDF 入嚟
- [ ] 「開啟方式」用本 App 開 PDF
- [ ] 返回鍵、Home 後重開、旋轉畫面

### PDF 體驗

- [ ] A0／大型向量工程圖：fit-width、縮放、平移、翻頁
- [ ] 掃描圖／多頁 PDF
- [ ] 文字尋找：打開／上一個／下一個／關閉，highlight 正常
- [ ] 6000% 深層放大唔黑屏、唔錯位
- [ ] 連續操作 30 分鐘無 crash／記憶體持續上升

### 裝置

- [ ] 低階 Android（建議 4GB RAM 以下／舊 Chrome WebView）
- [ ] 中階 Android
- [ ] 較新 Android／高刷新率裝置
- [ ] 直向／橫向／安全區／瀏海

---

## 5. Play Console 上架清單

- [ ] 建立 Play Console app record
- [ ] 準備正式 applicationId（現時 `com.fung2222.pdfzoom`）
- [ ] 上傳 AAB
- [ ] 設定 Play App Signing
- [ ] 商店名稱、短描述、完整描述
- [ ] 手機截圖（至少 Play 當時要求數量）
- [ ] 512×512 high-res icon（已備：`android/app/src/main/ic_launcher-playstore.png`）
- [ ] Feature graphic（未做，需另備 1024×500）
- [ ] App 類別、聯絡資料、支援網站
- [ ] Privacy Policy URL（可考慮 `https://fung2222.github.io/pdf-zoom/PRIVACY.md`，但建議做正式 HTML 頁）
- [ ] Data safety
- [ ] Content rating
- [ ] Ads declaration
- [ ] App access
- [ ] 完成 internal／closed testing 要求

---

## 6. 私隱／政策注意

- PDF 內容、最近開啟、收藏、首頁縮圖應保持裝置本機處理。
- 如保留 AdMob：要聲明廣告、裝置 ID／廣告 ID、IP 等資料處理。
- 如移除 AdMob：Data safety 大幅簡化，較易通過。
- 要有正式私隱政策頁，唔好只用 Markdown raw link。

---

## 7. 建議執行次序

1. **真機驗收**（v1.6 已過；v1.6.5 重點復測無框新 icon 顯示、10000% 深層放大、單擊隱藏／雙擊逐級放大手勢、改名後顯示）。
2. 真機用 10MB+ 地盤圖測效能；記錄開檔、縮放、平移時間。
3. 廣告已定：首版無廣告（v1.6 已移除）。之後想加返先再決定。
4. 開 minify／正式簽署，產生 release AAB。
5. 完成 Play Console 資料、私隱頁、截圖、feature graphic。
6. 先上 internal testing，邀請真機用戶試。
7. 通過測試先轉 production。

---

## 8. 常見錯位提醒

- 「網頁 v55」≠「線上已更新」≠「APK 已係正式簽名」。
- PWA installable 唔等於 Google Play 上架完成。
- v1.6.5 APK 係 debug-signed 測試 build，可以裝機試，但唔可以直接上架。上架前記得改名對應商店名單（建議「快圖PDF」）。
- 有 debug keystore 唔等於可以正式上架。
- `HANDOVER.md` 係工程交接；`GOOGLE-PLAY-HANDOFF.md` 係上架流程。

---

## 9. 優化建議（路線圖）

### 已知瓶頸
- **大工程圖首次開檔慢**（10–15s）：呢類 3000×2000pt+ 純向量圖，WASM PDFium 單線程每一格 rasterize 要 ~1.2s。普通文件冇問題。
- **APK 睇唔到圖層／annotation**：系統 `PdfRenderer` API 限制（見 HANDOVER 故障紀錄）。

### 優化方向（按性價比排）
1. **P1 — 開檔體感**：coarse overlay 再降分辨率、首屏優先用上次 snapshot（`blitSnapshot` 已有路徑，加強觸發率）、低階機自動降 DPR。
2. **P1 — APK 圖層支援**：喺 `render-engine.js` 加 `forceWasm` 路徑，APK 內行 PDFium WASM 取代 `PdfRenderer`。**代價**：APK +5MB、大圖再慢啲；**同 AdMob 冇衝突**（廣告係 WebView 外面嘅原生 view）。做完就係市面少數免費都睇到圖層嘅 PDF app。
3. **P2 — WASM 多線程（pthread）**：tile 並行渲染，快 2–4 倍，但 build 複雜度高。
4. **P2 — SW pre-cache**：安裝 PWA 時預先快取 engine，第一次開檔快啲。
5. **P3 — 最近開啟縮圖**：用 snapshot 做卡片預覽圖。

## 10. 廣告策略建議

- **格式**：Banner 常駐底部（而家 gradle layout 已係 WebView 下面、唔遮閱讀區）＋ Interstitial 限「開第 3–5 份文件先彈一次」，**唔好開檔即彈**（用戶會卸載）。
- **鐵律**：debug／測試 build 永遠用 Google test IDs；真 ID 只入 release build。自己千祈唔好撳自己 app 嘅廣告（會封 AdMob 戶口）。
- **合規**：UMP 歐洲同意流程（gradle 已有）；私隱政策要披露 AdMob 數據收集；Play「資料安全」表格如實填；目標年齡揀「否」（非兒童 app）。
- **現實預期**：工具類 banner eCPM 偏低（約 US$0.1–0.5），收入靠下載量；interstitial 高啲但太密會趕客。建議初期淨係 banner，穩定後先加 interstitial。

## 11. APK／AAB 打包方法

### 測試 APK（debug-signed，畀用戶試機）
純 Java manual pipeline，唔使 gradle：
```
aapt2 compile res → aapt2 link（assets=web 版、--version-code N）→
javac --release 8 → d8 --min-api 24 → zip classes.dex（stored）→
zipalign -p 4 → apksigner sign（android/app/debug.keystore）
```
- 源碼：`android/manual-build/src/`（Java＋manifest＋layout＋res 齊全）
- 工具鏈備份：`/mnt/agents/toolchain/`（aapt2x、android-35 platform jar、build-tools、Corretto 17；**記住 /mnt 冇 exec bit，要 cp 去 /tmp 先 chmod +x**）
- 每次 bump `versionCode`＋`versionName`（gradle 同 manual 保持一致）

### 正式 AAB（Google Play 上架用）
1. 攞到 AdMob 三個 ID 後：換入 `android/app/src/main/res/values/strings.xml`（banner＋interstitial）同 `AndroidManifest.xml` 嘅 `com.google.android.gms.ads.APPLICATION_ID`
2. `android/app/build.gradle.kts` 已係 13／1.6.5
3. 用 release keystore：`./gradlew bundleRelease`（記得 `signingConfigs` 指去 `pdfzoom-release.keystore`）
4. Play Console → 新 app → upload `app-release.aab`

## 12. 下一步（Next Steps）

| 步 | 邊個做 | 內容 |
|---|---|---|
| 1 | 用戶 | 開 AdMob 戶口，建 app（包名 `com.fung2222.pdfzoom`），攞 App ID＋Banner ID＋Interstitial ID |
| 2 | 助手 | 換真 ID、接 release keystore、出 AAB、執商店文案（中英）、更新 PRIVACY.md＋資料安全草擬 |
| 3 | 用戶 | Play Console 建 app、upload AAB、填商店資料、遞交審批 |
| 4 | 助手 | 審批後：更新 HANDOVER 狀態、考慮 P1 優化（圖層引擎） |
| 5 | 雙方 | v1.6.5 手動 APK 真機驗收（icon、手勢、改名）——上架前一定要做 |
