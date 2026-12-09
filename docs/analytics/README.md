# 日南稻站網站量測

正式官網為 `https://www.rinancommons.com/`，由 Vercel 的 `rinan-commons` 發布。無 www 網址及 `my-app-eight-kappa-72.vercel.app` 是獨立「種下日南」應用的別名。官網使用獨立 GA4 資源 `568592996` 與衡量 ID `G-N2GXJ430ME`。官網目前停用 Meta，待取得已指派的專用像素 ID 後再啟用。舊 Meta 像素 `1629458615865988` 屬於「種下日南」。既有「種下日南」GA4 事件使用小寫名稱，Meta 保留 Rinan 開頭的名稱。

## 量測範圍

- 官網 Next 內容、正式書架、九里地圖、護照、遊戲及講座由同一套程式量測。嵌入官網的同源地圖採用主頁的偏好並回報操作，直接開啟地圖時才另計一次頁面瀏覽。
- 一般頁面在使用者開啟分析後送出一次手動 `page_view`。查詢字串和錨點變動由互動事件表示。正式網址之外的預覽部署不送事件。
- 網站分析和 Meta 衡量是兩個選項。關閉時不請求對應的服務，網站内容可繼續使用。公開借閱公告只做網站分析。測試、預覽、兌換憑證、加密閱讀、管理後台和登入頁面排除。
- 前景互動以可見且有焦點的時間累加，切換頁面、失焦、離開、逾時時回報增量。事件間隔為前一個事件的時間差，包含兩次事件間閒置時間。GA4 的互動時間為另一項平台指標。
- 送往 GA4 的手動事件不包含姓名、LINE ID、輸入字詞、完整查詢字串、表單內容、憑證或借閱紀錄。Meta 只在標記過的公開頁面及乾淨網址上載入，保留經格式檢查的公開活動 UTM 及廣告點擊參數。
- 公開互動元件送出 `rinan_control_click`，`rinan_item` 記錄元件代碼，`rinan_target` 記錄元件所在頁面。核心按鈕可用 `data-rinan-control` 固定代碼，其餘元件使用 DOM 結構產生代碼，版面改動後可能變更。Meta 行銷同意及既有頁面限制皆生效時也送出 `RinanControlClick`。原有功能事件仍用於漏斗。
- Meta 使用 PageView、RinanPlantEntry、RinanVisitDirections 衡量官網活動。「種下日南」的 plant_success／RinanPlantSuccess 由原程式在種植成功後回報。GA4 和 Meta 各自的歸因、同意與阻擋會導致計數差異。
- 測量參考均一教育平台公開政策及學習資料集中的事件、內容、時間和結果結構。僅收集完成稻站網站分析所需的欄位。

## 試算表接線

1. 開啟「日南稻站｜全站瀏覽與互動分析」原生 Google 試算表。在「擴充功能 → Apps Script」貼上 `Code.gs`，並以 `appsscript.json` 設定時區和進階服務。設定指令碼屬性 `GA4_PROPERTY_ID` 為 `568592996`，（預設值），並使用可查詢該資源的 Google 帳號。
2. 執行 `refreshAnalytics` 驗證試算表能讀 GA4。透過 `installDailyAnalytics` 安裝臺灣時間每日七點時段更新。此排程只更新新試算表。
3. 逐筆事件使用 GA4 管理中的 BigQuery 匯出。網站資料流開啟每日匯出後，指令碼預設使用 `rinan-commons-web-analytics` 與臺灣 `asia-east1`。查詢預設上限 1 GiB，可用 `BQ_MAX_BYTES` 設定。試算表存近七個完整日、上限 25,000 筆。BigQuery 保留較長紀錄依資料集保存設定，並須限制存取。原始使用者代碼留在 BigQuery；試算表只留加鹽工作階段代碼。新啟用匯出前的原始歷史無法由彙總還原。
4. Meta 日報使用事件管理工具的每日事件合計，填入「Meta 日報」，來源選用文字「事件管理工具」。廣告歸因可填「Ads Manager」以保留口徑，儀表板的 Meta 指標採官網資料集的事件管理工具計數。廣告成效 API 只提供廣告端統計，無法取代網站逐筆事件。
5. 官網部署後，用 GA4 DebugView／即時報表和 Meta 測試事件驗收。核對網站資料流沒有啟用重複的歷史路徑 page_view，也檢查強化評估的網站搜尋和表單互動。網站分類、場域資訊與聯絡皆維持站內原有操作。

## 來源

- [均一網站政策](https://www.junyiacademy.org/next/about/policy)
- [均一公開學習行為資料](https://www.kaggle.com/datasets/junyiacademy/learning-activity-public-dataset-by-junyi-academy)
- [GA4 Apps Script](https://developers.google.com/apps-script/advanced/analyticsdata)
- [GA4 BigQuery 格式](https://support.google.com/analytics/answer/7029846)
- [Google 同意模式](https://developers.google.com/tag-platform/security/concepts/consent-mode)
- [Meta Pixel](https://developers.facebook.com/docs/meta-pixel/)
