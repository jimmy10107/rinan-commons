# 稻站書架 LIFF 借閱

## 目前公開狀態（2026-12-09）

依使用者最新指示，將完整借書系統正式部署至 https://www.rinancommons.com/library/。`library/public-release.json` 的 `borrowingEnabled` 設為 `true`，取代同日較早的暫停決定。

- `/books/index.html` 繼續展示完整書目、搜尋、簡介、分享及只讀館藏狀態，保留書架與借閱操作的分離。標示「可借閱」代表館藏狀態，借書時仍重新核對庫存。
- `/library/` 使用正式會員與 LINE 驗證、真實館藏和借還紀錄，套用兒童友善的選書、確認、完成流程；正式頁不載入示範資料。
- `/library/admin/` 保留原有管理員驗證、歷史紀錄及實體書點收，權限仍由後端驗證。所有還書必須將實體書交給工作人員逐本點收。
- Worker 仍採預設關閉，只在 `PUBLIC_BORROWING_ENABLED` 明確為字串 `true` 時接受新借閱。本次由發布工作流程依同一設定開啟；若需暫停，設為 `false` 後部署，`POST /api/borrow` 會在認證或資料庫存取前回傳 `503` / `BORROWING_NOT_OPEN`。
- 本次不重建或清除 D1，也不更改既有借閱、庫存、管理員、LINE/mail 憑證或提醒排程。

正式 Worker 工作流會讀取版本庫的發布設定。一般 push 預設使用 `code-only`：僅發布程式和公開借閱開關，保留既有 bindings、資料庫及排程。若未來需要新增 schema 或更新 LINE/mail 整合，需明確以 `workflow_dispatch` 選擇 `full`，並先檢查所需變更。

本次發布授權來自使用者「借書的整體系統可以正式布建在 rinancommons/library」的最新指示。前台與 Worker 必須完成同一版本的發布及驗證；單獨變更前台不會開啟後端借閱。此次範圍與驗收見 [借書正式發布](../docs/library-production-release-2026-12-09.md)；較早的暫停紀錄保留於 [書架展示與借閱暫停](../docs/library-public-pause-2026-12-09.md)。

官方 LOGO 沿用最新指定的圓形原稿並沿圓邊顯示，見 [品牌規範](../docs/brand-guidelines.md)。

## 借閱設定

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

借閱成功即寫入 D1，工作人員可直接從管理頁查看；讀者不必另外複製借閱訊息或傳送到聊天室。LINE 入口固定顯示兩個並排按鈕：左側「手機直接開啟 LINE」，右側「電腦版操作說明」。右側可複製官方帳號 `@914zikih`，並依「加入好友 → 搜尋好友」的步驟開啟聊天。首次借書登記姓名或綽號、手機和信箱。讀者可選擇加入官方帳號及接收提醒，管理員僅能在未還借閱清單看到會員聯絡資訊。

### 借閱與通知監控、Google 試算表

管理頁 `/library/admin/` 透過受管理員權限保護的 `GET /api/admin/monitor` 查看借閱中、今天或明天到期、逾期未還、通知需確認，以及最近的通知嘗試。閒置時每分鐘更新；選取待點收書籍或進入確認步驟時暫停自動刷新。提醒的 `accepted` 只代表 LINE 接受請求，不代表已送達或已讀。現有資料庫沒有排程最後成功執行時間，因此介面不會將通知嘗試時間顯示為排程成功時間。

`GET /api/integrations/library-report` 提供分頁、唯讀報表給 Apps Script。它需要獨立的 `LIBRARY_REPORT_KEY` Worker Secret（至少 32 字元），此金鑰不能登入管理頁或執行借還操作。報表只含借閱碼、書籍、時間與通知狀態，不含姓名、手機、信箱、LINE 身分或工作人員聯絡紀錄。金鑰尚未設定時，介面保持拒絕存取。

專用 Google 試算表包含「借閱紀錄」及「同步狀態」。Apps Script 每 15 分鐘讀取同一份後台資料，完整驗證分頁後才更新資料列；借閱紀錄 N 欄以後供工作人員備註，程式不會覆寫。LINE 通知繼續由 Worker 原有排程負責，Apps Script 不另行發送。安裝程式、授權與驗收步驟見 [Apps Script 借閱監控](../docs/library-apps-script/README.md)。

### 啟用 LINE 到期通知

1. 使用官方帳號 @914zikih 的 Messaging API 頻道 2012713188。先核對現有 webhook 的用途。如已有使用中的 webhook，應整合事件分派，直接替換會中斷既有服務。借閱 Worker 的 POST 路徑為 /api/line/webhook。啟用 webhook 並驗證簽章。
2. 將對應 Channel secret、Channel access token 分別存入 Actions Secrets `LIBRARY_LINE_CHANNEL_SECRET`、`LIBRARY_LINE_MESSAGING_ACCESS_TOKEN`，以 `LIBRARY_LINE_PUSH_ENABLED=true` 啟用到期通知。
3. 在 GitHub Actions 執行 **Deploy borrowing Worker and due reminders**（main）。流程會向 LINE 驗證權杖對應的官方帳號、更新 Worker，並回報自動提醒是否啟用。只設定公開帳號 ID 時即可使用手動聊天。
4. 以已加好友的測試帳戶同意還書提醒並核對實際收件。排程在臺灣時間每日 10:00–19:45 每 15 分鐘檢查，到期日前一天起處理已同意、尚未歸還的借閱。資料庫記錄 LINE 是否接受請求，收件狀態仍以讀者的聊天室為準。


### 手機會員、好友借期及上線順序

一般會員首次登記姓名或綽號、手機與信箱。再次登入輸入手機，驗證註冊信箱收到的六位數代碼後，頁面帶出登記資料。這個流程驗證信箱持有人，手機作為查找會員的欄位。台灣手機可用 09 或 +886，其他地區請用含國碼的號碼。登記錯誤或無法收信請洽稻站核對。

一般借閱 14 天。手機會員可連結自己的 LINE，已連結的讀者亦可由 LINE 直接進站。讀者加入稻站好友後傳送「綁定借閱」，在十分鐘內開啟回覆連結，登入手機會員並確認接收提醒。LINE 完成綁定事件後，回到借閱頁即可使用好友資格。讀者可以在設定中取消通知。選擇好友方案為 18 天，若到期尚未歸還則從原到期時間自動延長 18 天一次。資格以借出時為準。續借與提醒意願分開；同意提醒者於最後還書日前收到提醒。既有借閱依原期限處理，既有讀者可先由 LINE 查詢及歸還。

部署前應先於測試環境驗證寄件與好友資格，再取得正式站變更同意。
1. 新增 Supabase Edge Function `rinan-library-mail`，沿用現有 Gmail SMTP 設定。僅此函式採用 `--no-verify-jwt`，函式本身驗證專用的 `LIBRARY_MAIL_KEY`。在同一 Supabase 專案 Secrets 與本 repo Actions Secret 設定相同的隨機密鑰（至少 32 字元）。保持原預約寄信函式及金鑰不變。
2. 依上節設定官方帳號 webhook，實測加好友、綁定、封鎖與推播。
3. 發布 Worker、D1 新表與前台。續借排程每 15 分鐘執行，到期日從原期限計算。使用測試會員驗收實際收信、兩種借期及好友驗證。系統不追溯調整原有借期。
