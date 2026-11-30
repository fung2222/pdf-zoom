# PDF 放大閱讀器 — 交接文件（2026-11-29 更新）

接手須知：先睇「1. 一分鐘摘要」，再睇「4. 現時架構」同「7. 下一步」。第 10 節有指令，可以照抄。

---

## 1. 一分鐘摘要

| 項目 | 狀態 |
|---|---|
| Repo | https://github.com/fung2222/pdf-zoom |
| 正式版 | https://fung2222.github.io/pdf-zoom/ — main `2851650`，service worker `pdf-zoom-v27` |
| 測試版 | https://fung2222.github.io/pdf-zoom/preview/ — `preview-19/20`：**PDFium 引擎**，等真機確認 |
| 已完成並上正式版 | ① 縮放後高清唔會再變模糊 ② 按鈕／雙擊縮放即時開始畫 ③ 放大上限 6000% ④ 內建量測 ⑤ 平移快取 ⑥ 漸進清晰 ⑦ 半解像度墊底 ⑧ 整頁預覽提升 ⑨ 固定 1024px 分塊＋方向預取（v27） |
| 只在測試版 | PDFium 引擎（區域裁切光柵化）＋ P1 穩定全套，見 3.6 |
| 只在測試版 | （暫時無，preview 同正式版同步） |
| 下一個最高價值工作 | 真機確認 PDFium 版 → 合併 v28；之後係 iOS Safari 實測同大檔記憶體 |
| 最高風險但最大回報 | 把繪製搬去 Worker + OffscreenCanvas，見 7-A2 |

想即刻做嘢：由 `main` 開分支做 7-B（P1 穩定），照第 8 節驗收，先出 preview，再合併。分塊已經喺 main。

---

## 2. 版本與部署（唔可以混為一談）

| 層次 | 證據 |
|---|---|
| 程式已改 | 分支 `feat/pan-tile-cache` = `23083e6`（未合併） |
| 已推送 | `origin/feat/pan-tile-cache`、`origin/main` 同步 |
| 已部署 | Actions run 由 push 觸發，`conclusion=success` 才算；查 `https://api.github.com/repos/fung2222/pdf-zoom/actions/runs`，比對 `head_sha` |
| Pages 內容正確 | 直接 curl 線上 `js/app.js`，grep 關鍵字（例如 `MAX_ZOOM_RATIO`、`cacheMip`），唔好靠記憶 |

部署流程：GitHub Pages 由 push 到 main 自動建置（workflow「pages build and deployment」）。**preview/ 子目錄係用嚟試新版，唔影響根目錄正式版。**

SW 規則：每次改任何被快取檔案（index/css/js）都要 bump `sw.js` 的 `V`，否則手機會繼續用舊快取。
- 正式版：`pdf-zoom-v26` → 下次改動 bump 去 v27
- 測試版：`pdf-zoom-preview-5` → 下次 bump preview-6

---

## 3. 已完成改動（重點，唔需要重做）

**3.1 縮放後高清快速顯示（已上正式版）**
- 之前：背景「補繪」用低過螢幕密度嘅解像度畫，並且會**取代**已經清晰嘅畫面 → 實測清晰度只有 0.63（等於實際顯示少 37% 細節），而且用戶等完一輪反而覺得更模糊。
- 現在：補繪的範圍由 8MP 像素預算反推（`MAX_BUFFER_RATIO`），保證 `renderScale ≥ 縮放 × DPR`；再加「新畫面唔可以比舊畫面更糊」的保護；`detailState.pxPerPt` 記錄實際清晰度。
- 按鈕／雙擊／鍵盤由 120ms debounce 改成即時（`render({immediate:true})`）。
- 內建量測 `window.__pz.perf()`：`sharpness`、`sharpLatencyMs`、`detailMpx`、`cancels`、`longTaskMaxMs`、`cacheHits`、`placeholders`、`tileCacheCount`。

**3.2 放大上限 6000%**
- `MAX_ZOOM_RATIO = 60`。實測到頂仍然 `sharpness = 1`。

**3.3 測試版新增（未合併，分支 feat/pan-tile-cache）**
- 平移快取（`tileCache`）：完成的清晰畫面唔會即刻丟棄，返回同一位置可以**零次 render** 直接顯示（實測 `cacheHits=1`, 延遲 0–1ms）。上限 `MAX_TILE_CACHE_PIXELS = 16MP`（≈64MB），按頁面／開檔清空，超出上限淘汰最舊。
- 漸進清晰：手勢結束後先用 0.6 解像度畫（約 1/3 像素），再補 1.0。`qualities = [0.6, 1]`。
- 半解析度副本（mip）：每次完成高清畫面，200ms 後造一份 0.5 解像度副本入快取。拖去新位置時用佢頂住 → 只係 2 倍模糊（之前係用整頁預覽，等於放大十幾倍）。`cacheMip()` / `scheduleMip()`。
- 整頁預覽提升：`MAX_PREVIEW_PIXELS` 0.8M→1.5M，目標闊度 ≥1000px（A0 由約 0.2 px/pt 升到 0.42 px/pt）。

**3.4 固定分塊＋預取（2026-11-29，已上正式版 v27，分支 `feat/tile-grid`，merge `2851650`）**
- 之前：每次拖動都重畫一整個「屏幕大小」方塊（約 3.4MP），拖得越遠、越多次，畫得越慢；快取亦只認完整一個畫面，所以只有「啱啱好返到原位」才會命中。
- 現在：清晰畫面固定切成 1024×1024 device px 一格（≈1MP ≈4MB），以頁面座標對齊網格；可見範圍需要幾格就畫幾格，由畫面中心開始。已存在的格原封不動，所以拖返已看過位置**零 render**。
- 接縫：每格向右／下多畫 2px，再按格子的行列設定 z-index，避免半像素白線。
- 預取：手勢停止後，沿最後移動方向用 `requestIdleCallback` 多畫一格；快取滿 16MP 時，會先淘汰「唔在可見範圍而且最舊」的一格，唔會動到用戶睇緊嘅畫面。
- 漸進：新區域第一格會先出 0.5 解像度（4 倍像素差 → 2 倍模糊）頂住，再補高清；取代舊有 mip／整頁預覽墊底。
- 驗收（Headless Chrome，412×915 DPR3，桌面軟件渲染）：6000% 放手後 9ms 有清晰中心、118ms 填滿整個畫面；拖去新位置 68–101ms 填滿；拖返原位 1ms、`cacheHits` 每個鏡頭 +5～6；40 次亂序平移縮放後快取 15.79MP（上限 16MP）、canvas 數目＝格數、無 JS 錯誤。
- 對照舊版：同一測試舊版快取去到 16.71MP、拖返 `cacheHits` 只有 1。

**3.5 P1 穩定（2026-11-29，測試版 preview-9，分支 `feat/p1-stability`）**
- 低階機降級：`navigator.deviceMemory < 4` 時，格快取 16MP→8MP、單格上限 8MP→6MP、整頁預覽 1.5MP→1MP。`__pz.perf()` 多了 `lowMemory`、`budgetMpx` 兩個欄位。
- 白屏自癒：非取消類渲染錯誤會自動用 0.7 解像度重試一次（`reducedPasses` 計數）；同一輪連續失敗兩次就保留預覽並顯示「部分區域未能清晰繪製」，唔會出現空白畫面。
- 儲存：`QuotaExceededError` 會清走最舊 3 個非收藏檔案再試一次。
- 大檔：查證後發現 `restoreLast()` **從來冇被呼叫**（app 一直開首頁），但每次開檔仍然會用 `saveLast()` 將整份 PDF 再存一份入 IndexedDB。已整段刪除，儲存用量即時減半（實測開 2.1MB PDF，用量 2.04MB）。
- resize：150ms debounce、尺寸無變就跳過（Android 地址欄伸縮唔再成頁重畫）。
- 死碼：`scheduleSnap`／`saveSnap`／`showSnapFirst`（呼叫不存在嘅 `hiDpr()`／`ensureCanvas()`）、`rendered`、`idbGet`／`idbPut`、`saveLast`／`saveLastPos`／`applySavedView`／`restoreLast` 全部移除。
- 隱藏 `#view` canvas 唔再分配像素（之前白佔約 3.4MP／13MB，實測現在維持 300×150 且 `display:none`）。
- 首頁底部顯示「版本 v27／v28 · 建置 xxxxxx」，建置號係 `js/app.js` 內容嘅 SHA-256 前 6 位，可以同線上下載到嘅檔案直接對得上。

**3.6 引擎換成 PDFium-WASM（2026-11-30，測試版 preview-19/20，分支 `feat/pdfium2`）**
- 原因：實測一部 Android 手機畫一張 10.2MB 地盤圖，**PDF.js 一次全頁 render 要 11.5 秒**；分塊設計會將呢 11.5 秒乘 4–6 次，所以縮放／平移要幾十秒。
- 量到嘅事實：同一頁畫 100×100 像素要 2.0 秒，畫 1900 萬像素都只要 1.0 秒 → 成本在「重播整頁指令」，唔在像素。所以分塊喺重頁上反而更慢。
- 做法：vendor 入 `@embedpdf/pdfium` 2.15.1 嘅 wasm（4.4MB），新檔 `js/pdfium-engine.js` 提供同 pdf.js 一樣嘅 `getViewport()` / `render()` 介面，內部用 `FPDF_RenderPageBitmapWithMatrix` 直接光柵化任意矩形。`js/app.js` 嘅手勢、分塊、快取、量測全部唔使改。
- 實測（同一份 15 萬條線 A0 圖，桌面 1×）：開檔→清晰 **1.27s**（原 20s）、6000% 填滿 **0.26s**（原 4.9s）、平移 **0.12–0.13s**（原 2.8–3.4s）、拖返原位 1ms；掃描圖更快（開檔 0.09s、6000% 0.10s）。200 次操作後 JS heap 2.4MB（原 9MB）。
- 取捨：wasm 首次開啟要下載 4.4MB（之後由 service worker 長期快取）；文字選取／註釋本身唔支援，所以冇損失。大於 40MB 嘅檔案唔會再存一份入 IndexedDB（避免雙倍記憶體）。
- 未驗證：iOS Safari 實機；JPX（JPEG2000）掃描圖；超大型（>100MB）檔案。

---

## 4. 現時架構（一頁講完）

```
開檔 → PDF.js getDocument → 第一頁 preview canvas（低解像度整頁，z-index 1）
                                  ↓
                     detailLayer（z-index 2）：一格一格嘅高清 canvas（1024px，preview-7）
                                  ↓
手勢（pointer events）→ 只改 CSS transform（gestureActive 期間唔重繪）
                                  ↓
手勢結束 render({immediate:true}) → renderDetail()
        ├─ 算出可見範圍需要邊幾格（cellsFor，中心先）
        ├─ 已有嘅格：原封不動（拖返舊位置＝零 render）
        ├─ 新格：先 0.5 像素頂住 → 再 1.0 補高清
        └─ 完成後 requestIdleCallback 沿移動方向預取一格（可淘汰螢幕外最舊）
```

**關鍵參數（`js/app.js` 頂部）**

| 常數 | 值 | 作用 |
|---|---|---|
| `MAX_ZOOM_RATIO` | 60 | 放大上限（相對 fit-width） |
| `MAX_DETAIL_PIXELS` | 8MP | 單個 canvas 像素上限（分塊後每格只有 1MP，只作保險） |
| `MAX_DETAIL_DIMENSION` | 8192 | canvas 單邊上限（Android 限制） |
| `MAX_PREVIEW_PIXELS` | 1.5MP | 整頁預覽上限 |
| `TILE_PX` | 1024 | 每格邊長（device px），一格 ≈1MP ≈4MB |
| `MAX_TILE_CACHE_PIXELS` | 16MP | 所有格加起來嘅上限（≈16 格 ≈64MB） |

**時間參數**：非手勢路徑 debounce 120ms；補繪 80ms；mip 200ms；位置儲存 350ms。

**記憶體實測（412×915 CSS、DPR 3）**：一格清晰畫面 ≈ 3.2MP ≈ 13MB；高清 canvas 上限 8.2MP ≈ 33MB；快取上限 16MP ≈ 64MB；預覽 1.5MP ≈ 6MB。**總上限約 100MB**，手機 Chrome 一般 300–500MB 才 crash。

---

## 5. 與 Xodo 的差距（診斷結論，2026-11-27）

- Xodo 係原生 app，用 Apryse（前身 PDFTron）C++ 引擎，**唔可以照搬**。
- 佢快，靠三樣：固定像素分塊 + 有上限嘅 tile cache、背景執行緒繪製、相鄰 tile 預取。
- 我哋之前慢同「特別模糊」原因：
  1. 每次拖動重畫一整個「屏幕大小」嘅 tile（3.4MP），而佢只補新露出嘅小格。
  2. 未畫好嘅位置用「整頁預覽」（A0 只有 0.42 px/pt）頂住 → 放大十幾倍，所以一片糊。佢用「上一級」畫面，只放大 2 倍。
- 半解析度副本已解決第 2 點。第 1 點要靠 7-A1。

---

## 6. 唔可以破壞嘅東西（產品原則）

1. 簡單、高速、輕巧；唔好為加功能而要重寫或加厚 UI
2. 保留：開 PDF、最近開啟、收藏、WhatsApp 分享匯入、雙指縮放、單指平移
3. 唔加：PDF 編輯、註釋、雲端管理
4. 放大上限保持 6000%（唔好擅自改返 4500/5000）
5. 平移跟手優先於畫面清晰；任何改動唔可以令拖動變得卡
6. 唔可以為咗清晰而加大像素上限令 Android 易爆記憶體
7. 重要改動先出 preview，真機確認才合併

---

## 7. 下一步建議（按價值／風險排）

### A. 加速

**A1（最高價值，風險中）固定分塊 + 預取**
- 目標：拖動時唔再重畫「一整個屏幕」，只補新露出嘅一兩格。
- 做法：tile 固定 1024×1024 像素（約 1MP／4MB）；以頁面座標對齊網格，索引 `(bucket, i, j)`；可見範圍需要幾格就畫幾格，逐格插入 `detailLayer`；LRU 上限 16MP（現有機制可重用）。
- 預取：手勢停止後，沿主要移動方向多畫一格；用 `requestIdleCallback`。
- 好處：每次拖動像素量由 3.4MP 降到 1–2MP（約快 2–3 倍），返回已看過的格必定命中，拼圖式顯示無「整塊白」。
- 風險：接縫（每格要 1px overlap 或四捨五入對齊）、格子數量多咗（記憶體碎片）、`detailAreaCovers()` 邏輯要改為按格判斷。
- 實作提示：把 `renderDetail()` 拆成 `collectMissingTiles(visible, bucket)` + `paintTile(tile)`；`detailState` 改為 `Map`。漸進清晰可以保留在「第一格」上。

**A2（最大回報，風險高）把繪製搬去 Worker + OffscreenCanvas**
- 現時 PDF.js 的 canvas 繪製在主執行緒，畫一幅大圖時手指事件會等（長任務實測可達 176ms）。
- 做法：worker 內另開一個 PDF.js 實例（同一份 ArrayBuffer 用 transferable 傳過去），用 `OffscreenCanvas` 渲染，`transferToImageBitmap()` 回主執行緒貼上。
- 代價：多一份解析器記憶體、要處理取消／失效、字型與 cmap 路徑要同步；舊 Android WebView 支援度要測（Chrome 版本 ≥ 80 大致可以）。
- 建議：先做 A1，睇真機長任務數字，再決定值唔值得做 A2。

**A3（低風險）手勢中先出一張**
- 手指按實超過 250ms 未移動 → 先在背景畫一次 0.4 解像度（成本約 0.5MP），放手時已經有嘢墊底。
- 注意：唔可以令拖動掉幀，只在「手指停住」時觸發。

**A4（低風險）重用唔同倍率畫面**
- 已經有 mip（上一級）。可擴展成：縮小時直接用大一級嘅 tile 縮細顯示，唔重畫；只有放大才需要新 render。
- 好處：來回縮放（最常見動作）大部分變成「零 render」。

### B. 穩定

**B1 記憶體守門**
- 用 `navigator.deviceMemory`（<4GB）自動把 `MAX_TILE_CACHE_PIXELS` 調到 8MP、`MAX_DETAIL_PIXELS` 調到 6MP。
- 提供全域「實際 canvas 總像素」計數，超過上限即淘汰；唔好只靠單一上限。
- 出現 `canvas.getContext('2d')` 回 null 或 canvas 尺寸設唔到 → 立即降級（切細 tile／降 DPR）並 log。

**B2 渲染失敗要能自癒**
- 現時 `renderDetail()` catch 咗 `RenderingCancelledException` 只係 warn。建議：非取消類錯誤用 0.7 解像度重試一次；連續兩次失敗就顯示「此頁過於複雜」提示並保留預覽（唔好白屏）。
- worker 崩潰（`pdf.worker` error）→ 重建 `pdfjsLib.GlobalWorkerOptions` 實例並還原頁／位置。

**B3 大檔與儲存**
- `restoreLast()` 會把整個 PDF blob 讀成 `Uint8Array`，200MB 檔案等於多一份記憶體。建議超過 60MB 就唔自動還原，改為首頁提示「上次開啟的檔案較大」再讓用戶點。
- IndexedDB `files` store 要處理 `QuotaExceededError`（清最舊）同 Safari 私密模式失敗（現時 catch 咗但冇提示）。

**B4 黑屏／白屏監察**
- 高清畫面插入後，抽 1×1 像素檢查是否全白／全透明（成本極低），異常則重畫一次並記錄；可以同時收集真機數據。

**B5 resize 去抖動**
- 現時 `resize()` 無 debounce，Android 地址欄伸縮會觸發整頁重畫。建議 150ms debounce + 尺寸無變就跳過。

### C. 可靠（工程／流程）

**C1 CI 檢查**
- push 前自動：`node --check js/app.js`、SW/資源檔案存在性、`grep` 版本字串一致。
- 加一個 Playwright 冒煙測試：開本機 server → 載入測試 PDF → 用 `__pz.zoomTo` 掃 100%/800%/2500%/6000% → 斷言 `sharpness ≥ 0.9`、`cacheHits > 0`（來回平移）、頁面切換正常。現時係人手用 CDP 做，值得腳本化。

**C2 版本可見**
- 喺首頁底部或 console 顯示 `SW 版本 + 建置 SHA`，方便用戶講「我用緊邊個版本」。

**C3 SW 更新提示**
- 已經 network-first + `skipWaiting`，但用戶可能仲用舊 cache。可在 `controllerchange` 時顯示一次性「已更新，重新載入」。

**C4 真機量測流程**
- USB 開 `chrome://inspect` → 連手機 → Console 打 `__pz.perf()`；或加隱藏手勢（例如長按版本號）彈出診斷面板。
- 量測三樣：`sharpLatencyMs`（放手 → 有畫面）、`sharpness`（要 ≥0.95）、`longTaskMaxMs`（拖動期間 <100ms）。

---

## 8. 驗收標準（中階 Android Chrome）

| 項目 | 門檻 |
|---|---|
| 800%／2500%／6000% 放手 → 首張清晰 | ≤ 300ms（目標 150ms） |
| 最終清晰度 `sharpness` | ≥ 0.95（三個倍率） |
| 拖去新位置：出現畫面 | ≤ 120ms，而且唔係一片糊（接受 2 倍模糊） |
| 拖返已看過位置 | 0 次 render（`cacheHits` 增加、`sharpLatencyMs` ≈ 0） |
| 拖動流暢度 | 唔出現白／黑屏；`longTaskMaxMs` < 100ms |
| 30 分鐘連續縮放平移 | 無 crash、`tileCacheMpx` 穩定、JS heap 唔持續上升 |
| 現有功能 | 開檔、最近、收藏、WhatsApp 匯入、翻頁、雙擊、鍵盤全部正常 |

測試檔（本機已生成，可重用）：`C:/Users/fung2/AppData/Local/hermes/cache/scratch/pz-test/`
- `eng-vector.pdf`：A0 2384×1684pt，約 6 萬條線＋400 圓＋900 段文字（近似 CAD 出圖）
- `eng-raster.pdf`：同圖壓成 4000×2826 JPEG（近似掃描圖）
- `eng-multi.pdf`：5 頁版，用嚟測翻頁

**真機請用真實工程圖／掃描圖**（尤其 JPX/JPEG2000 掃描，PDF.js 解碼會特別慢，係最容易出事嘅情況）。

---

## 9. 已知問題／技術債

1. `preview/` 係整份複製（`js/app.js`、`js/pdfium-engine.js` 要將 `../vendor` 改成 `../../vendor`）。合併時由分支重新生成。
7. `vendor/pdf.min.mjs`、`vendor/pdf.worker.min.mjs`、`cmaps/`、`standard_fonts/` 已經冇用到（PDFium 內建），但要等所有用戶更新過 SW 才可以刪，否則舊快取會 404。
2. （已修，preview-9）死碼 `scheduleSnap`／`saveSnap`／`showSnapFirst`／`rendered` 已刪。
3. （已修，preview-9）`#view` canvas 唔再分配像素。
4. `lastRefineRenderMs` 語意已改（只有補繪會寫入），舊文件描述過時。
5. 縮放桶（1/8 octave ≈ 9%）令細微回捏手指都要重畫；可以考慮容忍 5–10% 誤差。
6. `MAX_DETAIL_DIMENSION = 8192`：超過就要切塊，否則大頁面深層縮放會被硬砍解像度。

---

## 10. 操作指令（照抄可用）

```bash
# 本機起服務（native 工具要 forward-slash 路徑）
cd ~/work/pdf-zoom && python3 -m http.server 8099
# 開 http://localhost:8099/index.html 或 /preview/

# 睇分支／狀態
git log --oneline -6 main
git diff --stat main feat/pan-tile-cache

# 由分支生成 preview（注意 vendor 路徑要改）
git checkout main
git show <branch>:js/app.js | sed 's|\.\./vendor/|../../vendor/|g' > preview/js/app.js
# 再手動 bump preview/sw.js 的 V，然後 commit + push main

# 合併去正式版（先真機確認）
git checkout main && git merge --no-edit <branch>
# bump sw.js V（v26 → v27）
git commit -am "正式版：<描述>；快取版本 v27"
git push origin main

# 驗證部署
curl -s "https://api.github.com/repos/fung2222/pdf-zoom/actions/runs?per_page=3" | grep -m1 '"conclusion"'
curl -s https://fung2222.github.io/pdf-zoom/js/app.js | grep -m1 "MAX_ZOOM_RATIO"
curl -s https://fung2222.github.io/pdf-zoom/sw.js | head -1
```

**推送認證**：本機 Git Credential Manager 有存 GitHub 憑證，但 `credential.helper=helper-selector` 會卡住。可用：
`git config credential.helper manager && git config credential.credentialStore wincredman`，再以 `GCM_INTERACTIVE=never` 推送。若失效，請用 `gh auth login` 重新授權（唔好把 token 貼在對話）。

**量測 API（頁面 Console）**
```js
__pz.perf()          // 全部指標
__pz.benchReset()    // 清零
__pz.buttonZoom(1.5) // 模擬按鈕縮放
__pz.gestureEnd()    // 模擬放手
__pz.pan(dx, dy)     // 模擬平移（CSS px）
__pz.dbg.tiles()     // 快取內容
```

---

## 11. 待決定

1. `feat/pan-tile-cache`（快取＋漸進＋mip）真機試完之後：合併定再調？
2. A1 固定分塊：係咪下一輪就做？（工作量約 1 日，風險中，回報最大）
3. A2 Worker 繪製：值得投入嗎？要唔要先做 PoC 測 Android 支援度？
4. 記憶體上限：現時總量 ~100MB。要唔要為低階機加自動降級（B1）？
