'use strict'
const $=s=>document.getElementById(s),all=s=>[...document.querySelectorAll(s)],v=s=>$(s).value.trim(),line=s=>s.split(/\s+/),enc=s=>new TextEncoder().encode(s),[lex,alts]=DICT
let timer;function msg(s){clearTimeout(timer);$('msg').textContent=s;timer=setTimeout(()=>$('msg').textContent='',5000)}
function btn(p,s,fn){let b=document.createElement('button');b.textContent=s;b.onclick=fn;p.append(b);return b}
function save(name,x){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([x]));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000)}
const names=['台語校音','拍子與和弦','地區讀音','生成助手','對時與匯出','辭典與語料']
let tab=START,rows=[],units=[],sel,changes={},records=[],settings,previous,clip=null,selected=0,next=0,loop=false,stop=Infinity,cache=-2
function openTab(i,scroll=true){
 tab=i;all('section').forEach((s,j)=>s.hidden=i!==j);all('nav button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));if(i!==4)$('player').pause();if(i!==1)$('music').pause();if(scroll){const n=document.querySelector('nav');if(n.getBoundingClientRect().top<0||innerWidth<821)n.scrollIntoView();if(innerWidth<821)collapse(true)}
}
names.forEach((s,i)=>btn(document.querySelector('nav'),s,()=>openTab(i)).innerHTML='<small>0'+(i+1)+'</small>'+s)
const syll=t=>t.split(/[\s-]+/).filter(Boolean),plain=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function showToken(o){
 $('picked').textContent=o.word;sel=o;all('.chip').forEach(b=>b.setAttribute('aria-pressed',b===o.button))
 let opts=[...new Set([lex[o.word],...(alts[o.word]||[])].filter(Boolean))],hint=({'沓沓':'試著先念「沓沓」，再把「坐」接上去。若聽不清楚，可比較「慢慢」。','坐':'咱慢慢坐，這裡用 tsē。','提':'提傘的「提」可試 the̍h。','行':'行路 kiânn-lōo，銀行 gîn-hâng。'})[o.word]||''
 $('reading').value=o.t==='?'?'':o.t
 let u=syll(o.t).map(plain)
 $('why').textContent='「'+o.word+'」'+(opts.join(' ／ ')||'沒有收錄，請查辭典。')+' '+hint+(u.some(x=>x.includes('nn'))?'\n鼻化音，nn 表示鼻化。':'')+(u.some(x=>/[ptkh]$/.test(x))?'\n入聲，聽字尾有沒有拖到下一拍。':'')
}
function read(){
 numberLines();
 rows=[];units=[];sel=null;$('tokens').replaceChildren();let first,focus
 for(let raw of v('lyrics').split(/\n/)){
 let chars=Array.from(raw.replace(/[\s\p{P}]/gu,''));if(!chars.length)continue
 let row={h:chars.join(''),a:units.length,u:[]},box=document.createElement('div');box.className='row';box.dataset.line=String(rows.length+1).padStart(2,'0');$('tokens').append(box)
 for(let i=0;i<chars.length;){
 let n=Math.min(8,chars.length-i),word
 while(n){word=chars.slice(i,i+n).join('');if(n===1||Object.hasOwn(lex,word))break;n--}
 let key=units.length,t=changes[key]||lex[word]||'?';if(syll(t).length!==n)t=Array(n).fill('?').join(' ')
 let o={word,t,key,n};o.button=btn(box,word,()=>showToken(o));o.button.className='chip';let span=document.createElement('span');span.textContent=t;o.button.append(span)
 if(!first)first=o;if(key===window.chosen)focus=o
 syll(t).forEach((tl,j)=>{let u={h:chars[i+j],tl,row:rows.length};row.u.push(u);units.push(u)});i+=n
 }
 row.t=row.u.map(u=>u.tl).join(' ');rows.push(row)
 }
 $('aligned').textContent=rows.map(r=>r.h+'\n'+r.t).join('\n\n')
 $('stats').textContent=rows.length+' 句 · '+units.length+' 個字位\n'+units.filter(x=>x.tl==='?').length+' 個待查讀音'
 const summary=$('stats').textContent.split(String.fromCharCode(10));$('stats').textContent=summary[0];let badge=document.createElement('em');badge.textContent=summary[1];$('stats').append(badge);if(first)showToken(focus||first);else{$('picked').textContent='—';$('reading').value='';$('why').textContent='請先輸入台語漢字。'}
 update();if(clip){cache=-2;drawTicks();sync()}
}
$('apply').onclick=()=>{let a=syll(v('reading').normalize('NFC'));if(!sel||a.length!==sel.n||a.some(s=>!/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*$/u.test(s)))return msg('請按字數填寫臺羅，以空格或連字號隔開。');changes[sel.key]=a.join(' ');window.chosen=sel.key;read();msg('已更新這一處，讀音請再聽校。')}
$('textOut').onclick=()=>save('tailo.txt',$('aligned').textContent+'\n'+v('heard'))
$('lyrics').oninput=()=>{changes={};window.chosen=-1;pending=null;$('file').value='';clearClip();read()}
const scale=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'],tri={C:[0,4,7],Dm:[2,5,9],Em:[4,7,11],F:[5,9,12],G:[7,11,14],Am:[9,12,16]},hz=m=>440*2**((m-69)/12)
function update(){
 const bpm=+v('bpm'),shift=+v('shift'),db=+v('db'),ch=line(v('chords')),voice=v('voice')
 let err=!units.length?'先寫一句歌詞。':!['bpm','shift','db'].every(id=>v(id)&&$(id).checkValidity())?'請檢查速度、移調和音量的範圍。':ch.some(x=>!Object.hasOwn(tri,x))?'和弦請用 C Dm Em F G Am，空格分開。':''
 $('meters').replaceChildren();if(err){settings=null;$('score').textContent=err;$('plan').value='';$('singText').value=v('lyrics');return}
 const notes=[];let beats=0,prog=ch.map(c=>scale[(tri[c][0]+shift+12)%12]+(c.endsWith('m')?'m':''))
 let desc=rows.map((r,i)=>{
 const c=ch[i%ch.length],d=r.u.length>7?.5:1,len=Math.ceil(r.u.length*d/4)*4
 let tones=r.u.map((u,j)=>{let m=60+shift+tri[c][[0,1,2,1,0,2,1,0][j%8]],t=(beats+j*d)*60/bpm
 notes.push({t,d:d*60/bpm,m,c,j});return scale[m%12]+(Math.floor(m/12)-1)})
 beats+=len
 return r.h+'　'+r.u.length+' 字位 · '+len+' 拍 · '+prog[i%ch.length]+'\n'+tones.join(' ')+(d<1?'　每拍兩字，可試著拆句':'')
 })
 let summary=bpm+' BPM，4/4 拍，'+voice+'，'+prog.join(' → ')+'，移調 '+shift+' 半音，增益 '+db+' dB'
 let obj={notes,summary,voice,shift,db,dur:beats*60/bpm,bpm}
 if(settings&&(settings.summary!==summary||settings.notes.length!==notes.length))previous=settings
 if(clip?.generated&&clip.summary!==summary){$('report').textContent='編曲已變更，請先儲存舊進度，再按「載入現在的編曲」更新。'}
 settings=obj;$('score').textContent=summary+'\n逐字配音符，暫按一字一音節。\n\n'+desc.join('\n\n')
 notes.slice(0,60).forEach(n=>{let i=document.createElement('i');i.style.height=(n.m-42)*1.35+'px';i.title=hz(n.m).toFixed(1)+' Hz';$('meters').append(i)})
 $('singText').value=v('lyrics');let sun=v('service')==='Suno';$('kind').textContent=sun?'Styles · 編曲要求':'Flow Music · 生成要求'
 $('plan').value='臺灣台語獨唱（Taiwanese Hokkien），依照歌詞逐句唱。'+summary+'。'+v('style')+(v('change')?'\n第二版修改要求：'+v('change'):'')
 $('launch').href=sun?'https://suno.com/create':'https://www.flowmusic.app/'
}
for(let s of ['bpm','shift','voice','db','chords','style','service','change'])$(s).oninput=update
$('parse').onclick=()=>{
 let s=v('natural').replace(/降半音/g,'降1半音').replace(/升半音/g,'升1半音'),b=s.match(/(\d+)\s*bpm/i),m=s.match(/(升高|降低|升|降|高|低)\s*(\d+|一|兩|二|三|四|五)\s*個?半音/),a=[]
 const change=(id,val)=>{if(val==null)return;let e=$(id);if(e.type==='number')val=Math.max(+e.min,Math.min(+e.max,val));e.value=val;a.push(val)}
 change('bpm',b?+b[1]:/慢/.test(s)?+v('bpm')-8:/快/.test(s)?+v('bpm')+8:null)
 if(m)change('shift',+v('shift')+(/低|降/.test(m[1])?-1:1)*({'一':1,'兩':2,'二':2,'三':3,'四':4,'五':5}[m[2]]||+m[2]))
 change('db',/輕|小聲/.test(s)?+v('db')-3:/大聲/.test(s)?+v('db')+3:null)
 change('voice',s.includes('吉他')?'木吉他':s.includes('鋼琴')?'鋼琴':null)
 change('chords',s.includes('小調')?'Am F C G':s.includes('明亮')?'C G Am F':null)
 update();msg(a.length?'已套用 '+a.join('、'):'沒有辨認到設定，請參考下方用語。')
}
$('reset').onclick=()=>{['bpm','shift','db','voice','chords'].forEach((id,i)=>$(id).value=[86,0,-6,'鋼琴','C G Am F'][i]);update()}
function render(o){
 if(!o||o.dur>360)throw Error('請檢查編曲欄位，長度須在 6 分鐘內。')
 let rate=22050,x=new Float32Array(Math.ceil(o.dur*rate)),gain=10**(o.db/20),g=o.voice==='木吉他'
 function tone(t,d,m,amp){
 let start=Math.round(t*rate),len=Math.min(Math.round(d*rate),x.length-start),freq=2*Math.PI*hz(m)/rate
 for(let j=0;j<len;j++){
 let w=j*freq,e=Math.min(1,j/130,(len-1-j)/420)*Math.exp(-(g?5:2.5)*j/rate)
 x[start+j]+=gain*amp*e*(Math.sin(w)+(g?.38:.16)*Math.sin(2*w)+.09*Math.sin(3*w))
 }}
 for(let n of o.notes){tone(n.t,n.d*.93,n.m,.31);if(!n.j)tri[n.c].forEach((f,i)=>tone(n.t+i*(g?.026:0),3.7*60/o.bpm,48+o.shift+f,.092))}
 let b=new ArrayBuffer(44+x.length*2),d=new DataView(b),a=new Uint8Array(b)
 for(let [k,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])a.set(enc(s),k)
 for(let [k,v] of [[4,b.byteLength-8],[16,16],[24,rate],[28,rate*2],[40,x.length*2]])d.setUint32(k,v,true)
 for(let [k,v] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(k,v,true)
 let peak=0,sum=0;for(let i=0;i<x.length;i++){let v=Math.max(-1,Math.min(1,x[i]));peak=Math.max(peak,Math.abs(v));sum+=v*v;d.setInt16(44+i*2,v*32767,true)}
 $('level').textContent='峰值 '+(20*Math.log10(peak)).toFixed(1)+' dBFS · RMS '+(10*Math.log10(sum/x.length)).toFixed(1)+' dBFS'
 return new Blob([b],{type:'audio/wav'})
}
function load(a,file){if(a.src)URL.revokeObjectURL(a.src);a.src=URL.createObjectURL(file)}
for(let id of ['demo','old','wav'])$(id).onclick=()=>{try{let o=id==='old'?previous:settings;if(!o)return msg('請先套用一次有效的編曲設定。');let x=render(o);if(id==='wav')return save('score.wav',x);load($('music'),x);$('music').play();$('level').textContent=o.summary+'。'+$('level').textContent}catch(e){msg(e.message)}}
const fields=['place','scene','word','base','local','sung','ref']
for(let s of ['臺中偏漳腔 ke hué','鹿港偏泉腔 kue hér','金門偏泉腔 kue hér','三峽偏泉腔 kere hér','新竹偏泉腔 kue hér','臺北偏泉腔 kue hé','馬公偏泉腔 kue hé','宜蘭偏漳腔 ke hué','臺南混合腔 ke hué','高雄混合腔 ke hué']){
 let r=$('geo').insertRow();for(let x of line(s))r.insertCell().textContent=x
}
function list(){ $('records').textContent=records.map(r=>r.join(' · ')).join('\n')||'未記錄'}
$('record').onclick=()=>{if(!v('place')||!v('word')||!v('ref')||!v('local'))return msg('請填地區、詞語、當地念法及來源。');records.push(fields.map(v));list()}
$('geoOut').onclick=()=>save('region.tsv','\uFEFF地區\t場合\t詞語\t本調\t地方音\t唱法\t來源\n'+records.map(r=>r.map(s=>s.replace(/[\t\r\n]/g,' ').replace(/^([=+@-])/,"'$1")).join('\t')).join('\n'))
for(let [id,k] of [['copyLyrics','singText'],['copyPlan','plan']])$(id).onclick=async()=>{try{await navigator.clipboard.writeText(v(k));msg('已複製')}catch{$(k).select();msg('請複製選取的文字。')}}
$('sendText').onclick=()=>save('prompt.txt',v('service')+'\n'+v('plan')+'\n\n歌詞\n'+v('singText')+'\n\n讀音查核用，勿當歌詞\n'+$('aligned').textContent)
for(let [title,why,url] of [
 ['教育部臺灣台語常用詞辭典','查本調、文白讀、例句、部分地區音差。先查整個詞。','https://sutian.moe.edu.tw/'],
 ['國教院台語語料庫','找一句話裡常接什麼詞，核對用法和地名。查得到的文本不一定能再散布。','https://tggl.naer.edu.tw/'],
 ['ChhoeTaigi 找台語','比較不同年代的字典。下載前逐部核對作者與授權。','https://github.com/ChhoeTaigi/ChhoeTaigiDatabase'],
 ['iCorpus 漢字與臺羅','查看對齊文本。抽查人名、斷詞與單字讀音，保留出處。','https://github.com/Taiwanese-Corpus/icorpus_ka1_han3-ji7'],
 ['Taibun','追查本機查詞資料的來源及授權。','https://github.com/andreihar/taibun'],
 ['Suno 歌詞教學','用自己的歌詞試唱。','https://help.suno.com/en/articles/2415873'],
 ['Google 音樂生成文件','查閱 Lyria 續改與分段生成的範例。','https://aistudio.google.com/docs/music-generation']
]){let a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=title+' ↗';let p=document.createElement('p');p.textContent=why;$('links').append(a,p)}
$('sourceOut').onclick=()=>save('sources.txt',all('#links a').map(x=>x.textContent+' '+x.href).join('\n')+'\n'+v('source'))
const player=$('player')
function clearClip(){player.pause();if(player.src)URL.revokeObjectURL(player.src);player.removeAttribute('src');player.load();clip=null;peaks=[];plot();$('waveNote').textContent='';loop=false;stop=Infinity;cache=-2;next=selected=0;$('loop').setAttribute('aria-pressed','false');for(let k of ['ticks','caption','report','cue','seconds'])$(k).textContent='';$('seconds').value='';$('slow').textContent='0.75 倍速'}
function valid(){return clip&&clip.times.every((x,i)=>Number.isFinite(x)&&x>=0&&x<clip.dur&&(!i||x>=clip.times[i-1]+30))}
function choose(i){selected=i;plot();$('seconds').value=(clip.times[i]/1000).toFixed(3);all('#ticks button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i))}
function drawTicks(){
 $('ticks').replaceChildren();units.forEach((u,i)=>btn($('ticks'),u.h+' '+(clip.times[i]/1000).toFixed(2),()=>{choose(i);player.currentTime=clip.times[i]/1000;sync()}))
 choose(selected);$('report').textContent=clip.name+' · '+clip.origin+'\n人工標記 '+clip.marks.filter(Boolean).length+' / '+units.length+' 字　'+(valid()?'時間順序正常':'時間重疊或超出音檔，請修正')+'\n'+units.filter(x=>x.tl==='?').length+' 字讀音待查'
 $('tap').textContent=next<units.length?'標第 '+(next+1)+' 字「'+units[next].h+'」':'已標完'
}
function sync(){
 if(!clip)return
 let t=player.currentTime*1000,r=rows[units[selected].row]
 if(loop&&t>=(clip.times[r.a+r.u.length]??clip.dur)-20){player.currentTime=clip.times[r.a]/1000;t=clip.times[r.a]}
 if(t>=stop){player.pause();stop=Infinity}
 let i=clip.times.findLastIndex(x=>x<=t);if(cache===i)return;cache=i
 let row=rows[units[Math.max(0,i)].row];$('caption').replaceChildren()
 row.u.forEach((u,j)=>{let x=document.createElement(j+row.a<=i?'b':'span');x.textContent=u.h;if(j+row.a===i)x.style.textDecoration='underline';$('caption').append(x)})
 let sub=document.createElement('i');sub.textContent=row.t;$('caption').append(sub)
 $('cue').textContent=i<0?'等待第一字':(i+1)+' / '+units.length+'　'+units[i].h+' · '+(clip.times[i]/1000).toFixed(3)+' 秒　'+(clip.marks[i]?'手動':clip.origin)
}
function frame(){sync();if(!player.paused)requestAnimationFrame(frame)}
player.onplay=frame;player.onseeked=sync;player.onended=()=>{if(loop&&clip){player.currentTime=clip.times[rows[units[selected].row].a]/1000;player.play()}}
function setup(obj){clearClip();clip=obj;load(player,obj.file);analyse(obj);drawTicks();sync()}
function use(){
 try{let file=render(settings);pending=null;setup({file,generated:true,summary:settings.summary,name:'score.wav',dur:Math.round(settings.dur*1000),times:settings.notes.map(n=>Math.round(n.t*1000)),marks:units.map(()=>false),origin:'樂譜拍點'});$('file').value=''}catch(e){msg(e.message)}
}
$('use').onclick=use
let pending=null
$('file').onchange=()=>{
 let file=$('file').files[0];if(!file)return
 if(!units.length||file.size>80000000){$('file').value='';return msg('請先填歌詞，音檔限 80 MB。')}
 let probe=new Audio();probe.preload='metadata';load(probe,file)
 probe.onerror=()=>{URL.revokeObjectURL(probe.src);msg('無法開啟，請改選 WAV 或 MP3。');$('file').value=''}
 probe.onloadedmetadata=()=>{
 URL.revokeObjectURL(probe.src);if(file!==$('file').files[0])return
 let dur=Math.round(probe.duration*1000);if(!units.length||!Number.isFinite(dur)||dur<units.length*30){$('file').value='';return msg('音檔太短或無法取得長度。')}
 let ok=pending&&!pending.generated&&pending.size===file.size&&pending.name===file.name&&Math.abs(pending.dur-dur)<100&&pending.times.length===units.length
 setup({file,name:file.name,dur,times:ok?pending.times:units.map((_,i)=>Math.floor(i*dur/units.length)),marks:ok?pending.marks:units.map(()=>false),origin:ok?'載入舊稿，請核對版本':'平均估時'});pending=null
 }}
function setTime(i,ms,tapping=false){
 if(!clip)return
 let x=Math.round(ms)
 if(!Number.isFinite(x)||x<0||x>clip.dur-30||(i&&x<clip.times[i-1]+30))return msg('時間須在音檔內，並比前字晚至少 0.03 秒。')
 let j=i+1
 if(tapping||x+30>(clip.times[j]??Infinity)){while(j<units.length&&!clip.marks[j])j++
 let end=clip.times[j]??clip.dur
 if(end-x<(j-i)*30)return msg('和後面的時間重疊，請先調整後一字。')
 for(let k=i+1;k<j;k++)clip.times[k]=x+Math.floor((end-x)*(k-i)/(j-i))
 if(j>i+1)clip.origin='含重新分配的估時'}
 clip.times[i]=x;clip.marks[i]=true;selected=i;if(tapping)next++;cache=-2;drawTicks();sync()
}
$('tap').onclick=()=>{if(clip&&next<units.length)setTime(next,player.currentTime*1000,true)}
document.onkeydown=e=>{if(tab===4&&clip&&e.code==='Space'&&!['TEXTAREA','INPUT','SELECT','AUDIO'].includes(e.target.tagName)){e.preventDefault();if(!e.repeat)$('tap').click()}}
$('undo').onclick=()=>{if(clip&&next){selected=--next;clip.marks[next]=false;player.currentTime=clip.times[next]/1000;cache=-2;drawTicks();sync()}}
$('mark').onclick=()=>{if(v('seconds'))setTime(selected,+v('seconds')*1000)}
for(let [k,n] of [['minus',-50],['plus',50]])$(k).onclick=()=>{if(clip)setTime(selected,clip.times[selected]+n)}
$('slow').onclick=()=>{player.playbackRate=player.playbackRate===1?.75:1;$('slow').textContent=player.playbackRate===1?'0.75 倍速':'恢復原速'}
$('loop').onclick=()=>{if(!clip)return;loop=!loop;$('loop').setAttribute('aria-pressed',loop);stop=Infinity;if(loop){player.currentTime=clip.times[rows[units[selected].row].a]/1000;player.play()}}
$('rehear').onclick=()=>{if(!clip)return;if(loop)$('loop').click();player.currentTime=Math.max(0,clip.times[selected]-500)/1000;stop=(clip.times[selected+1]??clip.dur)+450;player.play()}
const pad=(x,n=2)=>String(x).padStart(n,'0')
function stamp(ms,k){
 let t=Math.round(ms/10),s=Math.floor(t/100),m=Math.floor(s/60),h=Math.floor(m/60)
 if(k==='l')return pad(m)+':'+pad(s%60)+'.'+pad(t%100)
 if(k==='a')return h+':'+pad(m%60)+':'+pad(s%60)+'.'+pad(t%100)
 return pad(h)+':'+pad(m%60)+':'+pad(s%60)+(k==='s'?',':'.')+pad(t%100*10,3)
}
function subs(){
 let {times:t,dur}=clip,srt='',vtt='WEBVTT\n\n',lrc='',ass=`[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Noto Sans CJK TC,48,&H0065DEFF,&H00FFFFFF,&H00202020,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,40,40,60,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
 rows.forEach((r,i)=>{
 let a=t[r.a],b=t[r.a+r.u.length]??dur
 for(let k of ['s','v']){let line=stamp(a,k)+' --> '+stamp(b,k)+'\n'+r.h+'\n'+r.t+'\n\n';if(k==='s')srt+=(i+1)+'\n'+line;else vtt+=line}
 lrc+='['+stamp(a,'l')+']'+r.h+'  '+r.t+'\n'
 let parts=r.u.map((u,j)=>'{\\kf'+(Math.round((t[r.a+j+1]??dur)/10)-Math.round(t[r.a+j]/10))+'}'+u.h).join('')
 ass+='Dialogue: 0,'+stamp(a,'a')+','+stamp(b,'a')+',Default,,0,0,0,,'+parts+'\\N{\\fs29}'+r.t+'\n'
 })
 return {'song.ass':ass,'song.srt':srt,'song.vtt':vtt,'song.lrc':lrc,'timing.json':JSON.stringify(units.map((u,i)=>({...u,ms:t[i],origin:clip.marks[i]?'手動':clip.origin})),null,2)}
}
function zip(entries){
 let chunks=[],central=[],pos=0,size=0,table=Array.from({length:256},(_,i)=>{for(let n=0;n<8;n++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i})
 function le(...nums){let a=[];for(let n of nums){a.push(n&255,n>>>8&255)}return new Uint8Array(a)}
 for(let [name,bytes] of entries){
 let k=enc(name),n=bytes.length,c=-1;for(let b of bytes)c=table[(c^b)&255]^(c>>>8);c^=-1
 let body=le(20,2048,0,0,33,c,c>>>16,n,n>>>16,n,n>>>16,k.length,0)
 chunks.push(le(0x4b50,0x403),body,k,bytes)
 central.push(le(0x4b50,0x201,20),body,le(0,0,0,0,0,pos,pos>>>16),k)
 pos+=30+n+k.length;size+=46+k.length
 }
 let n=entries.length;return new Blob([...chunks,...central,le(0x4b50,0x605,0,0,n,n,size,size>>>16,pos,pos>>>16,0)],{type:'application/zip'})
}
$('pack').onclick=async()=>{
 if(!clip){if(pending)return msg('請先選回原錄音。');if($('file').files.length)return msg('請等候音檔載入。');use()}
 if(clip?.generated&&clip.summary!==settings?.summary)return msg('編曲已變更，請重新載入。');if(!valid())return msg('請先檢查音檔和時間。')
 let file=clip.file,ext=clip.name.match(/\.(wav|mp3|ogg|flac|m4a|webm|aac|mp4|opus|aiff)$/i)?.[0]||'.audio',files=Object.entries(subs()).map(([k,x])=>[k,enc(x)])
 $('pack').disabled=true
 try{let b=await file.arrayBuffer();save('rinan-karaoke.zip',zip([['song'+ext,new Uint8Array(b)],...files]))}catch(e){msg('檔案讀取失敗，請重新選取。')}finally{$('pack').disabled=false}
}
const keys=['lyrics','heard','natural','bpm','db','shift','voice','chords','service','style','change','source',...fields]
$('keep').onclick=()=>save('rinan-session.json',JSON.stringify({version:1,fields:Object.fromEntries(keys.map(k=>[k,v(k)])),changes,records,audio:clip&&{generated:!!clip.generated,summary:clip.summary,name:clip.name,size:clip.file.size,dur:clip.dur,times:clip.times,marks:clip.marks,origin:clip.origin}},null,2))
$('restore').onchange=async()=>{
 try{
 let f=$('restore').files[0];if(!f||f.size>2000000)throw Error()
 let o=JSON.parse(await f.text())
 if(o.version!==1||!keys.every(k=>typeof o.fields[k]==='string'&&o.fields[k].length<=10000)||o.fields.lyrics.length>2000||!Object.values(o.changes).every(t=>typeof t==='string'&&/^[\p{Script=Latin}\p{M} -]+$/u.test(t))||!o.records.every(a=>Array.isArray(a)&&a.length===7&&a.every(x=>typeof x==='string')))throw Error()
 if(o.audio&&(!o.audio.times.every(Number.isFinite)||o.audio.marks.length!==o.audio.times.length||typeof o.audio.name!=='string'))throw Error()
 clearClip();$('file').value='';keys.forEach(k=>$(k).value=o.fields[k]);changes=o.changes;records=o.records;list();read();pending=o.audio
 if(pending&&pending.name==='score.wav'&&pending.origin!=='平均估時'&&settings&&Math.round(settings.dur*1000)===pending.dur&&pending.times.length===units.length&&pending.generated&&(!pending.summary||pending.summary===settings.summary)){let old=pending;use();clip.times=old.times;clip.marks=old.marks;clip.origin=old.origin;drawTicks();pending=null}
 msg(pending?'請再選同一份音檔以載回時間。':'已讀取進度。')
 }catch{msg('無法讀取，請選擇本工具匯出的 JSON。')}
}
let peaks=[],waveDur=0
const canvas=$('wave'),ctx=canvas.getContext('2d')
async function analyse(obj){
 peaks=[];waveDur=0;plot();$('waveNote').textContent='正在讀取聲音…'
 if(obj.dur>600000){$('waveNote').textContent='超過十分鐘，請以播放與秒數對時。';return}
 try{
 const ac=new OfflineAudioContext(1,1,16000),buffer=await ac.decodeAudioData(await obj.file.arrayBuffer())
 if(clip!==obj)return
 const x=buffer.getChannelData(0);waveDur=buffer.duration
 let step=Math.max(1,Math.round(buffer.sampleRate*.005))
 for(let j=0;j<x.length;j+=step){let max=0;for(let k=j;k<Math.min(x.length,j+step);k++)max=Math.max(max,Math.abs(x[k]));peaks.push(max)}
 $('waveNote').textContent='波形顯示第一聲道。點波形移動播放位置，再按「用播放位置」校正所選字。鼓聲也會出現峰值。';plot()
 }catch{if(clip===obj)$('waveNote').textContent='無法顯示波形，仍可使用秒數微調。'}
}
function plot(){
 let w=canvas.width,h=canvas.height;ctx.fillStyle='#153e36';ctx.fillRect(0,0,w,h)
 if(!clip||!peaks.length)return
 ctx.fillStyle='#83bd9d'
 for(let i=0;i<w;i++){let a=0;for(let j=Math.floor(i*peaks.length/w);j<Math.ceil((i+1)*peaks.length/w);j++)a=Math.max(a,peaks[j]||0)
 let z=Math.sqrt(a)*h*.43;ctx.fillRect(i,h/2-z,1,Math.max(1,z*2))}
 ctx.fillStyle='#e9c883';for(let i=0;i<clip.times.length;i++)ctx.fillRect(w*clip.times[i]/clip.dur,0,2,i===selected?h:15)
 ctx.fillStyle='#fff';ctx.fillRect(w*player.currentTime/waveDur,0,4,h)
}
canvas.onclick=e=>{if(!clip)return;stop=Infinity;if(loop)$('loop').click();player.currentTime=clip.dur/1000*e.offsetX/canvas.getBoundingClientRect().width;plot()}
$('here').onclick=()=>setTime(selected,player.currentTime*1000)
player.addEventListener('timeupdate',plot)

const icons=[
'M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4',
'M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M9 4v4h4V4zM14 10v4h4v-4zM6 16v4h4v-4z',
'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1116 0ZM15 10a3 3 0 11-6 0 3 3 0 016 0Z',
'M9 17V6l10-2v11M9 17c0 4-6 5-6 2s6-4 6-2ZM19 15c0 4-6 5-6 2s6-4 6-2ZM4 3v5M1.5 5.5h5',
'M3 4h18v16H3zM6 12h4m3 0h5M6 16h12',
'M12 6C9 4 5 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-3-1-7-1-10 1v14',
'M3 10V5h7l2 2h8v3M2 10h20l-3 9H5Z',
'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
'M4 16 16 4l4 4L8 20H4ZM14 6l4 4'
]
function icon(i){return '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'}
all('nav button').forEach((b,i)=>b.innerHTML=icon(i)+'<span>'+names[i]+'</span>')
all('section h2').forEach((h,i)=>h.insertAdjacentHTML('afterbegin','<small>0'+(i+1)+'</small>'))
for(let [id,i] of [['loadBtn',6],['keep',7],['edit',8],['wav',7],['textOut',7],['pack',7],['geoOut',7],['sourceOut',7],['sendText',7]])$(id).insertAdjacentHTML('afterbegin',icon(i))
$('loadBtn').onclick=()=>$('restore').click()
function numberLines(){
 $('nums').textContent=$('lyrics').value.split('\n').map((_,i)=>String(i+1).padStart(2,'0')).join('\n')
 $('nums').style.transform='translateY(-'+$('lyrics').scrollTop+'px)'
}
$('lyrics').onscroll=numberLines
function collapse(on){
 document.querySelector('aside').classList.toggle('mini',on)
 $('edit').innerHTML=icon(8)+(on||innerWidth>820?'編輯':'收起')
 $('edit').setAttribute('aria-expanded',String(!on))
}
$('edit').onclick=()=>{
 if(innerWidth>820){$('lyrics').focus();return}
 let on=document.querySelector('aside').classList.contains('mini');collapse(!on);if(on)$('lyrics').focus()
}
if(innerWidth<=820)collapse(true)
const cards=all('#links a');cards.forEach((a,i)=>{
 let div=document.createElement('div'),p=a.nextElementSibling;div.className='linkcard';div.dataset.no=String(i+1).padStart(2,'0');a.before(div);div.append(a,p)
})
$('lyrics').addEventListener('input',()=>{$('lyrics').title='可直接編輯'})

read();openTab(tab,false)
