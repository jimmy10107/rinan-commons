# 稻站書架 LIFF 借閱

LINE 借閱入口為 https://liff.line.me/2012936362-g8hruTYz，LINE Developers 的 Endpoint URL 為 https://www.rinancommons.com/library/，權限勾選 `openid`。管理入口位於官網 `/library/admin`，由 Worker 驗證登入及管理員名單。

## 書目

官網 `public/books/data.js` 是書目來源。每筆的第一欄是固定館藏編號，對應原有書架封面、公開分享連結與 D1 的 `book-NNN`。新增書籍時給新編號。D1 的書目同步更新書名、作者和封面，首次建立以每筆一冊匯入。既有冊數、停借狀態、人工補登的 ISBN 與借閱紀錄沿用 D1 的資料。

從版本庫根目錄產生書目匯入檔。

```sh
node library/backend/sync-books.mjs > /tmp/rinan-library-catalog.sql
```

## 部署與驗收

`library/backend/stage.mjs` 使用帳戶的 Workers 與 D1 部署權限。它建立或續用同名專屬資料庫、匯入 `schema.sql` 和官網書目，再部署 `worker.js`。版本預覽測試會驗證資料庫、正式站的跨來源授權，以及匿名與無效 LINE 憑證都無法存取借閱資料。正式 Worker 網址留待驗收完成時啟用。

| Worker 設定 | 值 |
| --- | --- |
| D1 binding | `DB` |
| `APP_ORIGIN` | `https://www.rinancommons.com` |
| `LINE_CHANNEL_ID` | `2012936362` |
| `LOAN_DAYS` | `14` |
| `ADMIN_IDS` | 獲授權管理員的 LINE 識別碼，使用 Worker Secret |

官網建置時，`NEXT_PUBLIC_LIBRARY_API` 需指向已驗收的 Worker HTTPS 網址。借閱頁以 LINE ID Token 驗證身分，只能看自己的借閱紀錄。管理介面的資料由獲授權的管理員查看，API 回應禁止快取。

正式 API 為 `https://rinan-library.jimmy10107-tw.workers.dev`，借閱頁內建此預設值，亦可用 `NEXT_PUBLIC_LIBRARY_API` 覆寫。D1 Database ID 為 `7e1794a9-a5da-47ff-84a1-5466463b5cbd`。`release.mjs` 只在確認專用 DB、132 本書目及設定正確後開啟正式網址，並檢查健康狀態、跨來源及未登入存取限制。

```sh
npm ci
node --test library/backend/worker.test.mjs
npm run build:pages
```

本機測試使用 Workers 執行環境與本機 D1，LINE 以測試身分驗證。實際 LINE 帳戶的驗收涵蓋手機進站、找書、借閱、本人查詢與歸還。

## 管理登入與還書聯絡

管理員以獲授權的 LINE 帳戶開啟 [借閱管理](https://www.rinancommons.com/library/admin/)。頁面會向 Worker 查詢登入帳戶的權限。若登入了其他帳戶，可以重新登入、改用外部瀏覽器，或私下核對頁面顯示的本人借閱識別碼。Worker 向 LINE 驗證登入後，會核對 `ADMIN_IDS` Secret 及後端的管理員識別碼指紋名單。撤銷權限時，應確認兩處都已移除該帳戶。

讀者可在借書完成後或「我的借閱」開啟稻站官方帳號 `@914zikih` 的聊天室。訊息草稿含書名、還書日及借閱碼，由讀者自行送出。管理員可用借閱碼對照借閱紀錄。首次借書登記姓名或綽號、手機和信箱。讀者可選擇加入官方帳號及接收提醒，管理員僅能在未還借閱清單看到會員聯絡資訊。

### 啟用 LINE 到期通知

1. 在 LINE Developers 核對借閱 LINE Login channel `2012936362` 與官方帳號 `@914zikih` 的 Messaging API channel 隸屬同一個 Provider，並將該官方帳號連結至借閱登入。讀者需加入好友才能持續收到通知。
2. 將該官方帳號的 Messaging API **Channel access token** 存入此專案的 GitHub Actions Secret `LIBRARY_LINE_MESSAGING_ACCESS_TOKEN`。核對 Provider 後，將 Actions Variable `LIBRARY_LINE_PROVIDER_CONFIRMED` 設為 `true`。
3. 在 GitHub Actions 執行 **Deploy borrowing Worker and due reminders**（main）。流程會向 LINE 驗證權杖對應的官方帳號、更新 Worker，並回報自動提醒是否啟用。只設定公開帳號 ID 時即可使用手動聊天。
4. 以已加好友的測試帳戶同意還書提醒並核對實際收件。排程在臺灣時間每日 10:00–19:45 每 15 分鐘檢查，到期日前一天起處理已同意、尚未歸還的借閱。資料庫記錄 LINE 是否接受請求，收件狀態仍以讀者的聊天室為準。


### 手機會員、好友借期及上線順序

一般會員首次登記姓名或綽號、手機與信箱。再次登入輸入手機，驗證註冊信箱收到的六位數代碼後，頁面帶出登記資料。這個流程驗證信箱持有人，手機作為查找會員的欄位。台灣手機可用 09 或 +886，其他地區請用含國碼的號碼。登記錯誤或無法收信請洽稻站核對。

一般借閱 14 天。手機會員可連結自己的 LINE，已連結的讀者亦可由 LINE 直接進站。確認借閱時由 Worker 向借閱頻道核對 access token、LINE 本人及該頻道連結官方帳號的好友狀態。選擇好友方案為 18 天，若到期尚未歸還則從原到期時間自動延長 18 天一次。資格以借出時為準。續借與提醒意願分開；同意提醒者於最後還書日前收到提醒。既有借閱依原期限處理，既有讀者可先由 LINE 查詢及歸還。

部署前應先於測試環境驗證寄件與好友資格，再取得正式站變更同意。
1. 新增 Supabase Edge Function `rinan-library-mail`，沿用現有 Gmail SMTP 設定。僅此函式採用 `--no-verify-jwt`，函式本身驗證專用的 `LIBRARY_MAIL_KEY`。在同一 Supabase 專案 Secrets 與本 repo Actions Secret 設定相同的隨機密鑰（至少 32 字元）。保持原預約寄信函式及金鑰不變。
2. 確認官方帳號 `@914zikih` 已連到借閱 LINE Login 頻道，再設 Actions Variable `LIBRARY_FRIEND_CHANNEL_LINKED=true`。推播憑證與啟用步驟見上節。一般會員可在未加入 LINE 好友時借書。
3. 發布 Worker、D1 新表與前台。續借排程每 15 分鐘執行，到期日從原期限計算。使用測試會員驗收實際收信、兩種借期及好友驗證。系統不追溯調整原有借期。
