<!doctype html><html lang="zh-Hant-TW"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>高雜訊工作室｜動態歌詞工作臺</title>
<style>
*{box-sizing:border-box}body{background:#f7f4eb;color:#242219;margin:25px auto;padding:0 5% 60px;max-width:860px;font:17px/1.8 system-ui,sans-serif}h1{font:700 clamp(28px,5vw,40px)/1.4 'Songti TC','Noto Serif CJK TC',serif;margin:.35em 0}h2{font-size:20px;margin:30px 0 8px;border-top:1px solid #bcb5a5;padding-top:18px}p{margin:7px 0 14px}audio,textarea{width:100%;margin:10px 0}
textarea{padding:12px;font:16px/1.9 monospace;border:1px solid #756f60;border-radius:6px}
#cue{background:#21201c;color:#fff9df;text-align:center;border-radius:7px;padding:18px 8px;white-space:pre-line;min-height:126px;font-size:clamp(19px,3vw,24px);overflow-wrap:anywhere}
input,button,select,.local{font:inherit;font-size:16px;max-width:100%;min-height:46px;padding:8px 13px;border:1px solid #756f60;border-radius:6px;margin:4px 0;cursor:pointer}
button{background:#a63318;color:white;border-color:#a63318}button:disabled{opacity:.45}#status,small{color:#923416}small{letter-spacing:.04em}#lines{display:flex;flex-wrap:wrap;gap:5px}#lines button,#guide,#backup,#jump{background:transparent;color:#363326;border-color:#a49a87}#lines .current{background:#302d27;color:white}#lines button{overflow-wrap:anywhere}#file{position:absolute;width:1px;opacity:0;min-height:0;padding:0}.local{display:inline-block}.local:focus-within,:focus-visible{outline:3px solid #256881}#time{font:15px monospace}#source{overflow-wrap:anywhere;display:block}#status{font-weight:bold}
</style>
<small>高雜訊工作室　／　歌詞工作臺</small>
<h1>聽一句，對一句。</h1>
<p>我準備了四句練習稿。先跟著伴奏試試，或選自己的音檔。錄音只在這台裝置播放。</p>
<button id="practice">播放練習伴奏</button> <label class="local">選本機音檔<input id="file" type="file" accept="audio/*"></label>
<small id="source" role="status">24 秒器樂練習，沒有演唱人聲</small>
<audio id="audio" controls></audio>
<div id="cue"></div>
<button id="jump">跳到首句</button>　<output id="time"></output>
<div id="lines" aria-label="從指定句子播放"></div>
<h2><label for="box">調整文字與時間</label></h2>
<p>從第一行試起，把 3750 改成 4500，再點「天光矣」。第一句會多留 0.75 秒。</p>
<small>開始毫秒 | 結束毫秒 | 漢字 | 臺羅</small>
<textarea spellcheck="false" id="box" rows="5">SAMPLE</textarea>
<div id="status" role="status"></div>
<p>每行一句。換自己的歌時要重填時間，重複的副歌也各寫一次。關閉前先存工作稿。</p>
<button id="backup">存工作稿 TXT</button> <button id="guide">下載伴奏 WAV</button>
<h2>匯出字幕</h2>
<p>影片剪輯選 SRT，網頁選 VTT，音樂播放器選 LRC。LRC 會把雙語排成一行。</p>
<select id="lang" aria-label="文字"><option value="both">漢字＋臺羅</option><option value="han">漢字</option><option value="tailo">臺羅</option></select>
<select id="fmt" aria-label="格式"><option value="srt">SRT</option><option value="vtt">VTT</option><option value="lrc">LRC</option></select>
<button id="save">下載字幕</button>
<script>ENGINE</script></html>
