'use strict'
const $=s=>document.getElementById(s),all=s=>[...document.querySelectorAll(s)],v=s=>$(s).value.trim(),line=s=>s.split(/\s+/),enc=s=>new TextEncoder().encode(s),[lex,alts]=DICT
let timer;function msg(s){clearTimeout(timer);$('msg').textContent=s;timer=setTimeout(()=>$('msg').textContent='',2500)}
function btn(p,s,fn){let b=document.createElement('button');b.type="button";b.textContent=s;b.onclick=fn;p.append(b);return b}
function save(name,x){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([x]));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000)}
const names=['校音','編曲','腔調筆記','試唱稿','查詞']
let tab=START,rows=[],units=[],sel,changes={},records=[],settings,previous
function openTab(i,scroll=true){
 if(i!==0)endTrack()
 tab=i;all('section').forEach((s,j)=>s.hidden=i!==j);all('nav button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));document.body.classList.toggle('finding',i===4);if(i===4)refreshApply();songAudio.pause();resetPlayer();if(scroll)msg('');if(i!==1)$('music').pause();if(scroll){if(innerWidth<=820)collapse(true);navTop();if(i===4&&!viaFind&&!$('answers').childElementCount&&v('query'))searchTerms(false)}
}
names.forEach((s,i)=>btn(document.querySelector('nav'),s,()=>openTab(i)).innerHTML='<small>0'+(i+1)+'</small>'+s)
const syll=t=>t.split(/[\s-]+/).filter(Boolean),plain=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function showToken(o){
 window.chosen=o.key;inspect(o);$('picked').textContent=o.word;sel=o;all('.chip').forEach(b=>b.setAttribute('aria-pressed',b===o.button))
 let opts=[...new Set([lex[o.word],...(alts[o.word]||[])].filter(Boolean))],hint=({'沓沓':'試著先念「沓沓」，再把「坐」接上去。若聽不清楚，可比較「慢慢」。','坐':'咱慢慢坐，這裡用 tsē。','提':'提傘的「提」可試 the̍h。','行':'行路 kiânn-lōo，銀行 gîn-hâng。'})[o.word]||''
 $('reading').value=o.t==='?'?'':o.t
 let u=syll(o.t).map(plain)
 $('why').textContent='「'+o.word+'」'+(opts.join(' ／ ')||'沒有收錄，請查辭典。')+' '+hint+(u.some(x=>x.includes('nn'))?'\n鼻化音，nn 表示鼻化。':'')+(u.some(x=>/[ptkh]$/.test(x))?'\n入聲，聽字尾有沒有拖到下一拍。':'')
}

// Reuse the editor's segmentation so that an edit cannot assign a tone to a different word.
function nextWord(chars,i){
 let n=Math.min(8,chars.length-i)
 while(n>1&&!Object.hasOwn(lex,chars.slice(i,i+n).join('')))n--
 return {n,word:chars.slice(i,i+n).join('')}
}
function editLyrics(){
 clearUndo()
 const before=segments,after=[],retained={}
 let key=0,chosen=-1
 for(const line of v('lyrics').split(/\n/)){
  const chars=charsOf(line)
  for(let i=0;i<chars.length;){
   const {word,n}=nextWord(chars,i)
   after.push({word,key});key+=n;i+=n
  }
 }
 function carry(i,j){
  const old=before[i].key,dest=after[j].key
  if(Object.hasOwn(changes,old))retained[dest]=changes[old]
  if(sel&&old===sel.key)chosen=dest
 }
 // Most keystrokes affect one small run. Match both ends before aligning any interior runs.
 let l=0,m=before.length,n=after.length
 while(l<m&&l<n&&before[l].word===after[l].word){carry(l,l);l++}
 while(m>l&&n>l&&before[m-1].word===after[n-1].word)carry(--m,--n)
 if(m>l&&n>l&&Object.keys(changes).length){
  const width=n-l+1,d=new Uint16Array((m-l+1)*width)
  for(let i=m-1;i>=l;i--)for(let j=n-1;j>=l;j--){
   const p=(i-l)*width+j-l
   d[p]=before[i].word===after[j].word?1+d[p+width+1]:Math.max(d[p+1],d[p+width])
  }
  for(let i=l,j=l;i<m&&j<n;){
   const p=(i-l)*width+j-l
   if(before[i].word===after[j].word)carry(i++,j++)
   else if(d[p+1]>d[p+width])j++
   else i++
  }
 }
 changes=retained;window.chosen=chosen;read()
}
let lastCorrection=null,projectRevision=0
const undoChange=document.createElement('button')
undoChange.type='button';undoChange.id='undoChange';undoChange.hidden=true
$('tokens').closest('.checkGrid').before(undoChange)
function clearUndo(){lastCorrection=null;undoChange.hidden=true}
function rememberCorrection(append){
 lastCorrection={project:active,text:$('lyrics').value,changes:{...changes},chosen:sel?.key??-1}
 undoChange.textContent=append?'復原新增歌詞':'復原讀音'
 undoChange.hidden=false
}
undoChange.onclick=()=>{
 const old=lastCorrection
 clearUndo()
 if(!old||old.project!==active)return
 $('lyrics').value=old.text;changes=old.changes;window.chosen=old.chosen
 read();refreshApply()
 sel?.button.focus({preventScroll:true})
 sel?.button.scrollIntoView({block:'nearest'})
 msg('已復原')
}
function read(){
 if(tracking){tracking.audio.pause();endTrack()}
 numberLines();
 segments=[];rows=[];units=[];sel=null;$('tokens').replaceChildren();let first,focus
 for(let raw of v('lyrics').split(/\n/)){
 let chars=Array.from(raw.replace(/[\s\p{P}]/gu,''));if(!chars.length)continue
 let row={h:chars.join(''),a:units.length,u:[]},box=document.createElement('div');box.className='row';box.dataset.line=String(rows.length+1).padStart(2,'0');$('tokens').append(box)
 for(let i=0;i<chars.length;){
 const {n,word}=nextWord(chars,i)
 let key=units.length,t=changes[key]||lex[word]||'?';if(syll(t).length!==n)t=Array(n).fill('?').join(' ')
 let o={word,t,key,n};segments.push(o);o.button=btn(box,'',()=>showToken(o));o.button.className='chip'
 const han=document.createElement('strong');han.className='written'
 for(const c of word){const glyph=document.createElement('i');glyph.className='glyph';glyph.textContent=c;han.append(glyph)}
 o.button.append(han)
 let span=document.createElement('span');span.textContent=t;o.button.append(span)
 if(!first)first=o;if(key===window.chosen)focus=o
 syll(t).forEach((tl,j)=>{let u={h:chars[i+j],tl,row:rows.length};row.u.push(u);units.push(u)});i+=n
 }
 row.t=row.u.map(u=>u.tl).join(' ');rows.push(row)
 }
 if(!$('rhyme').hidden)showRhyme()
 $('aligned').textContent=rows.map(r=>r.h+'\n'+r.t).join('\n\n')
 $('stats').textContent=rows.length+' 句 · '+units.length+' 字\n'+units.filter(x=>x.tl==='?').length+' 個待查讀音'
 const summary=$('stats').textContent.split(String.fromCharCode(10));$('stats').textContent=summary[0];let badge=document.createElement('em');badge.hidden=!units.some(x=>x.tl==='?');badge.textContent=summary[1];$('stats').append(badge);if(first)showToken(focus||first);else{inspect(null);$('picked').textContent='—';$('reading').value='';$('why').textContent='請先輸入台語漢字。'}
 update()
}
$('apply').onclick=()=>{let a=syll(v('reading').normalize('NFC'));if(!sel||a.length!==sel.n||a.some(s=>!/^\p{Script=Latin}[\p{Script=Latin}\p{M}]*$/u.test(s)))return msg('請按字數填寫臺羅，以空格或連字號隔開。');rememberCorrection(false);changes[sel.key]=a.join(' ');window.chosen=sel.key;read();msg('已更新讀音')}
$('textOut').onclick=()=>save('tailo.txt',$('aligned').textContent+'\n'+v('heard'))
$('lyrics').oninput=editLyrics
// 〈走傱日南〉正式版第一輪副歌（0:41.33）的人聲旋律。每字記 [音高, 滑音位置, 滑到的音]，進拍見 chorusTimes，負值是提早進的弱起。
const songBeat=71/60000,songBar=4,chorusTune=[[[66,.6,59],[59],[59],[59,.4,62],[62],[57],[59],[59,.3,62],[62]],
 [[62],[64,.4,66],[66,.5,62],[62],[62],[62],[64],[66],[64],[64,.5,62],[62]],
 [[62],[62,.7,59],[59],[62,.55,59],[59,.4,62],[59,.45,62],[62],[62,.6,59],[59],[62],[62,.7,59]],
 [[57],[57],[66],[64],[64,.55,59],[57,.5,54],[54],[54],[64],[62]]]
const chorusTimes=[[41330,41930,42130,42350,42750,42970,43170,43380,43810],[44362,44590,44810,45140,45490,45930,46170,46390,46600,46820,47150],[47713,47950,48190,48430,48750,49150,49550,49790,49950,50190,50660],[50984,51220,51540,51860,52100,52580,53060,53300,53620,53940]].map((ts,i)=>ts.map(t=>(t-41330)*songBeat-i*songBar))
// 改過字數的句子沿用同一條旋律線：多的字分掉原本的音，少的字就併過去。
function chorusNote(row,j,n){
 const tune=chorusTune[row%4],at=chorusTimes[row%4],size=tune.length
 if(n===size)return {beat:at[j],g:tune[j]}
 const p=j*size/n,i=Math.floor(p),next=at[i+1]??songBar+(chorusTimes[(row+1)%4][0]||0)
 return {beat:at[i]+(next-at[i])*(p-i),g:p>i?[tune[i].at(-1)]:tune[i]}
}
const onChorus=()=>active==='casetrain'
const scale=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],tri={C:[0,4,7],Dm:[2,5,9],Em:[4,7,11],F:[5,9,12],G:[7,11,14],Am:[9,12,16],Cmaj7:[0,4,7,11],'E♭':[3,7,10],Dm7:[2,5,9,12],Cm7:[0,3,7,10],Gm7:[7,10,14,17],D:[2,6,9],Bm:[11,14,18],A:[9,13,16]},hz=m=>440*2**((m-69)/12)
function update(){
 const bpm=+v('bpm'),shift=+v('shift'),db=+v('db'),ch=line(v('chords').replace(/Eb/g,'E♭')),voice=v('voice')
 let err=!units.length?'先寫一句歌詞。':!['bpm','shift','db'].every(id=>v(id)&&$(id).checkValidity())?'請檢查速度、移調和音量的範圍。':ch.some(x=>!Object.hasOwn(tri,x))?'請用下方列出的和弦，空格分開。':''
 $('meters').replaceChildren();if(err){settings=null;$('score').textContent=err;$('plan').value='';$('singText').value=v('lyrics');return}
 const notes=[],song=onChorus();let beats=0,prog=ch.map(c=>scale[(tri[c][0]+shift+12)%12]+c.replace(/^[A-G]♭?/,''))
 let desc=rows.map((r,i)=>{
 const c=ch[i%ch.length],d=r.u.length>7?.5:1,len=song?songBar:Math.ceil(r.u.length*d/4)*4
 if(song){
  const tones=r.u.map((u,j)=>{
   const {beat,g}=chorusNote(i,j,r.u.length),m=g[0]+shift
   notes.push({t:Math.max(0,beats+beat)*60/bpm,m,c,j,g:g.length>1?[g[1],g[2]+shift]:null})
   return g.filter((x,k)=>k!==1).map(x=>scale[(x+shift)%12]+(Math.floor((x+shift)/12)-1)).join('→')
  })
  beats+=len
  return r.h+'　'+r.u.length+' 字 · '+prog[i%ch.length]+'\n'+tones.join(' ')
 }
 let tones=r.u.map((u,j)=>{let m=60+shift+tri[c][[0,1,2,1,0,2,1,0][j%8]],t=(beats+j*d)*60/bpm
 notes.push({t,d:d*60/bpm,m,c,j});return scale[m%12]+(Math.floor(m/12)-1)})
 beats+=len
 return r.h+'　'+r.u.length+' 字位 · '+len+' 拍 · '+prog[i%ch.length]+'\n'+tones.join(' ')+(d<1?'　每拍兩字，可試著拆句':'')
 })
 if(song)notes.forEach((n,i)=>{n.d=(notes[i+1]?.t??beats*60/bpm)-n.t})
 let summary=bpm+' BPM，4/4 拍，'+voice+'，'+prog.join(' → ')+'，移調 '+shift+' 半音，增益 '+db+' dB'
 let obj={notes,summary,voice,song,chords:song?rows.map((_,i)=>ch[i%ch.length]):null,shift,db,dur:beats*60/bpm,bpm,text:lyricText()}
 if(settings&&(settings.summary!==summary||settings.notes.length!==notes.length))previous=settings

 settings=obj;$('score').textContent=summary+(song?'\n照正式版 0:41 副歌哼唱，一句一個和弦。\n\n':'\n逐字配音符，暫按一字一音節。\n\n')+desc.join('\n\n')
 notes.slice(0,60).forEach(n=>{let i=document.createElement('i');i.style.height=(n.m-42)*1.35+'px';i.title=hz(n.m).toFixed(1)+' Hz';$('meters').append(i)})
 writeVariant();displayNote();let sun=v('service')==='Suno';$('kind').textContent=sun?'Styles · 編曲要求':'Flow Music · 生成要求'
 $('plan').value='臺灣台語獨唱（Taiwanese Hokkien），依照歌詞逐句唱。'+summary+'。'+v('style')+(v('change')?'\n第二版修改要求：'+v('change'):'')
}
for(let s of ['bpm','shift','voice','db','chords','style','service','change'])$(s).oninput=update
$('parse').onclick=()=>{
 let s=v('natural').replace(/降半音/g,'降1半音').replace(/升半音/g,'升1半音'),b=s.match(/(\d+)\s*bpm/i),m=s.match(/(升高|降低|升|降|高|低)\s*(\d+|一|兩|二|三|四|五)\s*個?半音/),a=[]
 const change=(id,val)=>{if(val==null)return;let e=$(id);if(e.type==='number')val=Math.max(+e.min,Math.min(+e.max,val));e.value=val;a.push(val)}
 change('bpm',b?+b[1]:/慢/.test(s)?+v('bpm')-8:/快/.test(s)?+v('bpm')+8:null)
 if(m)change('shift',+v('shift')+(/低|降/.test(m[1])?-1:1)*({'一':1,'兩':2,'二':2,'三':3,'四':4,'五':5}[m[2]]||+m[2]))
 change('db',/輕|小聲/.test(s)?+v('db')-3:/大聲/.test(s)?+v('db')+3:null)
 change('voice',/哼/.test(s)?'只哼旋律':s.includes('吉他')?'木吉他':s.includes('鋼琴')?'鋼琴':null)
 change('chords',s.includes('小調')?(onChorus()?'Bm G D A':'Am F C G'):s.includes('明亮')?(onChorus()?'D A Bm G':'C G Am F'):null)
 update();msg(a.length?'已套用 '+a.join('、'):'沒有辨認到設定，請參考下方用語。')
}
$('reset').onclick=()=>{['bpm','shift','db','voice','chords'].forEach((id,i)=>$(id).value=(onChorus()?[71,0,-6,'木吉他','D Bm G A']:[86,0,-6,'鋼琴','C G Am F'])[i]);update()}
// 哼唱：一條連續的聲帶波形過鼻腔共鳴，字與字之間滑音，長音才加抖音。
function hum(x,o,rate,gain){
 const size=x.length,pitch=new Float32Array(size),loud=new Float32Array(size)
 o.notes.forEach((n,k)=>{
  const a=Math.round(n.t*rate),b=Math.min(size,Math.round((n.t+n.d)*rate)),last=!o.notes[k+1]||o.notes[k+1].j===0
  const hold=Math.min(b,a+Math.round((last?Math.max(.3,n.d-.12):n.d)*rate)),turn=n.g?a+(b-a)*n.g[0]:Infinity
  for(let i=a;i<b;i++){
   pitch[i]=i<turn?n.m:n.g[1]
   loud[i]=i>=hold?0:n.j&&i-a<.035*rate?.5:1
  }
 })
 for(let i=1;i<size;i++)if(!pitch[i])pitch[i]=pitch[i-1]
 const body=f=>1/(1+((f-270)/130)**2)+.34/(1+((f-950)/220)**2)+.12/(1+((f-2300)/380)**2)
 const glide=1-Math.exp(-1/(.028*rate)),swell=1-Math.exp(-1/(.022*rate)),parts=12,amps=new Float32Array(parts+1)
 let m=pitch[0],level=0,phase=0,steady=0,seed=7,breath=0
 for(let i=0;i<size;i++){
  m+=(pitch[i]-m)*glide;level+=(loud[i]-level)*swell
  steady=Math.abs(pitch[i]-m)<.15&&loud[i]?steady+1/rate:0
  const f=hz(m+.22*Math.min(1,Math.max(0,steady-.22)*4)*Math.sin(2*Math.PI*5.3*i/rate))
  phase=(phase+2*Math.PI*f/rate)%(2*Math.PI)
  if(i%64===0)for(let h=1;h<=parts;h++)amps[h]=h*f<5000?body(h*f)/h**.7:0
  let s=0;for(let h=1;h<=parts;h++)s+=amps[h]*Math.sin(h*phase)
  seed=(seed*16807)%2147483647;breath+=(seed/2147483647-.5-breath)*.2
  x[i]+=gain*level*(.34*s+.035*breath)
 }
}
function render(o){
 if(!o||o.dur>360)throw Error('請檢查編曲欄位，長度須在 6 分鐘內。')
 let rate=22050,x=new Float32Array(Math.ceil(o.dur*rate)),gain=10**(o.db/20),g=o.voice==='木吉他'
 function tone(t,d,m,amp){
 let start=Math.round(t*rate),len=Math.min(Math.round(d*rate),x.length-start),freq=2*Math.PI*hz(m)/rate
 for(let j=0;j<len;j++){
 let w=j*freq,e=Math.min(1,j/130,(len-1-j)/420)*Math.exp(-(g?5:2.5)*j/rate)
 x[start+j]+=gain*amp*e*(Math.sin(w)+(g?.38:.16)*Math.sin(2*w)+.09*Math.sin(3*w))
 }}
 if(o.song||o.voice==='只哼旋律'){
  hum(x,o,rate,gain)
  if(o.song&&o.voice!=='只哼旋律')o.chords.forEach((c,i)=>{
   for(let k=0;k<4;k++){
    const at=(i*4+k)*60/o.bpm
    if(k%2===0)tone(at,1.9*60/o.bpm,36+o.shift+tri[c][0],.2)
    tri[c].forEach((f,j)=>tone(at+j*(g?.02:0),60/o.bpm,48+o.shift+f,k?.1:.14))
   }
  })
 }else for(let n of o.notes){tone(n.t,n.d*.93,n.m,.31);if(!n.j)tri[n.c].forEach((f,i)=>tone(n.t+i*(g?.026:0),3.7*60/o.bpm,48+o.shift+f,.092))}
 let b=new ArrayBuffer(44+x.length*2),d=new DataView(b),a=new Uint8Array(b)
 for(let [k,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])a.set(enc(s),k)
 for(let [k,v] of [[4,b.byteLength-8],[16,16],[24,rate],[28,rate*2],[40,x.length*2]])d.setUint32(k,v,true)
 for(let [k,v] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(k,v,true)
 let peak=0,sum=0;for(let i=0;i<x.length;i++){let v=Math.max(-1,Math.min(1,x[i]));peak=Math.max(peak,Math.abs(v));sum+=v*v;d.setInt16(44+i*2,v*32767,true)}
 $('level').textContent='峰值 '+(20*Math.log10(peak)).toFixed(1)+' dBFS · RMS '+(10*Math.log10(sum/x.length)).toFixed(1)+' dBFS'
 return new Blob([b],{type:'audio/wav'})
}
function load(a,file){if(a.src)URL.revokeObjectURL(a.src);a.src=URL.createObjectURL(file)}
for(let id of ['demo','old','wav'])$(id).onclick=()=>{try{let o=id==='old'?previous:settings;if(!o)return msg('請先套用一次有效的編曲設定。');let x=render(o);if(id==='wav')return save('score.wav',x);scoreGuide={text:o.text,times:o.notes.map(n=>n.t*1000),end:o.dur*1000};load($('music'),x);$('music').play();$('level').textContent=o.summary+'。'+$('level').textContent}catch(e){msg(e.message)}}
const fields=['place','scene','word','base','local','sung','ref']
for(let s of ['臺中偏漳腔 ke hué','鹿港偏泉腔 kue hér','金門偏泉腔 kue hér','三峽偏泉腔 kere hér','新竹偏泉腔 kue hér','臺北偏泉腔 kue hé','馬公偏泉腔 kue hé','宜蘭偏漳腔 ke hué','臺南混合腔 ke hué','高雄混合腔 ke hué']){
 let r=$('geo').insertRow();for(let x of line(s))r.insertCell().textContent=x
}
function list(){ $('records').textContent=records.map(r=>r.join(' · ')).join('\n')||'未記錄'}
$('record').onclick=()=>{if(!v('place')||!v('word')||!v('ref')||!v('local'))return msg('請填地區、詞語、當地念法及來源。');records.push(fields.map(v));list()}
$('geoOut').onclick=()=>save('region.tsv','\uFEFF地區\t場合\t詞語\t本調\t地方音\t唱法\t來源\n'+records.map(r=>r.map(s=>s.replace(/[\t\r\n]/g,' ').replace(/^([=+@-])/,"'$1")).join('\t')).join('\n'))
for(let [id,k] of [['copyLyrics','singText'],['copyPlan','plan']])$(id).onclick=async()=>{try{await navigator.clipboard.writeText(v(k));msg('已複製')}catch{$(k).select();msg('請複製選取的文字。')}}
$('sendText').onclick=()=>save('prompt.txt',v('service')+'\n'+v('plan')+'\n\n歌詞\n'+v('singText')+'\n\n原稿讀音查核用，勿當歌詞\n'+$('aligned').textContent)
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
const keys=['lyrics','heard','natural','bpm','db','shift','voice','chords','service','style','change','source',...fields]
$('keep').onclick=()=>save('rinan-session.json',JSON.stringify({version:1,fields:Object.fromEntries(keys.map(k=>[k,v(k)])),changes,records},null,2))
$('restore').onchange=async()=>{
 try{
 let f=$('restore').files[0];if(!f||f.size>2000000)throw Error()
 const ticket=projectRevision;let o=JSON.parse(await f.text());if(ticket!==projectRevision)return
 if(o.version!==1||!keys.every(k=>typeof o.fields[k]==='string'&&o.fields[k].length<=10000)||o.fields.lyrics.length>2000||!Object.values(o.changes).every(t=>typeof t==='string'&&/^[\p{Script=Latin}\p{M} -]+$/u.test(t))||!o.records.every(a=>Array.isArray(a)&&a.length===7&&a.every(x=>typeof x==='string')))throw Error()
 clearUndo();projectRevision++;window.chosen=-1;variant='';pointLesson('');keys.forEach(k=>$(k).value=o.fields[k]);changes=o.changes;records=o.records;list();read();msg('已讀取歌詞與設定。')
 }catch{msg('無法讀取，請選擇本工具匯出的 JSON。')}
}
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
for(let [id,i] of [['loadBtn',6],['keep',7],['wav',7],['textOut',7],['geoOut',7],['sourceOut',7],['sendText',7]])$(id).insertAdjacentHTML('afterbegin',icon(i))
$('loadBtn').onclick=()=>$('restore').click()
function numberLines(){
 $('nums').textContent=$('lyrics').value.split('\n').map((_,i)=>String(i+1).padStart(2,'0')).join('\n')
 $('nums').style.transform='translateY(-'+$('lyrics').scrollTop+'px)'
}
$('lyrics').onscroll=numberLines
function collapse(on){document.querySelector('aside').classList.toggle('mini',on)}
// 手機版收合時，點歌詞標題展開，點別處收回。
document.querySelector('aside').addEventListener('click',e=>{
 if(!e.currentTarget.classList.contains('mini'))return
 collapse(false);$('lyrics').focus()
})
document.addEventListener('pointerdown',e=>{if(innerWidth<=820&&!e.target.closest('aside'))collapse(true)})
if(innerWidth<=820)collapse(true)
matchMedia('(max-width:820px)').addEventListener('change',e=>collapse(e.matches&&document.activeElement!==$('lyrics')))
const cards=all('#links a');cards.forEach((a,i)=>{
 let div=document.createElement('div'),p=a.nextElementSibling;div.className='linkcard';div.dataset.no=String(i+1).padStart(2,'0');a.before(div);div.append(a,p)
})
$('lyrics').addEventListener('input',()=>{$('lyrics').title='可直接編輯'})

let segments=[]
const cache=new Map()
let revision=0
const site=window.location.protocol==='about:'?new URL('.',parent.location.origin+parent.location.pathname.replace(/\/index\.html$/,'').replace(/\/$/,'')+'/').href:'https://www.rinancommons.com/song/'
function card(title,sub=''){
 const el=document.createElement('div');el.className='answer'
 const h=document.createElement('h3');h.textContent=title;el.append(h)
 if(sub)lineOf(el,sub)
 $('answers').append(el);return el
}
function lineOf(el,txt){const p=document.createElement('p');p.textContent=txt;el.append(p);return p}
async function dataset(key,n){
 if(!cache.has(key))cache.set(key,Promise.all(Array.from({length:n},async(_,i)=>{
 const url=new URL('terms/'+key+i+'.gz',site)
 const res=await fetch(url);if(!res.ok)throw Error()
 const buf=new Uint8Array(await res.arrayBuffer())
 return buf[0]===31?new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json():JSON.parse(new TextDecoder().decode(buf))
 })).then(x=>x.flat()).catch(e=>{cache.delete(key);throw e}))
 return cache.get(key)
}
const norm=s=>plain(s).replace(/[\s\-0-9]/g,'')
const han=s=>/\p{Script=Han}/u.test(s)
function matchText(s,q){return han(q)?s.includes(q):norm(s).includes(norm(q))}
function copyLine(el,txt){btn(el,'複製',async()=>{try{await navigator.clipboard.writeText(txt);msg('已複製')}catch{$('source').value=txt;$('source').select();msg('已放進筆記，可長按複製')}})}
function searchTerms(external=false){
 const q=v('query').normalize('NFC'),out=$('answers'),seq=++revision
 silence();resetPlayer();msg('');out.replaceChildren()
 if(!q||!norm(q)||!/^[-\p{Script=Han}\p{Script=Latin}\p{M} 0-9]+$/u.test(q))return card('請輸入漢字或臺羅')
 all('#quickTerms button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===q))
 const roman=norm(q)
 const same=s=>norm(s)===roman
 const words=Object.keys(lex),matches=han(q)?words.filter(w=>w.includes(q)):words.filter(w=>same(lex[w]))
 matches.sort((a,b)=>a.length-b.length)
 const primary=matches.find(w=>w===q)||matches[0]
 const first=card('教育部臺灣台語常用詞辭典');first.classList.add('official');voiceAnswer(q,seq,first)
 const extra=groupBox(out,'詞義、組詞和語料')
 const a=card('Taibun　讀音與組詞')
 if(!matches.length){
 const pieces=[]
 for(let i=0;han(q)&&i<q.length;){
 let n=Math.min(8,q.length-i);while(n&&!Object.hasOwn(lex,q.slice(i,i+n)))n--
 if(n)pieces.push(q.slice(i,i+n))
 i+=n||1
 }
 lineOf(a,pieces.length?'整句查不到，可以分開查。':'本機詞庫沒有對應詞，請看下方辭典和語料。')
 for(const w of new Set(pieces))btn(a,w+'　'+lex[w],()=>findWord(w))
}
 for(const w of matches.slice(0,6))btn(a,w+'　'+[...new Set([lex[w],...(alts[w]||[])])].join(' / '),()=>findWord(w))
 async function fill(title,key,n,fn){
 const box=card(title),status=lineOf(box,'查詢中…')
 if(matches.length&&!extra.open)await new Promise(resolve=>extra.addEventListener('toggle',resolve,{once:true}))
 if(seq!==revision)return
 try{const data=await dataset(key,n);if(seq!==revision)return;status.remove();fn(box,data);if(box.children.length===1)lineOf(box,'這份資料沒有符合的詞。')}
 catch{status.textContent='資料未載入，請連網後再查一次。'}
 }
 fill('教育部辭典　詞義和例句','moe',6,(el,data)=>{
 let result=data.filter(r=>han(q)?r[9]===q||r[10]===q:same(r[5].replace(/\(.*?\)/g,''))||same(r[7]))
 if(!result.length&&han(q)){result=data.filter(r=>r[9].includes(q)||r[14].includes(q));if(result.length)lineOf(el,'收錄這個詞的相關條目')}
 for(const r of result.slice(0,4)){
 lineOf(el,r[9]+'　'+[r[5],r[6]].filter(Boolean).join(' ／ ')).className='term'
 lineOf(el,r[14]||r[12]||'此條目未列釋義。')
 if(r[15])lineOf(el,'地區音　'+r[15])
 if(r[16])lineOf(el,'近義　'+r[16])
 const more=document.createElement('details'),title=document.createElement('summary');title.textContent='原詞條 #'+r[0];more.append(title)
 lineOf(more,r.join(' ｜ '));el.append(more)
 }
 })
 fill('找台語　iTaigi 華台對照','ita',1,(el,data)=>{
 const rows=data.filter(([h,t,m])=>han(q)?h.includes(q)||m.includes(q):same(t)).sort((a,b)=>a[0].length-b[0].length)
 for(const [h,t,m] of rows.slice(0,6))lineOf(el,m+'　→　'+h+'　'+t)
 })
 fill('iCorpus　新聞裡的用法','news',4,(el,data)=>{
 const rows=data.filter(r=>han(q)?r[1].replaceAll(' ','').includes(q):matchText(r[2],q))
 if(rows.length)lineOf(el,'符合 '+rows.length+' 行，最多顯示 3 行。')
 if(han(q)&&rows.length){
 const surrounding=new Map()
 for(const [,h] of rows){const parts=h.split(/ +/);parts.forEach((w,i)=>{
 if(w!==q)return
 for(const n of [i-1,i+1])if(parts[n]&&han(parts[n])){const pair=n<i?parts[n]+w:w+parts[n];surrounding.set(pair,(surrounding.get(pair)||0)+1)}
 })}
 const pairs=[...surrounding].sort((x,y)=>y[1]-x[1]).slice(0,5)
 if(pairs.length)lineOf(el,'前後搭配　'+pairs.map(([w,c])=>w+'（'+c+' 次）').join('、'))
 }
 for(const [i,h,t] of rows.slice(0,3)){
 lineOf(el,h).className='term';lineOf(el,t);lineOf(el,'iCorpus 第 '+i+' 行').className='small'
 }
 })
 if(matches.length)for(const el of [...out.querySelectorAll('.answer:not(.official)')])extra.append(el)
 else extra.remove()
 const remote=card('國教院　語料與關聯詞')
 if(location.protocol==='about:'&&external&&$('remote').checked&&/^\p{Script=Han}{1,10}$/u.test(q)){
 const state=lineOf(remote,'正在查詢國教院…')
 fetch('/api/song-terms?q='+encodeURIComponent(q),{signal:AbortSignal.timeout(13000)}).then(r=>r.json()).then(data=>{
 if(data.count==null)throw Error()
 state.textContent='部分符合 '+data.count+' 筆'+(data.terms.length?'，關聯詞有「'+data.terms.join('」、「')+'」。':'。')
 }).catch(()=>state.textContent='未取得國教院回覆，其他來源仍可使用。')
 }else lineOf(remote,location.protocol==='file:'?'國教院連線查詢限官網使用。':'勾選上方選項後，輸入 1 至 10 個漢字再按查詞。')
 if(!external||!$('remote').checked)remote.hidden=true
 const word=han(q)?q:primary
 if(word){
 const refs=card('歌曲裡怎麼唱')
 let found=0
 if(window.songLines)for(const [title,rows] of window.songLines){
 for(const [ms,h,t] of rows.filter(r=>r[1].replaceAll('　','').includes(word)).slice(0,3)){
 found++;lineOf(refs,h+'\n'+t);btn(refs,'▶ '+title+'　'+Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0'),e=>window.listenAt(title,ms,e.currentTarget))
 }}
 if(!found)refs.remove()
 const drafts=groupBox(out,'Suno 和 Lyria 試唱指令')
 for(const [name,txt] of [['Suno','台語獨唱。唱到「'+word+'」時先保留完整字音，這一句不用和聲。'],['Lyria','試做兩個台語副歌版本。保留「'+word+'」的歌詞，第二版把這一句的伴奏減輕，讓人聲清楚。']]){
 const el=card(name+'　試唱指令草稿',txt);copyLine(el,txt);drafts.append(el)
 }
 }
}
let viaFind=false;function findWord(q){$('query').value=q;viaFind=true;openTab(4);viaFind=false;searchTerms(false)}
if(location.protocol==='file:')$('remote').parentElement.hidden=true
$('finder').onsubmit=e=>{e.preventDefault();$('query').blur();navTop();searchTerms(true)}
for(const word of ['日南','有閒','囝','讀書','泡茶'])btn($('quickTerms'),word,()=>findWord(word))
$('checkWord').onclick=()=>{if(sel)findWord(sel.word)}
const strip=s=>s.replace(/【[^】]*】/g,'').trim()
const firstTone=t=>strip(t).split('/')[0]
const charsOf=s=>Array.from(s.replace(/[\s\p{P}]/gu,''))
const sounds=t=>syll(t.replace(/[^\p{L}\p{M}-]/gu,' '))
function locate(w){
 if(sel&&sel.word===w)return sel.key
 for(const r of rows){
 const i=r.h.indexOf(w)
 if(i>=0)return r.a+Array.from(r.h.slice(0,i)).length
 }
 return -1
}
function adoptionLabel(h,valid){
 const index=locate(h)
 return index>=0?'套用第 '+(units[index].row+1)+' 句':valid?'加到末行':'末行加漢字'
}
function refreshApply(){
 all('.adopt').forEach(b=>{
 const exists=locate(b.dataset.h)>=0,valid=b.dataset.valid==='1'
 b.hidden=exists&&!valid
 b.textContent=adoptionLabel(b.dataset.h,valid)
 })
}
function adopt(el,w,t){
 const h=charsOf(w).join(''),ts=sounds(t)
 if(!h)return
 const valid=ts.length===Array.from(h).length
 if(!valid&&locate(h)>=0)return
 const b=btn(el,adoptionLabel(h,valid),()=>{
 let i=locate(h)
 if(i<0){
 const val=v('lyrics')+(v('lyrics')?'\n':'')+w
 if(val.length>$('lyrics').maxLength)return msg('歌詞已達字數上限。')
 rememberCorrection(true);i=units.length;$('lyrics').value=val;read()
 }else rememberCorrection(false)
 if(valid){
 let offset=0
 for(const token of segments){
 const end=token.key+token.n
 if(end<=i||token.key>=i+ts.length)continue
 const a=syll(token.t)
 for(let j=Math.max(i,token.key);j<Math.min(end,i+ts.length);j++)a[j-token.key]=ts[j-i]
 changes[token.key]=a.join(' ')
 if(token.key<=i)offset=token.key
 }
 window.chosen=offset
 }else window.chosen=i
 read();openTab(0)
 requestAnimationFrame(revealSelection)
 msg(valid?'已套用':'已加入漢字，請核對讀音。')
 })
 b.className='adopt'
 b.dataset.h=h;b.dataset.valid=valid?'1':'0'
}
function playVoice(el,id,label,kind='subak'){
 const b=btn(el,'▶ '+label,()=>setPlay(b,voiceURL(id,kind)))
 b.dataset.title=b.textContent;b.className='go hear '+kind
}
function groupBox(el,title){
 const d=document.createElement('details'),s=document.createElement('summary')
 s.textContent=title;d.append(s);el.append(d);return d
}
async function examples(el,id,seq){
 try{
 const list=(await dataset('verse'+id%2+'-',1)).filter(r=>r[0]===id)
 if(seq!==revision||!list.length)return
 let audio
 const entries=[]
 for(const [,h,t,m,mp3] of list){
 const block=document.createElement('div');block.className='sample'
 lineOf(block,h).className='term';lineOf(block,t);if(m)lineOf(block,m).className='meaning'
 const slot=document.createElement('span');block.append(slot)
 if(mp3)playVoice(slot,mp3,'聽例句','leku')
 else entries.push([slot,h])
 adopt(block,h,t)
 if(!audio&&el.children.length)audio=groupBox(el,'更多例句')
 ;(audio||el).append(block)
 }
 if(entries.length){
 const r=await fetch(new URL('/api/song-voice?id='+id,site),{signal:AbortSignal.timeout(11000)})
 if(!r.ok)throw Error()
 const files=new Map(await r.json())
 if(seq!==revision)return
 for(const [slot,h] of entries)if(files.has(h))playVoice(slot,files.get(h),'聽例句','leku')
 }
 }catch{if(seq===revision)lineOf(el,'例句資料未完整載入，請稍後再查。')}
}
async function voiceAnswer(q,seq,box){
 const empty=lineOf(box,'查詢中…')
 try{
 const data=isStation(q)?[stationRow]:await dataset('voice',1)
 if(seq!==revision)return
 empty.remove()
 const hits=data.filter(([,w,t])=>han(q)?strip(w)===q:strip(t).split('/').some(x=>norm(x)===norm(q)))
 if(!han(q))hits.sort((a,b)=>Number(firstTone(b[2])===q)-Number(firstTone(a[2])===q))
 const main=hits[0],word=main?strip(main[1]):q
 if(!main)lineOf(box,'查無整詞錄音。可改查下方的詞。')
 let more
 const area=document.createElement('div'),ex=document.createElement('div')
 for(const [id,w,t] of hits){
 const row=document.createElement('div');row.className='pron'
 lineOf(row,w+'　'+t).className='term'
 const tone=firstTone(t)
 playVoice(row,id,t.includes('/')?'聽 '+tone:'聽發音')
 adopt(row,strip(w),tone)
 if(id===main[0]){box.append(row);examples(ex,id,seq)}
 else{more||=groupBox(box,'其他詞音（'+(hits.length-1)+'）');more.append(row)}
 }
 box.append(area,ex)
 const [header,...allPlaces]=await dataset('places',1)
 if(seq!==revision)return
 const variants=new Map()
 function add(w,t,l){
 if(!t||!w)return
 const k=w+' '+t
 if(!variants.has(k))variants.set(k,{w,t,z:new Set()})
 variants.get(k).z.add(l)
 }
 const hasDiff=allPlaces.some(r=>r.length>5&&r[1]===word)
 const meanings=new Set(allPlaces.filter(r=>r.length===5&&(r[1]===word||r[3]===word)).map(r=>r[0]))
 for(const r of allPlaces){
 if(r.length>5&&r[1]===word)r.slice(2).forEach((x,i)=>x.split(',').forEach(t=>add(word,t.trim(),header[i+2])))
 if(r.length===5&&meanings.has(r[0])&&(!hasDiff||r[3]===word))add(r[3],r[4],r[2])
 }
 if(main){
 const id=word+' '+firstTone(main[2]),primary=variants.get(id)
 if(primary){
 const row=box.querySelector('.pron')
 const p=lineOf(row,[...primary.z].map(x=>x.slice(0,2)).join('、'))
 p.className='locations';p.title=[...primary.z].join('、');row.firstChild.after(p)
 variants.delete(id)
 }
 }
 if(!variants.size)return
 const panel=variants.size>4?groupBox(area,'各地說法（'+variants.size+'）'):area
 if(panel===area)lineOf(panel,'各地說法').className='areaTitle'
 const choices=[...variants.values()].map(o=>{
 const match=data.find(([,w,t])=>strip(w)===o.w&&firstTone(t)===o.t)
 const ref=match||data.find(([,w,t])=>firstTone(t)===o.t)
 return {...o,match,ref}
 }).sort((a,b)=>Number(!!b.ref)-Number(!!a.ref))
 for(const {w,t,z,match,ref} of choices){
 const row=document.createElement('div');row.className='variant'
 lineOf(row,w+'　'+t).className='term'
 lineOf(row,[...z].map(x=>x.slice(0,2)).join('、')).title=[...z].join('、')
 if(ref)playVoice(row,ref[0],match?'聽詞音':'同音「'+strip(ref[1])+'」')
 adopt(row,w,t);panel.append(row)
 }
 lineOf(panel,'地名標示用法，錄音採辭典通行腔。').className='meaning'
 }catch{empty.textContent='尚未載入辭典，請重新查詢。';box.append(empty)}
}
const songAudio=new Audio()
// The MOE station entry serves its recording under a different path than ordinary words.
const station={id:20716,han:'日南',roman:'Ji̍t-lâm',path:'3A/ZH/207161.mp3'}
function voiceURL(id,kind='subak'){
 const path=kind==='subak'&&Number(id)===station.id?station.path:kind+'/'+Math.floor(id/1000)+'/'+id+'.mp3'
 return 'https://sutian.moe.edu.tw/media/senn/mp3/imtong/'+path
}
const isStation=q=>q===station.han||norm(q)==='jitlam'
const stationRow=[station.id,station.han,station.roman]
// Song, snippet and accompaniment clocks have different origins. All cues here are in ms.
let guide=null,scoreGuide=null,tracking=null,wordFrame=0,lit=-1,litNode=null,litBeat=null,litLine=null,manualUntil=0
function lyricText(){return units.map(u=>u.h).join('')}
function songGuide(){
 if(guide)return guide
 return {text:'有閒來坐啉一喙茶無話欲講咱慢慢坐',
 times:[47228,47430,47890,48360,49200,49390,49610,49880,51050,51280,51660,52140,52910,53120,53430,53740],end:54800}
}
function alignGuide(ex){
 if(!ex)return null
 const text=charsOf(ex.h).join('')
 if(!ex.times||Array.from(text).length!==ex.times.length)return null
 return {text,times:ex.times,end:ex.end||ex.dur,ends:ex.ends}
}
function resetLit(){
 litNode?.removeAttribute('aria-current')
 litBeat?.classList.remove('noteOn')
 litLine?.classList.remove('onLine','onEnd')
 litNode=litBeat=litLine=null;lit=-1
}
function endTrack(){
 cancelAnimationFrame(wordFrame);tracking=null;resetLit()
 $('tokens').classList.remove('following')
 $('tokens').style.removeProperty('--pane')
}
function fitPane(){
 const box=$('tokens'),bar=document.querySelector('.listenNow'),nav=document.querySelector('nav')
 const space=innerHeight-nav.offsetHeight-20
 if(box.getBoundingClientRect().bottom>innerHeight-5||bar.getBoundingClientRect().top<nav.offsetHeight){
  const top=bar.getBoundingClientRect().top+window.scrollY-nav.offsetHeight-6
  window.scrollTo({top,behavior:'instant'})
 }
 const h=Math.min(space,innerHeight-box.getBoundingClientRect().top-12)
 box.style.setProperty('--pane',Math.max(110,h)+'px')
}
function centerWord(node){
 if(performance.now()<manualUntil)return
 const box=$('tokens'),br=box.getBoundingClientRect(),r=node.getBoundingClientRect()
 if(r.top<br.top+4||r.bottom>br.bottom-6){
  box.scrollTo({top:box.scrollTop+r.top-br.top-(br.height-r.height)*.45,behavior:'instant'})
 }
}
for(const evt of ['wheel','touchmove','pointerdown'])$('tokens').addEventListener(evt,()=>{manualUntil=performance.now()+1800},{passive:true})
function drawWord(){
 if(!tracking)return
 const {audio,cues,tiles}=tracking,ms=audio.currentTime*1000
 if(ms>=cues.end&&audio===songAudio&&lastPlay===$('songPlay')){
  audio.pause();resetPlayer();return
 }
 let index=-1
 if(ms<cues.end){
  for(let n=cues.times.length-1;n>=0;n--){
   if(ms>=cues.times[n]){if(!cues.ends?.[n]||ms<cues.ends[n])index=n;break}
  }
 }
 if(lit===index)return
 const prev=litNode
 resetLit()
 if(index<0||!tiles[index])return
 const {node,letter,row}=tiles[index]
 lit=index;litNode=node;litBeat=letter
 node.setAttribute('aria-current','true')
 letter.classList.add('noteOn')
 litLine=$('rhymeList').children[row]
 litLine?.classList.add('onLine')
 if(index===rows[row].a+rows[row].u.length-1)litLine?.classList.add('onEnd')
 if(node!==prev)centerWord(node)
}
function track(audio,cues){
 endTrack()
 if(tab!==0||!cues||!units.length||cues.text!==lyricText()||cues.times.length!==units.length)return
 const tiles=[]
 for(const token of segments){
  const node=token.button,letters=node.querySelectorAll('.glyph')
  for(let i=0;i<token.n;i++)tiles.push({node,letter:letters[i],row:units[token.key+i].row})
 }
 tracking={audio,cues,tiles};manualUntil=0
 $('tokens').classList.add('following')
 fitPane()
 function frame(){
  if(tracking?.audio!==audio||audio.paused)return
  drawWord()
  if(tracking)wordFrame=requestAnimationFrame(frame)
 }
 frame()
}
for(const audio of [songAudio,$('music')]){
 for(const event of ['play','playing'])audio.addEventListener(event,()=>{
  if(audio===songAudio&&lastPlay&& !audio.paused)lastPlay.textContent='Ⅱ 暫停'
  if(audio.paused||tracking?.audio===audio||audio===songAudio&&lastPlay!==$('songPlay'))return
  track(audio,audio===songAudio?songGuide():scoreGuide)
 })
 for(const e of ['pause','ended','error','emptied'])audio.addEventListener(e,()=>{
  if(tracking?.audio===audio&&(audio.paused||audio.ended||audio.error))endTrack()
 })
 for(const e of ['seeked','timeupdate'])audio.addEventListener(e,()=>{if(tracking?.audio===audio)drawWord()})
}
window.addEventListener('resize',()=>{if(tracking){fitPane();if(litNode)centerWord(litNode)}})
function applyVoice(button,id,word,tone){
 button.dataset.title=button.textContent='▶ 聽 '+tone
 button.setAttribute('aria-label','聽「'+word+'」的辭典錄音 '+tone)
 button.disabled=false
 button.onclick=()=>setPlay(button,voiceURL(id))
}

function silence(){all('audio').forEach(el=>el.pause());songAudio.pause()}
// Group final syllables by their written Tâi-lô rime, ignoring tone marks.
function rime(t){
 const p=plain(t)
 return p==='?'?'':p.replace(/^(?:tsh|ts|ph|th|kh|ng|[pbmtnlkgjsh])(?=[aeiou])/,'')
}
$("rhymeToggle").onclick=()=>{$("rhyme").hidden=false;$("rhymeToggle").setAttribute("aria-expanded","true");showRhyme()}
function showRhyme(){
 const list=$('rhymeList'),groups=new Map()
 list.replaceChildren()
 for(const row of rows){
  const u=row.u.at(-1),end=rime(u.tl)
  if(end&&!groups.has(end))groups.set(end,String.fromCharCode(65+groups.size%26)+(groups.size>=26?Math.floor(groups.size/26)+1:''))
  const tag=groups.get(end)||'?'
  const b=btn(list,'',()=>{
   const last=row.a+row.u.length-1
   const seg=segments.find(s=>s.key<=last&&s.key+s.n>last)
   if(seg){showToken(seg);revealSelection();$('tokens').scrollIntoView({block:'center',behavior:'instant'})}
  })
  b.dataset.tag=tag
  for(const [el,s] of [['small',tag+' · '+row.u.length+' 字'],['b',u.h],['em',u.tl]]){
   const node=document.createElement(el);node.textContent=s;b.append(node)
  }
 }
}
let excerpt=null,variant='',exercise=''
function writeVariant(){
 let lines=v('lyrics').split('\n')
 if(variant==='repeat')lines=lines.concat(lines)
 if(variant==='swap'&&lines[1])lines[1]=lines[1].replace('慢慢坐','沓沓坐')
 $('singText').value=lines.join('\n')
}
const copyPlace=$('copyLyrics').parentNode,lyricsLabel=$('singText').closest('label')
function pointLesson(step){
 $('kind').before(lyricsLabel)
 copyPlace.prepend($('copyLyrics'))
 exercise=step||''
 all('.pointHere').forEach(e=>e.classList.remove('pointHere'))
 const pad=$('coach')
 pad.replaceChildren()
 $('rhyme').hidden=step!=='rhyme'
 $("rhymeToggle").setAttribute('aria-expanded',step==='rhyme')
 const pair=$("findPair");pair.hidden=true;pair.replaceChildren()
 if(excerpt?.source==='sit'&&tab===4){pair.hidden=false;for(const q of ['沓沓仔','慢慢'])btn(pair,q,()=>{$('query').value=q;searchTerms(false)})}
 if(!step)return
 if(step==='rhyme'){showRhyme();return}
 const cur=all('section')[tab]
 if(step==='word'){
  if(!$('word').value)$('word').value=excerpt?.source==='train'?'日南':'沓沓'
  $('word').classList.add('pointHere')
  return
 }
 if(!['chords','shift','db','repeat','swap'].includes(step))return
 cur.querySelector('h2').after(pad)
 const train=excerpt?.source==='train'
 const title=document.createElement('b'),tip=document.createElement('p')
 pad.append(title,tip)
 if(tab===3){
  const twice=step==='repeat'
  title.textContent=twice?'副歌唱幾次？':'第二句怎麼唱？'
  tip.textContent='只改演唱文字，原稿會保留。'
  const choose=on=>{
   variant=on?step:''
   writeVariant()
   for(const [i,b] of [...pad.querySelectorAll(':scope > button:not(#copyLyrics)')].entries()){
    b.classList.toggle('go',!!i===on);b.setAttribute('aria-pressed',!!i===on)
   }
   $('singText').scrollTop=on&&twice?$('singText').scrollHeight:0
  }
  btn(pad,twice?'一輪':'原稿',()=>choose(false))
  const alt=btn(pad,twice?'兩輪':'改唱沓沓坐',()=>{
   if(!twice&&!v('lyrics').split('\n')[1]?.includes('慢慢坐'))return msg('第二句已改過，請直接編輯歌詞。')
   choose(true)
  })
  if(!twice&&!v('lyrics').split('\n')[1]?.includes('慢慢坐'))alt.disabled=true
  choose(twice)
  pad.append(lyricsLabel,$('copyLyrics'))
  return
 }
 const pitch=step==='shift',gain=step==='db'
 title.textContent=pitch?'伴奏音高 · 降兩個半音':gain?'伴奏音量 · 降 3 dB':train?'哼一次副歌':'聽和弦換音色'
 tip.textContent=pitch?'同樣的速度，跟著哼一次。':gain?'聽音量變化，音高不動。下方顯示峰值與 RMS。':train?'照正式版 0:41 的旋律哼，一句一個和弦。':'用錄音推估的四個和弦，各配一句試彈。'
 const meter=document.createElement('output'),id=pitch?'shift':gain?'db':'voice'
 const set=(key,value)=>{$(key).value=value;update()}
 const demo=(key,value)=>{
  set(key,value)
  if(!settings)return msg('請檢查編曲設定。')
  $('demo').click()
 }
 if(pitch||gain){
  const base=pitch?0:-6,next=pitch?-2:-9
  btn(pad,pitch?'▶ 原調':'▶ −6 dB',()=>demo(id,base))
  btn(pad,pitch?'▶ 降兩半音':'▶ −9 dB',()=>demo(id,next)).className='go'
 }else{
  btn(pad,train?'▶ 哼唱配木吉他':'▶ 木吉他',()=>demo('voice','木吉他')).className='go'
  btn(pad,train?'▶ 哼唱配鋼琴':'▶ 鋼琴',()=>demo('voice','鋼琴'))
  if(train){
   btn(pad,'▶ 只哼旋律',()=>demo('voice','只哼旋律'))
   const real=btn(pad,'▶ 對照原唱',()=>setPlay(real,new URL('../motion2026/theme-song/theme.mp3',site).href,excerpt.start-80,excerpt.end))
   real.dataset.title=real.textContent
  }
 }
 const stop=btn(pad,'停止',()=>{$('music').pause();songAudio.pause();resetPlayer()})
 stop.className='coachStop'
 meter.id='compareNote';meter.setAttribute('aria-live','polite');pad.append(meter)
 $(step).closest('label').classList.add('pointHere')
 displayNote()
}
function displayNote(){
 const meter=$('compareNote')
 if(!meter)return
 const m=settings?.notes[0]?.m
 meter.textContent=!m?'請檢查編曲設定。':exercise==='shift'?'第一音　'+scale[m%12]+(Math.floor(m/12)-1)+' · '+hz(m).toFixed(1)+' Hz':exercise==='db'?'目前增益　'+settings.db+' dB':v('chords')+'　·　'+v('voice')
}

const projects=new Map()
let active='mine',lastPlay=null,stopAt=0
function snapshot(){return {fields:keys.map(k=>$(k).value),changes,records,tab,previous,query:$('query').value}}
function setPlay(button,url,ms=0,end=0){
 if(lastPlay===button&&!songAudio.paused){songAudio.pause();button.textContent='▶ 繼續';return}
 const resume=lastPlay===button&&!songAudio.ended&&songAudio.src===url&&!songAudio.error&&songAudio.currentTime>0
 silence();resetPlayer()
 lastPlay=button;stopAt=end
 if(!resume){
 songAudio.onloadedmetadata=()=>{if(ms)songAudio.currentTime=ms/1000}
 songAudio.src=url
 }
 button.textContent='載入中…'
 songAudio.play().then(()=>{if(!songAudio.paused&&lastPlay===button)button.textContent='Ⅱ 暫停'}).catch(err=>{if(err.name!=='AbortError'&&lastPlay===button){resetPlayer();msg('這段錄音還沒載入，請確認網路後再試。')}})
}
function resetPlayer(){if(tracking?.audio===songAudio)endTrack();if(lastPlay)lastPlay.textContent=lastPlay.dataset.title;lastPlay=null}
songAudio.onended=resetPlayer
songAudio.ontimeupdate=()=>{if(stopAt&&songAudio.currentTime*1000>=stopAt){songAudio.pause();resetPlayer()}}
songAudio.onpause=()=>{if(lastPlay&&songAudio.paused&&!songAudio.ended)lastPlay.textContent='▶ 繼續'}
$('music').onplay=()=>{songAudio.pause();resetPlayer()}
$('songPlay').onclick=()=>{
 if(excerpt){
  const url=excerpt.source==='train'?'../motion2026/theme-song/theme.mp3':'tea-full.mp3'
  setPlay($('songPlay'),new URL(url,site).href,excerpt.start-80,excerpt.end)
  return
 }
 const start=active==='mine'?46928:0
 setPlay($('songPlay'),new URL(active==='mine'?'tea-full.mp3':active+'.wav',site).href,start,start?54800:0)
}
$('scorePlay').onclick=()=>{
 if(!$('music').paused){$('music').pause();return}
 $('demo').click()
}
$('music').addEventListener('play',()=>$('scorePlay').textContent='Ⅱ 暫停伴奏')
$('music').addEventListener('pause',()=>$('scorePlay').textContent='▶ 聽伴奏')
window.quiet=()=>{endTrack();silence();resetPlayer();cache.clear()}
window.switchSong=(id,ex,i,q,step)=>{
 guide=alignGuide(ex)
 excerpt=ex?.source?ex:null
 variant='';pointLesson('')

 if(active!==id){
  clearUndo();projectRevision++;projects.set(active,snapshot())
  const fresh=!projects.has(id),o=projects.get(id)||projects.get('blank')
  active=id;keys.forEach((k,j)=>$(k).value=o.fields[j])
  changes=fresh?{}:o.changes;records=fresh?[]:o.records;window.chosen=-1
  $('query').value=o.query;$('answers').replaceChildren();revision++
  settings=null;list();read();previous=o.previous
  if(fresh&&ex){
   if(excerpt){
    const train=excerpt.source==='train'
    $('chords').value=train?'D Bm G A':'E♭ Dm7 Cm7 Gm7'
    $('voice').value=train?'木吉他':'鋼琴'
    $('bpm').value=train?71:127
    $('style').value=train?'主歌留木吉他，副歌再加鼓和貝斯。':'獨唱，句尾留換氣空間。'
   }
   $('lyrics').value=ex.h;$('lyrics').oninput()
   for(let el of all('.chip')){el.click();changes[sel.key]=ex.t.slice(sel.key,sel.key+sel.n).join(' ')}
   window.chosen=-1;read();previous=null
  }
 }
 writeVariant()
 const b=$('songPlay');b.textContent=b.dataset.title=excerpt?'▶ 聽四句原唱':active==='mine'?'▶ 聽〈有閒來坐〉副歌':'▶ 播放這句原唱'
 openTab(i===undefined?0:+i,false)
 if(innerWidth<=820)collapse(true)
 pointLesson(step)
 requestAnimationFrame(()=>{
  if(active!==id)return
  navTop()
  if(step==='word')$('word').closest('label').scrollIntoView({block:'center',behavior:'instant'})
 })
 if(q||i==='4'){if(q)$('query').value=q;searchTerms(false)}
}
window.listenAt=(title,ms,button)=>{
 const rows=window.songLines.find(r=>r[0]===title)[1],end=rows.find(r=>r[0]===ms)[3]
 const url=title==='走傱日南'?new URL('../motion2026/theme-song/theme.mp3',site).href:new URL('tea-full.mp3',site).href
 button.dataset.title ||=button.textContent
 setPlay(button,url,ms,end)
}

const embedded=window.parent!==window
document.body.classList.toggle('inside',embedded)
function navTop(){
 if(embedded)window.scrollTo(0,0)
 else document.querySelector('nav').scrollIntoView({block:'start'})
}
function revealSelection(){
 navTop()
 if(!sel)return
 const box=$('tokens'),b=sel.button
 const y=b.getBoundingClientRect().top-box.getBoundingClientRect().top
 if(y<0||y+b.offsetHeight>box.clientHeight)box.scrollTop+=y-box.clientHeight/2+b.offsetHeight/2
}
const direct=$('listenWord')
let requestNo=0
function inspect(token){
 const ticket=++requestNo
 const changed=token?.key!==sel?.key||token?.word!==sel?.word
 if(changed)$('tune').open=false
 if(lastPlay===direct){songAudio.pause();resetPlayer()}
 $('currentWord').textContent=token?.word||'先輸入歌詞'
 direct.removeAttribute('aria-label');direct.disabled=true
 $('checkWord').disabled=!token
 direct.textContent='聽發音'
 if(!token)return
 direct.onclick=null
 const word=token.word
 if(word===station.han){applyVoice(direct,station.id,word,station.roman);return}
 if(location.protocol==='file:'&&!navigator.onLine){direct.textContent='未連線';return}
 dataset('voice',1).then(data=>{
  if(ticket!==requestNo)return
  const options=data.filter(([,w])=>strip(w)===word)
  const row=options.find(([,w,t])=>syll(firstTone(t).normalize('NFC').toLowerCase()).join(' ')===syll(token.t.normalize('NFC').toLowerCase()).join(' '))||options[0]
  if(!row){direct.textContent='無詞音';return}
  const [id,,t]=row
  applyVoice(direct,id,word,firstTone(t))
 }).catch(()=>{if(ticket===requestNo)direct.textContent='未連線'})
}
$('query').onfocus=e=>e.target.select()
$('query').oninput=()=>{
 revision++;silence();resetPlayer();$('answers').replaceChildren()
 all('#quickTerms button').forEach(b=>b.setAttribute('aria-pressed','false'))
}

read();openTab(tab,false);projects.set('blank',snapshot())