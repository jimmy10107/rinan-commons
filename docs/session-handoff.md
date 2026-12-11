# 網站工作交接｜2026-09-10

Goal: 研究三個參考網站，整合優點，更新 jimmy10107/rinan-commons 與內容資料庫。
Owner: Codex；最終品牌與發布內容負責人為使用者。
Deadline: 本回合交付。
Checkpoint: 基線與參考檢視 → SQLite 與頁面改版 → 建置檢查 → GitHub 提交與部署驗證。
Definition of Done: GitHub 程式可建置、公開內容從資料庫產生、原路徑可用、GitHub Pages 部署成功；原 ChatGPT Site 不被改動。

Completed: 研究三站的內容及首頁畫面；建立 8 頁；資料種子、schema、發布快照；修正 GitHub base path；補充來源、sitemap 及可存取性樣式。
Decisions: 主句「在往返之間，認識日南。」；GitHub Pages 公開；SQLite 為建置時內容庫；不綁定原 Sites D1；未確認名單不進前台。
Evidence: docs/website-redesign-2026-09-10.md、tests/content.test.mjs、tests/pages.test.mjs、Git commit 與 Actions 結果。
Open questions: 正式報名表單、營業時間、最終卡司與攤商；是否另設有登入權限的雲端後台。
Relevant files: content/seed.sql、db/migrations/0001_content.sql、scripts/build-content.mjs、app/commons.css、app/content.ts。
Risk: draft 在公開 GitHub 中不保密；目前沒有即時雲端寫入能力；未做新版瀏覽器互動及手機實機 QA。
Next actions: 正式資訊補入 seed.sql；如需雲端 CMS，另取得獨立後端服務並測試權限後再發布。

## 發布驗證完成

- 部署版本：b774649c705853e4faba1b17e14ffbabbbe568c3。
- GitHub Actions：https://github.com/jimmy10107/rinan-commons/actions/runs/34433630119；build、deploy 皆 success。
- 正式首頁、地方筆記、活動、展覽、到訪頁皆 HTTP 200，且包含新版對應內容。
- 本機與 CI 通過 SQLite 3 項測試、靜態輸出 3 項測試及 TypeScript 建置。
- 未執行新版瀏覽器互動／手機實機驗收；不將 HTTP 檢查視為視覺 QA。
- 本節僅更新交接紀錄，不改動網站程式。

## 2026-09-17 手機閱讀與私人素材

- 改版前備份：backup/pre-mobile-refresh-2026-09-17，指向 dba66745eaab192f8a4cd984b4b93b47f9dc5ebd。
- 新版：2164cc7fce856e5f73010089f7e262e3e88dbedb；Actions 35202356149 completed/success。
- 正式首頁已確認使用 800px WebP，桌面無橫向溢出；活動切到10/25及在地資訊後可瀏覽器返回；地圖 iframe 開啟前0、開啟後1、收起後0；九里圖層載入成功。
- 搜尋以實際鍵盤輸入確認0筆空狀態，清除可回復2筆。瀏覽器 fill 操作未觸發React更新，未將此工具特性誤判為網站故障。
- 完成：私人照片資料庫（19張原圖／20來源）與搜尋目錄保存；公開repo未包含任何新上傳照片、縮圖或私人索引。
- 阻塞：私人雲端媒體API未連接服務帳號，尚未啟用遠端登入/下載ACL/簽名網址。新照片未上架。
- 限制：此雲端瀏覽器無viewport resize，未做手機實機驗收。不把CSS設計及桌面測試等同實機觸控結果。
- 詳細研究／安全邊界／後續方案：docs/mobile-refresh-2026-09-17.md。

## 2026-09-17 私人雲端服務準備

- media-service/ 新增獨立 Worker、D1 schema、Access JWT 驗證、管理頁與原圖/展示圖分離。
- 7 項本機測試通過，涵蓋錯誤/偽造/過期 token、擁有者、發布/撤回、跨站寫入、原圖路徑隔離。R2 使用 stub，並非雲端驗收。
- 19 張照片已產生本機私密匯入組（原圖、3 種 WebP、SQL），全部 draft；匯入資料被 gitignore 排除，未上傳。原始資料庫已有獨立保存。
- 待接通擁有者 Cloudflare 帳號、私人 R2、D1、Access 及媒體網域後才能部署，完成實際未登入與撤回測試後才接入公開網站。
- 部署操作與權限界線：media-service/README.md。

## 2026-09-17 到站敘事修訂

- 修改前備份 backup/pre-arrival-copy-2026-09-17 指向 1680aea4d373744b69910d8454f33d11cf7eba53。
- 首頁手機主句置前；副句改為「車站旁，一個可以停下來休息的地方！」；保留關於我們按鈕及三個入口。
- 關於頁與地方筆記補述守橋營房、軍方禁區到公共空間的轉變。依使用者本回合確認，並核對既有《日南稻站_設計需求文件》之守橋兵營描述，不新增年代、部隊或橋名。
- 四項空間用途描述皆不超過20字，SQL來源同步更新。
- 下一站日南加入原創SVG火車圖與推薦搭車的小字，位於導航之前；九里地圖維持到訪頁最下方，首頁快速入口不再強調地圖。
- 走傱日南頁、報名區與活動資料不改，待新版landing page準備好再串接。

## 2026-09-19 地圖預設展開與置頂

- 依使用者最新指示，到訪頁九里地圖移至頁首導覽下方、火車與交通介紹之前，取代先前地圖置底安排。
- MapExplorer 初始展開並載入 iframe；保留收起、重新開啟及另開大地圖。同步修正載入說明與上下方導航文字。
- 修改前已備份 backup/pre-map-first-2026-09-19。僅更新 GitHub Pages。

## 2026-09-19 九里地圖與到訪交通拆頁

- 備份 backup/pre-map-visit-split-2026-09-19；新增 /explore/ 九里互動地圖，/visit/ 保留到訪交通及周邊導航。
- 地圖頁預設展開；到訪頁不再載入地圖 iframe。既有 /maps/ 全頁地圖保留。
- 桌面、手機及頁尾加入兩個入口，兩頁互有切換頁籤及目前頁面狀態；sitemap 同步。
- 靜態建置與九路由連結檢查通過，確認地圖頁展開、交通頁無 iframe、地址導航保留。

## 2026-09-19 移除重複頁內導覽

- 頂端九里互動地圖與到訪交通入口保留，移除兩個頁面內容上方的重複切換列。
- /visit/ 首個內容為下一站日南、火車插畫與交通；不嵌入九里地圖。/explore/ 才嵌入地圖。
- 修改前備份 backup/pre-nav-dedup-2026-09-19。

## 2026-09-20 植物近觀室

- 使用者授權整合植物資產並直接部署 GitHub 官網；新增 /plants/，桌面、手機與頁尾選單同步。
- 六種植物、30 生長狀態、6 器官特寫及精細選項，共 42 個壓縮 GLB；29 張署名參考圖。
- 先呈現預覽，點選才載入 3D；單一模型、可取消下載、離屏／靜止停止繪製，手機可調細節與下載 GLB。
- 基線 08097b43e16e24692cb992caee556c2fc557c718；更新前已保留 backup/pre-plants-2026-09-20 備份。
- 實作與限制：docs/plants-2026-09-20.md。瀏覽器模擬與截圖：docs/qa/plants。既有私人媒體檢查保留。

- 應用提交：d34126d2a4864da42eabb10f24b39c87925e4b21。GitHub Actions 35492784709 建置、測試與部署全部成功。
- 正式網址：https://jimmy10107.github.io/rinan-commons/plants/ 。2026-09-20 正式站手機選單、芋頭／水稻／臺灣欒樹模型載入通過，無瀏覽器錯誤。
- 全部 42 模型於本機瀏覽器驗證；360–1440px 無橫向溢出。慢網路模擬 LCP 924ms、CLS 0、初始傳輸 264836 bytes、零 GLB 請求；實機速度仍依裝置與網路而異。
- 正式驗證紀錄：docs/qa/plants/live-report.json；本機及正式站皆以 Chromium 驗證，尚無實體 iOS／Android 裝置測試。

## 日南植物形態室 v3｜使用者最新調整

- 基線 5b206058；最新指示改名、第一版三欄布局、進入即 3D、逐級提升細節與官網跨頁預載。
- 本次修改與限制見 docs/plants-morphology-v3.md；舊版首次零 GLB 策略已被取代。
- 預載只處理約 1.16 MB 的六份輕量模型，尊重省流量與使用者當前操作，不在其他頁建立 3D 場景。
- 應用提交 251942b7f702dabbb92e55cacdd49c0c8940d2c4，GitHub Actions 35508601131 建置、測試及部署成功。
- 正式站手機選單、自動輕量 3D、細緻模型、特寫放大精細模型依序載入通過，無瀏覽器錯誤。結果見 docs/qa/plants-v3/live-report.json。
- 發布前已承接 c88aeb47 的市集 11 組公開名單與測試修正。

## 植物形態室 v4｜先看影格再操作

- 使用者回饋 v3 太慢，改為 SVG 五段生長動畫約 6.5 秒，並行準備同植物的五個輕量 3D；可略過動畫或直接選階段。
- 解析後模型快取與延後精細下載取代先前每次切換都再解析／自動加載細緻模型。保留全部下載與特寫。
- 任務契約、來源、測試與速度限制見 docs/plants-lifecycle-v4.md；基線 575f2055。
- 六植物冷載入：首影格 376–762 ms；當前植物五個輕量階段 2210–5931 ms，測試條件與完整證據見 docs/qa/plants-v4/cold-network-report.json。

- 應用提交 65ae8138e7cb8327540172f1969af5528db1cb7c；GitHub Actions 35509663528 建置、測試與 Pages 部署成功。
- 2026-09-20 正式站手機選單、SVG 動畫、五階段預備及無新增下載切換、放大補細節全部通過；無瀏覽器錯誤、無水平溢出。證據 docs/qa/plants-v4/live-report.json 與 live-mobile.png。

## 植物形態室 v5｜放慢與交接

- Decision：依使用者新指示，五個生長姿態由 6.5 秒延長為 12 秒，每張 2.4 秒；影格淡化由 240ms 改為 700ms。
- Task：Owner Codex／Lead Digital & Data；期限本次交付；Checkpoint 修改→瀏覽器→正式部署；DoD 完整 12 秒、結尾 800ms 交叉淡化、保留操作與低動態偏好。
- 最後一張保留到實際模型完成渲染，再以 800ms 淡入 3D；重播重設到全株最後階段，避免動畫結尾跳回前次特寫或其他階段。略過則前往當前影格階段。
- 基線 ba0b2ad；沒有修改模型與下載素材。工作區原有的 casuarina_03.svg 修改未納入本次發布；靜態素材測試於隔離的發布基線驗證。
- Evidence：docs/qa/plants-v5/browser-report.json；舊版證據保留於 plants-v4。
- 發布提交 175ef188a66014599d22c84b63809ee3028414ab；Actions 35510030040 建置與部署成功。正式站實測 12026ms；交接中 SVG opacity 0.707、3D opacity 0.293，0.8s 過渡生效。手機、五階段快取切換、放大補细節通過，無瀏覽器錯誤。證據 docs/qa/plants-v5/live-report.json。

## 九里地圖介紹｜2026-09-20

- Decision：依使用者確認文字與「部署」指示，標題改為「從稻站出發，走進日南九里。」；加入稻站與地方生活的連結、慢慢認識日南段落，同步頁面 metadata 與頁尾。
- Owner Codex／Lead Digital & Data；Deadline 本次交付；Checkpoint 建置→手機版檢視→GitHub Pages；DoD 確認文字正式可見、手機無溢出、地圖可收合及另開。保留既有里界資料與地圖預設展開。
- 發布提交 ec00dc15ee49ff7fc79420cd5deb4802cae132aa；Actions 35511530677 成功。正式 /explore/ 已驗證確認文案、地圖收合、360／390／1440px 無溢出。

## 走傱日南 2026 正式活動網址｜2026-09-21

- Decision：主站原生新增 `/motion2026/`，正式對外網址為 `https://www.rinancommons.com/motion2026`；不使用跳轉或 iframe，原 `rinan-walk.jimmy10107.chatgpt.site` 保留為備援版本。
- 首頁公告、活動入口及主導覽統一改指向 `/motion2026/`；舊 `/walk/2026/` 暫時保留，避免既有連結失效。
- 活動頁使用獨立活動導覽與頁尾，不顯示主站的空間、策展入口。內容採正式公告版：活動流程、市集 20 席分配、護照玩法、11 處日南周邊導航及社群連結。
- 主站 metadata、robots 與 sitemap 的正式基準網址改為 `https://www.rinancommons.com`。
- 驗證：Vercel 型態 Next production build、GitHub Pages 靜態匯出與頁面連結測試通過。

## 2026-10-13 走傱市集介紹頁（隱藏預覽頁）

- 新增隱藏預覽頁 `/motion2026/market-preview/`：市集場地配置圖、23 攤位卡片（餐飲美食／市集攤位）、10 個攤商 FB／IG 連結、交通與設施；頁首頁尾沿用走傱日南活動頁樣式。
- 依使用者指示合併 main 以便在自有網域預覽；不加入任何選單、連結或 sitemap，robots 為 noindex, nofollow，既有頁面未改動。
- 修改前備份 backup/pre-market-preview-2026-10-13；開發分支 `preview/motion2026-market`。
- 正式上線：資料夾改名為 `market`、移除 robots 設定、加入 sitemap，再從活動頁加入連結；`tests/pages.test.mjs` 的預覽頁例外一併移除。
- 場地配置圖改用使用者提供的配置圖（public/images/motion2026-market-map.png，已列入圖片允許清單；圖上「輕便車」標示已依先前指示移除）。
- 本機 build:pages 與 test:pages／content／plants／media-service 全數通過；未做瀏覽器與手機實機視覺驗收。
- 內容來源：攤商報名表與攤位配置表。未填連結的攤位（御頂饌廚房、198茶苑、章魚小丸子）不放按鈕；部分攤位品項標示「待補」。

## 2026-10-17 地方筆記・人物故事

- 使用者要求公開三篇定稿及《人物故事集》全部照片，新增人物故事分類。
- Lead：Digital & Data。任務契約與來源：docs/people-stories-2026-10-17.md；Master Tracker WEB-13。
- 文字基線採本回合直接提供的版本；22 張照片依資料夾對應人物，展示圖逐一加入媒體允許清單。
- 網站 `www.rinancommons.com` 目前由 Vercel 隨 main 部署；GitHub Pages 工作流亦保留。

- 已完成發布：c53d7bf80f5acf7eadaab1b1b99625f027460bed；Vercel 與 GitHub Pages Actions 39026534418 成功。
- 正式站三篇全文、22 張照片、分類、搜尋與系列導覽均驗證；WEB-13 completed。入口 https://www.rinancommons.com/stories?category=people 。
- 手機單欄已實作但受測試環境限制未進行手機 viewport／實機視覺驗收，詳見任務紀錄。

## 2026-10-17 鐵道文史、空間日常與 SEO

- 依使用者要求參考官方社群，擴充既有兩篇，每篇三張圖；保留原網址與人物內容。來源／決策／驗證見 docs/journal-seo-2026-10-17.md；WEB-14。
- 原圖為既有公開文資影像與官方 IG 已發布圖文；無私有相簿資料。SEO 加入文章與麵包屑結構化資料、社群分享與 sitemap 更新日期。

- 已發布 736c8bac987cc703e393b2d617d0425f6bc9dd89；Vercel 成功，WEB-14 completed。正式站兩篇與六張圖片展示、目錄跳轉、分類與交叉導覽均確認。Google 實際收錄與手機視覺測試未驗證。

## WEB-026–068 與走傱活動同步｜2026-10-23 發布

- Decision：使用者確認「先存版本，再部署新網頁」。Owner Codex／Lead Digital & Data；Deadline 本次交付；Checkpoint 基線備份→`main`→建置部署→兩個站點公開頁驗證；DoD 保留舊版且首頁、活動、展覽、交通頁可讀，地址與節目同步。
- 基線 `f4aa28d84cf2a8e6bdd5c4f21e6c96e5a5319382` 保留在 `backup/pre-deploy-web026-068-2026-10-23`。review 版合入 `main` 後，第一次 Pages Actions `39870774772` 因植物頁導覽測試失敗；補回連結，修正提交 `74d26aa5350e90458d3dcdfaced5f7c985b8cecb`，第二次 Actions `39871021187` 成功。
- Evidence：本機 Pages 建置、頁面／植物／內容／媒體測試全通過；`www.rinancommons.com` 與 GitHub Pages 首頁、活動新舊網址、展覽及交通頁 HTTP 200 並核對關鍵文字。詳情見 `docs/web026-068-review-2026-10-23.md`。
- Risk／Next：尚需實體手機視覺與觸控驗收、6 號地址的 Google 導航 pin、紙本節目單專名逐項校對；照片本機 Windows 路徑沒有納入本次。根網域 LIFF、links 子網域與原 ChatGPT Site 未變動。
## 稻站實景、入口影音與人物故事排序｜2026-10-23

- Decision：使用者提供自行拍攝的外景及室內照，首頁、關於頁取代原本易與日南車站混淆的影像；照片只做輕微版面水平校正，保留紀實原貌。上線前基線 `489399d` 保存於 `backup/pre-entry-media-latest-2026-10-23`；排序前基線 `5f68562` 保存於 `backup/pre-people-first-2026-10-23`。
- 主題曲 `UjBET5cz8gE` 與形象影片 `_ydtsZWwZJk` 在單一可關閉的 YouTube 浮窗切換。影片嘗試靜音自動播放；瀏覽器或網路不保證自動開始。現有 YouTube 連結不能當作隱藏背景音軌；如要真正跨頁背景配樂，仍需提供有權使用的原始音訊檔與明確的播放同意設計。
- 原拍攝 JPEG 沒有放進公開 repo；只釋出六個允許清單中的壓縮 WebP 展示檔。公開網頁顯示的展示檔本質上仍可被訪客取得，不等於私人相簿。圖說只辨識稻站內外，不另列外部照片來源。
- 圖像生成校正曾測試，但生成結果可能改寫紀實場景細節，因此沒有將生成影像用於正式站；使用原照與 CSS 輕微水平修正。首頁、關於頁視覺確認實景。浮窗移至右下避免遮住首頁建築主體。
- 地方筆記總覽分類與文章、首頁預覽均將三篇人物故事排在前面，仍保留其餘文章與原網址。實作提交 `179e839`、浮窗修正 `5f68562`、排序 `d6d032a`；本機 Pages 建置與頁面、植物、內容、媒體服務測試通過。正式站／Pages 的後續部署與實機手機測試待確認。

## 2026-12-02 場地預約系統

- 新增 `/booking/`、`/booking/sop/`、`/booking/admin/`（noindex）、`/booking/review/`（noindex）；主選單、手機選單、頁尾、到訪頁與 sitemap 加入入口。
- 資料庫：Supabase `oikecalsogotyqtbivhw` 私有 schema `rinan_booking`（migration `rinan_booking_v1`、`rinan_booking_pg_net_schema`）；Edge Function `rinan-booking` 寄 Gmail、審核連結與 iCal 訂閱。
- 待使用者：設定 `GMAIL_APP_PASSWORD`；確認規則文字；需要時為 rinancommons@gmail.com 建立 Supabase Auth 帳號。
- 詳細架構、規則與驗證：docs/booking-system-2026-12-02.md。
- 2026-12-02 稍後：使用者決定預約系統先不上架主網站。修改前備份 `backup/pre-withdraw-booking-2026-12-02` 指向 `9306fdc`。main 移除 `app/booking/`、`tests/booking-nl.test.mjs`、選單／頁尾／到訪頁／sitemap 入口與 `test:booking`；程式碼保留在 `claude/booking-system` 分支。保留 `supabase/booking/`、`supabase/functions/rinan-booking/` 原始碼與 pages 測試對 `/reading/` 的排除。
- 2026-12-02 再更新：改為測試版部署在 `/booking/test/`（不公開）。修改前備份 `backup/pre-booking-test-2026-12-02` 指向 `299d089`。程式移到 `app/booking/test/`、全部 noindex、無任何站內入口與 sitemap；pages 測試新增「只在 /booking/test/ 且不公開」檢查；Edge Function 連結改以 config `site_url`（`/booking/test`）為基底（`002_booking_test_path.sql`）。
- 2026-12-08 預約頁改成五步驟簡易版（國小學生也能自己借）：`app/booking/test/booking-app.tsx` 重寫、樣式 `bk-easy-*`、SOP 申請流程與 FAQ 同步更新、`/booking` 頁面不顯示浮動問答。修改前備份 `backup/pre-easy-booking-2026-12-08` 指向 `98929d1`。資料庫與 Edge Function 不變。
- 2026-12-09 預約說明頁 `/booking/test/sop/` 改成國小學生看得懂的「借場地說明」，管理者操作說明搬到後台頁最下方；`sayTime`／`sayDate` 移到 `app/booking/test/lib/time.ts`。修改前備份 `backup/pre-easy-sop-2026-12-09` 指向 `b2e9690`。
- 2026-12-09 預約號碼改流水號（1001 起）、查詢分「有號碼／沒號碼（手機＋Email）」、活動名稱必填；資料庫 migration `rinan_booking_simple_numbers_and_lookup` 已套用並以 anon 角色在交易內驗證後回滾（流水號已重設回 1001）。修改前備份 `backup/pre-simple-lookup-2026-12-09` 指向 `cd5ba6c`。
- 2026-12-09 預約第 1 步加入空間實景照片、平常座位與加椅子人數、設備；migration `rinan_booking_space_details`（004）在前端部署後套用。修改前備份 `backup/pre-space-photos-2026-12-09` 指向 `aa22f49`。
- 2026-12-09 預約第 1 步照片改成左右滑動輪播（`app/booking/test/carousel.tsx`），新增室內 4 張、戶外 2 張實景照片（`public/images/booking/`）；migration `rinan_booking_space_photos`（005）在前端部署後套用。修改前備份 `backup/pre-space-carousel-2026-12-09` 指向 `c702b66`。
- 2026-12-09 管理後台 `/booking/test/admin/` 改成簡易版：四個分頁（等你確認／行事曆／排活動／全部紀錄）、大按鈕、白話時間、婉拒與取消需再確認、沒寄出的通知信置頂可重寄；操作說明改為 8 個可展開問答。RPC 與資料庫未變動。修改前備份 `backup/pre-easy-admin-2026-12-09` 指向 `290502b`。另：`290502b`（首頁改版）後 `tests/pages.test.mjs` 有 2 項仍找舊字「回顧活動的資訊」，GitHub Pages 工作流因此失敗，與預約無關、尚未修改。
- 2026-12-09 空間照片輪播拿掉兩張有兒童臉部的照片（室內放映、戶外團體大合照）：資料庫先套用 migration `rinan_booking_remove_child_photos`（006），再刪除 `public/images/booking/` 的 4 個檔案並移出公開圖片清單；室內剩 5 張、戶外 2 張。舊檔仍在公開 repo 的 git 歷史裡。修改前備份 `backup/pre-remove-child-photos-2026-12-09` 指向 `d38613b`。
- 2026-12-09 照片恢復：使用者決定照片都保留，還原 `5f6aebc` 刪掉的 4 個照片檔與公開圖片清單，資料庫套用 migration `rinan_booking_restore_space_photos`（007），室內 6 張、戶外 3 張。修改前備份 `backup/pre-restore-photos-2026-12-09` 指向 `b40aeb2`。
- 2026-12-09 戶外照片少一張：依使用者要求，戶外休憩區輪播拿掉 `/images/commons-exterior-800.webp`（木棧板平台、長椅和樹），資料庫套用 migration `rinan_booking_remove_outdoor_deck_photo`（008），現在室內 6 張、戶外 2 張；檔案首頁也在用，保留。修改前備份 `backup/pre-remove-outdoor-deck-photo-2026-12-09` 指向 `62faf14`。
- 2026-12-10 公開的場地行事曆：借場地頁第一個畫面下方新增場地行事曆（只顯示時間、地方、核准且公開的活動名稱，不含個資），已借出／審核中的時間鎖住並標示；申請表說明活動名稱會公開並送 `public_title = true`；後台可逐筆切換公開，新增 migration `rinan_booking_public_calendar_titles`（009）。修改前備份 `backup/pre-public-calendar-2026-12-09` 指向 `cc11f76`。
- 2026-12-11 場地預約正式上架：`app/booking/test/` 搬到 `app/booking/`，網址 `/booking/`（`/booking/test/*` 在 Vercel 轉址到 `/booking/*`，舊信連結可用）；借場地頁與說明頁可收錄，後台／審核頁 noindex；資料庫 `site_url` 改 `/booking`（migration 010）。官網導覽新增「租借服務」（桌機下拉、手機子項目、頁尾），底下是借書（稻站書架 `/books/index.html`）與借場地（`/booking/`），入口頁 `/rental/`；sitemap 加 `/rental/`、`/booking/`、`/booking/sop/`。修改前備份 `backup/pre-booking-launch-2026-12-11`。

## 2026-12-11 數據牆後台 /admin

- 新增 `www.rinancommons.com/admin`：登入（Supabase Auth，與預約後台共用帳號）後看日南稻站數據牆，依角色（管理者／編輯者／檢視者）與牆面分權限；可編輯手動資料、管理成員與試算表資料接口。不收錄、不放選單與 sitemap。
- 後端：Edge Function `rinan-admin`、私有 schema `rinan_admin`（migration `rinan_admin_v1`）。即時資料由試算表 Apps Script 接口提供（`supabase/admin/AdminData.gs`，repo 版不含金鑰）。
- 修改前備份 `backup/pre-admin-dashboard-2026-12-11`。詳見 docs/admin-dashboard-2026-12-11.md。
