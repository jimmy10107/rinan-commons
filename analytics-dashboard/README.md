# 日南稻站私有網站分析

此目錄為獨立的 Express 專案。部署時設定 Vercel 專案根目錄為 `analytics-dashboard`，正式域名為 `analytics.rinancommons.com`。首頁、Excel 與 BigQuery 都透過伺服器驗證帳號。請在正式網域驗證 TLS、Google 登入、登出與未授權下載後再交付。

| 環境變數 | 內容 |
| --- | --- |
| `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` | Google Web OAuth client，重新導向 URI 為 `https://analytics.rinancommons.com/oauth/callback` |
| `ANALYTICS_ALLOWED_EMAILS` | 逗號分隔的核准 Google 帳號。由帳號管理端要求兩步驟驗證 |
| `ANALYTICS_AUTH_SECRET` | 至少 32 字元的獨立隨機密鑰 |
| `SESSION_HASH_SALT` | 至少 32 字元的另一組獨立隨機密鑰，用於工作階段摘要 |
| `BQ_PROJECT` and `BQ_LOCATION` | GA4 匯出所在 Cloud 專案與資料集位置 |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | 在無應用程式預設憑證的環境使用。服務帳號只需在執行專案啟動查詢工作，並讀取單一 GA4 匯出資料集 |
| `BQ_MAX_BYTES` | 單次查詢掃描上限，預設 1 GiB |

以 Google Analytics 資源 568563472 的 BigQuery 匯出為來源，預設顯示最近七日。當日使用串流匯出表，完整日表優先。種植漏斗按單一工作階段內的事件順序計算。若 LINE 另建工作階段，漏斗從 LINE 種植頁的 `play_view` 開始。開啟頁面篩選時，畫面與 Excel 會省略全站種植漏斗。

使用 `npm ci` 安裝及 `npm test` 執行測試。試算表接線使用上一層的 [Apps Script](../docs/analytics/README.md)。
