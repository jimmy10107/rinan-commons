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

## 跨平台整合（第一期）

- `/integrations` 與舊 GA4 逐筆功能共用既有 Google 登入及允許名單，獨立讀取整合工作簿；BigQuery 暫不可用不阻塞此入口。
- 設定私有 Vercel production 環境變數 `INTEGRATION_SHEET_ID`，以原有 production OIDC 服務帳戶取得 Google Sheets readonly scope。工作簿只授權該服務帳戶 reader，需啟用 Sheets API；不公開分享、不提供匿名 API。不把工作簿 ID 或實際私有資料提交至 repository。
- 每日整合資料表採「跨平台指標」A:J 及「來源與驗收」A:E。日期、資料型態、來源、專案、指標形成唯一鍵。完整日按臺灣時區對齊；當下快照獨立。零僅限完整查詢證實；失敗或未授權維持空白和來源狀態。以原有 GA4 匯總、已授權 GitHub/Vercel/Supabase 查詢為首批來源，其他來源待各自授權。
- 新增 `plant_model_ready`、`plant_download`，修復 plant 固定複合代碼及 `/brand-guide/` 兩個報表的範圍。Apps Script 必須將 repository 中 Code.gs 另行更新至綁定的指令碼，不能把本次 repository 修改當已同步。
- 發布門檻：執行 npm test（dashboard）、node --test tests/analytics-controls.test.mjs（repo root）、確認 production OIDC 能讀工作簿且未登入不可讀、驗證真正的 GA4 事件。BigQuery 查詢失敗須從原始錯誤查證，不能直接宣告修復。Cloudflare、Search Console、Meta、實際成本/效能仍要逐一驗證權限與指標口徑。

## 第二期：來源健康與授權

- `/sources` 使用既有登入驗證，逐一檢查 Google Sheets、BigQuery 每日/串流表 metadata 與 Cloudflare 聚合，不因單一來源失敗而隱藏其他來源。BigQuery metadata 不證明官網 stream 事件內容；仍需實際唯讀查詢。不可將 404 當成沒有訪客。
- Cloudflare 使用 GraphQL Analytics API。僅在 production 設定敏感環境變數 `CLOUDFLARE_ANALYTICS_TOKEN`，限相關 Account Analytics Read／Zone Analytics Read。另設 `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_ZONE_ID`、`CLOUDFLARE_WORKER_NAME`、`CLOUDFLARE_D1_DATABASE_ID`，依實際帳戶與系統盤點填寫。不要使用 Global API Key、寫入 D1 權限或將 token 貼入對話、原始碼。各資料集依權限及方案回傳；獨立顯示錯誤、未設定、空結果和真實 0。
- Zone HTTP 與 Workers 採臺灣前一完整日的 UTC 起訖；D1 日桶明列 UTC，不與臺灣日總量合併；不從查詢數推論借閱成功。Zone 可能有取樣且包含選定 zone 的其他主機。D1 指標不含 SQL 前失敗；CPU 原單位需依實際 schema 核對。
- `/brand-guide/lesson/01/`–`24/` 為新公開課堂頁面；前端、Apps Script、私有 BigQuery 報表同步允許，超範圍 lesson ID 排除。未完成實際發布與 GA4 收集驗證。
- Cloudflare 原始文件：https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/ 、https://developers.cloudflare.com/d1/observability/metrics-analytics/ 。本版測試僅使用 mock response，不宣稱已接通 Cloudflare 帳戶。
