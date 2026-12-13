# 自主行為分析：架構、功能與運作規格

更新：2026-12-13（Asia/Taipei）。程式版本 2.0.0。

## 目標與範圍

在日南稻站官網公開頁面啟動自主量測，讓站方可查閱實際收到的瀏覽及操作，無須依賴 GA4 才能取得分析。既有 GA4、Meta 與跨平台儀表板持續使用原有來源及權限。此次正式收集來源為 `https://www.rinancommons.com`；其他子網域尚未加入來源 allowlist，不能據此宣稱全網域已串接。

## 架構

```mermaid
flowchart TD
  A[公開網站] --> B[追蹤程式與偏好]
  B --> C[Cloudflare 收集服務]
  C --> D[獨立 D1 原始事件]
  D --> E[每日彙總與到期清除]
  F[Google 授權的管理介面] --> G[Vercel OIDC]
  G --> H[固定彙總 API]
  D --> H
  E --> H
  H --> F
  F --> I[圖表與 CSV／Excel]
```

前端只知道公開收集 URL。查詢 API 只接受正式 Vercel 專案的有效短效身分，限定發行者、audience、subject、project_id、owner_id、production，並驗證 RS256 簽章與效期。使用者查看圖表和匯出仍需既有 Google 授權登入。

`/health` 只提供 Worker／資料表是否可用、程式版本與 commit。儀表板 `/health/first-party` 只提供連線成功布林值與固定服務名稱，無事件數、個別事件、登入資訊或金鑰。

## 已實作功能

| 範圍 | 實際行為 |
| --- | --- |
| 進站 | 配置啟用後記錄公開頁面，獨立於 GA4 選項 |
| 頁面 | 初次載入、SPA 換頁、返回快取顯示；重複通知去重 |
| 工作階段 | 同來源、同分頁 sessionStorage 隨機 UUID；30 分鐘無操作或最長24小時到期 |
| 按鈕 | 固定標記或結構雜湊代碼；不抄錄文字、個資或輸入內容 |
| 停留 | 有焦點且可見的時間片段；不宣稱實際注意力 |
| 捲動 | 25／50／75／90% 的頁面到達觀察 |
| 熱區 | 公開控制項的10×10視窗相對網格；不錄影、不建立畫面重播 |
| 影片 | 開始、25／50／75%、完成 |
| 功能 | 地圖、書架、植物室、互動遊戲既有固定 action |
| 來源與效能 | 來源分類、視窗寬度級距、頁面載入時間級距；沒有原始 referrer、UTM 或指紋 |
| 傳送 | 最多50筆記憶體待送、最多3次重試、90秒過期；穩定事件ID避免重複寫入 |
| 停用 | 明確拒絕、既有拒絕、GPC/DNT 停止新事件、清除待送佇列與短期代碼 |
| 管理 | 十類分析、最多31日篩選、臺灣日期、前期比較、狀態與保存範圍 |
| 匯出 | 同條件 CSV／Excel、欄位與來源資訊、比較期明細；下載需登入 |
| 保存 | 每日臺灣03:00彙總；正常排程下原始事件90日、無session識別的每日彙總730日 |

退出無法撤回網路已送達的事件。記憶體佇列在關頁後不保證送達；網路中斷、瀏覽器限制及阻擋可能造成少記，報表代表收到的事件，不能保證涵蓋所有訪客。

## 事件資料

共用信封：`id`（UUID）、`session`（短期UUID）、`event`、`page`（公開路由）、`properties`。伺服器從允許的 Origin 指定 `site`，以自身時間寫入 `received_at`。不信任客戶端指定網站或時間。未知欄位會被捨棄，非允許頁面及事件會被拒絕。

主要事件與必要屬性：

| 事件 | 用途 | 屬性 |
| --- | --- | --- |
| page_view | 頁面觀察 | sequence、粗略source |
| button_click | 控制項點擊 | sequence、target |
| feature_interaction | 特定功能操作 | sequence、固定action、target |
| engagement | 可見時間 | sequence、duration_ms |
| scroll_depth | 捲動到達 | sequence、depth |
| click_heat | 粗略位置 | sequence、viewport、grid_x、grid_y |
| device_class | 視窗觀察 | sequence、viewport |
| performance | 載入級距 | sequence、load_band |
| video_progress | 影片進度 | sequence、target、depth（如適用） |
| navigation_click／outbound_click／download_click／section_view | 公開導覽及出口 | sequence、固定分類 |

網站只發出目前確實存在的事件。服務層預留的 borrow_success、registration_success 等名稱並不表示這些交易已串接；借閱入口點擊不等於借閱成功。借閱私人頁、登入、管理、表單值、搜尋詞、LINE ID、IP及完整網址不進入分析事件資料表。

## 十類報表及解讀

1. **每日趨勢**：收到的瀏覽、點擊、可見時間與同日工作階段。跨日相加是工作階段日合計，不是不重複人數。
2. **頁面熱度**：各公開頁面的瀏覽、控制項點擊及可見時間。
3. **點擊熱區**：按頁面及視窗級距分開的網格，每張圖使用自己的色階。不能直接當作整頁截圖座標。
4. **功能互動**：固定action及target的事件數。
5. **捲動到達**：每個深度級距的觀察數，不把它說成閱讀完成率。
6. **瀏覽路徑**：同站、同日、同一短期工作階段的相鄰不同頁面，以事件序號排序。
7. **順序流程**：地圖（進入→地點→路線）、書架（進入→書籍→借閱入口）、植物室（進入→階段→下載）。各步必須在相同功能頁、同日同session且依序發生；不等於實際到訪或交易。
8. **載入速度**：navigation duration 小於1.5秒、1.5–4秒、4秒以上；不是Core Web Vitals。
9. **視窗尺寸**：小於640、640–1023、1024以上的觀察數，不是實體裝置數。
10. **資料品質**：收到事件、瀏覽、工作階段日、有資料日期與序號狀態；沒有事件不能單獨判斷網站故障。

每次最多31日、500組輸出；截斷時明確標示部分結果。載入失敗、沒有資料、記錄到零三者分開呈現。趨勢沒有資料的日期保持缺值。比較若包含未結束的今日、截斷、首次量測以前或前期為零，不提供誤導性成長百分比。

## 保存與一致性

`events.id` 是主鍵，重送同一ID只接受第一次。每天結束後把十類報表寫入 `daily_rollups`，在同一 D1 batch 交易最後寫入 `rollup_days` 完成標記。查詢把已彙總日期與尚未彙總原始日期合併，同一日不重複相加。只有已完成彙總的到期原始資料可被清除；彙總失敗時保留原始資料供恢復。每次排程最多補7個缺漏日期，避免一次無界限掃描；監控最近彙總時間以發現排程積欠。

長期保存由D1每日彙總提供。現有GA4／BigQuery來源維持既有串接；自主事件沒有假裝已寫入BigQuery。需要另一資料倉儲時，可由固定彙總API或匯出格式接入，另配置有寫入權限的目的地。

## 收集端保護

公開寫入不是訪客身分驗證。Origin檢查限制瀏覽器來源，但非瀏覽器可以偽造來源。因此加上固定schema、大小上限、每session每分鐘120次、每站每分鐘2400次的速率保護；查詢服務每分鐘120次。Cloudflare速率限制依邊緣位置近似計算，不宣稱全球嚴格配額。前端失敗不阻擋網站操作。事件表不保存IP，Worker請求日誌未啟用。

## 部署與驗收

正式官網 Vercel：`rinan-commons`；管理介面 Vercel：`rinan-analytics-dashboard`。獨立Cloudflare Worker／D1：`rinan-first-party-analytics`。GitHub Pages另外執行靜態輸出驗證。

發布順序：通過測試→合併main→部署收集端→正式D1寫入／重送／拒絕／清除驗證→配置儀表板URL→確認跨服務健康→啟用前端config→確認正式官網載入新程式。未登入應無法取得任何統計或匯出。

回復先關前端config；需要即時阻擋已開啟頁面時清空Worker允許來源並發布。保留資料庫，不以刪庫回復。每次部署檢查只刪除該次明確建立的兩個隨機測試事件ID。

## 參考

- [Cloudflare Workers rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [Cloudflare D1 Worker API](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [Vercel OIDC claims及短效權杖](https://vercel.com/docs/oidc/reference)
