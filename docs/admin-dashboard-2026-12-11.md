# 數據牆後台 /admin｜2026-12-11

依使用者指示，把 Claude 上的「日南稻站 數據牆」搬到官網網域 `www.rinancommons.com/admin`，需要帳號密碼登入，並可設定權限。

## 架構

- 頁面：`app/admin/`（client component，可同時用於 Vercel 與 GitHub Pages 靜態輸出）。`noindex, nofollow`，不放任何選單、頁尾或 sitemap；浮動問答與影音不在此頁出現。
- 登入：Supabase Auth（專案 `oikecalsogotyqtbivhw`），和場地預約後台共用帳號與登入狀態（localStorage `rinan-booking-admin-session`）。改密碼會一起影響預約後台與叫號系統。
- 後端：Edge Function `rinan-admin`（`supabase/functions/rinan-admin/index.ts`），自行驗證使用者 token，再用資料庫連線讀寫私有 schema `rinan_admin`。前端碰不到任何資料表。
- 資料表（`supabase/admin/001_admin_schema.sql`）：
  - `members`：Email、稱呼、角色（admin／editor／viewer）、看得到的牆（null＝全部）、是否啟用。
  - `datasets`：原數據牆的手動資料集（walls、metrics、events、finance、history、open_items、passport、places、transit、visit_mix）。`wall = 0` 表示依每一列的 `wall` 欄位分牆。
  - `settings`：Apps Script 資料接口網址 `sheets_url` 與金鑰 `sheets_key`（金鑰只存在資料庫，不進 repo）。
  - `audit`：修改資料、新增／修改／移除成員、修改設定的紀錄。
- 即時資料：Google 試算表的 Apps Script 網頁應用程式（`supabase/admin/AdminData.gs`，repo 版金鑰已拿掉）。只回傳徽章的登記時間／號碼牌／是否領取、周邊的日期／品項／數量／收入／成本、贊助的金額，以及 W07_田與溪 的公開氣象與水位。Edge Function 快取 60 秒。

## 權限

| 角色 | 看數據牆 | 改資料 | 加人、改權限、設定 |
|---|---|---|---|
| 管理者 | 看得到的牆 | 看得到的牆 | 可以 |
| 編輯者 | 看得到的牆 | 看得到的牆 | 不行 |
| 檢視者 | 看得到的牆 | 不行 | 不行 |

依牆面限制由後端過濾：看不到的牆，資料不會送到瀏覽器；metrics 與牆清單逐列過濾。管理者不能拿掉自己的管理權或移除自己。移除成員只移出名單，登入帳號保留（預約後台可能共用）。

## 資安

- **GitHub 上沒有帳號密碼**：repo 是公開的。密碼只存在 Supabase Auth（雜湊），Apps Script 接口金鑰只存在資料庫 `rinan_admin.settings`，Gmail 應用程式密碼等只放在 Supabase／GitHub 的 Secrets。程式碼與文件不寫管理者登入 Email；2026-12-11 已掃描全部 315 個 commit 的歷史，沒有密碼、私鑰或存取權杖，只有測試用假值與設計上就公開的 Supabase publishable key（受資料表權限保護）。
- **兩步驟驗證必開**：後端只接受 aal2 權杖（Email＋密碼＋驗證器 App 6 位數）。第一次登入會要求掃 QR code；手機遺失由另一位管理者「重設驗證」。
- **密碼**：至少 12 個字，要有英文字母和數字。
- **防止搶註**：成員第一次加入名單時，若這個 Email 已有登入帳號，必須設新密碼，並登出所有裝置、清掉既有驗證器；停用或移除成員時一併登出所有裝置。
- **只在官網開放**：GitHub Pages 備份站與被 iframe 嵌入時不顯示登入；Vercel 對 /admin 加上禁止嵌入、不快取、不帶來源、不收錄的回應標頭。後端 CORS 只接受官網與 Vercel 預覽網域。
- **閒置登出**：30 分鐘沒有操作自動登出。
- **最小權限**：私有 schema `rinan_admin` 開了 RLS 且沒有任何政策，前端角色讀不到；只有 Edge Function 以伺服器身分存取，並寫入操作紀錄。

## 驗證（本機）

- `npm run build:pages`、`npm run test:pages`（新增 /admin 不收錄、不進 sitemap、其他頁不連過去的測試）通過。
- 以 Playwright 搭配假後端回應，確認全部 12 面牆、只給牆 3／7／11 的檢視者、編輯資料、成員與權限畫面可正常顯示，桌機與手機無瀏覽器錯誤。
- Apps Script 以假試算表測試：輸出不含姓名、電話與贊助人；金鑰不對時拒絕。

## 待使用者

1. 在「日南稻站 數據牆｜12 面牆工作表」的 Apps Script 新增 AdminData.gs（含金鑰的版本由 Claude 在對話中提供），部署成網頁應用程式（執行身分：我；存取：任何人），把 /exec 網址貼到 /admin 的「成員與權限 → 試算表資料接口」。
2. 用既有的預約後台管理帳號登入（第一次要設定兩步驟驗證），新增夥伴並設定角色與牆面。

## 2026-12-11 補記：牆 1 累積人次

- 計法已定：累積人次＝植生牆互動（LINE 互動次數＋現場平板次數）＋來訪流水帳人數（工作表 W01_累積人次 第 34–58 列，排除工作人員與線上）。
- 試算表 W01：C6＝C11＋C12；C11 是植生牆快照，C12＝流水帳合計。
- 後台：Apps Script 接口多了 `w01_sheet`（W01 A6:H12 指標區），函式 `rinan-admin` 把植生牆換成資料庫即時值再相加。
- 上線時要一起做：重新部署 `rinan-admin`（本分支的 index.ts，verify_jwt 維持關閉），並請管理者重新貼上 AdminData.gs。

## 2026-12-11 補記：牆 2 日曆接場地預約

- 日曆＝已記錄的活動＋場地預約系統的公開行事曆 `public.booking_calendar`（與 /booking 同一個函式）：只有日期、時段、空間、狀態（已借出／審核中），活動名稱只在借用者勾選公開（public_title）時才有；姓名、電話、Email、單位都不讀。
- 範圍：兩個月前的 1 號起約 200 天；同一時段借多個空間合併成一筆（例：室內＋戶外）。日曆可切換月份，預設本月。
- 數據牆（Claude 頁面）經 Supabase 連接讀；後台由函式 `rinan-admin` 直接讀，上線時一併重新部署。

## 2026-12-22 補記：全部牆改讀工作表

- 工作表新增「數據牆輸出」（全部公式，彙整 W01 至 W12）與「連動_工作規劃」（收支帳目、合作資料庫，只取品項、金額與狀態）。儀表板與後台都讀「數據牆輸出」；讀不到時改用資料庫裡的整理檔。
- Apps Script 接口：`w01_sheet` 改為 `wall_sheet`，管理者要重新貼上 AdminData.gs 並重新部署。
- 函式 `rinan-admin`：依牆別權限過濾 `wall_sheet` 的每一列，另加 `station_live`（植生牆、植栽、兌換看板的總數）。
- 後台畫面由儀表板程式產生，新增「各里地點與住宿」「支出分類」，年表改成全寬。
- 上線順序：部署 `rinan-admin`（verify_jwt 維持關閉）→ 合併本分支 → 管理者更新 Apps Script 並貼上 /exec 網址。
