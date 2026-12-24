[首頁](README.md) ／ 參與改進

# 回報操作問題或台語讀音

遇到看不懂的說明，請貼出原句。操作遇到問題，請寫下停在哪一步、預期和實際看到的結果。請標記版本、裝置與瀏覽器。發音建議請附使用地區與可公開查閱的來源，保留不同腔口的差異。

## 修改程式

1. 在自己的 GitHub 專案開新分支，將解壓目錄放到 skills/rinan-song。先檢查授權，保留 LICENSE.md。要公開自己的版本，請替換 examples/demo.txt 及文件內的示例文字，一併更新測試預期與 examples/both.srt。
2. 改頁面請編輯 scripts/studio.tpl，轉檔邏輯在 scripts/lyrics.js，合成伴奏在 scripts/guide.js。
3. 在該目錄執行下列指令，將輸出的 both.srt 更新到 examples。用瀏覽器重開 studio.html，測試播放、改字、錯誤提示與下載。

```sh
node scripts/build.js
node scripts/test.js
node scripts/lyrics.js examples/demo.txt export-check
```

4. 提交前用 git diff --cached 檢查內容。Pull Request 請列出問題、修改、驗證裝置和未驗證部分。請使用[專案議題區](https://github.com/jimmy10107/rinan-commons/issues)，標題加上 [rinan-song]。

## 分享前

只使用虛構例句重現問題。請移除真實錄音、聯絡資訊、帳號、生成連結、私人提示及素材。忽略清單只能降低誤加機率，仍須檢查實際提交的檔案。
