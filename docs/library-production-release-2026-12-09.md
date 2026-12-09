# 借書系統｜正式發布紀錄

## 使用者最新指示

2026-12-09，使用者提供圓形官方 LOGO 並指示：「LOGO 以後都記住用圓形的，裁切圓邊。另外借書的整體系統可以正式布建在 rinancommons/library。」此指示授權將既有兒童友善借閱介面整合到正式系統，取代同日較早的預覽限定／暫停公開借閱決定。

- 正式入口：https://www.rinancommons.com/library/
- 管理入口：https://www.rinancommons.com/library/admin/
- LIFF：https://liff.line.me/2012936362-g8hruTYz

## 發布內容

- 使用圓形官方 LOGO，保留原檔並用 CSS 沿圓邊裁切；固定規範存於 `docs/brand-guidelines.md`，專案開發指引亦引用此規範。
- 正式頁沿用真實的 `LibraryReader → PhoneReader → MemberLogin / LibraryRecords`。提供書目搜尋、左右滑動、大按鈕書袋、最後確認、完成回執及借還紀錄。
- `public-release.json` 的 `borrowingEnabled` 設為 `true`；既有 code-only 工作流程同時設定 Worker 的 `PUBLIC_BORROWING_ENABLED=true`。
- `/books/index.html` 保留只讀館藏展示，不恢復自動跳轉或書卡借閱按鈕；移除與本次開放狀態矛盾的停借文字。
- `/library/review/` 保留為獨立預覽；正式環境不提供示範角色、示範驗證碼或記憶體借閱服務。
- 所有還書必須面交，由工作人員逐本點收後更新庫存。確認與完成頁保留核定文案：「還書時，把書交給工作人員。等他確認收到，這本書就還好了。」

## 資料與服務保留

發布僅更新前端、借閱 Worker 程式與公開借閱設定。使用既有的專用 D1，不重建、不清除、不重新匯入館藏或會員；保持既有 LINE／mail bindings、管理員授權、14／18 天借期及提醒排程。其他 Worker 不在本次操作範圍。

已核對目前 schema 和會員驗證程式與先前成功部署的版本相同，因此本次不需要 full migration。後端部署使用 `.github/workflows/rinan-library-production.yml` 的既有 code-only 模式，保留部署後端點與設定檢查及失敗回復機制。

較早部署證據：

- 既有 schema／會員／點收部署：[Actions 47062985117](https://github.com/jimmy10107/rinan-commons/actions/runs/47062985117)。
- 最近的 code-only 部署：[Actions 48278029546](https://github.com/jimmy10107/rinan-commons/actions/runs/48278029546)。

## 本次驗收項目

發布前核對 Next.js 建置、TypeScript、既有頁面測試、圖片來源檢查與後端測試；瀏覽器核對手機／桌面圓形 LOGO、登入畫面、選書至完成及點收流程。正式入口的瀏覽器測試採隔離的測試回應，避免建立正式會員或借閱。

已完成的本機驗證：

- 正式模式 Next.js 建置與 TypeScript 成功；頁面測試 18/18，後端測試 22/22。
- 圖片來源檢查及兩項既有媒體保護測試通過。
- 隔離瀏覽器檢查 10/10：320／390／1440px 的借書與管理頁、正圓 LOGO、單一 h1/main、無水平溢出、分開的頁尾連結；會員選書至完成、未授權管理帳戶、工作人員實體點收勾選，以及正式輸出不含預覽操作介面。
- 瀏覽器 JavaScript 錯誤 0、非預期 API 請求 0、外部網路放行 0；僅有一次攔截於本機的借書 POST。
- 前後端借閱、好友借期、回執、回應不明後查核與管理員點收的資料格式已逐項比對一致。

發布後以實際 main SHA 核對 Vercel 正式部署、GitHub Pages 工作流程及借閱 Worker 工作流程。Worker smoke 必須顯示 `Public borrowing enabled: true`、公開書況可讀、匿名私密端點為 401、CORS 和 no-store 正確，且既有 bindings 與排程保留。完整結果附於 [PR #20](https://github.com/jimmy10107/rinan-commons/pull/20)。

真人 LINE 登入、實際驗證信收件、兩位管理員登入與真實借還書不以示範／隔離測試代替；本次不自動寄出測試信或通知，也不新增正式借閱。
