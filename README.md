# 快圖 PDF 閱讀器

專為大型 PDF、地盤圖則同掃描圖而設嘅輕量閱讀器。目標係 **精簡、快速、穩定、小巧**：開檔快、放大清晰、平移跟手、容易搵圖內文字／座標。

- Web／PWA：<https://fung2222.github.io/pdf-zoom/>
- Preview：<https://fung2222.github.io/pdf-zoom/preview/>
- Repo：<https://github.com/fung2222/pdf-zoom>

> 目前本地工作樹係 Web `v55`；已有 v1.6.5 (13) 測試 APK `release/快圖PDF-v1.6.5.apk`（app 已改名「快圖PDF」、無框「PDF」icon、無廣告、debug-signed，未真機測試；v1.6 已通過真機驗收）。  
> 舊 v1.5 至 v1.6.3 APK 留作對照，唔好再分發。

## 功能

- 開啟 PDF：手機揀檔案、Android／WhatsApp 分享、桌面拖放
- 雙指縮放、雙擊放大、單指平移，最高 **10000%**
- 圖內文字尋找＋highlight
- 最近開啟、收藏、首頁即時預覽
- PWA 安裝、加入主畫面、離線可用
- Android App 內用原生 `PdfRenderer` 光柵化 PDF

## 為何快

| 場景 | PDF.js 舊版 | 而家 |
|---|---:|---:|
| 15 萬條線 A0 圖，10000% 填滿 | 4.9 秒 | 約 0.26 秒 |
| 平移一次 | 2.8–3.4 秒 | 約 0.10–0.14 秒 |
| 開檔至清晰 | 約 20 秒 | 約 0.8–1.3 秒 |

- 渲染引擎：PDFium（Chrome 內建 PDF 引擎）
- Web：PDFium 編譯成 WebAssembly，lazy load
- Android：`PdfRenderer` 原生引擎，經 WebView bridge 畫 tile
- 固定 1024px 分塊＋LRU cache；低清先頂住，高清漸進補上

## Icon

v54 icon 係直接由用戶原圖描邊嘅黑白「PDF」字（黑底、無框、字置中）。首頁左上角 icon＋app 名，右上角 `⋯` 菜單收埋明亮／中英文切換（預設中文）。單擊隱藏全部掣、雙擊逐級放大到 10000%。  
Web／PWA 同 v1.6.5 APK 已同步；APK 係 debug-signed 測試 build。單擊隱藏全部掣、雙擊逐級放大到 10000%。版號已收入右上角 `⋯` 設定菜單，最近開啟日期時間靠左對齊。

## 私隱

- PDF、最近開啟、收藏、首頁縮圖只存在用戶裝置
- 無帳戶、無分析、無雲端同步
- Android 版（v1.6.5）無廣告、無網絡權限、不收集資料
- 正式私隱政策網頁：<https://fung2222.github.io/pdf-zoom/privacy.html>

## 目錄

```text
index.html / css / js / sw.js       Web App
icons/                              Web icon
preview/                            Preview 版
release/                            畀網頁直接下載 APK
android/                            Android WebView shell
```

## 文件

- [HANDOVER.md](HANDOVER.md)：工程交接、架構、最近版本、下一步
- [GOOGLE-PLAY-HANDOFF.md](GOOGLE-PLAY-HANDOFF.md)：Google Play 上架流程
- [PRIVACY.md](PRIVACY.md)：私隱政策草稿／正式頁基礎

## 開發提醒

- 改 web 檔案必須 bump `sw.js` cache version
- 每次同步 `preview/`
- 改 Android icon 後要重新 build 先有新 APK
