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

## 驗證（本機）

- `npm run build:pages`、`npm run test:pages`（新增 /admin 不收錄、不進 sitemap、其他頁不連過去的測試）通過。
- 以 Playwright 搭配假後端回應，確認全部 12 面牆、只給牆 3／7／11 的檢視者、編輯資料、成員與權限畫面可正常顯示，桌機與手機無瀏覽器錯誤。
- Apps Script 以假試算表測試：輸出不含姓名、電話與贊助人；金鑰不對時拒絕。

## 待使用者

1. 在「日南稻站 數據牆｜12 面牆工作表」的 Apps Script 新增 AdminData.gs（含金鑰的版本由 Claude 在對話中提供），部署成網頁應用程式（執行身分：我；存取：任何人），把 /exec 網址貼到 /admin 的「成員與權限 → 試算表資料接口」。
2. 用 rinancommons@rinancommons.com 登入，新增夥伴並設定角色與牆面。
