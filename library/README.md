# 稻站書架 LIFF 借閱模組

未部署的開發版本。全場一張 QR，無 LINE OA。不要在未驗收前公開。

## 安裝
1. 建立 LINE Login Channel 和 LIFF app，scope 包含 openid；endpoint 設定正式 /library/ 網址。管理介面必須驗證 LIFF redirect 路徑是否支援。
2. 建立 Cloudflare D1，填寫 backend/wrangler.toml 的 database_id、LINE_CHANNEL_ID 與 APP_ORIGIN。
3. 在 backend 執行 npx wrangler d1 execute rinan-library --remote --file=schema.sql。
4. 將逗號分隔的 LINE 管理員 sub 以 wrangler secret put ADMIN_IDS 設定。
5. npx wrangler deploy，將 Worker HTTPS URL 與 LIFF ID 填入 config.js。
6. 書目同步：先找到既有 BOOK 真正來源，轉換為穩定 id/title/author/isbn/cover/copies 陣列；node sync-books.mjs catalog.json > catalog.sql，再以 wrangler d1 execute rinan-library --remote --file=catalog.sql 匯入。不得以書名當 id。來源映射與排程尚未實作。
7. 測試 LINE 登入、多人競爭最後一冊、重複送出、批次交易失敗回滾、自助還書、非管理員存取、手機版、跨裝置紀錄後才合併。QR 使用 https://liff.line.me/實際LIFF_ID。

## 尚未完成
實際 BOOK 資料來源、定期同步、原書架顯示庫存、正式 D1/Worker/LIFF、整合測試、管理員人工覆核與更正、自助歸還實物驗證、借閱上限、借閱政策與個資告知。14 天為暫定預設。ISBN 搜尋可手動輸入，未實作相機條碼辨識。同步不自動刪除缺漏館藏，避免誤刪。管理員後台目前為唯讀。搜尋上限 200 筆，管理清單 1000 筆，尚無分頁。
