# LINE 借閱系統正式發布

- Owner：Codex；日期：2026-12-02。
- 使用者授權：接續完成 Cloudflare LINE 借閱系統部署。
- 書目基線：132本，固定編號 book-001 至 book-132，沿用實體封面及種下資訊。
- D1：rinan-library；UUID：7e1794a9-a5da-47ff-84a1-5466463b5cbd。
- Worker：https://rinan-library.jimmy10107-tw.workers.dev。
- 讀者頁：https://www.rinancommons.com/library/。
- 管理頁：https://www.rinancommons.com/library/admin/。
- LIFF：https://liff.line.me/2012936362-g8hruTYz；Endpoint 應設定為讀者頁，scope 包含 openid。
- LOAN_DAYS：14；LINE_CHANNEL_ID：2012936362；APP_ORIGIN：https://www.rinancommons.com。
- 驗證：本機 Workers D1 六項測試與正式站靜態建置、16項頁面測試通過。正式 API 由 release workflow 驗證；真實 LINE 帳戶登入及借還書另須驗收。
- 管理員以 ADMIN_IDS Secret 指定 LINE User ID；不預設授權任何訪客。
- 已確認正式 Worker 啟用、D1健康狀態正常，未登入API回應401；LINE登入入口可開啟並帶回正確的/library/網址。
- 使用者決定先開放讀者借閱，管理員稍後設定；目前 ADMIN_IDS 為空。
- 借閱頁排除全站互動問答浮窗，保持登入與借還書操作可見。
