# 日南稻站｜Vercel 資料記錄設定

更新：2026-12-13（Asia/Taipei）

## 正式目標與範圍

主要服務為 Vercel 專案 `rinan-commons`（`prj_Qdkyw8TJczMq2WXhXQEJ6S08syuh`，正式來源 `https://www.rinancommons.com`）。`rinan-analytics-dashboard` 是登入後的私有後台，不開啟前端 Web Analytics；`rinan-library` 的私人借閱環境也不納入此次匿名訪客量測。

數據來源分工：

| 類型 | Vercel 服務 | 指標與用途 |
| --- | --- | --- |
| Web Analytics | `@vercel/analytics/next` | 允許的公開頁面瀏覽、Top Pages、來源網站、裝置類型、瀏覽器、作業系統、國家與一般來源參數 |
| Speed Insights | `@vercel/speed-insights/next` | 公開頁面效能與 Core Web Vitals（包含 LCP、INP、CLS）等可觀測效能數據 |
| First-party Analytics | 既有獨立 Cloudflare Worker / D1 | 按鈕、GIS、書籍、植物操作、匿名熱區、流程與事件日彙總 |
| Observability | Vercel 平台本身 | 部署紀錄、請求、函式執行、傳輸、執行錯誤；高階 API Query 在目前 Hobby 帳戶要求 Observability Plus，未升級 |

以上不同口徑不直接相加。Vercel Web Analytics 的訪客與 D1 工作階段不能互相視為同一個人。

## 量測與隱私

`app/vercel-telemetry.tsx` 在 Next.js 根版型掛載。官網來源須為 `www.rinancommons.com`，且必須是固定公開頁面；排除私人 `/library/`、`/admin/`、`/auth/`、`/booking/`、`/rental/`、未知路徑或其他子網域。前端只記錄 Web Analytics SDK 自動頁面瀏覽與 Speed Insights 效能事件，不另加 Vercel 自訂點擊事件以免重複計數和提高使用額度。

既有量測退出、先前拒絕分析，以及瀏覽器 GPC／DNT 均會阻止 Vercel SDK 送出事件。每次 `beforeSend` 再次檢查退出與頁面允許清單，並移除 URL 查詢參數與 hash。一般匿名統計的告知及選項已併入原有「網站量測與隱私」說明。Speed Insights sampleRate 設為 1（全部符合條件的效能樣本；仍受瀏覽器、網路和 Hobby 額度限制）。

## 平台啟用

**注意：只有程式碼不足以啟用 Vercel 專案功能。** 經 2026-12-13 實際查詢，Vercel 的 `rinan-commons`、`rinan-analytics-dashboard`、`rinan-library` Web Analytics 均回報 `web_analytics_not_enabled`。本次只需啟用主要公開官網，不能把尚未啟用說成已經在收集。

1. [Web Analytics：rinan-commons](https://vercel.com/jimmy10107s-projects/rinan-commons/analytics) → **Enable**。只選擇目前 Hobby 包含的基本功能；不要升級到 Web Analytics Plus。
2. [Speed Insights：rinan-commons](https://vercel.com/jimmy10107s-projects/rinan-commons/speed-insights) → **Enable**。Hobby 一個專案可使用基本版，不要升級方案。
3. Vercel CLI 自 2026/10/28 起可用 `vercel project web-analytics enable` 啟用 Web Analytics。為了不要求在聊天貼 Token，倉庫新增只在 `main` 使用的 GitHub Actions 流程：**僅當既有 `VERCEL_TOKEN` Secret 已設定**，會透過既有指定專案及團隊嘗試執行啟用命令；未設定則會在 Actions Summary 明確標示需要 Vercel 控制台操作。
4. 兩項 Enable 都要完成，並使用**之後建立的新 production 部署**。若網站已有 SDK 但 Vercel 尚未啟用，事件不會出現在官方 Analytics。
5. 開啟正式網站公開首頁與 `/visit/`，在 DevTools 檢查 Vercel 的 Analytics 與 Speed Insights 腳本有載入且沒有 404；Speed Insights 指標可能在離開頁面或視窗失焦時才回傳。
6. 透過 Vercel API `count_pageviews` 確認已從 `web_analytics_not_enabled` 變成可查詢；回傳空值不等於確認已有實際訪客。確認 Speed Insights 頁面開始接收 LCP/INP/CLS 等資料。

## 風險、額度與歷史回溯

Vercel Web Analytics 及 Speed Insights 在 Hobby 有免費使用額度和留存期限制，不能保證所有訪客都有測量資料。Speed Insights 可能抽樣或隨瀏覽器狀態遺失；工作階段亦不能當作真實人數。

原本未啟用 Web Analytics 的歷史日期，無法由新 SDK 回補。Vercel Edge 請求數也不是網頁訪客人數。Vercel Observability API 的進階 Query 在目前 Hobby 專案被回覆 `402 Observability Plus is required`，此次不升級、不加入付費導流，也不把 API 限制視為零請求。

## 驗收清單

- [ ] `rinan-commons` 官方 Analytics 頁顯示 Enabled。
- [ ] `rinan-commons` Speed Insights 頁顯示 Enabled。
- [ ] npm lockfile 與 TypeScript、隱私路徑測試通過。
- [ ] Vercel production 成功發布最新 commit。
- [ ] 正式來源的腳本返回 200，Web Analytics API 不再回覆 not_enabled。
- [ ] Speed Insights 有實際觀察資料（非假數字）。
- [ ] /library /admin /auth /booking 不送事件，GPC／DNT與先前拒絕有效。
- [ ] First-party、GA4 與 Vercel 維持分開報表口徑。
