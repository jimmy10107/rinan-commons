# 用自己的錄音找出待聽的字

先把完整歌詞存成 UTF-8 的 lyrics.txt，一句一行。副歌唱幾遍就寫幾遍。可用「漢字|整句臺羅」指定讀音。只處理自己的檔案或已獲同意的素材。

## 瀏覽器

打開 sing.html → 貼歌詞 → 展開「已有錄音？」→ 選音檔 → 產生。支援瀏覽器可解碼的音檔，最多 65 MB、8 分鐘。建議先用 10 到 30 秒清唱試做。頁面不需要網路傳輸。下載的是 16 kHz 單聲道試聽檔，正式輸出搭配原始音檔。

1. 「我的錄音」會用短時能量和頻譜改變找起點。遇到連音或沒有明顯的字界會依句長估計。長間奏、鼓聲、和聲容易造成誤差。
2. 點待聽字，連前後文一起聽。「試改對照」會把標記區間整段換成合成音，連伴奏也會一起換掉，無法保留原唱音色。沒有檢出時不顯示試改。
3. 用「逐句重聽與微調」選字，每次移動 50 毫秒。下載 ASS 前核對版本。若偏移好幾秒，先切出要處理的段落或改用下面的音素模式。

## 電腦版

Node.js 24、FFmpeg。所有輸出目錄都要是尚未存在的新路徑。下方指令在解壓資料夾執行。

```sh
node scripts/audio.js lyrics.txt recording.mp3 review-01
```

有同版逐詞時間 JSON 時放在指令最後。詳見 [格式與服務](generation.md)。只有文字沒有音檔，無法判斷真人唱錯哪個字。

### 用音素比對長歌

另需 Python 3.12。以下版本是本次測試組合。先在自己的虛擬環境安裝，再從 [ONNX 模型頁](https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX/tree/main) 取得兩份檔案。下載 onnx/model_quantized.onnx 和 vocab.json 放進同一個 models 資料夾。模型約 303 MiB，未放入教學包。若來源更新，程式會拒用不符校驗碼的檔案。模型使用範圍請查模型卡。

```sh
python -m pip install numpy==2.3.5 onnxruntime==1.32.0
python scripts/recording.py lyrics.txt recording.mp3 models review-02
```

這個指令在本機跑音素辨識、歌詞對時、疑音列表、試改對照（有疑點時）、兩版合成導唱。原始檔不會被寫入。review.json 的 s、e 是毫秒。suspects 的 confidence 是模型音素分數，不能解讀為唱錯的機率。input.ass 應配原音，demos 裡的 ASS 應配各自的 WAV。

只想取得音素時間，不想生成導唱時：

```sh
python scripts/phones.py recording.mp3 models frames.json
```

把 frames.json 和同一音檔一起放進瀏覽器。先確認曲長、第一個字與最後一個字，同長度也可能是不同版本。錄音、JSON 和輸出都留在專案外，不要提交 Git。
