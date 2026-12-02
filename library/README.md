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

本機測試使用 Workers 執行環境與本機 D1，LINE 以測試身分驗證。正式開放前還需用實際 LINE 帳戶登入，確認手機進站、找書、借閱、自己查詢與歸還。
