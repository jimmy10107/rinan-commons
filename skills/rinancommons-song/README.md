# RinanCommons song ｜ 台語歌製作練習室

[聽兩首歌](https://www.rinancommons.com/song/) · [開啟練習室](https://www.rinancommons.com/song/#practice) · [下載練習室 ZIP](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song/room/RinanCommons-studio.zip)

我是高雜訊工作室創辦人邱大澤，也是日南稻站的共同發起人。寫〈有閒來坐〉時，我反覆聽「咱沓沓坐」，聽起來還是像「到到」。最後我選了「咱慢慢坐」。

## 先聽「慢慢坐」

1. 在官網點〈有閒來坐〉下方的「對『慢慢坐』的字幕」。練習室會載入第一遍副歌的原唱片段。
2. 按播放，選第一個「慢」，再按「重聽前後」。試著把時間往後移一點，觀察亮字有沒有跟上歌聲。片段開頭多留了 0.3 秒，顯示的是片段內的時間。
3. 要留一份自己的練習，按「儲存進度」。回到原本的歌曲練習再開啟進度。使用自己的錄音時，另存原始音檔，下次選回同一份。

## 用自己的詞

電腦點上方「下載練習室 ZIP」，解壓後以瀏覽器開啟 index.html。手機直接在官網點「練習室」，再按「編輯」。把範例換成你的歌詞，一行一句。改詞會清掉原有對時，先存一份進度。下載包不含歌曲與錄音。

| 想做的事 | 操作與結果 |
| --- | --- |
| 查讀音 | 點漢字，對照臺羅。「？」代表待查。依語境修改再按套用。 |
| 試編曲 | 輸入「快一點」，按套用文字，聽兩版伴奏。可調速度、移調、響度和和弦。 |
| 整理地區差異 | 同一句問不同人，記下地點、讀法與出處。單一講者的讀法只代表這次紀錄。 |
| 試用 Suno 或 Lyria | 選平台後檢查歌詞與提示詞。送出前確認公開範圍與費用。 |
| 對字幕 | 選音檔，聽到字頭就按標記，選字微調，再下載 ZIP。ASS 逐字亮色，SRT、VTT、LRC 逐句顯示。 |
| 找辭典和語料 | 從來源連結查字義與例句，記下版本和可用範圍。 |

伴奏拍點和自動分配的時間都要回聽。程式不會自動判定唱錯，也不會代送生成要求。錄音在瀏覽器處理。

## 想改程式

在 GitHub 點進 room 目錄，開 page 改版面、app.js 改功能。六個子目錄各有一份可搭配 AI 使用的操作指引。要在電腦重建下載包，保留上層 scripts/dict.gz，執行 `python3 room/build.py`。程式、詞庫與作品的使用範圍見 room/LICENSE.md。


---

## 舊版工具 3.0｜台語試唱與逐字字幕

[直接開啟試唱工作臺](https://www.rinancommons.com/song/sing/index.html)　·　[下載 3.0 離線包](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song-v3.zip)　·　[聽兩首歌](https://www.rinancommons.com/song/)



### 第一次試唱

1. 打開上方工作臺。保留〈換我提傘〉，或選「我有故事」換成自己的內容。
2. 按「產生兩版試唱與字幕」，選 A 或 B，再按播放。兩版旋律、長度不同。
3. 下載同一版的「試聽 WAV」和「KTV · ASS」。用支援 ASS 的播放器打開音檔後載入字幕。調整字幕可在「逐句重聽與微調」選字。
4. 想改讀音，展開「查看臺羅與多音字」，把臺羅帶回歌詞，改好再產生。錄音不會上傳。

離線使用請解壓後雙擊 **sing.html**。只有四句伴奏練習和逐句編輯需求，可用 [原本的 studio.html](docs/how-to.md)。手機若只看見程式碼，請點上方線上版。

| 你想做什麼 | 打開哪一份 |
| --- | --- |
| 讓 AI 根據自己的故事作詞和執行程式 | [SKILL.md](SKILL.md) · [創作練習](docs/start.md) |
| 分辨本調、語境和實際唱法 | [台語校音](docs/diction.md) · [〈有閒來坐〉試唱紀錄](docs/listening.md) |
| 製作有伴奏的試唱 | [外部歌唱服務與逐詞資料](docs/generation.md) |
| 有自己的 MP3，想找可疑位置 | [錄音分析與逐字對時](docs/audio.md) |
| 已經有時間碼 | [批次轉檔](docs/reference.md) |
| 評估工具是否好用 | [三首歌實測](docs/results.md) · [研究與開發取捨](docs/research.md) · [測試情境](evals/cases.json) |

### 用程式產生第一份試唱

在解壓後的 rinancommons-song 資料夾開啟終端機。使用 Node.js 24，不需 npm install。最後一行會建立新資料夾。

```sh
node scripts/test.js
node evals/check.js
node scripts/run.js examples/umbrella.txt export-01
```

每版有 WAV、逐字 JSON、ASS、雙行 SRT、VTT 和 LRC。詞稿及疑音另存。純文字故事模式在指令後附加 `--story`，僅支援短句拆分和幾種情境。要依完整故事重寫，請讓可執行程式的 AI 讀取 SKILL.md 和 scripts 整個資料夾。

### 哪些地方仍要自己聽

離線導唱採共振峰合成，適合抓拍點，音色偏機械。詞庫列的是常見讀法，連讀變調、地方口音仍要核對。伴奏混音的對時可能偏移數秒。試改音會替換該字整段聲音，請保留原唱。

[回報問題](https://github.com/jimmy10107/rinan-commons/issues) · [參與開發](CONTRIBUTING.md) · [版本紀錄](CHANGELOG.md) · [分項授權](LICENSE.md)

邱大澤（高雜訊工作室），RinanCommons song 3.0.0，2026。程式 MIT，讀音資料另依 CC BY-SA 4.0。歌曲、品牌和示例文字各自保留權利。
