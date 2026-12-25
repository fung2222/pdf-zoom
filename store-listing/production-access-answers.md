# Play 正式版本存取權 — 申請問卷預備（14 日後用）

> 用途：Play Console「申請正式版本存取權」要回答封測問題時，照住寫。用字保持簡潔、真實；唔好誇大。

## 1. 封閉測試點樣進行？
快圖PDF 由 2026-12-18 起在 Google Play 封閉測試 track（封測名單＋Testers Community Google 論壇）提供，約 12 位測試員；測試員用 Android 手機安裝 Play 版本，測試大型 PDF／地盤圖則開檔、放大到 10000%、文字尋找、離線使用。

## 2. 測試員從哪裡來？
朋友／家人及 Google 論壇（Testers Community）群組公開招募；每位測試員用自己 Google 帳戶 opt-in。

## 3. 收到咩意見／改咗咩？
- 地區：原本只設香港 → 已改為全部 178+ 國家／地區。
- 字體／滾動：黑夜模式對比、工具列遮擋 → 已調。
- 開檔速度／放大清晰：已用 PDFium 引擎＋tile 漸進渲染改善。
- 其他：文字尋找高亮、最近開啟／收藏、雙語介面。

## 4. 點解適合正式發佈？
封測 12 人連續 14 日（達標後）；主要流程（開檔、縮放、尋找、離線）穩定；無廣告、不收集資料、無網絡權限；Android 版本 1.6.6 (vc 14) 已通過 Play 審核。

## 5. 正式版之後打算？
保持輕量、無廣告；有 bug 先修；之後才評估 PDFium 圖層、file picker direct stream 等效能改善。

## 答案一頁版（英文，如需要）
Closed testing ran from 2026-12-18 with ~12 testers opted in via a closed track and the Testers Community Google group. Testers installed the Play build on Android phones and tested large PDF / site drawings: open, zoom to 10000%, find-in-text, offline use. Feedback led to: opening the closed test to all countries, dark-mode and toolbar contrast tweaks, and faster tile rendering through PDFium. The app is a lightweight, ad-free, offline PDF reader with no data collection; core flows were stable throughout the 14-day test.
