# RinanCommons song 3.0｜台語試唱與逐字字幕

[直接開啟試唱工作臺](https://www.rinancommons.com/song/sing/index.html)　·　[下載 3.0 離線包](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song-v3.zip)　·　[聽兩首歌](https://www.rinancommons.com/song/)

我是邱大澤。寫〈有閒來坐〉時，「沓沓」一直唱得像「到到」。我想把這種需要倒回去聽的地方標出來，讓寫歌的人點一下就能重聽。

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
