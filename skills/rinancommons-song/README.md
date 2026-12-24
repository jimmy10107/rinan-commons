# RinanCommons song ｜ 台語歌製作練習室

[聽歌](https://www.rinancommons.com/song/) · [查詞和用法](https://www.rinancommons.com/song/#practice) · [下載練習室 ZIP](https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song/room/RinanCommons-studio.zip)

我是邱大澤，高雜訊工作室的創辦人，也是日南稻站的共同發起人。〈有閒來坐〉裡，我寫「沓沓」，聽起來一直像「到到」。後來改成「慢慢坐」。

## 試查「有閒」

1. 到官網的「這個詞怎麼用？」輸入有閒，按「查用法」。
2. 看臺羅和辭典例句，再看 iTaigi 的華台對照、iCorpus 新聞用例。要查國教院的關聯詞，在練習室勾選連線選項，再按一次查用法。僅送出這個漢字查詢詞。
3. 到「歌曲裡怎麼唱」，按歌名聽原唱。〈走傱日南〉唱「阿母講　有閒就愛轉來」，〈有閒來坐〉唱「有閒來坐　啉一喙茶」。
4. 點「回歌曲頁」回到手記。打開歌詞本，歌詞會跟著唱到的地方捲動。滑到別句後，停約三秒會跟回來。按歌詞可以跳聽。

## 用自己的詞

| 工具 | 可以這樣試 |
| --- | --- |
| 台語校音 | 選一個詞，改臺羅，按「套用」。播放鍵會播原唱範例或伴奏，修改讀音不會重唱。 |
| 試編曲 | 輸入「快一點」，套用後聽差異。可改移調、音量、和弦並下載 WAV。 |
| 地區讀音 | 記下講者怎麼說、地點與出處。單次紀錄不能代表整個地方。 |
| 生成助手 | 整理 Suno 和 Lyria 的試唱指令。自行決定是否送出，工具不會自動生成或花點數。 |
| 查用法 | 查漢字、臺羅或一小段詞。整句沒有命中時，點拆開的詞再查。 |

手機按「編輯」換詞，一行一句。修改歌詞會重設讀音，先儲存進度。下載包解壓後開啟 index.html，基本查音與伴奏可離線使用。跨庫比對與原唱需網路，國教院連線及歌詞內搜尋請用官網。

## 資料與程式

- [Taibun 1.1.8](https://github.com/andreihar/taibun) 是本機讀音資料來源，保留 CC BY-SA 4.0。
- [ChhoeTaigi](https://github.com/ChhoeTaigi/ChhoeTaigiDatabase) 收錄的教育部《臺灣閩南語常用詞辭典》24,608 筆，CC BY-ND 3.0 TW。保留原始欄位內容，僅轉換查詢格式。另收錄 iTaigi 華台對照 19,775 筆，CC0。版本與現行網站可能有差異。
- [iCorpus 漢字臺羅版](https://github.com/Taiwanese-Corpus/icorpus_ka1_han3-ji7) 由薛丞宏製作，何澤政翻譯，CC BY 4.0。將人工修訂漢字與音標按相同行號配對，共 64,110 行。前後搭配僅統計相鄰斷詞，保留原數字調。
- [國教院](https://tggl.naer.edu.tw/corpora) 按需查詢，顯示部分符合筆數及關聯詞。不轉載全文。沒收到回覆時不推估數字。
- 以上筆數的計量方式不同，不加總成詞彙量。生成指令是依輸入詞整理的練習稿，並非平台生成的音檔。

修改 room 內的 page 與 app.js 後，在上層執行 `python3 room/build.py` 重新打包。保留 scripts/dict.gz 和 LICENSE.md。舊版試唱功能仍可在[原工作臺](https://www.rinancommons.com/song/sing/index.html)開啟。
