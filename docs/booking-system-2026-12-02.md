# 場地預約系統｜2026-12-02

> **2026-12-02 狀態：測試版，不公開。** 頁面只部署在 `https://www.rinancommons.com/booking/test/`（`/booking/test/sop/`、`/booking/test/admin/`、`/booking/test/review/`），全部 `noindex, nofollow`，不在主選單、手機選單、頁尾、到訪頁與 sitemap；`/booking/` 本身為 404。`tests/pages.test.mjs` 會檢查這些條件。Gmail 信件連結以 `rinan_booking.config.site_url`（現為 `https://www.rinancommons.com/booking/test`）為基底，見 `supabase/booking/002_booking_test_path.sql`。正式上架：把 `app/booking/test/` 搬回 `app/booking/`、恢復入口與收錄、把 `site_url` 改成 `https://www.rinancommons.com/booking`。以下為原始設計紀錄（路徑以 /booking/ 表示）。

> **2026-12-08 介面改版：五步驟簡易版。** 申請人頁 `/booking/test/` 改成一個畫面只問一件事：① 借哪裡（室內／戶外／兩個都要）→ ② 哪一天（最快可借的 6 天＋月曆）→ ③ 幾點開始、用多久（只列可借時間，滿的顯示「有人借了」）→ ④ 做什麼（8 個圖示）、幾個人、名稱可不填 → ⑤ 名字、電話、Email、同意 → 確認頁（每項可「改」）→ 送出得到預約號碼（可複製）。一次預約＝同一天連續一段時間；拿掉一句話預約、預約籃、單位、公開名稱勾選（後台新增活動仍可用一句話）。查詢／取消改成右上角入口，`#lookup` 直接開啟。借場地與借書頁面不顯示浮動問答（`app/ambient-tools.tsx`）。資料庫與 API 不變。

> **2026-12-09 說明頁簡化。** `/booking/test/sop/` 改成給申請人的「借場地說明」：五個步驟（各一句話）、然後呢、要記得的事 6 條（數字讀資料庫設定）、常見問題 6 題、開始借場地按鈕。拿掉即時統計、系統架構、管理者流程與設定；管理者操作說明搬到 `/booking/test/admin/` 最下方（可展開）。

> **2026-12-09 號碼與查詢。** 預約號碼改成流水號（sequence `rinan_booking.request_no`，從 1001 開始；舊的 RN 格式號碼照常可查）。查詢改兩種：①「我有預約號碼」只輸入號碼→ `booking_status`（只回傳狀態、時間、空間、類型，不含個資；取消仍需 Email 或電話）；②「我沒有號碼」手機＋Email 都對→ `booking_find` 列出最多 20 筆並可直接取消。號碼輸入容錯（空白、#、全形數字）。活動名稱改為必填（第 4 步最上方）。見 `supabase/booking/003_simple_numbers_and_lookup.sql`（migration `rinan_booking_simple_numbers_and_lookup`）。

> **2026-12-09 空間細節與照片。** `rinan_booking.spaces` 新增 `details` jsonb（seats、seats_text、extra_text、gear、photos），`booking_config` 一併回傳；室內 capacity 改為 100（加租椅子上限），平常座位 30–45 人。第 1 步改成有實景照片的空間卡片；第 4 步人數超過平常座位會提醒要租椅子。照片沿用網站已公開的 `/images/commons-interior-800.webp`、`/exhibit/panels.webp`、`/images/commons-exterior-800.webp`。見 `supabase/booking/004_space_details.sql`。

> **2026-12-09 實景照片輪播。** 第 1 步空間卡片的照片改成左右滑動輪播（`app/booking/test/carousel.tsx`）：手機露出下一張的邊緣提示可以滑，旁邊有上一張／下一張按鈕、「n / N」張數、圓點，鍵盤左右鍵也能切換；手機載 640px、桌機載 1280px。新增稻站提供的 6 張照片於 `public/images/booking/`（已去除 EXIF／GPS，列入 `content/public-image-allowlist.json`）：室內 4 張（大廳、放映、長椅、沙發區）＋原有 2 張；戶外 2 張（車站旁活動、團體）＋原有 1 張。照片清單存在資料庫 `rinan_booking.spaces.details.photos`，要換順序或拿掉一張只要改那個陣列。見 `supabase/booking/005_space_photos.sql`。

> **2026-12-09 管理後台簡易版。** `/booking/test/admin/` 改成和申請頁同一套大按鈕介面，分四個分頁：📬 等你確認（最早送出的在最上面；每筆一張卡：日期用「下午 2 點 到 下午 5 點」的說法、人數超過平常座位會提醒加椅子、一鍵打電話／寫信、可寫給申請人的話、「寄信告訴申請人結果」勾選；婉拒與取消要再按一次確認；全部處理完時列出接下來的活動）、📅 行事曆（點日期看那天的安排，「在這天排一個活動」直接帶入日期；下方「放進 Google 日曆」顯示訂閱網址與三步驟說明）、➕ 排活動（一句話幫我填、活動名稱必填、地方／時間／類型都用按鈕選，聯絡資料收在「更多資料」；送出後跳到行事曆那一天）、🗂️ 全部紀錄（搜尋名稱／號碼／聯絡人／電話，還沒到的／已經過了／全部時間，狀態篩選）。有通知信沒寄出去時，分頁上方會提醒並可直接重寄。RPC 與資料庫皆未變動。空間與活動類型的圖示改放 `app/booking/test/lib/space.ts`（`SPACE_ICON`、`CATEGORY_LOOK`、`look`），申請頁與後台共用。後台頁下方的操作說明改成 8 個可展開的問答（確認申請、排自己的活動、取消或改成核准、Google 日曆、活動前後、啟用 Gmail、新增管理者與忘記密碼、調整規則）。

> **2026-12-09 拿掉有兒童臉部的照片。** 使用者確認後，空間照片輪播拿掉室內放映（`indoor-screening`）和戶外團體大合照（`outdoor-group`）兩張：先套用 migration `rinan_booking_remove_child_photos`（`supabase/booking/006_remove_child_photos.sql`，以 src 篩掉，其他照片與順序不變），再從 `public/images/booking/` 刪除 640／1280 檔案並移出 `content/public-image-allowlist.json`。現在室內 5 張、戶外 2 張。注意：repo 是公開的，舊版檔案仍留在 git 歷史（commit `8cd6f7c`）。

> **2026-12-09 照片恢復。** 使用者決定照片都保留：`public/images/booking/` 的 4 個檔案與公開圖片清單已還原，資料庫套用 migration `rinan_booking_restore_space_photos`（`supabase/booking/007_restore_space_photos.sql`），照片清單恢復成 005 的內容與順序（室內 6 張、戶外 3 張）。

> **2026-12-09 戶外照片少一張。** 使用者要求戶外休憩區的輪播拿掉「木棧板平台、長椅和樹」那張（`/images/commons-exterior-800.webp`），資料庫套用 migration `rinan_booking_remove_outdoor_deck_photo`（`supabase/booking/008_remove_outdoor_deck_photo.sql`），現在室內 6 張、戶外 2 張。這張照片首頁也有用，所以檔案保留不刪。

> **2026-12-10 公開的場地行事曆。** 借場地頁第一個畫面下方加上「📅 場地行事曆」（`app/booking/test/shared-calendar.tsx`，整理邏輯在 `lib/agenda.ts`，測試 `tests/booking-calendar.test.mjs`），上方有「看場地行事曆」連結，網址加 `#calendar` 可以直接打開。資料來源仍是 `booking_calendar`：只有空間、時間、狀態，核准且 `public_title = true` 才附活動名稱；名字、電話、Email、單位、留言都不在公開資料裡。已核准（已借出）和審核中的時段在選時間時鎖住並標示原因，下面列出這一天已經有人借的時間；資料庫的 `slots_no_overlap` 排他限制本來就擋重複借用。申請表在活動名稱旁說明「核准後會公開在場地行事曆」，送出時 `public_title = true`；說明頁新增一條規則。管理後台每筆預約可切換「改成公開／改成不公開」，用新的 `booking_admin_set_public_title`（migration `rinan_booking_public_calendar_titles`，`supabase/booking/009_public_calendar_titles.sql`）。這版以前送出的 2 筆已核准預約維持不公開名稱，要公開請在後台逐筆切換。

> **2026-12-11 正式上架與「租借服務」。** 頁面從 `app/booking/test/` 搬到 `app/booking/`，網址改為 `https://www.rinancommons.com/booking/`（`/booking/sop/`、`/booking/admin/`、`/booking/review/`）；借場地頁與說明頁改為可收錄並加 canonical，後台與審核頁維持 `noindex`。`next.config.ts` 把 `/booking/test/*` 轉到 `/booking/*`（307，查詢參數保留），已寄出的舊審核信連結仍可用；GitHub Pages 靜態版沒有轉址。資料庫 `site_url` 改為 `/booking`（migration `rinan_booking_launch_site_url`，`supabase/booking/010_booking_launch_site_url.sql`），repo 內 Edge Function `rinan-booking` 的備用網址也改成 `/booking`（只在 `site_url` 沒設定時才用到；線上 v6 尚未重新部署，下次部署時一起更新）。官網導覽新增「租借服務」：桌機是下拉（滑過或鍵盤聚焦展開）列出「借書｜稻站書架 `/books/index.html`」和「借場地 `/booking/`」，手機選單是租借服務加兩個子項目，頁尾也有連結；新增入口頁 `/rental/`（`app/rental/`），兩張卡片分別連到稻站書架、借書・我的借閱（`/library/`）、開始借場地、場地行事曆、借場地說明。sitemap 加入 `/rental/`、`/booking/`、`/booking/sop/`；交通資訊「須預約」加上線上借場地連結；手機選單打開時暫時收起到站互動小卡，選單底部才點得到。說明頁問答「別人看得到我的名字嗎？」改成說明行事曆只公開時間、地方和活動名稱。修改前備份分支 `backup/pre-booking-launch-2026-12-11`。

主網站原生新增場地預約：`/booking/`（預約）、`/booking/sop/`（流程與規則）、`/booking/admin/`（管理後台，noindex）、`/booking/review/`（Gmail 審核連結，noindex）。行事曆互動沿用「日南稻站 元件展示牆」01 日曆（彈簧滑動選取、事件圓點、今天外圈、等寬數字），色彩改用主站 token。

## 架構

| 層 | 內容 | 位置 |
|---|---|---|
| 靜態頁面 | Next.js 頁面，Vercel（www.rinancommons.com）與 GitHub Pages 靜態匯出都能運作 | `app/booking/**` |
| 瀏覽器 | 一句話解析（純規則，不送資料）；月曆、時段格、表單 | `app/booking/lib/nl-parse.ts`、`booking-app.tsx` |
| 資料庫 | Supabase 專案 `oikecalsogotyqtbivhw`，私有 schema `rinan_booking`；網站只能呼叫 `public.booking_*` 函式 | `supabase/booking/001_booking_schema.sql` |
| 寄信 | Edge Function `rinan-booking`（verify_jwt=false），pg_net 在交易提交後呼叫；Gmail SMTP 465 | `supabase/functions/rinan-booking/index.ts` |
| 審核 | Gmail 信內簽章連結（21 天）或管理後台；核准／婉拒自動寄信給申請人 | `app/booking/review/`、`app/booking/admin/` |
| 行事曆訂閱 | Edge Function `GET ?feed=<私密金鑰>` 輸出 iCal，可在 Google 日曆以網址訂閱 | 後台「通知與訂閱」 |

### 資料規則
- `slots` 以 `exclude using gist (space_id with =, tstzrange with &&) where (active)` 防止同一空間重疊；審核中與已核准都會佔住時段，婉拒／取消即釋出。
- 公開行事曆 `booking_calendar` 只回傳空間、時間、狀態；活動名稱需申請人同意且已核准才顯示。
- 線上申請：開放時間內、整點、48 小時前、120 天內、單筆最多 8 段；同一 Email／電話 24 小時內最多 3 筆待審；honeypot 與 2.5 秒最短填寫時間。
- 管理者（`rinan_booking.admins` 內的 Supabase Auth 帳號）建立的活動直接核准、不受開放時間限制、不寄審核信。
- 預設空間：室內空間 30 人、戶外休憩區 60 人；可預約時間每天 09:00–22:00。皆可在資料表直接修改，前端即時套用。

## 上線前需要使用者完成
1. **Gmail 應用程式密碼**：rinancommons@gmail.com 開啟兩步驟驗證 → 建立應用程式密碼 → Supabase Edge Functions Secrets 設定 `GMAIL_APP_PASSWORD`。未設定前，通知信會在後台顯示「寄送失敗」，設定後按「重寄」即可。
2. **管理者帳號**：目前 `rinancommons@rinancommons.com`（既有叫號系統帳號）與 `rinancommons@gmail.com` 在管理名單；後者需在 Supabase Auth 建立帳號才能登入。
3. **確認規則文字**：開放時間、48 小時、容量、取消方式、個資說明為系統預設，請依營運決定調整。

## 驗證紀錄
- SQL（以 anon／authenticated 角色模擬）：私有資料表與管理／服務函式對 anon 皆拒絕；送出、撞期阻擋、查詢、核准、管理者直接建立、非管理者拒絕、申請人取消並釋出時段皆通過（交易回滾）。
- Edge Function：健康檢查 200、未知通知略過、偽造審核 token 拒絕、錯誤訂閱金鑰 404。
- 端到端：實際送出一筆測試預約 → pg_net 觸發函式 → 產生寄給 rinancommons@gmail.com 的信件 → 因尚未設定 Gmail 密碼記錄為失敗（預期）；測試資料已刪除。
- 前端：`npm run test:booking`（9 項一句話解析）、`build:pages` + `test:pages`（14 項）、`test:content`、`test:plants`、`next build` 通過。
- 瀏覽器（Playwright，Supabase 以模擬回應）：一句話帶入、撞期時只選可用時段、表單驗證、送出成功、查詢、SOP 互動流程、後台待審／行事曆／新增衝突提示、審核頁；1440／390／375 寬度無水平溢出、無主控台錯誤。
- 未做：實體手機觸控測試；真實 Gmail 寄送（待密碼）。

## 其他
- `tests/pages.test.mjs` 排除獨立的 `/reading/` 頁（與 `/books/`、`/maps/` 相同處理）；此頁自 a12f3f2 起讓 GitHub Pages 工作流失敗。
- 頁面路由數 19 → 23；主選單與手機選單在「交通資訊」後加入「場地預約」。
