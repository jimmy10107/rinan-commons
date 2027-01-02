'use strict'
const $=s=>document.getElementById(s),all=s=>[...document.querySelectorAll(s)],v=s=>$(s).value.trim(),line=s=>s.split(/\s+/),enc=s=>new TextEncoder().encode(s),[lex,alts]=DICT
let timer;function msg(s){clearTimeout(timer);$('msg').textContent=s;timer=setTimeout(()=>$('msg').textContent='',2500)}
function btn(p,s,fn){let b=document.createElement('button');b.type="button";b.textContent=s;b.onclick=fn;p.append(b);return b}
function save(name,x){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([x]));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000)}
const names=['校音','編曲','腔調筆記','試唱稿','查詞']
let tab=START,rows=[],units=[],sel,changes={},records=[],settings
function openTab(i,scroll=true){
 if(i!==0)endTrack()
 tab=i;all('section').forEach((s,j)=>s.hidden=i!==j);all('nav button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));document.body.classList.toggle('finding',i===4);if(i===4)refreshApply();songAudio.pause();resetPlayer();if(scroll)msg('');band.pause();paintPlay();if(scroll){if(innerWidth<=820)collapse(true);navTop();if(i===4&&!viaFind&&!$('answers').childElementCount&&v('query'))searchTerms(false)}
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
const scale=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],hz=m=>440*2**((m-69)/12)
function update(){
 const bpm=+v('bpm'),shift=+v('shift'),db=+v('db'),ch=line(v('chords')),voice=v('voice')
 if(!['bpm','shift','db'].every(id=>v(id)&&$(id).checkValidity()))return // 數字打到一半，先維持原設定
 const err=!units.length?'先寫一句歌詞。':ch.some(x=>!chordOf(x))?'有和弦看不懂。請寫成 D、Bm、F♯m7、Gmaj7、Asus4 這類名稱，空格分開。':''
 $('chordError').textContent=err;$('meters').replaceChildren()
 if(err){settings=null;$('score').textContent=err;$('plan').value='';$('singText').value=v('lyrics');band.sync();return}
 const notes=[],song=onChorus();let beats=0,bars=[],prog=ch.map(sounding)
 let desc=rows.map((r,i)=>{
 const c=ch[i%ch.length],d=r.u.length>7?.5:1,len=song?songBar:Math.ceil(r.u.length*d/4)*4
 bars.push({start:beats,len,chord:c,text:r.h})
 if(song){
  const tones=r.u.map((u,j)=>{
   const {beat,g}=chorusNote(i,j,r.u.length),m=g[0]+shift
   notes.push({t:Math.max(0,beats+beat)*60/bpm,m,c,j,g:g.length>1?[g[1],g[2]+shift]:null})
   return g.filter((x,k)=>k!==1).map(x=>scale[(x+shift)%12]+(Math.floor((x+shift)/12)-1)).join('→')
  })
  beats+=len
  return r.h+'　'+r.u.length+' 字 · '+prog[i%ch.length]+'\n'+tones.join(' ')
 }
 let tones=r.u.map((u,j)=>{let m=60+shift+chordOf(c).tones[[0,1,2,1,0,2,1,0][j%8]],t=(beats+j*d)*60/bpm
 notes.push({t,d:d*60/bpm,m,c,j});return scale[m%12]+(Math.floor(m/12)-1)})
 beats+=len
 return r.h+'　'+r.u.length+' 字位 · '+len+' 拍 · '+prog[i%ch.length]+'\n'+tones.join(' ')+(d<1?'　每拍兩字，可試著拆句':'')
 })
 if(song)notes.forEach((n,i)=>{n.d=(notes[i+1]?.t??beats*60/bpm)-n.t})
 notes.forEach((n,i)=>n.last=!notes[i+1]||notes[i+1].j===0)
 let summary=bpm+' BPM，4/4 拍，'+voice+'，'+prog.join(' → ')+'，移調 '+shift+' 半音，增益 '+db+' dB'
 let obj={notes,summary,voice,bars,beats,shift,db,dur:beats*60/bpm,bpm,text:lyricText()}

 settings=obj;$('score').textContent=summary+(song?'\n照正式版 0:41 副歌哼唱，一句一個和弦。\n\n':'\n逐字配音符，暫按一字一音節。\n\n')+desc.join('\n\n')
 notes.slice(0,60).forEach(n=>{let i=document.createElement('i');i.style.height=(n.m-42)*1.35+'px';i.title=hz(n.m).toFixed(1)+' Hz';$('meters').append(i)})
 scoreGuide={text:obj.text,times:notes.map(n=>n.t*1000),end:obj.dur*1000}
 storeMix();band.sync();paintDesk()
 writeVariant();displayNote();let sun=v('service')==='Suno';$('kind').textContent=sun?'Styles · 編曲要求':'Flow Music · 生成要求'
 $('plan').value=stylesText()+'\n'+v('style')+(v('change')?'\n第二版修改要求：'+v('change'):'')
}
for(const id of ['bpm','shift','db'])$(id).onblur=()=>{const e=$(id);e.value=clamp(Math.round(+e.value||0),+e.min,+e.max);update()}
for(let s of ['bpm','shift','voice','db','chords','style','service','change'])$(s).oninput=update
$('parse').onclick=()=>{
 let s=v('natural').replace(/降半音/g,'降1半音').replace(/升半音/g,'升1半音'),b=s.match(/(\d+)\s*bpm/i),m=s.match(/(升高|降低|升|降|高|低)\s*(\d+|一|兩|二|三|四|五)\s*個?半音/),a=[]
 const change=(id,val)=>{if(val==null)return;let e=$(id);if(e.type==='number')val=Math.max(+e.min,Math.min(+e.max,val));e.value=val;a.push(val)}
 const who=[['hum',/旋律|哼唱/],['chord',/和弦|吉他|鋼琴|墊音/],['bass',/貝斯|低音提琴/],['drum',/鼓/]]
 s=s.split(/[，,。；;、\n]/).filter(part=>{
  const k=who.find(([,r])=>r.test(part))?.[0],t=mix.tracks[k];if(/只哼/.test(part)){for(const x in mix.tracks)mix.tracks[x].solo=x==='hum';a.push('只哼旋律');return false}
  if(!t)return true
  const more=/少|低|減|小/.test(part)?-1:1,n=TRACKS[k].name
  if(/拿掉|靜音|不要|關掉/.test(part)){t.mute=true;a.push(n+'靜音')}
  else if(/加回|打開|加入/.test(part)){t.mute=false;a.push(n+'出聲')}
  else if(/破音|殘響|回音/.test(part)){const f=/破音/.test(part)?'drive':/殘響/.test(part)?'verb':'echo';t[f]=clamp(t[f]+25*more,0,100);a.push(n+KNOBS[f][0]+' '+t[f]+'%')}
  else if(/大聲|小聲|輕/.test(part)){t.vol=clamp(t.vol+(/大聲/.test(part)?3:-3),-40,6);a.push(n+signed(t.vol)+' dB')}
  else return true
  return false
 }).join('，')
 b=s.match(/(\d+)\s*bpm/i);m=s.match(/(升高|降低|升|降|高|低)\s*(\d+|一|兩|二|三|四|五)\s*個?半音/)
 change('bpm',b?+b[1]:/慢/.test(s)?+v('bpm')-8:/快/.test(s)?+v('bpm')+8:null)
 if(m)change('shift',+v('shift')+(/低|降/.test(m[1])?-1:1)*({'一':1,'兩':2,'二':2,'三':3,'四':4,'五':5}[m[2]]||+m[2]))
 change('db',/輕|小聲/.test(s)?+v('db')-3:/大聲/.test(s)?+v('db')+3:null)
 change('voice',/電吉他/.test(s)?'清音電吉他':s.includes('吉他')?'木吉他':s.includes('鋼琴')?'鋼琴':null)
 change('chords',s.includes('小調')?(onChorus()?'Bm G D A':'Am F C G'):s.includes('明亮')?(onChorus()?'D A Bm G':'C G Am F'):null)
 update();msg(a.length?'已套用 '+a.join('、'):'沒有辨認到設定，請參考下方用語。')
}
$('reset').onclick=()=>{mix=mixOf();baseKeys.forEach((id,i)=>$(id).value=(active==='casetrain'?[71,0,-6,'木吉他','D Bm G A']:active==='casesit'?[127,0,-6,'鋼琴','E♭ Dm7 Cm7 Gm7']:[86,0,-6,'鋼琴','C G Am F'])[i]);update()}
// ── 多軌編曲台：所有聲音在瀏覽器即時合成，改設定不必重新播放 ──
const TRACKS={
 hum:{name:'旋律',tones:['哼唱','口哨','合成主音']},
 chord:{name:'和弦',patterns:['一拍一刷','八分刷弦','分解和弦','長音']},
 bass:{name:'貝斯',tones:['電貝斯','低音提琴','合成低音'],patterns:['長音根音','一拍一音','八分推進','根音接五度']},
 drum:{name:'鼓',tones:['原聲鼓','鼓刷','電子鼓'],patterns:['基本拍','半拍慢板','八分推進','四拍踏點']}
}
const KNOBS={pan:['左右',-100,100,''],low:['低頻',-12,12,'dB'],mid:['中頻',-12,12,'dB'],high:['高頻',-12,12,'dB'],drive:['破音',0,100,'%'],echo:['回音',0,100,'%'],verb:['殘響',0,100,'%']}
const ROOM={tune:['音準 A4',430,450,'Hz',440],swing:['搖擺',0,100,'%',0],room:['殘響長度',.4,5,'秒',1.6]}
const plain0=()=>({vol:0,mute:false,solo:false,pan:0,low:0,mid:0,high:0,drive:0,echo:0,verb:15})
function mixOf(o={}){
 const t={hum:{...plain0(),tone:'哼唱',verb:20},chord:{...plain0(),vol:-3,pattern:'一拍一刷'},bass:{...plain0(),vol:-4,tone:'電貝斯',pattern:'長音根音',verb:0},drum:{...plain0(),vol:-8,tone:'原聲鼓',pattern:'基本拍',verb:8}}
 for(const k in t)Object.assign(t[k],o.tracks?.[k])
 return {tune:440,swing:0,room:1.6,...o,tracks:t}
}
const PRESETS={
 '木吉他清彈':{voice:'木吉他',mix:{tracks:{chord:{pattern:'分解和弦',vol:0},bass:{mute:true},drum:{mute:true}}}},
 '小樂團':{voice:'清音電吉他',mix:{tracks:{chord:{pattern:'八分刷弦',pan:-25,verb:20},bass:{pattern:'一拍一音'},drum:{pattern:'基本拍'}}}},
 '搖滾':{voice:'清音電吉他',mix:{room:1,tracks:{chord:{pattern:'八分刷弦',drive:75,mid:3,pan:-15,vol:-2},bass:{pattern:'八分推進',drive:25,vol:-2},drum:{pattern:'八分推進',vol:-4}}}},
 '月台慢板':{voice:'弦樂墊音',mix:{room:3.6,tracks:{hum:{verb:45,echo:20},chord:{pattern:'長音',verb:45},bass:{tone:'低音提琴'},drum:{tone:'鼓刷',pattern:'半拍慢板',vol:-12,verb:30}}}}
}
let mix=mixOf(),slots={A:null,B:null},slot='A',picked='chord',pickedBar=-1,looping=true
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),round1=x=>Math.round(x*10)/10

// 存檔欄位 #mix 放 A、B 兩版；讀回時逐項檢查，不信任檔案內容。
const baseKeys=['bpm','shift','db','voice','chords']
function takeSlot(){return {base:Object.fromEntries(baseKeys.map(k=>[k,$(k).value])),mix:structuredClone(mix)}}
function storeMix(){slots[slot]=takeSlot();$('mix').value=JSON.stringify({slot,...slots})}
function cleanMix(m){
 const o=mixOf(),num=(x,a,b,d)=>Number.isFinite(x)?clamp(x,a,b):d
 for(const [k,[,a,b]] of Object.entries(ROOM))o[k]=num(m?.[k],a,b,o[k])
 for(const k in TRACKS){
  const from=m?.tracks?.[k]||{},to=o.tracks[k]
  to.vol=num(from.vol,-40,6,to.vol);to.mute=from.mute===true;to.solo=from.solo===true
  for(const [f,[,a,b]] of Object.entries(KNOBS))to[f]=num(from[f],a,b,to[f])
  if(TRACKS[k].tones?.includes(from.tone))to.tone=from.tone
  if(TRACKS[k].patterns?.includes(from.pattern))to.pattern=from.pattern
 }
 return o
}
function cleanSlot(s){
 if(!s?.base||!baseKeys.every(k=>typeof s.base[k]==='string'&&s.base[k].length<2000))return null
 return {base:Object.fromEntries(baseKeys.map(k=>[k,s.base[k]])),mix:cleanMix(s.mix)}
}
function loadMix(){
 let o;try{o=JSON.parse($('mix').value)}catch{}
 slots={A:cleanSlot(o?.A),B:cleanSlot(o?.B)};slot=o?.slot==='B'?'B':'A'
 mix=slots[slot]?structuredClone(slots[slot].mix):mixOf()
 if(!$('voice').value)$('voice').value='木吉他'
 pickedBar=-1
}
function useSlot(to){
 storeMix()
 if(!slots[to])slots[to]=structuredClone(slots[slot])
 slot=to;for(const k of baseKeys)$(k).value=slots[to].base[k]
 mix=structuredClone(slots[to].mix);update()
}

// 和弦：任何根音都能配下列性質
const QUALITY={'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus2:[0,2,7],sus4:[0,5,7],add9:[0,4,7,14],dim:[0,3,6]}
const QNAME={'':'大三',m:'小三','7':'屬七',maj7:'大七',m7:'小七',sus2:'sus2',sus4:'sus4',add9:'add9',dim:'減'}
function chordOf(s){
 const m=/^([A-G])([♯#♭b]?)(maj7|m7|m|7|sus2|sus4|add9|dim)?$/.exec(s);if(!m)return null
 const root=({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]]+(/[♯#]/.test(m[2])?1:m[2]?-1:0)+12)%12,q=m[3]||''
 return {root,q,tones:QUALITY[q].map(x=>root+x)}
}
const chordName=(root,q)=>scale[(root%12+12)%12]+q
const sounding=c=>{const o=chordOf(c);return chordName(o.root+ +v('shift'),o.q)}
const songKey=()=>active==='casetrain'?2:active==='casesit'?10:0

// 一份設定排成一條時間線，單位是拍。播放、畫面、下載都讀這份。
function arrange(o){
 const out=[],add=(k,b,d,x={})=>out.push({k,b:b%1===.5?b+mix.swing/600:b,d,...x}),T=mix.tracks
 for(const n of o.notes)add('hum',n.t*o.bpm/60,n.d*o.bpm/60,{m:n.m,g:n.g,end:n.last})
 for(const bar of o.bars){
  const c=chordOf(bar.chord),r=c.root+o.shift,low=36+((r%12)+12)%12,root=low<40?low+12:low
  const third=c.tones[1]-c.root,fifth=c.tones[2]-c.root,top=c.tones[3]===undefined?12:c.tones[3]-c.root
  const shape=[root,root+fifth,root+12,root+12+third,root+12+fifth,...(top===12?[]:[root+12+top])].filter(x=>x<78).sort((a,b)=>a-b)
  for(let b=0;b<bar.len;b+=4){
   const at=bar.start+b,n=Math.min(4,bar.len-b),each=(list,f)=>list.filter(x=>x<n).forEach(f)
   const strum=(x,d,a,up)=>add('chord',at+x,d,{ms:up?shape.slice(-4).reverse():shape,a,roll:.016})
   if(T.chord.pattern==='長音')add('chord',at,n,{ms:shape,a:.8,roll:.03})
   else if(T.chord.pattern==='分解和弦')each([0,.5,1,1.5,2,2.5,3,3.5],(x,i)=>add('chord',at+x,1.6,{ms:[shape[[0,2,3,4,1,4,3,2][i]%shape.length]],a:i%4?.75:1,roll:0}))
   else if(T.chord.pattern==='八分刷弦')each([0,1,1.5,2.5,3,3.5],x=>strum(x,.9,x%1?.5:x===0?.95:.75,x%1>0))
   else each([0,1,2,3],x=>strum(x,1,x?.65:.9))
   const bassRoot=low>=40?low-12:low,bassNote=bassRoot<28?bassRoot+12:bassRoot,five=bassNote+fifth
   const B=(x,d,m,a=1)=>add('bass',at+x,d,{m,a})
   if(T.bass.pattern==='長音根音')B(0,n,bassNote)
   else if(T.bass.pattern==='一拍一音')each([0,1,2,3],x=>B(x,.95,bassNote,x?.8:1))
   else if(T.bass.pattern==='八分推進')each([0,.5,1,1.5,2,2.5,3,3.5],x=>B(x,.46,bassNote,x%1?.75:.95))
   else each([0,2],x=>B(x,1.9,x?five:bassNote))
   const D=(list,hit,a)=>each(list,x=>add('drum',at+x,.25,{hit,a:typeof a==='function'?a(x):a})),p=T.drum.pattern
   if(p==='基本拍'){D([0,2],'kick',1);D([1,3],'snare',.8);D([0,.5,1,1.5,2,2.5,3,3.5],'hat',x=>x%1?.35:.6)}
   else if(p==='半拍慢板'){D([0],'kick',1);D([2],'snare',.8);D([0,1,2,3],'hat',.5)}
   else if(p==='八分推進'){D([0,1.5,2,3.5],'kick',x=>x%1?.75:1);D([1,3],'snare',1);D([0,.5,1,1.5,2,2.5,3,3.5],'hat',x=>x%1?.6:.85)}
   else{D([0,1,2,3],'kick',1);D([.5,1.5,2.5,3.5],'hat',.7)}
  }
 }
 return out.sort((a,b)=>a.b-b.b)
}

// 樂器取樣：撥弦用 Karplus–Strong，鋼琴用泛音相加，鼓用掃頻和噪音。
const SR=44100,bank=new Map()
function noise(seed){let s=seed;return ()=>((s=(s*16807)%2147483647)/1073741823.5-1)}
function pluck(m,secs,bright,hold){
 const f=hz(m),n=Math.round(secs*SR),x=new Float32Array(n),delay=SR/f-.5,period=Math.ceil(delay)+1,rnd=noise(m*97+11)
 let soft=0,prev=0,mean=0
 // 起始形狀像手指把弦勾成三角形，再加一點撥弦雜音。
 for(let i=0;i<period;i++){const p=i/period;soft+=(rnd()-soft)*bright;x[i]=(p<.18?p/.18:(1-p)/.82)+soft*bright*.9;mean+=x[i]/period}
 for(let i=0;i<period;i++)x[i]-=mean
 const keep=10**(-3/(f*hold))
 for(let i=period;i<n;i++){const p=i-delay,a=Math.floor(p),w=x[a]*(1-p+a)+x[a+1]*(p-a);x[i]=keep*.5*(w+prev);prev=w}
 return x
}
function partials(m,secs,amps,decay,stretch=0){
 const f=hz(m),x=new Float32Array(Math.round(secs*SR))
 amps.forEach((a,k)=>{const h=(k+1)*Math.sqrt(1+stretch*(k+1)**2),w=2*Math.PI*f*h/SR;if(f*h<16000)for(let i=0;i<x.length;i++)x[i]+=a*Math.sin(w*i)*Math.exp(-decay(k)*i/SR)})
 return x
}
function drumHit(kit,hit){
 const e=kit==='電子鼓',brush=kit==='鼓刷',rnd=noise(hit.length*733+kit.length*17),len={kick:e?.7:.35,snare:brush?.3:.24,hat:brush?.14:.07}[hit],x=new Float32Array(Math.round(len*SR));let phase=0,last=0,smooth=0
 for(let i=0;i<x.length;i++){
  const t=i/SR,w=rnd();smooth+=(w-smooth)*.45
  if(hit==='kick'){phase+=2*Math.PI*((e?46:52)+(e?110:95)*Math.exp(-t*(e?28:38)))/SR;x[i]=Math.sin(phase)*Math.exp(-t*(e?6:brush?16:12))*(brush?.55:1)+(t<.004&&!brush?w*.25:0)}
  else if(hit==='snare')x[i]=brush?smooth*.7*Math.min(1,t/.03)*Math.exp(-t*13):(e?w*Math.exp(-t*17)*(t<.03?.5+.5*Math.abs(Math.sin(t*420)):1)*.6:.5*Math.sin(2*Math.PI*188*t)*Math.exp(-t*24)+.55*(w-.4*last)*Math.exp(-t*19))
  else x[i]=(w-last)*.35*Math.exp(-t*(brush?30:e?75:55))
  last=w
 }
 return x
}
function sample(kind,m){
 const id=kind+m;if(bank.has(id))return bank.get(id)
 const x={
  木吉他:()=>pluck(m,3,.55,5),清音電吉他:()=>pluck(m,3.4,.32,8),
  鋼琴:()=>partials(m,2.8,[1,.5,.32,.2,.13,.08,.05],k=>1.1+.75*k+(m-48)*.025,.00035),
  電貝斯:()=>pluck(m,4,.18,9),低音提琴:()=>pluck(m,2.4,.1,2.6),
  合成低音:()=>partials(m,2.6,[1,.45,.3,.18,.1],k=>.5+k*1.8)
 }[kind]?.()||drumHit(...kind.split('/'))
 let peak=0;for(const s of x)peak=Math.max(peak,Math.abs(s))
 const fade=Math.min(x.length,900),b=new AudioBuffer({length:x.length,sampleRate:SR,numberOfChannels:1}),d=b.getChannelData(0)
 for(let i=0;i<x.length;i++)d[i]=x[i]/peak*Math.min(1,i/40,(x.length-i)/fade)
 bank.set(id,b);return b
}
function roomBuffer(ctx,secs){
 const n=Math.round(secs*ctx.sampleRate),b=ctx.createBuffer(2,n,ctx.sampleRate)
 for(let c=0;c<2;c++){const d=b.getChannelData(c),rnd=noise(91+c*57);let y=0;for(let i=0;i<n;i++){y+=(rnd()-y)*(.65-.5*i/n);d[i]=y*Math.exp(-6.9*i/n)*Math.min(1,i/300)}}
 return b
}
const curve=Float32Array.from({length:1025},(_,i)=>Math.tanh((i-512)/512*4))
const lin=db=>10**(db/20)
function makeDesk(ctx){
 const node=(make,o={})=>{const n=ctx['create'+make]();for(const k in o)n[k]?.setValueAtTime?n[k].value=o[k]:n[k]=o[k];return n}
 const master=node('Gain'),limit=node('DynamicsCompressor',{threshold:-5,knee:4,ratio:14,attack:.003,release:.16}),meter=node('Analyser',{fftSize:1024})
 master.connect(limit).connect(meter).connect(ctx.destination)
 const verb=node('Convolver'),echo=ctx.createDelay(2),back=node('Gain',{gain:.38}),warm=node('BiquadFilter',{type:'lowpass',frequency:3200})
 verb.connect(master);echo.connect(warm).connect(back).connect(echo);warm.connect(master)
 const desk={ctx,master,meter,verb,echo,tracks:{}}
 for(const k in TRACKS){
  const input=node('Gain'),shape=node('WaveShaper',{curve,oversample:'2x'}),tame=node('Gain'),low=node('BiquadFilter',{type:'lowshelf',frequency:220}),mid=node('BiquadFilter',{type:'peaking',frequency:1100,Q:.8}),high=node('BiquadFilter',{type:'highshelf',frequency:3600}),pan=ctx.createStereoPanner(),fader=node('Gain'),meter=node('Analyser',{fftSize:512}),toEcho=node('Gain',{gain:0}),toVerb=node('Gain',{gain:0})
  input.connect(shape).connect(tame).connect(low).connect(mid).connect(high).connect(fader).connect(pan).connect(master)
  fader.connect(meter);pan.connect(toEcho).connect(echo);pan.connect(toVerb).connect(verb)
  desk.tracks[k]={input,tame,low,mid,high,pan,fader,meter,toEcho,toVerb}
 }
 return desk
}
const LEVEL={hum:.58,chord:.36,bass:.62,drum:1.05}
function setDesk(desk,now=false){
 const t=desk.ctx.currentTime,to=(p,x)=>now?p.value=x:p.setTargetAtTime(x,t,.015),solo=Object.values(mix.tracks).some(x=>x.solo)
 to(desk.master.gain,lin(+v('db')||0));to(desk.echo.delayTime,clamp(45/(+v('bpm')||90),.05,1.9))
 if(desk.room!==mix.room){desk.room=mix.room;desk.verb.buffer=roomBuffer(desk.ctx,mix.room)}
 for(const k in TRACKS){
  const s=mix.tracks[k],d=desk.tracks[k],drive=s.drive/100
  // 曲線本身放大 4 倍，不破音時先壓低輸入，保持乾淨。
  const push=.12*(1+drive*26);to(d.input.gain,push);to(d.tame.gain,1/(4*push)*(1+drive*2.1)*1)
  to(d.low.gain,s.low);to(d.mid.gain,s.mid);to(d.high.gain,s.high);to(d.pan.pan,s.pan/100)
  to(d.fader.gain,s.mute||solo&&!s.solo?0:lin(s.vol));to(d.toEcho.gain,s.echo/100*.7);to(d.toVerb.gain,s.verb/100*1.1)
 }
}
// 旋律是一條不斷的聲音，換字只移動音高，長音才有抖音。
function makeVoice(desk,tone){
 const {ctx}=desk,g=ctx.createGain(),osc=ctx.createOscillator(),shake=ctx.createOscillator(),depth=ctx.createGain(),parts=[osc,shake]
 g.gain.value=0;depth.gain.value=0;shake.frequency.value=5.3;shake.connect(depth).connect(osc.detune)
 if(tone==='哼唱'){
  const re=new Float32Array(18),im=new Float32Array(18);for(let h=1;h<18;h++)im[h]=1/h**.75
  osc.setPeriodicWave(ctx.createPeriodicWave(re,im))
  for(const [f,q,a] of [[290,1.3,1.1],[950,3,.42],[2350,4,.16]]){const b=ctx.createBiquadFilter(),x=ctx.createGain();b.type='bandpass';b.frequency.value=f;b.Q.value=q;x.gain.value=a;osc.connect(b).connect(x).connect(g)}
 }else if(tone==='口哨'){const x=ctx.createGain();x.gain.value=.4;osc.connect(x).connect(g)}
 else{osc.type='sawtooth';const b=ctx.createBiquadFilter(),x=ctx.createGain();b.frequency.value=1500;x.gain.value=.38;osc.connect(b).connect(x).connect(g)}
 g.connect(desk.tracks.hum.input);parts.forEach(p=>p.start())
 return {tone,osc,g,depth,stop(t){g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(0,t,.02);parts.forEach(p=>p.stop(t+.3))}}
}
function playEvent(desk,e,t,bpm){
 const sec=e.d*60/bpm,ratio=mix.tune/440,{ctx}=desk,into=desk.tracks[e.k].input
 if(e.k==='hum'){
  const want=mix.tracks.hum.tone
  if(desk.voice?.tone!==want){desk.voice?.stop(t);desk.voice=makeVoice(desk,want);desk.voice.osc.frequency.setValueAtTime(hz(e.m)*ratio,t)}
  const {osc,g,depth}=desk.voice,up=want==='口哨'?24:0,A=LEVEL.hum
  osc.frequency.setTargetAtTime(hz(e.m+up)*ratio,t,.022)
  if(e.g)osc.frequency.setTargetAtTime(hz(e.g[1]+up)*ratio,t+sec*e.g[0],.028)
  depth.gain.setTargetAtTime(0,t,.02);if(sec>.42)depth.gain.setTargetAtTime(22,t+.25,.12)
  g.gain.setTargetAtTime(A*.45,t,.008);g.gain.setTargetAtTime(A,t+.035,.022)
  if(e.end)g.gain.setTargetAtTime(0,t+Math.max(.2,sec-.13),.035)
  return
 }
 const shot=(buffer,at,level,dur,tuned=true)=>{
  const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=buffer;if(tuned)s.playbackRate.value=ratio
  g.gain.value=level;g.gain.setValueAtTime(level,at+dur);g.gain.setTargetAtTime(0,at+dur,.05);s.connect(g).connect(into);s.start(at);s.stop(at+dur+.4)
 }
 if(e.k==='drum'){const kit=mix.tracks.drum.tone;shot(sample(kit+'/'+e.hit,''),t,LEVEL.drum*e.a*({kick:1,snare:.62,hat:.3}[e.hit]),.8,false);return}
 if(e.k==='bass'){shot(sample(mix.tracks.bass.tone,e.m),t,LEVEL.bass*e.a,sec);return}
 const inst=v('voice')
 if(inst==='弦樂墊音'){
  const f=ctx.createBiquadFilter(),g=ctx.createGain();f.frequency.value=1300;g.gain.value=0;f.connect(g).connect(into)
  g.gain.setTargetAtTime(LEVEL.chord*.3*e.a,t,Math.min(.16,sec*.25));g.gain.setTargetAtTime(0,t+sec*.92,.1)
  for(const m of e.ms)for(const cents of [-7,7]){const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=hz(m)*ratio;o.detune.value=cents;o.connect(f);o.start(t);o.stop(t+sec+.7)}
  return
 }
 e.ms.forEach((m,i)=>shot(sample(inst,m),t+i*(inst==='鋼琴'?0:e.roll),LEVEL.chord*e.a*(e.ms.length===1?1.5:1),sec*1.05))
}

// 播放器。currentTime、paused 和事件比照 <audio>，逐字亮起可以共用。
const band=new class extends EventTarget{
 paused=true;ended=false;error=null;events=[];total=0;bpm=86;t0=0;b0=0;next=0
 beat(){return this.paused?0:Math.max(0,this.b0+(this.ctx.currentTime-this.t0)*this.bpm/60)}
 get at(){const b=this.beat();return this.total?b%this.total:0}
 get currentTime(){return this.at*60/this.bpm}
 wake(){
  if(!this.ctx){
   try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
   this.ctx=new AudioContext({latencyHint:'interactive'});this.desk=makeDesk(this.ctx);setDesk(this.desk,true)
  }
  return this.ctx.resume()
 }
 sync(){
  if(!settings){this.pause();return}
  const bpm=settings.bpm
  if(!this.paused&&bpm!==this.bpm){const b=this.beat();this.t0=this.ctx.currentTime;this.b0=b}
  if(!this.paused&&settings.beats!==this.total){const b=this.at%settings.beats;this.t0=this.ctx.currentTime;this.b0=b;this.next=b}
  this.bpm=bpm;this.total=settings.beats;this.events=arrange(settings)
  if(this.desk)setDesk(this.desk)
 }
 async play(){
  if(!settings){msg('請檢查編曲設定。');return}
  this.pause();songAudio.pause();resetPlayer()
  const ready=this.wake(),turn=this.turn=(this.turn||0)+1
  await ready;if(turn!==this.turn)return
  this.sync();this.b0=0;this.next=0;this.t0=this.ctx.currentTime+.08;this.paused=false
  this.timer=setInterval(()=>this.fill(),25);this.fill();this.dispatchEvent(new Event('play'));paintPlay()
 }
 fill(){
  const until=this.b0+(this.ctx.currentTime+.13-this.t0)*this.bpm/60
  while(this.next<until){
   const lap=Math.floor(this.next/this.total+1e-9),base=lap*this.total
   if(lap&&!looping){if(this.beat()>=base)this.pause();return}
   const to=Math.min(until,base+this.total),a=this.next-base,b=to-base
   for(const e of this.events)if(e.b>=a-1e-9&&e.b<b-1e-9)playEvent(this.desk,e,Math.max(this.ctx.currentTime,this.t0+(base+e.b-this.b0)*60/this.bpm),this.bpm)
   this.next=to
  }
 }
 pause(){
  this.turn=(this.turn||0)+1
  if(this.paused)return
  clearInterval(this.timer);this.paused=true
  // 換掉整個混音台，已排進去的音一起停。
  const old=this.desk,t=this.ctx.currentTime;old.master.gain.cancelScheduledValues(t);old.master.gain.setTargetAtTime(0,t,.012);setTimeout(()=>{old.voice?.stop(this.ctx.currentTime);old.meter.disconnect()},120)
  this.desk=makeDesk(this.ctx);setDesk(this.desk,true)
  this.dispatchEvent(new Event('pause'));paintPlay()
 }
 async taste(chord){
  await this.wake();if(!this.paused)return
  const c=arrange({...settings,notes:[],bars:[{start:0,len:4,chord}]}).filter(e=>e.k==='chord')[0]
  if(c)playEvent(this.desk,{...c,d:2},this.ctx.currentTime+.02,this.bpm)
 }
}
async function renderMix(){
 if(!settings)throw Error('請檢查編曲設定。')
 const secs=settings.beats*60/settings.bpm;if(secs>360)throw Error('長度須在 6 分鐘內。')
 const ctx=new OfflineAudioContext(2,Math.ceil((secs+mix.room+.4)*SR),SR),desk=makeDesk(ctx);setDesk(desk,true)
 for(const e of arrange(settings))playEvent(desk,e,.02+e.b*60/settings.bpm,settings.bpm)
 const b=await ctx.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1),out=new DataView(new ArrayBuffer(44+L.length*4)),put=(i,s)=>enc(s).forEach((c,j)=>out.setUint8(i+j,c))
 put(0,'RIFF');put(8,'WAVEfmt ');put(36,'data')
 for(const [i,n] of [[4,36+L.length*4],[16,16],[24,SR],[28,SR*4],[40,L.length*4]])out.setUint32(i,n,true)
 for(const [i,n] of [[20,1],[22,2],[32,4],[34,16]])out.setUint16(i,n,true)
 let peak=0,sum=0
 for(let i=0;i<L.length;i++)[L[i],R[i]].forEach((s,c)=>{peak=Math.max(peak,Math.abs(s));sum+=s*s;out.setInt16(44+i*4+c*2,clamp(s,-1,1)*32767,true)})
 $('level').textContent='峰值 '+(20*Math.log10(peak||1e-5)).toFixed(1)+' dBFS · RMS '+(10*Math.log10(sum/L.length/2||1e-10)).toFixed(1)+' dBFS'
 return new Blob([out],{type:'audio/wav'})
}

// ── 介面 ──
function knob(label,min,max,unit,get,set,reset,input){
 const box=document.createElement('label'),dial=document.createElement('span'),name=document.createElement('b'),num=input||document.createElement('input'),step=max-min<10?.1:1
 box.className='knob';dial.className='dial';dial.setAttribute('aria-hidden','true');name.textContent=label+(unit?' '+unit:'')
 if(!input){num.type='number';num.min=min;num.max=max;num.step=step}
 num.setAttribute('aria-label',label+(unit?'（'+unit+'）':''))
 const put=x=>{set(step===1?Math.round(clamp(x,min,max)):round1(clamp(x,min,max)));box.paint()}
 box.paint=()=>{const x=get(),p=(clamp(x,min,max)-min)/(max-min),zero=min<0?-min/(max-min):0;dial.style.setProperty('--p',p);dial.style.setProperty('--a',Math.min(p,zero));dial.style.setProperty('--b',Math.max(p,zero));if(document.activeElement!==num||+num.value!==x&&!num.matches(':focus'))num.value=x}
 let from=null
 dial.onpointerdown=e=>{e.preventDefault();from={y:e.clientY,x:e.clientX,v:get()};dial.setPointerCapture(e.pointerId);dial.classList.add('held')}
 dial.onpointermove=e=>{if(from)put(from.v+((from.y-e.clientY)+(e.clientX-from.x))*(max-min)/(e.shiftKey?900:190))}
 dial.onpointerup=dial.onpointercancel=()=>{from=null;dial.classList.remove('held')}
 dial.onclick=e=>e.preventDefault()
 dial.ondblclick=()=>put(reset)
 dial.title='上下拖曳調整，點兩下還原'
 if(!input){num.oninput=()=>{if(num.value!==''&&num.checkValidity()){set(+num.value);box.paint()}};num.onblur=()=>box.paint()}
 box.append(name,dial,num);return box
}
const painters=[]
const edit=fn=>x=>{fn(x);update()}
function pickList(list,get,set,label){
 const s=document.createElement('select');s.setAttribute('aria-label',label)
 for(const x of list)s.add(new Option(x,x))
 s.value=get();s.onchange=()=>{set(s.value);update()};painters.push(()=>s.value=get());return s
}
function toggle(text,label,get,set){
 const b=document.createElement('button');b.type='button';b.textContent=text;b.className='mini-key';b.setAttribute('aria-label',label)
 b.onclick=()=>{set(!get());update()};painters.push(()=>b.setAttribute('aria-pressed',get()));return b
}
function buildDesk(){
 const set=(id,x)=>{$(id).value=x}
 for(const [id,label,min,max,unit,reset] of [['bpm','速度',50,170,'BPM',()=>onChorus()?71:86],['shift','移調',-12,12,'半音',()=>0],['db','總音量',-24,3,'dB',()=>-6]]){
  const k=knob(label,min,max,unit,()=>+$(id).value,edit(x=>set(id,x)),0,$(id));k.querySelector('.dial').ondblclick=()=>{set(id,reset());update()}
  $('globals').append(k);painters.push(k.paint)
 }
 for(const [id,[label,min,max,unit,reset]] of Object.entries(ROOM)){const k=knob(label,min,max,unit,()=>mix[id],edit(x=>mix[id]=x),reset);$('globals').insertBefore(k,$('globals').lastElementChild);painters.push(k.paint)}
 for(const k in TRACKS){
  const t=TRACKS[k],row=document.createElement('div'),head=document.createElement('div'),lane=document.createElement('div')
  row.className='track';row.dataset.track=k;head.className='strip';lane.className='lane'
  const name=document.createElement('button');name.type='button';name.className='trackName';name.textContent=t.name;name.onclick=()=>{picked=k;paintDesk()}
  painters.push(()=>{name.setAttribute('aria-pressed',picked===k);row.classList.toggle('on',picked===k);const solo=Object.values(mix.tracks).some(x=>x.solo),s=mix.tracks[k];row.classList.toggle('off',s.mute||solo&&!s.solo)})
  const vol=document.createElement('input');vol.type='range';vol.min=-40;vol.max=6;vol.step=.5;vol.setAttribute('aria-label',t.name+'音量 dB')
  const read=document.createElement('output');vol.oninput=()=>{mix.tracks[k].vol=+vol.value;update()}
  painters.push(()=>{vol.value=mix.tracks[k].vol;read.textContent=(mix.tracks[k].vol>0?'+':'')+mix.tracks[k].vol+' dB';vol.setAttribute('aria-valuetext',read.textContent)})
  const meter=document.createElement('i');meter.className='vu'
  const keys=document.createElement('span');keys.className='keys'
  keys.append(toggle('靜音',t.name+'靜音',()=>mix.tracks[k].mute,x=>mix.tracks[k].mute=x),toggle('獨奏',t.name+'獨奏',()=>mix.tracks[k].solo,x=>mix.tracks[k].solo=x))
  const choices=document.createElement('span');choices.className='choices'
  if(k==='chord')choices.append($('voice'));else choices.append(pickList(t.tones,()=>mix.tracks[k].tone,x=>mix.tracks[k].tone=x,t.name+'音色'))
  if(t.patterns)choices.append(pickList(t.patterns,()=>mix.tracks[k].pattern,x=>mix.tracks[k].pattern=x,t.name+'彈法'))
  const level=document.createElement('span');level.className='level';level.append(vol,read)
  head.append(name,keys,choices,level,meter);row.append(head,lane);$('tracks').append(row)
 }
 for(const f in KNOBS){const [label,min,max,unit]=KNOBS[f],k=knob(label,min,max,unit,()=>mix.tracks[picked][f],edit(x=>mix.tracks[picked][f]=x),0);$('rack').append(k);painters.push(k.paint)}
 for(const s of ['A','B']){const b=btn($('versions'),s,()=>useSlot(s));b.setAttribute('aria-label','版本 '+s);painters.push(()=>b.setAttribute('aria-pressed',slot===s))}
 btn($('tools'),'複製到另一版',()=>{storeMix();const other=slot==='A'?'B':'A';slots[other]=structuredClone(slots[slot]);storeMix();paintDesk();msg('已把 '+slot+' 版複製到 '+other+' 版')})
 const style=document.createElement('select');style.setAttribute('aria-label','套用編曲範例');style.add(new Option('套用範例…',''))
 for(const x in PRESETS)style.add(new Option(x,x))
 style.onchange=()=>{const p=PRESETS[style.value];if(p){mix=mixOf(structuredClone(p.mix));$('voice').value=p.voice;update();msg('已套用「'+style.value+'」')}style.value=''}
 $('tools').append(style)
 $('demo').onclick=()=>band.paused?band.play():band.pause()
 $('loop').onclick=()=>{looping=!looping;$('loop').setAttribute('aria-pressed',looping)}
 $('real').onclick=()=>setPlay($('real'),new URL(excerpt.source==='train'?'../motion2026/theme-song/theme.mp3':'tea-full.mp3',site).href,excerpt.start-80,excerpt.end)
 for(const [id,text] of [['copyStyles',()=>$('styles').value],['copySpec',()=>$('spec').textContent]])$(id).onclick=async()=>{try{await navigator.clipboard.writeText(text());msg('已複製')}catch{msg('無法複製，請選取文字。')}}
 $('wav').onclick=async()=>{$('wav').disabled=true;try{save('arrangement-'+slot+'.wav',await renderMix())}catch(e){msg(e.message)}$('wav').disabled=false}
}
function paintPlay(){
 $('demo').textContent=band.paused?'▶ 播放':'■ 停止';$('demo').setAttribute('aria-pressed',!band.paused)
 cancelAnimationFrame(band.frame);if(!band.paused&&tab===1)runHead();else for(const el of all('.head'))el.style.opacity=0
 if(band.paused)all('.vu').forEach(x=>x.style.setProperty('--v',0))
}
const heard=new Float32Array(512)
function runHead(){
 const p=band.total?band.at/band.total:0
 for(const el of all('.head')){el.style.opacity=1;el.style.left=p*100+'%'}
 for(const row of all('.track')){band.desk.tracks[row.dataset.track].meter.getFloatTimeDomainData(heard);let m=0;for(const x of heard)m=Math.max(m,Math.abs(x));row.querySelector('.vu').style.setProperty('--v',clamp(1+Math.log10(m+1e-4)/2,0,1))}
 all('#bars button').forEach((b,i)=>{const bar=settings?.bars[i];b.classList.toggle('now',!!bar&&band.at>=bar.start&&band.at<bar.start+bar.len)})
 if(!band.paused)band.frame=requestAnimationFrame(runHead)
}
function setChord(i,c){
 const list=line(v('chords')),n=settings.bars.length;const full=Array.from({length:Math.max(n,list.length)},(_,j)=>list[j%list.length])
 const at=all('#chordPick button').indexOf(document.activeElement)
 full[i]=c;$('chords').value=full.join(' ');update();all('#chordPick button')[at]?.focus();band.taste(c)
}
function paintChords(){
 const bars=settings?.bars||[];if(pickedBar>=bars.length)pickedBar=-1
 $('bars').replaceChildren();$('bars').style.gridTemplateColumns=bars.length<=8?bars.map(b=>b.len+'fr').join(' '):'repeat(auto-fill,minmax(72px,1fr))'
 bars.forEach((b,i)=>{const x=btn($('bars'),'',()=>{const open=pickedBar!==i;pickedBar=open?i:-1;paintDesk();$('bars').children[i]?.focus();if(open)band.taste(b.chord)}),c=document.createElement('b'),t=document.createElement('small');c.textContent=sounding(b.chord);t.textContent=b.text;x.append(c,t);x.setAttribute('aria-expanded',i===pickedBar);x.setAttribute('aria-label','第 '+(i+1)+' 句和弦 '+c.textContent+'，'+b.text)})
 const box=$('chordPick');box.replaceChildren();$('chordPanel').hidden=pickedBar<0;if(pickedBar<0)return
 const now=chordOf(bars[pickedBar].chord),shift=+v('shift'),key=songKey()
 const group=(title,items)=>{const g=document.createElement('div'),h=document.createElement('span');g.className='pickRow';g.setAttribute('role','group');h.textContent=title;g.setAttribute('aria-label',title);g.append(h);for(const [text,root,q,on] of items)btn(g,text,()=>setChord(pickedBar,chordName(root,q))).setAttribute('aria-pressed',on);box.append(g)}
 group('第 '+(pickedBar+1)+' 句，調內和弦',[[0,''],[2,'m'],[4,'m'],[5,''],[7,''],[9,'m']].map(([d,q])=>{const r=(key+d)%12;return [chordName(r+shift,q),r,q,now.root===r&&now.q===q]}))
 group('根音',scale.map((_,i)=>{const r=((i-shift)%12+12)%12;return [scale[i],r,now.q,now.root===r]}))
 group('性質',['','m','7','maj7','m7','sus2','sus4','add9','dim'].map(q=>[QNAME[q],now.root,q,now.q===q]))
}
function paintLanes(){
 const total=settings?.beats||4,ev=settings?arrange(settings):[]
 for(const row of all('.track')){
  const k=row.dataset.track,lane=row.querySelector('.lane'),list=ev.filter(e=>e.k===k),ms=list.flatMap(e=>e.ms||(e.m===undefined?[]:[e.m,...(e.g?[e.g[1]]:[])])),lo=Math.min(...ms)-1,hi=Math.max(...ms)+1
  const y=m=>54-(m-lo)/(hi-lo)*48
  let s='';for(let b=0;b<total;b++)s+='<path d="M'+b*20+' 0V60" class="'+(settings?.bars.some(x=>x.start===b)?'barline':'beat')+'"/>'
  const rect=(b,d,top,h,o=1)=>'<rect x="'+(b*20).toFixed(1)+'" y="'+top.toFixed(1)+'" width="'+Math.max(1.5,d*20-1).toFixed(1)+'" height="'+h+'" opacity="'+o+'"/>'
  for(const e of list){
   if(k==='drum')s+=rect(e.b,.2,{hat:8,snare:25,kick:42}[e.hit],10,.4+.6*e.a)
   else if(k==='chord')for(const m of e.ms)s+=rect(e.b,Math.min(e.d,1)*(mix.tracks.chord.pattern==='長音'?e.d:.85),y(m),3.5,.35+.65*e.a)
   else if(e.g){const a=Math.max(.1,e.d*e.g[0]);s+=rect(e.b,a,y(e.m),5)+rect(e.b+a,e.d-a,y(e.g[1]),5)}
   else s+=rect(e.b,e.d*.95,y(e.m),5)
  }
  lane.innerHTML='<svg viewBox="0 0 '+total*20+' 60" preserveAspectRatio="none" aria-hidden="true">'+s+'</svg><i class="head"></i>'
 }
}
const signed=x=>(x>0?'+':'')+x
function describe(s){
 const b=s.base,out={'速度':b.bpm+' BPM','移調':signed(+b.shift)+' 半音','總音量':b.db+' dB','和弦':b.chords,'和弦樂器':b.voice}
 for(const k in ROOM)out[ROOM[k][0]]=s.mix[k]+' '+ROOM[k][3]
 const solo=Object.values(s.mix.tracks).some(x=>x.solo)
 for(const k in TRACKS){const t=s.mix.tracks[k],n=TRACKS[k].name;out[n]=t.mute||solo&&!t.solo?'不出聲':'出聲';if(t.tone)out[n+'音色']=t.tone;if(t.pattern)out[n+'彈法']=t.pattern;out[n+'音量']=signed(t.vol)+' dB';for(const f in KNOBS)out[n+KNOBS[f][0]]=signed(t[f])+(KNOBS[f][3]?' '+KNOBS[f][3]:'')}
 return out
}
function paintDiff(){
 const a=slots.A&&describe(slots.A),b=slots.B&&describe(slots.B),list=a&&b?Object.keys(a).filter(k=>a[k]!==b[k]):[]
 $('diff').textContent=!b||!a?'先調好 A，再按 B 改一個地方，來回切換就聽得出差別。':list.length?'A 和 B 差 '+list.length+' 處：'+list.slice(0,6).map(k=>k+' '+a[k]+' → '+b[k]).join('；')+(list.length>6?'…':''):'A 和 B 目前一樣。'
}
// 給 AI 的說明：聽得懂的詞在前，實際數字附在後面。
function stylesText(){
 const s=settings,T=mix.tracks,solo=Object.values(T).some(x=>x.solo),on=k=>!T[k].mute&&!(solo&&!T[k].solo)
 const inst={木吉他:'steel-string acoustic guitar',清音電吉他:'clean electric guitar',鋼琴:'piano',弦樂墊音:'warm string pad'}[s.voice]
 const loud=x=>x>=0?'prominent ':x>-7?'':x>-15?'soft ':'very quiet '
 const fx=t=>[t.drive>60?'heavy distortion':t.drive>20?'light overdrive':'',t.echo>25?'dotted-eighth delay':'',t.verb>40?'lots of reverb':t.verb<5?'dry':'',t.pan<-20?'panned left':t.pan>20?'panned right':'',t.low>=4?'boosted lows':t.low<=-4?'thin lows':'',t.mid>=4?'forward mids':t.mid<=-4?'scooped mids':'',t.high>=4?'bright':t.high<=-4?'dark':''].filter(Boolean)
 const part=(k,text)=>on(k)?loud(T[k].vol)+[text,...fx(T[k])].join(', '):''
 const keyName=onChorus()||active==='casesit'?scale[((songKey()+s.shift)%12+12)%12]+' major':''
 const no=[on('bass')?'':'no bass',on('drum')?'':'no drums',on('chord')?'':'no chordal instrument'].filter(Boolean).join(', ')
 return ['Taiwanese Hokkien solo vocal',s.bpm+' BPM, 4/4',keyName,
  'chords '+s.bars.slice(0,16).map(b=>sounding(b.chord)).join(' – ')+(s.bars.every(b=>b.len===4)?' (one chord per bar)':''),
  part('chord',inst+' '+{一拍一刷:'strummed in quarter notes',八分刷弦:'strummed in eighth notes',分解和弦:'fingerpicked arpeggios',長音:'sustained chords'}[T.chord.pattern]),
  part('bass',{電貝斯:'electric bass',低音提琴:'upright bass',合成低音:'synth bass'}[T.bass.tone]+' '+{長音根音:'holding root notes',一拍一音:'in quarter notes',八分推進:'driving eighth notes',根音接五度:'alternating root and fifth'}[T.bass.pattern]),
  part('drum',{原聲鼓:'acoustic drum kit',鼓刷:'brushed drums',電子鼓:'electronic drums'}[T.drum.tone]+' '+{基本拍:'with a basic backbeat',半拍慢板:'in half-time feel',八分推進:'with a driving eighth-note beat',四拍踏點:'four-on-the-floor'}[T.drum.pattern]),
  mix.swing>20?'swung eighths':'',mix.room>2.5?'large spacious room':mix.room<.8?'small dry room':'',no].filter(Boolean).join('; ')+'.'
}
function specText(){
 const T=mix.tracks
 return JSON.stringify({說明:'編曲互動示範的設定，非原曲編曲',版本:slot,速度BPM:settings.bpm,拍號:'4/4',移調半音:settings.shift,音準A4Hz:mix.tune,搖擺百分比:mix.swing,殘響秒數:mix.room,總音量dB:settings.db,
  和弦:settings.bars.map((b,i)=>({句:i+1,歌詞:b.text,和弦:sounding(b.chord),拍數:b.len})),
  音軌:Object.fromEntries(Object.keys(TRACKS).map(k=>{const t=T[k];return [TRACKS[k].name,{音色:k==='chord'?settings.voice:t.tone,...(t.pattern?{彈法:t.pattern}:{}),靜音:t.mute,獨奏:t.solo,音量dB:t.vol,左右:t.pan,低頻220HzdB:t.low,中頻1100HzdB:t.mid,高頻3600HzdB:t.high,破音百分比:t.drive,回音百分比:t.echo,殘響百分比:t.verb}]}))},null,1)
}
function paintDesk(){
 painters.forEach(f=>f())
 $('rackName').textContent=TRACKS[picked].name+'的效果器'
 paintChords();paintLanes();paintDiff()
 $('real').hidden=!excerpt
 if(settings){$('styles').value=stylesText();$('styleCount').textContent=$('styles').value.length+' 字元';$('spec').textContent=specText()}
 if(!band.paused&&tab===1){cancelAnimationFrame(band.frame);runHead()}
}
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
const keys=['lyrics','heard','natural','bpm','db','shift','voice','chords','mix','service','style','change','source',...fields]
$('keep').onclick=()=>save('rinan-session.json',JSON.stringify({version:1,fields:Object.fromEntries(keys.map(k=>[k,v(k)])),changes,records},null,2))
$('restore').onchange=async()=>{
 try{
 let f=$('restore').files[0];if(!f||f.size>2000000)throw Error()
 const ticket=projectRevision;let o=JSON.parse(await f.text());if(ticket!==projectRevision)return
 if(o.fields)o.fields.mix??=''
 if(o.version!==1||!keys.every(k=>typeof o.fields[k]==='string'&&o.fields[k].length<=10000)||o.fields.lyrics.length>2000||!Object.values(o.changes).every(t=>typeof t==='string'&&/^[\p{Script=Latin}\p{M} -]+$/u.test(t))||!o.records.every(a=>Array.isArray(a)&&a.length===7&&a.every(x=>typeof x==='string')))throw Error()
 clearUndo();projectRevision++;window.chosen=-1;variant='';pointLesson('');keys.forEach(k=>$(k).value=o.fields[k]);loadMix();changes=o.changes;records=o.records;list();read();msg('已讀取歌詞與設定。')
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
for(const audio of [songAudio,band]){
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

function silence(){band.pause();songAudio.pause()}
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
 if(step==='chords')return // 編曲台本身就是練習
 const cur=all('section')[tab]
 if(step==='word'){
  if(!$('word').value)$('word').value=excerpt?.source==='train'?'日南':'沓沓'
  $('word').classList.add('pointHere')
  return
 }
 if(!['shift','db','repeat','swap'].includes(step))return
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
 title.textContent=pitch?'伴奏音高 · 降兩個半音':'伴奏音量 · 降 3 dB'
 tip.textContent=pitch?'同樣的速度，跟著哼一次。播放中可以直接切換。':'聽音量變化，音高不動。播放中可以直接切換。'
 const meter=document.createElement('output'),id=pitch?'shift':'db'
 const set=(key,value)=>{$(key).value=value;update()}
 const demo=(key,value)=>{
  set(key,value)
  if(band.paused)band.play()
 }
 const base=pitch?0:-6,next=pitch?-2:-9
 btn(pad,pitch?'▶ 原調':'▶ −6 dB',()=>demo(id,base))
 btn(pad,pitch?'▶ 降兩半音':'▶ −9 dB',()=>demo(id,next)).className='go'
 const stop=btn(pad,'停止',()=>{band.pause();songAudio.pause();resetPlayer()})
 stop.className='coachStop'
 meter.id='compareNote';meter.setAttribute('aria-live','polite');pad.append(meter)
 $(step).closest('label').classList.add('pointHere')
 displayNote()
}
function displayNote(){
 const meter=$('compareNote')
 if(!meter)return
 const m=settings?.notes[0]?.m
 meter.textContent=!m?'請檢查編曲設定。':exercise==='shift'?'第一音　'+scale[m%12]+(Math.floor(m/12)-1)+' · '+hz(m).toFixed(1)+' Hz':'目前增益　'+settings.db+' dB'
}

const projects=new Map()
let active='mine',lastPlay=null,stopAt=0
function snapshot(){return {fields:keys.map(k=>$(k).value),changes,records,tab,query:$('query').value}}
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
 band.paused?band.play():band.pause()
}
band.addEventListener('play',()=>$('scorePlay').textContent='Ⅱ 暫停伴奏')
band.addEventListener('pause',()=>$('scorePlay').textContent='▶ 聽伴奏')
window.quiet=()=>{endTrack();silence();resetPlayer();cache.clear()}
window.switchSong=(id,ex,i,q,step)=>{
 guide=alignGuide(ex)
 excerpt=ex?.source?ex:null
 variant='';pointLesson('')

 if(active!==id){
  clearUndo();projectRevision++;projects.set(active,snapshot())
  const fresh=!projects.has(id),o=projects.get(id)||projects.get('blank')
  active=id;keys.forEach((k,j)=>$(k).value=o.fields[j]);loadMix()
  changes=fresh?{}:o.changes;records=fresh?[]:o.records;window.chosen=-1
  $('query').value=o.query;$('answers').replaceChildren();revision++
  settings=null;list();read()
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
   window.chosen=-1;read()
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

buildDesk();read();openTab(tab,false);projects.set('blank',snapshot())