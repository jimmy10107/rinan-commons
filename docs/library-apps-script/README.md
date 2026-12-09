# 日南稻站借閱監控試算表

這份 Apps Script 會從既有借閱後端讀取借還紀錄與提醒狀態，更新管理用 Google 試算表。借閱者完成借書後，由後端保存紀錄；不需要把每筆借閱複製到 LINE 聊天室。

**目前這個資料夾提供可安裝的程式與本地驗證。檔案存在、試算表建立或程式貼上，都不代表正式同步已啟用。** 實際啟用需要在指定 Google 帳號完成授權、設定專用金鑰、成功執行一次同步，再明確安裝排程。首次同步前，報表應顯示「未同步」，不要填入示範筆數。

## 工作範圍

- 唯讀讀取 Worker 的報表 API，再更新指定試算表；不修改 D1 借還紀錄。
- 匯出借閱碼、書籍、借期、點收與通知處理狀態，不匯出姓名、手機、信箱、會員 ID、LINE 使用者 ID、通知重試金鑰或工作人員備註。需要識別會員時，使用既有受保護的借閱管理介面。
- 不包含 LINE 發信程式、不呼叫 Messaging API、不建立第二套提醒排程。既有 Worker 負責提醒，試算表只呈現後端紀錄。
- 與 `docs/analytics/Code.gs` 的網站流量統計分開安裝，不覆蓋既有 Apps Script 專案。

## 受管理的分頁

| 分頁 | 程式更新範圍 | 保留給工作人員的範圍 |
| --- | --- | --- |
| 借閱紀錄 | A:M，每列以「借閱紀錄 ID」對應更新 | N 欄以後；新建空表時 N1 標示「工作備註（不回寫系統）」 |
| 同步狀態 | A:B 的第 1–32 列 | C 欄以後及其他未受管理區域 |
| 其他分頁 | 不修改 | 全部分頁內容 |

借閱紀錄的 A1:M1 必須依序為：

```text
借閱紀錄 ID
借閱碼
館藏編號
書名
登記借出時間（UTC）
登記還書時間（UTC）
有效還書時間（UTC）
點收時間（UTC）
借閱狀態
續借狀態
到期提醒
逾期提醒
此列同步時間（台北）
```

同步狀態的 A1:B1 為「項目」「狀態」。若先建立空白範本，可在 A2 填「報表狀態」、B2 填「未同步」，其餘計數留白。程式會驗證受管理的表頭；同名分頁若已有其他內容，不會自動清除或取代。

「登記還書時間」是原登記的到期時間；「有效還書時間」反映後端目前採用的借期；「點收時間」是工作人員確認收到書的時間。API 提供的時間保留 UTC ISO 字串，最後同步時間則以台北時間顯示，避免試算表自動推斷時區。

## API 與金鑰

程式固定讀取此正式 Worker 的 HTTPS 端點：

```text
GET https://rinan-library.jimmy10107-tw.workers.dev/api/integrations/library-report?limit=200
```

後續分頁只接受該端點回傳的 opaque cursor，使用同一路徑的 `cursor` 查詢參數。程式不接受任意 API 網域、不跟隨 HTTP 重新導向，金鑰只放在 `Authorization: Bearer ...` 標頭，不放網址或儲存格。

專用金鑰名稱為 `LIBRARY_REPORT_KEY`，使用高熵隨機值，長度至少 32 字元、最多 4096 字元且不含空白。它只能讀取這份報表，不能使用會員登入、借還操作或管理員寫入 API。不要拿既有管理金鑰、LINE 憑證或會員 token 代用。

後端未設定金鑰、請求缺少金鑰與金鑰錯誤都回傳 `401`；這個回應不揭露後端的設定狀態。看到 `HTTP_401` 時，確認 Worker 已部署金鑰，且 Apps Script 屬性中的值完全一致。設定狀態只由已授權的管理介面顯示。

## 安裝

1. 在預定長期管理報表的 Google 帳號，開啟專用 Google 試算表。限制編輯者為真正需要管理報表的人。程式編輯者能修改腳本及讀取 Script Properties，因此 Apps Script 專案也應獨立控管分享權限。
2. 在 [Apps Script](https://script.google.com/) 新增或開啟這份報表專用的**獨立專案**，將本目錄的 `Code.gs` 貼入。程式以 `LIBRARY_SPREADSHEET_ID` 指定目標，不依賴目前開啟哪個試算表。不要覆蓋其他既有自動化專案。若採用綁定版本，也可從目標試算表的「擴充功能 → Apps Script」建立；兩種方式擇一，避免重複排程。
3. 在專案設定顯示 `appsscript.json` 資訊清單檔，使用本目錄的內容。確認時區為 `Asia/Taipei`、執行環境為 V8，並啟用 **Google Sheets API v4** 進階服務，識別名稱為 `Sheets`。使用自訂 Google Cloud 專案時，也需要在該專案啟用 Sheets API。
4. 在「專案設定 → 指令碼屬性」設定以下兩個值；不要貼到程式、工作表、執行記錄或公開文件。

| 屬性名稱 | 設定內容 |
| --- | --- |
| `LIBRARY_SPREADSHEET_ID` | 目標試算表網址 `/d/` 與下一個 `/` 之間的 ID |
| `LIBRARY_REPORT_KEY` | 與 Worker 中同名 secret 完全一致的專用唯讀金鑰 |

5. 從 Apps Script 執行 `setupLibraryReport`，依 Google 顯示的實際帳號完成授權。這一步先讀齊並驗證所有 API 分頁，成功後才建立必要分頁或更新資料，**不會安裝排程**。
6. 檢查「同步狀態」中的最後成功同步時間、資料筆數與來源時點，並抽查幾筆借閱 ID、到期時間及通知狀態。空表且顯示「未同步」表示尚未成功讀取正式資料。
7. 確認目的地與資料正確後，明確執行 `installLibraryReportTrigger`。它會再次完成同步，並為目前帳號保留一個每 15 分鐘執行 `syncLibraryReport` 的時間觸發器。它不修改其他函式的觸發器。
8. 到 Apps Script 的「觸發條件」與「執行項目」核對實際排程與成功執行記錄。**安裝紀錄是設定證據；觀察到排程成功執行，才是自動同步已運作的證據。** Google 的時間觸發器不保證精準落在每個整刻。

本程式不需要部署成公開網頁應用程式、不需要建立 `doGet`，也不需要開放匿名存取。獨立專案由 Apps Script 編輯器執行下列函式。只有綁定版本重新開啟試算表後才會出現「稻站借閱報表」選單；`onOpen` 在獨立專案不執行工作，綁定版本也只加入選單，不會連線同步或安裝排程。

資訊清單申請的權限是讀寫 Google 試算表、對外 HTTPS 請求與管理本專案觸發器。試算表 OAuth scope 本身並不是單一檔案限制，程式實際寫入目標由 `LIBRARY_SPREADSHEET_ID` 固定。它不申請 Gmail、聯絡人、Drive 全域管理或 LINE 發送權限。

## 日常操作與停用

| 函式／選單 | 行為 |
| --- | --- |
| `setupLibraryReport` | 先完整讀取，再建立缺少的專屬分頁並同步；不排程 |
| `syncLibraryReport` | 同步已準備好的報表；不建立排程 |
| `installLibraryReportTrigger` | 同步成功後，為目前帳號安裝／整理單一 15 分鐘觸發器 |
| `removeLibraryReportTrigger` | 移除目前帳號擁有、且指向本同步函式的觸發器；保留報表資料 |

固定由同一個長期管理帳號安裝與移除觸發器。Google 的觸發器依建立者身分執行，各帳號無法列出其他帳號的觸發器；程式發現已記錄的觸發器無法由目前帳號管理時，會停止並要求原安裝帳號處理。不要透過刪除 `LIBRARY_REPORT_TRIGGER_ID` 屬性繞過這項檢查，也不要在多個專案替同一份表重複安裝。

更換金鑰時，先停止排程，在 Worker secret 與 Apps Script Script Properties 更新同一個新值，手動同步成功後再啟用。停用整合時，移除觸發器與專用金鑰；不會刪除既有工作表。若發生授權或連線失敗，程式保留上次報表，新的失敗會出現在 Apps Script 執行記錄及安全的 `LIBRARY_REPORT_LAST_ERROR` 屬性；不要把舊的最後成功時間當成本次更新成功。

## 同步的正確性與資料保護

- 使用 `LockService.getScriptLock()` 避免同一專案手動操作與時間觸發器同時寫表。無法取得鎖時不送出請求、不更新工作表。
- 先收齊所有分頁，再寫入。每頁驗證 `schemaVersion: 1`、完整欄位白名單、日期、非負計數、狀態 enum、cursor 與借閱 ID。額外的個人資料欄位也會讓同步停止。
- 分頁錯誤、重複 cursor、重複借閱 ID、HTTP 錯誤或超過安全限制，都不會清除資料或寫入半份讀取結果。回應本文與金鑰不寫入日誌。
- 後端分頁不是全資料庫同一時刻的快照；借還狀態可能在分頁期間變動。報表顯示讀取起點與終點，概況採最後一頁回傳值，不假設總數與本次收集筆數一定相同。新異動在下一次同步收斂。
- 以借閱 ID 對應既有列，在原列更新 A:M，新借閱追加到最後。不排序、不清空、不刪除暫時未出現在結果裡的舊列。工作人員 N 欄以後的備註保持與原 ID 同列；只有人工備註的空列不會被挪作新借閱。
- 用 Google Sheets API `valueInputOption: RAW` 寫入所有來源文字。書名或識別碼即使以 `=`、`+` 等字元開頭，也作為字面文字保存，不當作公式執行。
- 工作表寫入以批次分段執行；Google 的跨批次更新不是交易。若中途失敗，部分借閱列可能已更新，最後成功時間則不會更新。重新執行會依相同 ID 補齊，不新增重複借閱；備註與其他分頁仍保留。

一次最多讀取 100 頁、20,000 筆借閱，每頁 200 筆；API 收集時間上限 240 秒、每頁回應上限約 200 萬字元，既有工作表最多檢查 50,000 列，寫入每批最多 500 列。超過限制會明確失敗，不會悄悄截斷成看似完整的報表。資料量成長時，先規劃增量 API 或分表，不要直接移除保護限制。

## 通知狀態怎麼看

| 顯示 | 可以確認的事 |
| --- | --- |
| 尚無紀錄 | 後端尚無這種類型的提醒處理紀錄；不代表一定符合提醒條件 |
| 待處理／重試 | 後端已有待處理狀態 |
| LINE 已受理 | LINE API 已受理請求；不保證使用者已收到或已閱讀 |
| 發送失敗 | 後端記錄該次處理失敗 |
| 重試期限已過 | 後端標記原重試期限已過；此報表不會重送 |
| 結果待確認 | 後端狀態無法歸入已知結果，需由管理端檢查 |

「提醒服務設定齊備」僅代表後端開關及相關設定齊備，不代表排程曾成功執行。「最近嘗試紀錄」來自提醒紀錄的 `first_attempt_at` 最大值，不是送達時間，也不是 Worker cron 成功時間。目前 API 的 `cronLastRunAt` 為 `null`，因此明確顯示「後端未提供執行證據」。工作表同步成功也不等於 LINE 提醒成功。

## 本地驗證

在專案根目錄執行：

```bash
node --test docs/library-apps-script/adapter.test.mjs
```

測試使用本地 Apps Script、URL Fetch 與 Sheets API 模擬環境，不連線到正式 Worker、不使用真實金鑰、不讀取會員資料、不寫入 Google。涵蓋完整分頁後才寫入、重複與迴圈分頁、錯誤授權、拒絕重新導向、RAW 文字保存、備註與其他分頁保留、重複執行不重複新增、部分 Google 寫入失敗後恢復，以及明確建立單一排程。

本地通過代表程式邏輯已驗證；不代替指定 Google 帳號的授權、正式 API 金鑰驗證與實際排程執行測試。

## 官方文件

- [Apps Script Properties Service](https://developers.google.com/apps-script/guides/properties)：指令碼屬性與設定方式。
- [Apps Script UrlFetchApp](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)：請求標頭、HTTPS、重新導向與對外請求權限。
- [Apps Script LockService](https://developers.google.com/apps-script/reference/lock/lock-service)：同專案執行鎖。
- [Google Sheets API ValueInputOption](https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueInputOption)：`RAW` 保存原值、不解析公式。
- [Apps Script Advanced Sheets Service](https://developers.google.com/apps-script/advanced/sheets)：啟用 Google Sheets v4 進階服務。
- [Apps Script Installable Triggers](https://developers.google.com/apps-script/guides/triggers/installable)：觸發器所有人、授權與排程時間。
- [Apps Script ClockTriggerBuilder](https://developers.google.com/apps-script/reference/script/clock-trigger-builder)：`everyMinutes(15)` 時間觸發器。
- [LINE Messaging API：Retrying API requests](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/)：請求受理、重試與送達的差異。
- [LINE Messaging API：Send push message](https://developers.line.biz/en/reference/messaging-api/nojs/#send-push-message)：即使 API 成功回應，仍可能無法送達個別使用者。
