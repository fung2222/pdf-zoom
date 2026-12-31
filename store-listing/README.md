# 快圖PDF · Google Play 上架素材

> 用途：將本文案直接複製到 Play Console。
> 狀態：2026-12-16 製作；**2026-12-18 已上載並發布封閉測試**（1.6.6 / 14）。英文稿未上 Play。
> 語言：zh-HK 為主，另備 English (US) 版本。

## 檔案索引

### Play Console 欄位（複製貼上）

| 檔案 | 上限 | 欄位 |
|------|------|------|
| `app-name.txt` | 30 | 應用程式名稱：快圖PDF |
| `short-desc.txt` | 80 | 簡短描述（zh-HK） |
| `full-desc-play.txt` | 4000 | 完整描述（zh-HK；純文字，可直接貼） |
| `short-desc-en.txt` | 80 | 簡短描述（English） |
| `full-desc-en.txt` | 4000 | 完整描述（English；純文字） |
| `whats-new.txt` | 500 | 新版內容（首次推出） |
| `content-rating.md` | — | Content rating 問卷答案 |
| `data-safety.md` | — | Data safety 表格答案 |
| `privacy-url.txt` | — | 私隱政策網址 |

### 視覺素材

| 檔案 | 規格 |
|------|------|
| `feature-graphic.png` | 1024×500 PNG（Play feature graphic） |
| `screenshots/01-read.png` | 1170×2079 · 開工程圖（fit-width） |
| `screenshots/02-zoom.png` | 1170×2079 · 放大後細節 |
| `screenshots/03-find.png` | 1170×2079 · 圖內文字尋找＋高亮 |
| `screenshots/04-home.png` | 1170×2079 · 首頁最近開啟（黑夜） |
| `screenshots/05-light.png` | 1170×2079 · 首頁（日光） |

截圖係真瀏覽器（390×693 @3x）由 app 本身擷取；首頁兩張隱藏咗「安裝 App」卡（模擬 Android 版實際畫面）。示範 PDF 係虛構測試圖則。（2026-12-31 起網頁已冇 APK 下載連結。）

## 上架設定

- App name：快圖PDF
- 類別：工具（Tools）
- 免費、無廣告、無應用程式內購買
- 私隱政策：https://fung2222.github.io/pdf-zoom/privacy.html
- 包名：com.fung2222.pdfzoom
- 目標年齡：13 歲以上／一般（唔係兒童 app）
- 廣告聲明：No ads

## 次序

1. 上載 AAB（見 `../HANDOVER.md` 第 4、6 節）
2. 商店資訊：貼 `app-name.txt`、`short-desc.txt`、`full-desc-play.txt`
3. 上載 `feature-graphic.png`、`screenshots/01`–`05`
4. Content rating 跟 `content-rating.md`
5. Data safety 跟 `data-safety.md`
6. Privacy policy URL 用 `privacy-url.txt`
7. 新版內容貼 `whats-new.txt`
