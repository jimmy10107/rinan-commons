# 日南稻站數位營運儀表板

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

GA4 逐筆頁 `/events` 以官網專屬 GA4 的 BigQuery 匯出為來源，預設顯示最近七日。當日使用串流匯出表，完整日表優先。到訪漏斗按單一工作階段內的「瀏覽首頁、瀏覽到訪頁、點擊導航」順序計算。套用單一頁面篩選時，畫面和 Excel 省略全站漏斗。

使用 `npm ci` 安裝及 `npm test` 執行測試。試算表接線使用上一層的 [Apps Script](../docs/analytics/README.md)。

## 網站入口與跨平台儀表板

| 路徑 | 內容 |
| --- | --- |
| `/`、`/integrations` | 登入後的跨平台總覽首頁：完整日 KPI、流量及版本圖表、最近同步狀態、Cloudflare 聚合、資料庫快照、部署紀錄、明細 |
| `/events` | 既有 GA4 逐筆操作、點擊排行與到訪漏斗 |
| `/sources` | 伺服器即時讀取來源的診斷頁 |
| `/integrations/export.xlsx` | 使用相同日期與明細來源篩選的跨平台 Excel；包含數值、單位、狀態、出處、口徑 |
| `/export.xlsx` | 原 GA4 逐筆 Excel |

首頁預設最近 7 個已結束的臺灣日期，可切換 7／14／30 日或最多 31 日自訂範圍。四個核心指標各自顯示已取得的日數；只在本期與前期同樣天數都有資料、且前期大於零時顯示增減率。圖表缺值不補零、不跨缺日連線，只有一天時保留單點。來源篩選只作用明細和對應匯出，跨平台圖表保留各指標的明示範圍。

資料庫快照逐指標選最新觀察，與完整日選擇分開顯示。連線比率必須同專案、同日期且有實際上限，不能推論為使用者容量。Cloudflare 現查所選迄日，D1 UTC 日桶獨立呈現。來源卡的「已有彙總」是同步紀錄，不保證即時 API 健康。

UI 使用伺服器 HTML、SVG 與原生表單/details，不將私有資料嵌入公開靜態檔。圓形 LOGO 與正式品牌資產同 SHA-256，以 CSS 裁切容器顯示。未登入的兩個下載路徑均回 401；所有資料頁共用既有 allowlist。

Google Sheets token 交換到 JSON 解析有 20 秒整體等待上限、HTTP 有 12 秒上限；逾時不寫快取，重試不沿用卡住的認證 client。這不等於能取消已開始的 token exchange。來源診斷與 GA4 查詢也有獨立等待上限。

## 跨平台資料接線

- `/integrations` 與舊 GA4 逐筆功能共用既有 Google 登入及允許名單，獨立讀取整合工作簿；BigQuery 暫不可用不阻塞此入口。
- 設定私有 Vercel production 環境變數 `INTEGRATION_SHEET_ID`，以原有 production OIDC 服務帳戶取得 Google Sheets readonly scope。工作簿只授權該服務帳戶 reader，需啟用 Sheets API；不公開分享、不提供匿名 API。不把工作簿 ID 或實際私有資料提交至 repository。
- 每日整合資料表採「跨平台指標」A:J 及「來源與驗收」A:E。日期、資料型態、來源、專案、指標形成唯一鍵。完整日按臺灣時區對齊；當下快照獨立。零僅限完整查詢證實；失敗或未授權維持空白和來源狀態。以原有 GA4 匯總、已授權 GitHub/Vercel/Supabase 查詢為首批來源，其他來源待各自授權。
- 新增 `plant_model_ready`、`plant_download`，修復 plant 固定複合代碼及 `/brand-guide/` 兩個報表的範圍。Apps Script 必須將 repository 中 Code.gs 另行更新至綁定的指令碼，不能把本次 repository 修改當已同步。
- 發布門檻：執行 npm test（dashboard）、node --test tests/analytics-controls.test.mjs（repo root）、確認 production OIDC 能讀工作簿且未登入不可讀、驗證真正的 GA4 事件。BigQuery 查詢失敗須從原始錯誤查證，不能直接宣告修復。Cloudflare、Search Console、Meta、實際成本/效能仍要逐一驗證權限與指標口徑。

## 第二期：來源健康與授權

- `/sources` 使用既有登入驗證，逐一檢查 Google Sheets、BigQuery 每日/串流表 metadata 與 Cloudflare 聚合，不因單一來源失敗而隱藏其他來源。BigQuery metadata 不證明官網 stream 事件內容；仍需實際唯讀查詢。不可將 404 當成沒有訪客。
- Cloudflare 使用 GraphQL Analytics API。僅在 production 設定 Secret 類型的 `CLOUDFLARE_ANALYTICS_TOKEN`（舊 UI 為 Sensitive），限指定帳號的 Account Analytics Read、指定網域的 Analytics Read。Account Analytics 的授權邊界是整個選定帳號，程式的 Worker/D1 篩選不會將 Token 權限縮成單一資源。另設 `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_ZONE_ID`、`CLOUDFLARE_WORKER_NAME`、`CLOUDFLARE_D1_DATABASE_ID`，依實際帳戶與系統盤點填寫。不要使用 Global API Key、寫入 D1 權限或將 token 貼入對話、原始碼。各資料集依權限及方案回傳；獨立顯示錯誤、未設定、空結果和真實 0。
- 多個已核實的 Worker 改用 `CLOUDFLARE_WORKER_NAMES`，以逗號分隔明確名稱，最多 5 個。多個已核實的 D1 改用 `CLOUDFLARE_D1_DATABASES`，值為 JSON 陣列，每項只含 `name` 與 `id`，最多 5 組；實際資料庫 ID 僅存於伺服器環境變數。未提供複數設定時才沿用原本單一設定。空白、非法或衝突清單會停止該類查詢，不回退或擴大到整個帳號。
- 每個 Worker 與 D1 都以名稱獨立呈現，使用各自資源的等值條件查詢，不加總分位數。單資源查詢含回應解析最多等待 8 秒；同一資源與日期的併發請求共用查詢，成功數值快取 2 分鐘。單筆授權失敗或逾時不會隱藏其他資源的成功結果。
- 共用 Sheets 讀取失敗時，總覽顯示讀取失敗，不將來源狀態與覆蓋天數顯示成零。登入後的 `/sources` 僅顯示固定中文說明、允許清單內的結構化 Google 錯誤代碼與 HTTP 狀態；未分類的 403 不推測為 API 未啟用。原始錯誤本文、憑證、資源 ID 與請求標頭不會寫入診斷紀錄。
- Zone HTTP 與 Workers 採臺灣前一完整日的 UTC 起訖；D1 日桶明列 UTC，不與臺灣日總量合併；不從查詢數推論借閱成功。Zone 可能有取樣且包含選定 zone 的其他主機。D1 指標不含 SQL 前失敗；CPU 原單位需依實際 schema 核對。
- `/brand-guide/lesson/01/`–`24/` 為新公開課堂頁面；前端、Apps Script、私有 BigQuery 報表同步允許，超範圍 lesson ID 排除。未完成實際發布與 GA4 收集驗證。
- Cloudflare 原始文件：https://developers.cloudflare.com/analytics/graphql-api/getting-started/authentication/ 、https://developers.cloudflare.com/d1/observability/metrics-analytics/ 。本版測試僅使用 mock response，不宣稱已接通 Cloudflare 帳戶。


## 官網自主行為分析

`/behavior` 使用專用 Cloudflare Worker/D1 的第一方事件，不依賴 GA4。進站自動收集的公開頁面及退出機制由官網 SDK 控制；儀表板只能讀固定彙總報表，不接收逐筆身分或任意 SQL。

正式環境設定 `FIRST_PARTY_API_URL` 為已驗證的 `https://rinan-first-party-analytics.<Cloudflare子網域>.workers.dev`（或 `https://collect.rinancommons.com`）。伺服器使用 `@vercel/oidc` 取得目前請求的短效工作負載權杖，收集服務驗證發行者、audience、專案、團隊及 production 身分。瀏覽器不會接觸權杖；不需要把 Cloudflare 帳號 Token 存入此服務。Preview 不會讀正式資料。

分析項目包括每日趨勢、頁面熱度、點擊熱區、功能互動、閱讀深度、頁面轉移、行為流程、載入速度、視窗尺寸、資料狀態。地圖、書籍及植物流程只依同日工作階段中的正確事件順序計數；不推論實際到訪、借閱或交易成功。

日期範圍最多31日，預設含今日的最近7日；另提供今天及近7／14／30個完整日捷徑。今日明列未結束。前期比較採相同日數，只有前期起點晚於首次收集、本期已結束、未截斷且前期大於零時才呈現變動率。這是已收到事件量的比較，不保證涵蓋所有操作或服務完整在線。工作階段跨日相加稱為工作階段日合計，不當成不重複訪客。

`/behavior/export.xlsx` 及 `/behavior/export.csv` 共用畫面日期、項目及比較條件。Excel 包含本期明細、條件／資料來源／保存範圍，勾選比較時另有前期明細及比較。CSV 包含同樣的區段，採 UTF-8 BOM 並跳脫試算表公式字首。結果超過500組時，畫面與檔案均標示部分結果；資料來源未設定、驗證失敗或逾時不會產生看似零流量的檔案。未登入的兩個下載路徑回401，其他頁面導回登入。

`/sources` 同時呈現自主資料來源的即時讀取狀態。首次收到、最後收到與最近彙總分開顯示；原始事件90日、每日彙總730日由收集服務回傳的設定為準。沒有事件的日期不補零，也不從最後事件時間自行判定網站中斷。

驗證：`npm test` 包含 OIDC request 模擬、固定報表篩選、回應欄位白名單、超時、拒絕授權、私有頁面與Excel／CSV存取、圖表缺值、順序流程及前期比較。這些本機測試不代表正式 D1 已有真實訪客資料；部署驗收仍需核對 Worker 與 production dashboard。

`/health/first-party` 為公開的最小服務就緒檢查。它透過正式工作負載身分執行當日固定彙總查詢，只回傳 `{ok, service}`；不回傳事件量、日期、來源 ID、錯誤細節或憑證。成功快取60秒、失敗快取5秒，併發請求共用一次檢查。此就緒檢查可驗證儀表板到收集服務的權限與查詢通道，不能代替真人追蹤端驗收。

## 自主分析的自動更新

`/behavior/refresh` 是登入後的唯讀彙總端點，使用與頁面及匯出相同的篩選、來源驗證與資料呈現；未登入回401 JSON，所有回應均為 private/no-store。它不回傳逐筆事件、工作階段代碼或憑證。

選取範圍包含今天時，瀏覽器在正常完成查詢後每5秒重新查詢；同時最多一個請求。頁面在背景、使用者按暫停、登入過期或日期跨午夜成為歷史範圍時停止自動查詢；回到前景可恢復。歷史範圍只提供手動更新。網路／來源失敗保留上一次畫面和成功時間，顯示未更新狀態，重試間距逐步延長至最多60秒；資料恢復後回到正常頻率。登入過期保留畫面並提供重新登入。

重新呈現只替換報表內容，保留篩選表單、展開明細、表格捲動與頁面位置。畫面明確區分「報表查詢成功時間」與「全站最後收到事件」；後者是全站資料範圍，與所選日期不同。5秒是查詢節奏，不能保證每個操作在5秒內到達。歷史前期比較在伺服器共用最多60秒的成功結果，失敗不快取；目前期間不沿用此快取。

本機瀏覽器驗證可執行 `PLAYWRIGHT_MODULE=<Playwright模組路徑> CHROMIUM_PATH=<Chromium路徑> node behavior-refresh.browser.mjs`。此驗收全部使用本機登入與來源fixture，禁止外部請求，不寫入正式收集服務。
