<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';media-src blob:;img-src data:;base-uri 'none';form-action 'none'">
<title>RinanCommons song 3.0｜台語試唱與逐字字幕</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f7f4eb;color:#24251f;font:17px/1.7 system-ui,sans-serif;overflow-wrap:anywhere}main{max-width:1160px;width:92%;margin:auto;padding-bottom:40px}header,footer,.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header,footer{justify-content:space-between;border-bottom:1px solid #cec8b9;padding:18px 0;font-size:14px}footer{margin-top:28px;border-top:1px solid #cec8b9;border-bottom:0}h1,h2,p{margin:0}h1{font:700 clamp(28px,4vw,46px)/1.3 serif;margin:24px 0 10px}h2{font-size:20px;margin-bottom:12px}small,.hint{color:#595b53;font-size:15px}a{color:inherit;text-underline-offset:4px}b,.mark{color:#a23918}.grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr);gap:22px;margin-top:22px;align-items:start}
section{min-width:0;background:#fffef9;border:1px solid #d6d0c1;border-radius:18px;padding:22px}textarea,button,input,select,.save{font:inherit;font-size:16px;max-width:100%;color:inherit;background:#fffef9;border:1px solid #aea996;border-radius:10px;padding:8px 13px;min-height:46px}button,.save,summary{cursor:pointer}button[aria-pressed=true],.go{background:#a43b1d;border-color:#a43b1d;color:white}.go{font-weight:bold;width:100%;margin:10px 0}
:focus-visible{outline:3px solid #307382;outline-offset:3px}textarea{width:100%;resize:vertical;font-size:18px;margin:10px 0 0;line-height:1.75}details{border-top:1px solid #dbd6ca;margin-top:12px;padding-top:8px}summary{font-weight:600;padding:9px 0}label{display:block;margin-top:10px}input[type=file]{display:block;width:100%;font-size:14px}audio{width:100%;margin:10px 0}#stage{padding:22px 14px;background:#193e36;border-radius:12px;color:white;text-align:center;min-height:143px;display:grid;align-content:center;gap:10px}#han{font:700 clamp(23px,2.4vw,31px)/1.5 serif}#tl{font-size:18px;line-height:1.9}#stage span{background:linear-gradient(90deg,#ffda87 var(--fill,0%),#fff 0);background-clip:text;-webkit-background-clip:text;color:transparent}#tl span{display:inline-block;margin-inline:3px}
#timeline,#flags{display:grid;gap:6px;max-height:300px;overflow:auto;margin:12px 0}#timeline button,#flags button{text-align:left;width:100%}#timeline .active{background:#f7ead5;border-color:#b9734a}.save{text-decoration:none;background:#f4f0e4}#notes,#message,#info{white-space:pre-line;font-size:15px}#message{color:#9d3214}#notes{max-height:220px;overflow:auto}#empty{padding:30px 18px;background:#193e36;color:white;border-radius:12px}#empty strong{display:block;font-size:23px;color:#ffda87}#empty p{margin:12px 0}.tags{color:#ffe0a1;font-size:14px}button:hover,.save:hover{box-shadow:inset 0 0 0 2px currentColor}button:disabled{opacity:.6}
@media(max-width:760px){.grid{grid-template-columns:minmax(0,1fr);gap:15px}section{padding:15px}header{padding:12px 0}h1{margin-top:16px}.row{gap:7px}body{font-size:16px}textarea{font-size:17px}#stage{padding:16px 8px}.save,button{padding:9px 11px}}
</style></head><body><main>
<header><strong>RinanCommons song　<b>3.0</b></strong><a href="https://www.rinancommons.com/song/">回歌曲手記 ↗</a></header>
<h1>台語試唱與逐字字幕</h1><p>填四句歌詞，聽兩種旋律。合成聲用來抓節拍，口音請再核對。</p>
<div class="grid"><section><h2>01　寫副歌</h2>
<div class="row"><button id="lyric" aria-pressed="true">我有歌詞</button><button id="story" aria-pressed="false">我有故事</button><button id="demo">載入範例</button></div>
<label id="help" for="text">一句一行。可接「|」指定整句臺羅。</label>
<textarea id="text" rows="5" maxlength="5000" spellcheck="false">火車到站雨猶咧落
阿母提傘來接我
我共雨傘提過來
換我送你轉去厝</textarea>
<details id="extra"><summary>已有錄音？選音檔自動對時</summary>
<label>本機音檔（8 分鐘內）<input type="file" id="file" accept="audio/*"></label>
<p class="hint">建議用清唱。伴奏、間奏和合唱會讓時間偏移。歌詞請照演唱順序填，副歌重複也要寫。</p>
<label>選填，音素或逐詞時間 JSON<input type="file" id="frames" accept=".json"></label>
<button id="clear">移除檔案</button></details>
<button id="make" class="go">產生兩版試唱與字幕</button>
<p role="status" id="message"></p>
<small>在裝置上運算，不上傳錄音。關掉前請下載結果。</small>
<details id="check"><summary>查看臺羅與多音字</summary><p id="notes">產生試唱後，這裡會列出讀音。</p><button id="edit" hidden>把臺羅帶回歌詞修改</button></details></section>
<section id="result"><h2>02　聽副歌</h2>
<div id="empty"><div class="tags">四句範例　／　換我提傘</div><strong>火車到站雨猶咧落</strong><p>「提傘」和「提過來」的「提」，都先用 the̍h 試唱。</p>按「產生兩版試唱與字幕」就能聽。</div>
<div id="ready" hidden><div class="row" id="takes"></div>
<audio controls playsinline id="player"></audio>
<div id="stage"><div id="han"></div><div id="tl"></div></div>
<p id="info"></p><div id="flags"></div>
<details><summary>逐句重聽與微調</summary><p class="hint">點一句跳到開頭。選字後可前後調整 50 毫秒。</p>
<div id="timeline"></div><select aria-label="選字" id="which"></select><div class="row"><button id="early">提早 50 ms</button><button id="late">延後 50 ms</button></div></details>
<h2>03　下載目前版本</h2><div class="row" id="files"></div>
<p class="hint">ASS 是逐字亮色字幕，SRT、VTT、LRC 以句為單位。匯出後用同一版音檔播放。</p></div>
</section></div>
<details><summary>哪些地方要自己再聽？</summary><p>這裡以臺羅詞典和常見語境選音，讀音以本調為主。合成器把聲母、韻母放上旋律，無法示範完整的連讀變調。錄音分析會標出音量偏低或母音差距較大的位置，有伴奏時容易誤判。待聽的字可用另一條合成聲試改，原音保留。</p></details>
<footer><span>高雜訊工作室　邱大澤</span><span>讀音資料改編自 <a href="https://github.com/andreihar/taibun">Taibun 1.1.8</a>、ChhoeTaigi、iTaigi · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></span></footer></main>
<script>
/*ENGINE*/
</script></body></html>
