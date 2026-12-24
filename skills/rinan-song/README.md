# 一句地方話，做成一段歌

**rinan-song · 教學版 2.0.2**  
我是邱大澤，高雜訊工作室的創辦人。也是日南稻站的共同發起人。做〈走傱日南〉和〈有閒來坐〉時，我得反覆聽同一句，找出第一個字從哪裡開始唱。我把對字幕用的工作臺和四句練習稿放在這裡。

工作臺可以離線播放、逐句對時，匯出 SRT、VTT 或 LRC。官網播放器另有逐字亮色，這裡匯出的字幕以句為單位。

**[只下載歌曲教學包 ZIP](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinan-song-v2.zip)　·　[直接開線上工作臺](https://www.rinancommons.com/song/#work)　·　[聽兩首歌](https://www.rinancommons.com/song/)**

## 第一次用 GitHub

這一頁是歌曲工具的說明書。看文件、下載和練習都不用帳號。

1. **先看路徑。** GitHub 上方應該是 `rinan-commons / skills / rinan-song`。如果回到網站的根目錄，依序點 `skills`、`rinan-song` 就能回來。
2. **選擇練習。** 要寫歌，點 [SKILL.md](SKILL.md)，複製內容貼到 AI 對話，再貼[四句練習](docs/start.md)。想做字幕，接著看下一步。
3. **手機**建議直接開[線上工作臺](https://www.rinancommons.com/song/#work)，按「開啟動態歌詞工作臺」。**電腦**點上方「只下載歌曲教學包 ZIP」。網站根目錄的 Code → Download ZIP 會把整個專案一起下載。
4. **解壓縮。** 找到 `rinan-song-v2.zip`。Windows 按右鍵選解壓縮全部，Mac 連按兩下。iPhone 在「檔案」點 ZIP，Android 在檔案管理器選擇解壓縮。若手機只顯示程式碼，改用線上版。

[手機與電腦分步教學](https://www.rinancommons.com/song/#github) · [回報問題](https://github.com/jimmy10107/rinan-commons/issues)

## 教學目錄

| 我現在有 | 先打開 | 完成後會得到 |
| --- | --- | --- |
| 一句想說的話 | [四句創作練習](docs/start.md) | 可試唱的副歌與兩版比較紀錄 |
| 一段錄音 | [對時與常見問題](docs/how-to.md) | 能在剪輯軟體使用的雙行字幕 |
| 有時間碼的文字稿 | [批次轉檔規格](docs/reference.md) | 3 種文字 × 3 種格式 |
| 想理解修音的方法 | [怎麼聽兩個版本](docs/listening.md) | 可重複操作的回聽方法 |

## 先做出第一份字幕

1. 下載這個版本的 ZIP 並解壓縮，雙擊 [studio.html](studio.html) 用瀏覽器開啟。GitHub 檔案頁只會顯示原始碼。
2. 按「播放練習伴奏」。看到「天光矣」後，在第一行把 3750 改成 4500。重播，第一句會多停留 0.75 秒。
3. 保持「漢字＋臺羅」和「SRT」，按「下載字幕」。打開 `both.srt`，確認第一句結束於 `00:00:04,500`。

不需帳號、API 金鑰或安裝套件。伴奏由瀏覽器合成，沒有歌聲。關頁前先存 TXT，自己的錄音不會上傳。

## 用 AI 試寫歌詞或用 Node.js 轉檔

- 將 [SKILL.md](SKILL.md) 附到 AI 對話，依序確認場景、選詞和試唱。只給你願意提供給該服務的文字。
- 使用 Node.js 24，在解壓的 rinan-song 目錄執行下列指令。第二行的輸出目錄必須還不存在。

```sh
node scripts/test.js
node scripts/lyrics.js examples/demo.txt export-01
```

預期看到 `OK · 4 cues · 9 formats` 和 `4 cues × 9 files`。第一次可直接查看 [雙行範例](examples/both.srt)。

## 參與與使用範圍

[回報與貢獻](CONTRIBUTING.md) · [版本差異](CHANGELOG.md) · [授權原文](LICENSE.md) · [程式目錄](https://github.com/jimmy10107/rinan-commons/tree/main/skills/rinan-song/scripts)

程式、教學指引與表格結構適用 MIT，請保留原聲明。範例文字、品牌與歌曲素材各自保留權利。若要再散布，先用自己的四句替換範例並重建工作臺，詳見貢獻指南。

引用建議：邱大澤（高雜訊工作室），《一句地方話，做成一段歌》，rinan-song 2.0.2，2026。
