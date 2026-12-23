# 讓下一個人接著做

## 把方法交給自己的 Agent

Agent 就是能依照操作說明處理資料、在獲准時執行工具的 AI 助理。這份公開版將大澤原本的歌曲製作方法拆為文字指引和可重跑的字幕程式，不依賴私人對話。

**不寫程式**　打開 [SKILL.md](../SKILL.md) 和 [實作課](workshop.md)，下載原始檔或把文字貼入你使用的 AI。能讀檔的助理可附上整個資料夾。開新對話，貼下方指令。若助理讀不到連結，直接附檔。支援 Skills 的主機可把 rinan-song 整個目錄放進該主機的技能目錄，保留相對路徑。執行前先檢視程式。

> 請依 rinan-song 帶我做第一首地方歌。我住在＿＿，想寫給＿＿，記得的一句話是＿＿。先給我兩版副歌與能拍手唱的節奏。每次只教一個動作，等我選完再往下。不要上傳錄音、公開作品或花點數。

**已經有音檔**　將自己的工作稿存成 song.txt，交給能執行 Node.js 的助理。

> 請讀 SKILL.md 和 song.txt。不要改詞，對照音檔總長、逐句時間與重複次數。有錯請指出行號。通過後執行 scripts/lyrics.js，輸出到全新的 export-01，交還九個檔案、首尾時間及待聽校清單。無法執行請給離線操作方式，不要回報已完成。

## 開發者下載與測試

需要 Git 及 Node.js，範例以 Node 24 測試，無須 npm 套件。在終端機逐行執行。已有專案時直接進入技能目錄即可。

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/jimmy10107/rinan-commons.git
cd rinan-commons
git sparse-checkout set skills/rinan-song
cd skills/rinan-song
node scripts/test.js
node scripts/lyrics.js examples/rinan.txt export-01
node scripts/lyrics.js examples/practice.txt export-02
```

看到 OK 和 48 cues、4 cues 就成功。輸出資料夾已存在時改用新名稱，避免覆蓋。要更新離線頁面，修改 scripts/studio.tpl、scripts/lyrics.js 或 scripts/guide.js，再跑 `node scripts/build.js`。發佈前用本機音檔試播。

**資料介面**　純文字 UTF-8，每行四欄，半形 | 分隔。開始與結束都是從檔首算起的整數毫秒。起點包含、終點不含，時間可相接或留空檔。漢字與臺羅必填，欄內不可加 |、方括號、尖括號或換行。工具檢查結構與重疊，不會辨識人聲，也無法判斷字是否唱對。

| 用途 | 檔案與做法 |
|---|---|
| 剪輯 | 匯入 both.srt，對照剪輯軟體專案起點。雙行太長就用 han.srt |
| 研究頁 | 將 both.vtt 放在自己的同源影片旁，使用下方標記。伺服器以 text/vtt 提供 |
| 音樂播放器 | 將 han.lrc 改成和歌曲相同的檔名主體，放同一目錄。使用三位毫秒與空白清句，部分播放器會忽略。雙語合併為同一行 |
| 語言課 | 先隱藏漢字只看 tailo，再用 both 核對。記下實聽差異 |

```html
<video controls src="my-film.mp4">
  <track default kind="subtitles" srclang="nan" label="臺語・漢字與臺羅" src="both.vtt">
</video>
```

全曲固定慢半秒時，先比對音檔開頭是否多了 500 毫秒。若越唱越偏，查速度或剪輯版本。只有某句錯，改那一行再輸出。換音檔應另建時間表。

## 把語音留成能沿用的資料

1. 複製 [lexicon.csv](../examples/lexicon.csv)。每個語境一列。保留穩定 ID、地區、原句、讀法、來源、處理理由、聽校狀態、可用範圍、版次。需要時加 dictionary、spoken、sung 三欄分存本調、口說、演唱，未知留空。
2. 私下保留聯絡與同意紀錄。公開前逐欄去識別，特別留意小聚落身分與家庭故事。錄音、模型訓練、商用、文字引用分開確認。不同意外送就留在本機。更正或撤回時更新可見版本，註明影響範圍。不要把敏感原件放進 Git 歷史。
3. 延伸一首冬節歌時，可以比較「挲圓仔」的口語與唱法。延伸一首招呼歌時，可以保留「有閒來坐」旋律，只改下一句。跨庄或跨語言時沿用表格和聽校步驟，重新採集讀法與斷句。不要直接搬用日南讀音。
4. 提交改進時附「哪個詞、哪一句、地區、原讀、建議讀法、依據、可公開範圍」。用 GitHub Pull Request 提交文字差異即可。兩種讀法可以並列。不可公開的證據只註記已由誰以何種角色確認。
5. 引用某一版時點開 GitHub 的檔案，按 Y 取得含 commit 的固定網址。記錄引用日期、版號及自行改動。發表自己的作品時另列詞、曲、編曲、演唱、AI 工具和校音者，尊重匿名選擇。

建議引用「邱大澤（日南稻站），《走傱日南：臺語歌曲製作與動態歌詞實作》，v1.0.0，2026，[GitHub](https://github.com/jimmy10107/rinan-commons/tree/main/skills/rinan-song)，引用章節及版本固定網址。」引用原曲請另列[主題曲製作現場](https://www.rinancommons.com/song)。詳見[授權範圍](../LICENSE.md)。
