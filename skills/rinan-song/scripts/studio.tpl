<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>日南稻站｜臺語動態歌詞工作臺</title>
<style>
*{box-sizing:border-box}body{background:#f8f4e8;color:#173e36;margin:5% auto;padding:0 5%;max-width:900px;font:17px/1.65 system-ui}
h1{font:700 clamp(25px,5vw,40px) serif;margin:.5em 0}audio,textarea{width:100%;margin:12px 0}
textarea{padding:12px;font:16px/1.8 monospace;border:1px solid #527066;border-radius:8px}
#cue{background:#133e34;color:#fff9df;text-align:center;border-radius:12px;padding:24px 8px;white-space:pre-line;min-height:132px;font-size:clamp(17px,3vw,24px);overflow-wrap:anywhere}
input,button,select{font:inherit;max-width:100%;padding:9px;border:1px solid #376354;border-radius:6px;margin:4px 0}
button{background:#155144;color:white;cursor:pointer}button:disabled{opacity:.45}#status{color:#924111}small{letter-spacing:.1em}
</style>
<small>日南稻站　／　RINAN COMMONS</small>
<h1>聽一句，對一句。</h1>
<p>這裡已載入〈走傱日南〉48 句教學稿。可直接匯出，也可選自己的音檔，換成自己的詞。檔案留在瀏覽器，關閉前請存稿。</p>
<button id="guide">下載 24 秒試唱伴奏 WAV</button>　<a href="https://www.rinancommons.com/song">聽日南原作</a><p>練習曲為新寫的器樂導唱。下載後選它作為音檔，請把下方 48 句換成實作課的四行練習稿。</p>
<label>① 選本機音檔 <input id="file" type="file" accept="audio/*"></label>
<audio id="audio" controls></audio>
<div id="cue"></div>
<button id="jump">跳到首句</button>　<output id="time"></output>
<p><label for="box">② 暫停看毫秒數，每行填「開始毫秒|結束毫秒|漢字|臺羅」。間奏留空檔，副歌再唱就再填一行。</label></p>
<textarea spellcheck="false" id="box" rows="7">SAMPLE</textarea>
<div id="status" role="status"></div>
<button id="backup">存工作稿 TXT</button>
<p>③ 選擇字幕與格式。雙行在 LRC 會合成一行。</p>
<select id="lang" aria-label="文字"><option value="both">漢字＋臺羅</option><option value="han">漢字</option><option value="tailo">臺羅</option></select>
<select id="fmt" aria-label="格式"><option value="srt">SRT</option><option value="vtt">VTT</option><option value="lrc">LRC</option></select>
<button id="save">下載字幕</button>
<p>臺羅與句尾時間待聽校。範例歌曲及歌詞另保留權利。</p>
<script>ENGINE</script></html>
