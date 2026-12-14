# 快圖PDF — 架構素描（2026-12-14 實測版）

> 呢份係「現況快照」，唔係計劃書。所有數字都係今日喺 live 站跑出嚟。
> 舊文件 `HANDOVER.md`（2026-12-11）有部分已過時，見第 9 節。

---

## 0. 現況一句話

一個純靜態、離線用得、專為「放大睇工程圖／大 PDF」而做嘅 PWA，
同一套 code 亦包住一個 Android WebView 外殼（APK / 將來 Play 版）。

- Repo：`/opt/data/repos/pdf-zoom`（`main`，HEAD `37c98e9`）
- Live：https://fung2222.github.io/pdf-zoom/
- 測試版：https://fung2222.github.io/pdf-zoom/preview/
- 版本：Web `v55`｜SW `pdf-zoom-v55`｜preview SW `pdf-zoom-preview-55`｜Android `1.6.5 (13)`
- **Local HEAD 同 live 四個核心檔 md5 完全一致**（index.html／app.js／sw.js／app.css）——即係 main 就係線上版。

---

## 1. 產品定位

| 項目 | 現況 |
|---|---|
| 用戶 | Roy（主要睇地盤圖則／工程 PDF） |
| 核心 | 開得快、放大到 10000% 唔糊、平移跟手、可以搵圖內文字 |
| 刻意唔做 | 編輯、註釋、雲端同步、登入 |
| UI 風格 | 極簡、黑白為主、少卡片、大字、全站無 emoji |

---

## 2. 三層架構（由外到內）

```text
① 首頁（#home）
   ├─ 品牌列（icon＋快圖PDF＋標語）＋ ⋯ 選單（主題／語言／版本）
   ├─ 開啟 PDF 大掣（file input）
   ├─ 安裝卡（PWA 安裝／下載 APK v1.6.5／書籤教學）
   └─ 最近開啟 / 收藏 tabs ＋ 檔案清單（IndexedDB）

② 閱讀器（#stage）
   ├─ staleLayer     舊一格畫面（過場頂住，唔會白屏）
   ├─ previewLayer   全頁低清預覽（1 張 canvas）
   ├─ detailLayer    1024 device-px 格仔（LRU 快取，最多 16MP／低階機 8MP）
   ├─ findOverlay    搵字黃框（screen space canvas）
   └─ 頂欄／底欄（單擊隱藏、雙擊逐級 2× 放大）

③ 渲染引擎（render-engine.js 統一介面）
   ├─ Web / PWA  → PDFium WASM（vendor/pdfium，4.6MB，lazy load）
   └─ Android App → window.NativePdf bridge → Android PdfRenderer（native tile）
```

**關鍵設計**：`app.js` 只識呼叫 `openDocument() / getViewport() / render()`，
所以網頁同 APK 共用同一套手勢、tile 快取、首頁、尋找 UI。

---

## 3. 資料流

### 開檔
1. `<input type=file>` / 拖放 / WhatsApp 分享（`share_target` POST → SW 存 Cache → `?shared=1`）
2. `handleFile()` 讀 bytes → `openDocument()`
3. 先 render 低清全頁 → 首畫面出嚟 → 寫 IndexedDB（≤40MB 才複製一份）
4. 再補高清 tile；`saveSnapshot()` 存一張 JPEG 做下次重開首畫面

### 平移／縮放
- `s` = CSS px per pt；`tx/ty` = viewport 喺頁面嘅 offset
- 手勢期間只改 transform，直接貼舊 canvas（唔重繪）
- 停手後 `renderDetail()` 計可見區域需要邊幾格 → 缺格先補
- 已看過嘅格命中 cache（實測 `cacheHits` 有數）
- 放大上限：`MAX_ZOOM_RATIO = 100`（相對 fit-width，即 10000%）

### 尋找
- `runFind()` → 由目前頁向後循環逐頁 `page.getText()`
- PDFium 回傳 UTF-16 字元＋每字 box（page points）
- `matchesInText()` 合併連續字 box；`drawFindOverlay()` 畫喺 screen space
- Android 模式：畫面用 native 畫，文字層 lazy load wasm 讀同一份 bytes，關 find bar 即釋放

### 關檔／返回
- `closeReaderToHome()` 清 tile／preview／page，返回首頁並更新清單
- 記住每份文件嘅頁數＋位置＋縮放（`kv` store）

---

## 4. 檔案責任表

| 檔案 | 行數 | 責任 |
|---|---:|---|
| `index.html` | 132 | 首頁＋閱讀器 DOM、i18n attribute、find bar |
| `css/app.css` | 421 | 全部樣式（黑夜預設＋`[data-theme=light]`） |
| `js/app.js` | 2,464 | 主程式：手勢、tile 快取、首頁書櫃、尋找、安裝、i18n、診斷 API |
| `js/render-engine.js` | 154 | 兩個渲染 backend 嘅統一介面＋native bridge 封裝 |
| `js/pdfium-engine.js` | 241 | PDFium WASM wrapper（render tile、抽文字） |
| `sw.js` | 106 | 離線 shell、wasm/cmaps cache-first、share POST |
| `manifest.webmanifest` | 43 | PWA、shortcuts（最近／收藏）、share_target |
| `vendor/pdfium/` | — | PDFium JS + 4.6MB wasm |
| `vendor/cmaps`／`standard_fonts` | — | 中日韓字型對照（PDF 內嵌字用） |
| `preview/` | — | 完整測試站（APK link 用 `../release/`） |
| `android/app/` | — | Gradle Kotlin 外殼（MainActivity + PdfBridge） |
| `android/manual-build/` | — | **真正出 APK 嘅 Java port＋手動 build pipeline** |
| `release/快圖PDF-v1.6.5.apk` | 4.36MB | GitHub Pages 直接派發嘅測試 APK（debug-signed） |

---

## 5. 本機儲存（全部唔上傳）

IndexedDB `pdf-zoom` v2：
- `files`（keyPath `id`）：PDF blob、檔名、開啟時間、收藏 flag、頁數、最後位置
- `kv`：`last`（上次檔案）、`view:<id>`（縮放／位置）、`snap:<id>`（首畫面 JPEG）

localStorage：`pdf-zoom-theme`、`pdf-zoom-lang`

Cache Storage：`pdf-zoom-v55`（app shell）、`pdf-zoom-shared`（分享入嚟嘅檔）

---

## 6. Android 外殼

```text
MainActivity.kt (260 行)
 ├─ WebView + WebViewAssetLoader（assets/web）
 ├─ onShowFileChooser → 系統檔案選擇器
 ├─ /incoming/ 直接 stream 分享入嚟嘅 PDF
 └─ UMP consent → AdMob banner（目前全部 test ID）

PdfBridge.kt (252 行)
 ├─ beginDocument / appendChunk / endDocument（base64 分塊）
 ├─ PdfRenderer openPage（LRU 4 頁）
 └─ renderTile(index, x, y, scale, w, h) → base64 JPEG
```

- `android/manual-build/src/` 係同一套邏輯嘅 Java port，亦係實際 build APK 用嘅源頭（Kotlin 版反而未 build 過）。
- 已知限制：Android `PdfRenderer` 畫唔到 annotation／OCG 顏色圖層；web 版 PDFium 開咗 `FPDF_ANNOT` 所以顯示到。

---

## 7. 部署

- 純靜態，GitHub Pages 由 `main` 根目錄 serve；冇 build step、冇 CI、冇 ship 閘。
- 改 `index.html`／`css/app.css`／`js/app.js` 後要：
  1. bump `sw.js` 嘅 `const V`
  2. 同步 `preview/`（人手複製，preview 自己 bump SW）
  3. push `main` → 等 Pages
- 冇 `package.json`、冇測試 runner、冇 lint 設定。

---

## 8. 今日實測（真 Chromium，390×844 @3x，live 站）

| 動作 | 結果 |
|---|---|
| 開首頁 | 0 console error；黑夜／日光正常；版本 v55 正確 |
| 開 2 頁 PDF（04_分包商申請書.pdf） | 首清 1 tile、`sharpness: 1`、`lastRenderMs 61ms`、`longTaskMax 96ms` |
| 放大 4×（實際 detail scale 5.19） | 8 tiles、8.42MP、`cacheHits: 1`、`placeholders: 3` |
| 搵「申請」 | `1 / 6`、黃框位置正確、0 error |
| 返回首頁 | 清單正常顯示檔名＋日期＋收藏星 |
| 版面 | 頂欄（‹首頁／尋找／頁碼／☆／符合）、底欄（− 100% ＋）冇重疊 |

---

## 9. 缺口／風險

| 級別 | 問題 | 影響 |
|---|---|---|
| **高** | 冇任何自動測試／出貨閘 | 改任何嘢都可能靜靜壞掉（同 hk-mbti 11 套閘相反） |
| **高** | `preview/` 同 root 已經 drift | preview 嘅 `app.js`／`index.html`／`css`／`pdfium-engine.js` 同 root 唔同（仍然叫舊名「快圖 PDF 閱讀器」、版本顯示喺舊 `#buildInfo`） |
| 中 | `HANDOVER.md` 過時 | 寫「v55 未部署」但實際已上線；preview 寫 54 實際 55；會誤導下一個接手 |
| 中 | 28 個 remote branch，其中 20 個有未合併入 main 嘅 commit | 難知邊個係實驗、邊個有未落地嘅嘢 |
| 中 | Kotlin 版 vs Java port 兩份 source | 改一邊唔改另一邊，APK 同 source 會唔一致 |
| 低 | CSS 有死規則 | `.build-info` 定義兩次（第二個係 fixed 版本），但首頁已冇 `#buildInfo` element；`#view` 已 retired 仍有白底／陰影 |
| 低 | 冇 minify／ProGuard | APK 較大；上架前要處理 |

---

## 10. 診斷 API（改動時用）

```js
__pz.state()      // s / tx / ty / fitScale / pageNum
__pz.perf()       // tiles / cache / sharpness / longTask / budget
__pz.zoomTo(scale)
__pz.pan(dx, dy)
__pz.benchReset()
__pz.dbg.tiles()
```

長按 zoom % 可開 on-device diagnostics panel。
