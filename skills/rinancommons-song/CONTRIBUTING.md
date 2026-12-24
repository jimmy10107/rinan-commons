[回工作臺說明](README.md)

# 回報問題

登入 GitHub，在 [Issues](https://github.com/jimmy10107/rinan-commons/issues) 按「New issue」。標題請加上 `[RinanCommons song]`，例如「[RinanCommons song] 手機下載字幕後找不到檔案」。

- 操作問題請附版本、裝置、瀏覽器、操作步驟、預期結果和實際畫面。請用練習稿重現問題。
- 讀音建議請寫出歌名、秒數、原詞和當地的念法。若有公開資料，也請附上來源。
- 說明文件有看不懂的地方，直接貼出原句和檔名就好。

公開發文前，請移除聯絡資訊、帳號、私人提示、生成連結和錄音。

## 修改工作臺

在自己的專案開新分支，把解壓後的資料夾放到 `skills/rinancommons-song`。保留 [LICENSE.md](LICENSE.md)。要公開自己的版本，請換掉文件裡的範例和 `examples/demo.txt`，並更新 `scripts/test.js` 裡的測試條件。

| 要改的地方 | 檔案 |
| --- | --- |
| 工作臺的文字和排版 | `scripts/studio.tpl` |
| 歌詞解析、時間檢查和字幕輸出 | `scripts/lyrics.js` |
| 練習伴奏 | `scripts/guide.js` |

在 `skills/rinancommons-song` 資料夾內依序執行以下指令。第一行會重新產生 `studio.html`，直接改這份 HTML 的內容會被覆蓋。

```sh
node scripts/build.js
node scripts/test.js
node scripts/lyrics.js examples/demo.txt export-check
```

把 `export-check/both.srt` 複製到 `examples/both.srt`。用瀏覽器開啟 `studio.html`，測試播放、改字、時間重疊提示和字幕下載。

提交前用 `git diff --cached` 檢查檔案。Pull Request 請說明改了什麼、用哪些裝置測過，還有哪些地方沒測。

## 3.0 試唱與對時

在這個資料夾執行 node scripts/build3.js 產生 sing.html，將檔案同步至官網 public/song/sing/index.html。請一併執行 node evals/check.js。詞庫授權與生成方式見 [研究筆記](docs/research.md)。不要將演唱者的錄音、模型或個別工具的帳戶、連結提交進來。
