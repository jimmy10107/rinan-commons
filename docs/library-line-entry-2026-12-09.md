# 借書會員 LINE 入口與提醒操作調整

## 使用者需求

依 2026-12-09 的兩張畫面回饋：會員設定與還書提醒區，都使用大 LINE 圖示，點擊直接前往加入稻站 LINE 好友；移除「我願意接收稻站的還書提醒」勾選框，並讓會員能看懂是否已綁定。

## 調整後的操作

- 兩處共用 `LineFriendLink`，整張圓角卡片都是原生超連結。加入好友入口為 `https://line.me/R/ti/p/%40914zikih`，另開頁面，保留原借書頁。
- 會員設定收合時就能看到「LINE 已綁定／LINE 尚未綁定」；展開後顯示後端查核結果與大圖示。查詢失敗顯示「暫時無法確認」，不把錯誤當成未綁定。
- 未綁定時顯示三步：加入好友、傳送「綁定借閱」、開啟 LINE 回覆連結確認。既有票券確認按鈕保留；LINE accountLink 成功事件才會建立正式綁定並開啟提醒。
- 提醒區移除 checkbox、表單與「儲存設定」。已綁定會員使用「開啟還書提醒／關閉還書提醒」按鈕管理偏好；單純點加好友連結不會更改偏好或發送訊息。
- 返回頁面時，focus、pageshow、visibility 事件會背景重讀狀態。會員資料讀取期間保留書袋；提醒讀取失敗保留上次設定並顯示錯誤，過期 GET 不得覆蓋新 PUT。
- 會員原手機、信箱在更新提醒偏好時原值送回。舊 LINE 借閱紀錄連結移到獨立的次要說明，避免與聊天室綁定混淆。

## 狀態來源

`GET /api/me/profile` 的 `chat` 表示 `library_chat_links` 存在，不等同 `linked`（原 LINE 借閱紀錄連結）。提醒狀態綜合 `chat`、`GET /api/me/contact` 的 `lineReminder` 與 `pushConfigured`。本次只改前端，不更動 D1、Worker、webhook、LINE Channel 或既有會員資料。

官方連結格式來源：[LINE URL scheme — Sharing a LINE Official Account](https://developers.line.biz/en/docs/messaging-api/using-line-url-scheme/#sharing-line-official-account)。已是好友時 LINE 會開啟聊天室；桌機可能顯示官方帳號頁或 QR。

## 整合與驗證

以 `92f082a` 的 main 為基底，保留同步進來的官網到訪服務、活動入口與標準網址調整。既有 Pages 測試對關於頁的舊服務文案斷言已同步成新的服務狀態連結，並確認到訪頁保有「已開放／須預約／開放狀態待確認」三種分類。

- TypeScript 與 `npm run build:pages` 通過。
- `npm run test:pages`：18 項通過。
- 隔離瀏覽器驗證使用模擬會員與 API，不操作真實借閱、不傳送 LINE 訊息。

正式網址維持 [稻站借書](https://www.rinancommons.com/library/)。
