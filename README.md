# PDF 放大閱讀器

睇大型 PDF、地盤圖則、掃描圖的輕量閱讀器。**精簡、快速、小巧**：無編輯、無註釋、無雲端，專心做好「開得快、放大都清晰、拖動跟手」。

- Web / PWA：<https://fung2222.github.io/pdf-zoom/>
- 測試版：<https://fung2222.github.io/pdf-zoom/preview/>

## 功能

- 開啟 PDF：揀檔案、Android／WhatsApp 分享進入、桌面拖放
- 雙指縮放、雙擊放大、單指平移，最高 **6000%**
- 最近開啟、收藏（全部存在本機 IndexedDB，不上傳）
- 完全離線可用（Service Worker 快取，包括 4.6MB 引擎）

## 為何快

| | 舊（PDF.js） | 現在（PDFium-WASM） |
|---|---|---|
| 15 萬條線 A0 圖，6000% 填滿 | 4.9 秒 | **0.26 秒** |
| 平移一次 | 2.8–3.4 秒 | **0.10–0.14 秒** |
| 開檔 → 清晰 | 20 秒 | **0.8–1.3 秒** |

- 渲染引擎用 **PDFium**（Google Chrome 內建 PDF 引擎）編譯成 WebAssembly，以 `FPDF_RenderPageBitmapWithMatrix` **只光柵化可視區域**
- 固定 1024px 分塊＋方向預取，LRU 上限 16MP（低階機自動降到 8MP）
- 重開同一份文件時，會先用本機快取的首頁縮圖**即時顯示**（約 0.17 秒），再補高清

## 私隱

- 所有 PDF、最近開啟、收藏、首頁縮圖只存在你的裝置
- 無帳戶、無分析、無廣告、無網絡請求（除首次下載 App 檔案）

## 技術

純靜態網頁，無 build step：

- `index.html`、`css/app.css`、`js/app.js`（手勢、分塊、快取、UI）
- `js/pdfium-engine.js` + `vendor/pdfium/`（PDFium wasm 4.6MB）
- `sw.js`（離線快取，版本號 `pdf-zoom-vN`，每次改動必須 bump）
- 測試腳本：`scripts/`（headless Chrome + CDP，量測清晰度、延遲、記憶體）

## 部署

任何 static host 都可以。GitHub Pages 由 `main` 自動建置；`preview/` 子目錄用來先試新版本。

## 文件

- [HANDOVER.md](HANDOVER.md)：架構、量測、已知問題、下一步
- [GOOGLE-PLAY-HANDOFF.md](GOOGLE-PLAY-HANDOFF.md)：Play 上架清單
- [PRIVACY.md](PRIVACY.md)：私隱政策（Play 商店用）
