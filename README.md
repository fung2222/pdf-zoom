# 快圖 PDF 閱讀器

專為大型 PDF、地盤圖則同掃描圖而設嘅輕量閱讀器：**精簡、快速、穩定、小巧**。

- Web／PWA：<https://fung2222.github.io/pdf-zoom/>
- Repo：<https://github.com/fung2222/pdf-zoom>
- Android App（Google Play 封閉測試中）：<https://play.google.com/store/apps/details?id=com.fung2222.pdfzoom>

## 功能

- 開啟 PDF：手機揀檔案、Android／WhatsApp 分享、桌面拖放
- 雙指縮放、雙擊放大、單指平移，最高 **10000%**
- 圖內文字尋找＋highlight
- 最近開啟、收藏、首頁即時預覽
- PWA 安裝、加入主畫面、離線可用
- Android App 用原生 `PdfRenderer` 光柵化 PDF

## 點解快

| 場景 | PDF.js 舊版 | 而家 |
|---|---:|---:|
| 15 萬條線 A0 圖，10000% 填滿 | 4.9 秒 | 約 0.26 秒 |
| 平移一次 | 2.8–3.4 秒 | 約 0.10–0.14 秒 |
| 開檔至清晰 | 約 20 秒 | 約 0.8–1.3 秒 |

- 渲染引擎：PDFium（Chrome 內建 PDF 引擎）
- Web：PDFium 編譯成 WebAssembly，lazy load
- Android：`PdfRenderer` 原生引擎，經 WebView bridge 畫 tile
- 固定 1024px 分塊＋LRU cache；低清先頂住，高清漸進補上

## 私隱

- PDF、最近開啟、收藏、首頁縮圖只存在用戶裝置
- 無帳戶、無分析、無雲端同步
- Android 版無廣告、無網絡權限、不收集資料
- 私隱政策：<https://fung2222.github.io/pdf-zoom/privacy.html>

## 目錄

```text
index.html / css / js / sw.js       Web App
icons/                              Web icon
vendor/pdfium/                      PDFium WASM 引擎
android/                            Android WebView 外殼（Gradle／Kotlin）
release/                            最新 AAB（Play 上載用）
store-listing/                      Play 商店文案同素材
tools/                              出貨閘（ship.sh／check.sh／ui-test.py）
```

## 文件

- [HANDOVER.md](HANDOVER.md)：唯一現行交接文件（現況、建置、Play 狀態、紅線）
- [PRIVACY.md](PRIVACY.md)：私隱政策文字
- [android/README.md](android/README.md)：Android 外殼
- [store-listing/README.md](store-listing/README.md)：Play 商店素材索引

## 開發提醒

- 改 web 檔案要 bump `js/app.js` `BUILD` 同 `sw.js` `V`（一致）
- 出貨只准 `sh tools/ship.sh "msg"`（快閘＋真瀏覽器＋live md5）
- Web 版同 Android 版共用同一套 UI；Android build 會自動複製 root web assets
