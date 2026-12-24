# RinanCommons song｜台語歌詞與字幕工作臺

[開啟線上工作臺](https://www.rinancommons.com/song/#work) · [下載離線版 ZIP](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song-v2.zip) · [聽〈走傱日南〉和〈有閒來坐〉](https://www.rinancommons.com/song/)

我是邱大澤，高雜訊工作室的創辦人。也是日南稻站的共同發起人。

〈有閒來坐〉唱了兩次「無話欲講，咱慢慢坐」。第一次在 0:51，第二次在 2:06。做字幕時，我把這句寫了兩行，各填一次時間。

這個工作臺可以邊聽錄音邊改時間。歌詞和臺羅要自己填，錄音只在自己的裝置上播放。匯出的字幕每次顯示一句。官網上跟著歌聲逐字亮起的歌詞，另外標了每個字的時間。

## 手機和電腦怎麼開

- **手機**　點[線上工作臺](https://www.rinancommons.com/song/#work)，再按「開啟字幕工作臺」。不用登入 GitHub。
- **電腦**　可以用線上版。想離線用，下載 [rinancommons-song-v2.zip](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song-v2.zip)。Windows 按右鍵選「解壓縮全部」，Mac 連按兩下 ZIP。打開解壓後的 `rinancommons-song` 資料夾，用瀏覽器開啟 `studio.html`。

如果只看到一整頁程式碼，多半是點到了 GitHub 上的 `studio.html`。回到自己的下載資料夾，開解壓後的檔案就可以了。

[GitHub 檔案位置與下載步驟](https://www.rinancommons.com/song/#github)

## 用「天光矣」試做字幕

1. 按「播放練習伴奏」。這段音樂有 24 秒，只有伴奏，沒有歌聲。
2. 找到第一行的 `3750`，改成 `4500`。第二個數字是字幕消失的時間，單位是毫秒。
3. 點「1 天光矣」重播。這句會從開頭顯示到第 4.5 秒，比原來多 0.75 秒。
4. 選「漢字＋臺羅」和「SRT」，按「下載字幕」。用文字編輯器打開 `both.srt`，核對前四行。

```text
1
00:00:00,000 --> 00:00:04,500
天光矣
Thinn kng--ah
```

下次還要改，關掉網頁前先按「存工作稿 TXT」。重新開啟工作臺時，把 `draft.txt` 的內容貼回文字框，再選一次音檔。

## 換成自己的歌

- [用自己的錄音對字幕](docs/how-to.md)　怎麼記每句的起點、結束時間，以及修正字幕重疊。
- [〈有閒來坐〉的回聽筆記](docs/listening.md)　「沓沓」的咬字和兩遍副歌的人聲差異。
- [用 AI 試寫四句副歌](docs/start.md)　附夜市收攤的練習題和可以貼進對話的 [SKILL.md](SKILL.md)。
- [字幕格式與批次轉檔](docs/reference.md)　已有時間碼的文字稿，可用 Node.js 一次輸出九個檔案。

## 版本與授權

邱大澤（高雜訊工作室），《台語歌詞與字幕工作臺》，RinanCommons song 2.0.5，2026。

程式、教學指引與表格結構採 MIT 授權，使用時請保留原聲明。歌曲、錄音、範例歌詞和品牌另有權利限制。若要公開自己的版本，請先換掉範例歌詞，再重新建立工作臺。

[授權全文](LICENSE.md) · [版本紀錄](CHANGELOG.md) · [修改程式](CONTRIBUTING.md) · [回報問題](https://github.com/jimmy10107/rinan-commons/issues)
