# 日南稻站｜一張紙，一段閱讀

日期：2026-12-10（Asia/Taipei）

手機整頁的資訊層級與版面，已依後續實機截圖再精簡；最新介面驗收見 [手機介面精簡紀錄](library-mobile-clarity-2026-12-10.md)。本文件保留同一張紙、兩次事件的功能與資料契約。

## 最終使用者決定

這一輪最初要求可掃讀、直覺、降低認知負荷、逐步揭露的借還書與植物套色體驗。製作中，使用者進一步指定：**借書時選紙材，蓋這本書的書名章；還書後才疊色套印植物與風景。** 本文件記錄已採用的最終設計，取代借書、還書各自製作一幅完整植物畫的中間稿。

一筆借閱對應一張作品，分兩次留下印記。不同次借閱同一本書，仍有各自的紙與事件紀錄。借還書狀態由正式系統決定；美術操作不會把書自行設成已歸還，也不會改變可借庫存。

## 設計依據與品牌

- 實際讀取個人 `daze-visual-design` Skill，以及 DaZe Visual Design OS 插件 **1.0.1**，採用 art-direction、web-and-ui、motion-and-art、print-and-imagery、quality 指引。
- 官方圓形 LOGO 沿用 `public/images/rinan-commons-circle-logo.png`；方形容器、50% 圓角、等比例中央裁切，不重繪。
- 固定品牌句：「在往返之間，認識日南。」
- 沿用已定義的六種日南植物：水稻、芋頭、甜根子草、構樹、臺灣欒樹、木麻黃；敘事依序為看見日南、深入日南、風吹過日南、形塑日南、染出日南、守住日南。
- W3C 認知易用性指引建議呈現已完成、目前、接下來的步驟，以及重要選擇：https://www.w3.org/WAI/WCAG2/supplemental/patterns/o1p04-clear-steps/
- W3C 對逐步揭露的說明：先提供任務必要的資訊與功能，減少同時出現的干擾：https://www.w3.org/WAI/people-use-web/tools-techniques/presentation/

這是設計與工程驗收，不宣稱完成兒童使用者研究或取得無障礙認證。

## 讀者流程

### 借書

1. 找書、確認書名與還書日、借書成功。
2. 選擇「選紙，蓋書名章」。可稍後再做，不影響已完成借閱。
3. 六款紙材直接看樣本；主要按鈕只有「蓋上書名章」。
4. 以原生 SVG 文字印下該筆實際書名與借書日期；上半部保留給歸還後的風景。
5. 等待後端確認儲存，才出現已收藏。紙材一旦保存，不會被重複請求換掉。

### 還書

保留使用者核准的說明：

> 還書時，把書交給工作人員。等他確認收到，這本書就還好了。

1. 工作人員逐本面交點收成功後，該筆歸還事件才可繼續套色。
2. 開啟原來那張紙，書名與借書日期保持相同位置。
3. 選植物 → 配顏色 → 蓋章。
4. 「再調整一下」才展開構圖與風景；完成預覽隨選擇更新。
5. 四次按印依序加入底色、植物、色韻、細脈。前三次只更新畫面，第四次提出一次有權限的儲存請求。
6. 後端繼承借書紙材並確認歸還印記。收藏頁把兩次印記整合為同一張作品；展開「借還紀錄」可重看原書名章。

若借書時未蓋章，等已歸還才來，先選紙、蓋書名章；成功後可以直接「繼續，套印植物與風景」。沒有借書章時不會卡在無法儲存的套色畫面。

## 選項與組合

| 維度 | 六個選項 |
| --- | --- |
| 數位紙材 | 米白纖維、月白細紋、青灰葉影、淡粉花箋、淺金稻紙、暖灰布紋 |
| 植物 | 水稻、芋頭、甜根子草、構樹、臺灣欒樹、木麻黃 |
| 配色 | 金色田野、海風藍綠、土地陶紅、落日藕紫、林間苔綠、晨霧灰藍 |
| 構圖 | 一枝伸展、田野相伴、環抱成圈、兩枝對望、散步小徑、留一片白 |
| 風景 | 稻田小徑、溪流彎彎、海風慢慢、鐵道往返、遠山層層、聚落日常 |

植物、配色、構圖與風景有 `6^4 = 1,296` 種套色組合。加上借書時的六種紙材，共 `6^5 = 7,776` 種作品配方。每個選項改變實際圖形、色彩、紙色或纖維紋理；不是只有名稱或編號不同。風景屬地方意象，沒有宣稱重現特定實景。

紙張與配色是數位美術設計，並非六種植物的實際染液配方。沒有擅增實體植物染活動、材料功效或化學染色說明。

## 材質與動態

- 先生成六植物連續構圖與手抄纖維紙素材，再導入正式網站。
- `public/library/art/botanical-garden-v1.webp`：960 × 640，152,182 bytes；先前使用的護照封面素材，仍保留檔案。最新手機介面移除大型封面，讓實際可蓋章書單先出現。
- `public/library/art/botanical-paper-v1.webp`：512 × 512，4,460 bytes；實際 SVG 紙材貼圖。
- 圖像 SHA-256 與公開發布許可登記在 `content/public-image-allowlist.json`。使用者明確要求生成素材並導入套章。
- 植物、風景、套色圖層與書名皆以可編輯的原生 SVG／程式圖形繪製。書名不烘焙進圖片。
- CSS 3D 呈現紙張厚度、木版落下、輕壓與抬起；不要求 WebGL，也不載入新的 3D 函式庫。滑鼠有小幅透視，手機觸控維持正常捲動。
- 尊重 `prefers-reduced-motion`，另提供減少動態按鈕；靜態模式可完成所有操作。
- 已移除 CSS 3D 合成下會造成色塊異常的 SVG noise filter，改用固定纖維、顏料細點與生成紙材。

### 生成素材提示詞紀錄

使用內建影像生成工具，未使用 CLI/API fallback。

**連續植物染素材：** finished premium botanical eco-print artwork on warm ivory handmade mulberry fibre paper; one continuous airy composition of rice panicles, peltate taro leaf, Saccharum spontaneum plumes, lobed paper mulberry leaf, Taiwan flamegold leaflets and papery seed capsules, jointed casuarina twig with cone. Contemporary museum botanical print, translucent dye washes, restrained woodblock overprinting, subtle registration, paper fibres and shallow debossed veins; rice gold, sage, indigo, terracotta, dusty rose and pine. Soft raking daylight; no grid, UI, labels, logos, text, people or hands. Artistic material interpretation, not a dye-extraction chart.

**紙材：** square, edge-to-edge orthographic close-up of warm ivory handmade mulberry fibre paper; tiny irregular fibres, soft micro-relief, pale cream #f5f0e4, uniform diffuse illumination, approximately tileable. No objects, leaf imprints, stains, tears, paper edges, border, writing, logos, fabric weave or coloured patterns.

## 介面資訊層級

- 新訪客仍預設註冊；原有 LINE、手機登入與會員綁定流程維持。
- 選書預設可借，搜索、分類、隨機挑選保持可操作。
- 館藏預設可借，篩選列顯示相應數量；完整統計與同步時間點「書況」才展開。數值仍取自同一份 API。
- 確認借閱保留書名、大字還書日、必要的借期條件；「怎麼還書？」才展開教學。
- 目前借閱先顯示封面、書名、還書日；借書日、書架編號與借閱碼收在明細。逾期與續借條件仍直接顯示。
- 收藏以借閱為單位，一張作品在手機上居中；多張才形成作品列表。後端兩枚事件印記與一張作品是不同計數，標籤分別顯示。
- 沒有強迫連續簽到、排名、限時稀缺、懲罰或虛構「已讀完」狀態。

## 正式資料契約

借書書名章：

```json
{"loanId":"owned-loan","kind":"borrow","design":"rice","paper":3}
```

還書套色：

```json
{"loanId":"owned-loan","kind":"return","design":"rice","recipe":{"version":1,"plant":5,"palette":1,"layout":4,"pattern":2}}
```

`paper` 必須為 0–5 整數，只接受借書請求。還書端不能指定另一張紙；SQL 在同一個有所有權及點收條件的 INSERT 中，讀取原借書印記的紙材。舊借書章沒有紙材時採預設紙，保留原章可讀。

原有 `library_passport_stamps` 新增的 nullable `recipe_json` 由 passport-v2 守門遷移建立；同紙流程只使用現有欄位，不再修改 schema。其內部有 version-2 紙材／作品包裝，對外植物配方維持 version 1。舊 plain 與 version-1 章可讀，重複請求回傳第一份已存作品。

所有紀念章仍必須屬於登入會員的實際借閱紀錄。歸還套色需要借書印記及工作人員點收。收藏成功必須由後端回應或讀取確認；前端動畫不會先增加正式收藏。書名由實際借閱資料提供，不接受使用者提交任意書名字串。

### 中斷與恢復

套色未完成的配方／圖層暫存在目前會員已掛載的護照元件中；關閉視窗可續做，重新整理或離開護照後會重置草稿。正式作品則由 D1 保存，可跨裝置恢復。畫面有對應簡短說明。

失敗時保留印好的畫，可重試或先「確認是否已收好」。回應遺失時讀取已存結果，避免再重複印。視窗在最後一層動畫中關閉，會取消尚未送出的寫入。另一分頁已先存好的作品優先，當前分頁不覆寫。

## 驗證與發布

測試皆使用隔離 workerd/D1、合成會員資料及記憶體傳輸層；不建立正式借閱、點收、印章，不寄驗證信、不傳 LINE 訊息。

- 後端 58/58 測試通過：紙材邊界、並行第一筆勝出、還書繼承、拒絕覆寫、點收權限、延後蓋章、舊紀錄、會員合併、庫存與聯絡資料不變。
- 正式借閱整合測試涵蓋選紙 → 書名章 → 更新重開 → 工作人員點收 → 原紙套色 → 一張收藏／兩枚事件，以及庫存借出減一、點收恢復。
- 新 UI 28/28 項通過，實際列舉並比對 7,776 種可見 SVG 成品；另比對套色前後書名印記的 SVG 內容，確認原印記完整保留。
- 新 UI 測試來源：`tests/browser-botanical-studio.mjs`、`tests/botanical-ui/harness.tsx`。
- 整合測試來源：`tests/browser-library-integration.mjs`。
- 另有註冊與登入回歸、320/390/1440px、200% 文字、短螢幕、鍵盤焦點、實際按鈕 hit test、減少動態與失敗恢復測試。
- TypeScript、靜態正式建置、公開圖片守門、頁面／隱私回歸均須通過再發布。

發布順序：先部署向後相容的資料遷移與 Worker，再發布新介面，避免新配方被舊 Worker 拒絕。後端 PR #35 為 nullable 欄位與配方，PR #36 為借書紙材與還書繼承。前端 PR 在最終驗收完成後建立；實際發布 SHA／部署結果以 PR 與工作流程記錄為準。

沒有變更 LINE OA、LIFF Channel、通知排程、Apps Script 試算表、集章以外的 Worker、既有會員或正式借還書資料。
