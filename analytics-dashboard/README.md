# 日南稻站私有網站分析

此目錄為獨立的 Express 專案。部署時設定 Vercel 專案根目錄為 `analytics-dashboard`，正式域名為 `analytics.rinancommons.com`。首頁、Excel 與 BigQuery 都透過伺服器驗證帳號。請在正式網域驗證 TLS、Google 登入、登出與未授權下載後再交付。

| 環境變數 | 內容 |
| --- | --- |
| `GOOGLE_OAUTH_CLIENT_ID` | Google Identity Services 網頁用戶端的公開 ID。已授權 JavaScript 來源為 `https://analytics.rinancommons.com`，重新導向 URI 為 `https://analytics.rinancommons.com/oauth/callback` |
| `ANALYTICS_ALLOWED_EMAILS` | 逗號分隔的核准 Google 帳號。由帳號管理端要求兩步驟驗證 |
| `ANALYTICS_AUTH_SECRET` | 至少 32 字元的獨立隨機密鑰 |
| `SESSION_HASH_SALT` | 至少 32 字元的另一組獨立隨機密鑰，用於工作階段摘要 |
| `GA4_PROPERTY_ID` | 官網專屬 GA4 資源 ID `568592996` |
| `BQ_PROJECT` and `BQ_LOCATION` | GA4 匯出所在 Cloud 專案與資料集位置 |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | 在無應用程式預設憑證的環境使用。服務帳號只需在執行專案啟動查詢工作，並讀取單一 GA4 匯出資料集 |
| `BQ_MAX_BYTES` | 單次查詢掃描上限，預設 1 GiB |

Vercel 正式環境支援以短效 OIDC 權杖讀取 BigQuery。Google Cloud 的工作負載身分集區為 `website-dashboard`，OIDC 提供者為 `vercel-production`，使用 Google 預設的提供者 audience 與 Vercel 團隊發行者 `https://oidc.vercel.com/jimmy10107s-projects`。只准許 `owner:jimmy10107s-projects:project:rinan-analytics-dashboard:environment:production` 代表 `website-analytics-reader`；服務帳戶在官網專案需要 BigQuery Job User，在 `analytics_568592996` 資料集需要 BigQuery Data Viewer。

以官網專屬 GA4 的 BigQuery 匯出為來源，預設顯示最近七日。當日使用串流匯出表，完整日表優先。到訪漏斗按單一工作階段內的「瀏覽首頁、瀏覽到訪頁、點擊導航」順序計算。套用單一頁面篩選時，畫面和 Excel 省略全站漏斗。

使用 `npm ci` 安裝及 `npm test` 執行測試。試算表接線使用上一層的 [Apps Script](../docs/analytics/README.md)。
