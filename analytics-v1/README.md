# 日南稻站自主行為分析 v2

官網使用同一套 `public/analytics/track.js`，自主收集與 GA4／Meta 的選項獨立。訪客首次進入已啟用的公開頁面就開始記錄；既有拒絕、明確停用與 GPC／DNT 仍會停止收集。

完整設計、資料字典及操作方式見 [`docs/analytics/first-party-architecture.md`](../docs/analytics/first-party-architecture.md)。這個目錄名稱沿用最初版本，現行版本為 2.0.1；舊 standalone SDK 已移除，避免同頁重複初始化。

## 元件

- `public/analytics/track.js`：公開路由 allowlist、短期同分頁 session、固定事件、去識別欄位、重試及偏好設定。
- `public/analytics/config.json`：啟用開關與公開 `/events` URL。發布收集端且驗證後才開啟。
- `worker.mjs`：限定來源、固定欄位、4 KiB 上限、速率限制、ID 去重與 D1 寫入。
- `auth.mjs`：驗證正式儀表板的 Vercel OIDC 短效身分，沒有公開查詢 SQL 或長期 API 金鑰。
- `reports.mjs`：十類固定彙總、依臺灣日期查詢、順序流程、每日彙總與清除。
- `schema.sql`：獨立 `rinan-first-party-analytics` 資料庫；不使用借書或集章資料庫。
- `analytics-dashboard/`：既有 Google 授權登入內的 `/behavior`、CSV／Excel 匯出與來源健康檢查。

## 部署

`.github/workflows/first-party-analytics-provision.yml` 在相關程式合併至 main 後執行測試與 `deploy-ci.mjs`，使用現有的 scoped Cloudflare 部署設定。腳本尋找或建立指定獨立 D1、套用 schema、發布 Worker、確認實際 commit、寫入及重送同一測試事件、確認 GPC 不寫入與未授權查詢遭拒，最後刪除並再次確認測試事件為零。

部署結果保存於 Actions artifact `first-party-analytics-deployment`。本機 `wrangler.toml` 只供 dry-run／本機開發，UUID 為本機 fixture，禁止將它直接當作正式設定發布。

Vercel 專案 `rinan-analytics-dashboard` 的 production 設定 `FIRST_PARTY_API_URL` 為實際 Worker base URL。正式官網是 Vercel 專案 `rinan-commons`，不是 GitHub Pages 的 `/rinan-commons` 測試入口。

只有收集端及 `https://analytics.rinancommons.com/health/first-party` 都通過後，才將官網 config 改為：

```json
{"enabled":true,"endpoint":"https://rinan-first-party-analytics.jimmy10107-tw.workers.dev/events"}
```

## 驗證

```sh
npm ci --ignore-scripts
node --test analytics-v1/*.test.mjs tests/analytics-controls.test.mjs tests/analytics-action-coverage.test.mjs
cd analytics-dashboard
npm ci --ignore-scripts
npm test
```

`backend.test.mjs` 在真正 SQLite 上執行正式 SQL，包括順序流程、彙總、保留期、控制項變更、交易失敗及寫入完成前不回覆成功。`tracker.test.mjs` 驗證自動收集、偏好、跨頁、時效與重送。可另以已安裝 Playwright 執行 `tracker-browser.mjs` 與 `roundtrip-browser.mjs`。前者檢查原生事件、Shadow DOM 與延遲配置；後者把瀏覽器實際送出的請求交給正式 Worker 程式、SQLite 及報表 SQL，驗證當日立即可查。兩者均攔截所有網路請求，不產生正式分析資料。

2.0.1 補上 capture 點擊、開放 Shadow DOM、公開 select／checkbox／radio／range 變更、書目篩選、地圖完成手勢、植物設定／PNG及簡報步驟。後台包含今天的範圍每次成功查詢後隔5秒更新，失敗顯示舊資料並退避，背景暫停。這些是觀察事件與更新機制，不是每個動作必達或固定延遲的保證；限制見架構文件。

## 回復

先把 `public/analytics/config.json` 的 `enabled` 設為 `false` 並發布官網，即可停止新頁面的自主收集。若需立即停掉已開啟頁面的寫入，將 Worker `ALLOWED_ORIGINS` 設為空後發布；這不刪除已保存資料。程式回復以既有部署版本或 Git revert 進行，保留獨立 D1。不要刪除正式資料庫作為一般回復手段。
