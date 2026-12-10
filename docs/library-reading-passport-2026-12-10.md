# 書架、借閱與閱讀護照整合

日期：2026-12-10（Asia/Taipei）。本次依使用者授權，將原先分開的公開書架與正式借閱接成同一個流程，並加入讀者自行蓋章的閱讀護照。

本文件保留第一輪整合紀錄。同日後續介面先改為[套色小工坊](library-woodblock-print-studio-2026-12-10.md)，再依使用者決定採用「借書選紙蓋書名，還書後同紙套印植物與風景」。現行流程、資料契約與測試以[一張紙，一段閱讀](library-continuous-reading-art-2026-12-10.md)為準；下方 3D 圓章段落為初版歷史。

## 入口與操作

- 公開書架：`/books/index.html`，預設顯示現在可借的書；保留搜尋、分類、隨機選書及每次 12 本的逐批展開。
- 書卡「借這本書」：`/library/?book=book-NNN`。登入後帶入該書，仍需核對實體書並確認借出，點連結本身不建立借閱。
- 我的借閱：`/library/?view=loans`。以有書封的借閱小卡呈現書名、作者、借出日與還書日。
- 閱讀護照：`/library/?view=passport`。包含可以蓋章、收藏章與閱讀旅程；必須通過原有會員驗證，僅顯示自己的紀錄。
- LINE 回跳和手機驗證均保留原本的書籍／護照目的地。LIFF 初始化前不改寫 callback URL。

## 一份館藏與一致的數字

正式館藏與庫存以 D1 的 `books`、尚未歸還的 `loans` 及既有館藏政策為準。`catalog.mjs` 的同一個查詢與序列化，提供公開 `/api/catalog`、會員 `/api/books`，以及相容的 `/api/shelf-status`。

| 顯示數值 | 定義 |
| --- | --- |
| 館藏書目，單位「種」 | D1 書目總數，包括暫停外借的書目 |
| 現在可借，單位「冊」 | 目前政策允許外借的剩餘實體冊數 |
| 借閱中，單位「冊」 | 尚未歸還的借閱紀錄總數 |
| 借過幾本 | 本人曾借閱的不同 book ID 數；同一本借兩次仍算一本 |
| 點收歸還 | 本人已歸還且有工作人員實體點收紀錄的次數 |
| 收藏紀念章 | 本人在資料庫實際存好的章數 |

公開書架與借閱頁的概況使用同一組「種／冊」口徑。分類、出版社、種書人與介紹仍可由書籍內容檔補充；庫存與是否可借不從這些資訊推算。D1 新增的書可直接出現；內容檔有但 D1 未同步的書會標記「未同步」，不納入可借總數。

成功借出、點收及館藏政策變更後立即重新讀取。其他開啟的分頁收到不含個資的 `library:circulation-updated` 訊號後刷新；公開書架與讀者介面在可見時每 30 秒、重新取得焦點／可見時更新。管理介面保留每 60 秒更新，核對清單或送出期間不打斷操作。這是事件通知加輪詢，不是跨裝置 WebSocket 推送；同一時間的真實借閱仍由後端原子庫存檢查決定。

書架 API 失敗不顯示假零、假可借。公開頁將即時數值顯示為 `—`，保留書籍介紹並停用借書；讀者頁標示資料待更新、停止選書，確認借閱前會再取得完整館藏快照。

## 讀者自己蓋章

借好一本書後，可從成功收據直接進入該次借閱的蓋章視窗。稻穗、溪流、鐵道是活動圖案，官方 LOGO 另使用原始圓形圖檔，沒有重繪。

3D 場景使用延後載入的 Three.js，呈現木質握柄、厚章底、紙張、光線與柔和陰影。讀者選章後按下按鈕，印章下壓、回彈；不要求拖曳或精準手勢。只有後端保存成功，或重讀查到已保存的章，才顯示收藏完成。WebGL 不可用、模組載入失敗或系統要求減少動態效果時，改用完整可操作的靜態畫面；也可手動切換。

每筆借閱最多一枚借書紀念章、一枚歸還紀念章。讀者可跳過或日後補蓋，不設定連續打卡、名次或失去獎勵的壓力。補蓋時同時保存真正的借出／點收時間 `eventAt` 與本次蓋章時間 `stampedAt`。

**還書時，把書交給工作人員。等他確認收到，這本書就還好了。** 歸還紀念章只有在這個點收事實成立後才能領取；蓋章不改庫存，不替代點收，也不代表讀完一本書。舊資料若只有歸還日期而沒有實體點收紀錄，仍呈現原歷程，但不自動捏造歸還章資格。

## 心理學與無障礙的取捨

設計參考 Ryan 與 Deci 的自我決定理論：提供可選擇的章樣和時間，支持自主；讓操作與回饋清楚可理解，支持勝任感；以真實書籍、在地圖案與借還往返建立與場域的連結。這是設計依據，不宣稱已驗證提高閱讀量或形成習慣的百分比。

- 研究原文：[Self-Determination Theory and the Facilitation of Intrinsic Motivation, Social Development, and Well-Being](https://selfdeterminationtheory.org/SDT/documents/2000_RyanDeci_SDT.pdf)（Ryan & Deci, 2000）。
- 動態偏好：[W3C Understanding Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)。
- 對話框：[W3C Modal Dialog Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)。

介面支援鍵盤操作、原生 modal 與回焦、Escape／遮罩關閉、清楚的大按鈕，並實測 320、390、1440 像素。時間線只稱為借還足跡；不將借過、還過轉換成「已讀完」。

## 保存與發布

新增表只有 `library_passport_stamps`，主鍵為 `(loan_id, kind)`。身份與資格在同一個原子 INSERT…SELECT 中確認，並以衝突忽略處理多次點擊。資料依附原 loan；會員正式整合時會跟著既有借閱紀錄保留。公開館藏無會員或集章個資。

先發布相容的後端與表，驗證後再發布前端。`passport-v1` 僅建立這張經核對的新表；已有且定義吻合時只查詢，不修改其他表。正式 push workflow 明確選擇這項增量；手動 dispatch 與發布程式本身仍預設 `none`，缺表或不相容時在 Worker 上傳前停止。沿用原 LINE、郵件、報表金鑰及排程。

借閱監控與既有 Google 試算表仍讀取同一份真實借還資料；本次未改動提醒授權、寄信、推播或 Apps Script 排程。閱讀護照有獨立的會員私密端點，不把收藏章塞進原本具有嚴格欄位契約的借閱報表。

## 驗證與重跑

- `node --test library/backend/*.test.mjs`：50 項通過，包含真實 workerd／D1、多人搶最後一冊、並發章、本人資格、工作人員點收、帳戶整合、schema 與部署保護。
- `node --experimental-strip-types --test tests/books-catalog.test.mjs tests/library-circulation.test.mjs`：共 19 項通過，驗證同源庫存、失敗狀態與完整記憶體借還集章。
- `npm run build:pages` 與 `npm run test:pages`：正式 build、型別、靜態導覽與個人頁不索引檢查。
- `tests/browser-books-catalog.mjs`：公開書架、手機篩選、資料錯誤與更新事件；只使用本地 mock API。
- `tests/browser-library-integration.mjs`：在 `/library/review/` 練習介面走完借書、借書章、工作人員點收、歸還章、收藏與歷程。
- `tests/browser-reading-passport.mjs`：真 WebGL、StrictMode、對話框、鍵盤、低動態偏好、重試與逾時查證等 9 項護照互動；設定見 `tests/passport-ui/README.md`。
- `tests/browser-library-entry.mjs`：手機書籍連結不等待 LINE SDK；較舊背景回應不能覆寫確認頁最新庫存。兩項均以正式 `LibraryReader` 與假 API 驗證，沒有借閱寫入。

瀏覽器測試可透過 `PLAYWRIGHT_MODULE`、`CHROMIUM_PATH` 或 `SPARTICUZ_MODULE` 指定本地測試 runtime。整合測試設 `LIBRARY_REVIEW_START=1` 可在同一進程啟動 Next dev。練習頁只在 preview 或明確 `LIBRARY_UX_PREVIEW=true` 時可用，正式環境不開放示範會員與測試紀錄。所有驗證均未建立正式借還、發送郵件或 LINE。
