// RinanCommons song. Units: milliseconds for cues, Hz for pitches.
'use strict'
const Song=(()=>{
const rate=16000, sample=ms=>Math.round(ms*rate/1000)
const clean=s=>s.normalize('NFC').replace(/[\s\p{P}]+/gu,'')
const split=s=>s.normalize('NFC').toLowerCase().split(/[\s\p{P}]+/u).filter(Boolean)
const plain=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
const local={'猶咧':'iáu leh','雨猶咧落':'hōo iáu leh lo̍h','欲落':'beh lo̍h','提傘':'the̍h suànn','提過來':'the̍h kuè lâi','提':'the̍h','轉去':'tńg khì','轉來':'tńg lâi','轉厝':'tńg tshù','這杯茶':'tsit pue tê','咱沓沓坐':'lán ta̍uh ta̍uh tsē','佇':'tī','的':'ê','欲':'beh','我':'guá','咧':'leh','猶':'iáu','日南':'ji̍t lâm','阿母':'a bó','落雨':'lo̍h hōo','落山':'lo̍h suann','一喙':'tsi̍t tshuì','食飯':'tsia̍h pn̄g'}
function draft(story){
 if(!story.trim())throw Error('先寫一件你想唱的事。')
 let s=story.replace(/媽媽|母親/g,'阿母').replace(/爸爸|父親/g,'阿爸').replace(/我想寫一首.*?歌[，,]?/,'')
 const who=s.includes('阿爸')?'阿爸':s.includes('阿母')?'阿母':'你'
 if(/傘/.test(s)&&/車站|火車|到站/.test(s))return ['火車到站雨猶咧落',who+'提傘來接我','我共雨傘提過來','換我送你轉去厝']
 if(/收攤|夜市/.test(s))return ['夜市收攤矣','桌仔收起來','留一張椅仔','等你來坐']
 if(/返鄉|回家|回鄉|轉厝/.test(s))return [s.includes('台北')||s.includes('臺北')?'離開臺北彼一工':'火車欲到站','我提行李轉去厝',who+'佇門口','問我食飽未']
 s=s.replace(/下雨/g,'落雨').replace(/一起/g,'做伙').replace(/在等/g,'咧等').replace(/回來/g,'轉來').replace(/孩子/g,'囡仔').replace(/晚上/g,'暗時').replace(/今天/g,'今仔日')
 const parts=s.split(/[，。！？、,;；\n]+/).flatMap(p=>clean(p).match(/.{1,9}/gu)||[]).filter(Boolean)
 if(!parts.length)throw Error('請寫入故事內容。')
 return [...parts,...['風吹過來','我猶咧等','等你轉來']].slice(0,4)
}
function prepare(text,dict,story=false){
 if(!text.trim()||text.length>5000)throw Error('請輸入 1 至 5000 字。')
 let lines=story?draft(text):text.trim().split(/\r?\n/).filter(x=>x.trim())
 const [words,alts]=dict,issues=[],rows=[]
 for(let [j,line] of lines.entries()){
  const [src,roman,...rest]=line.split('|'),h=Array.from(clean(src))
  if(rest.length||!h.length||h.length>45||h.some(c=>!/^\p{Script=Han}$/u.test(c)))throw Error('第 '+(j+1)+' 句請用 1 至 45 個漢字，讀音以 | 分隔。')
  let t=roman?split(roman):[],notes=[]
  if(!roman)for(let i=0;i<h.length;){
   let word,pron
   for(let d=Math.min(4,h.length-i);d;d--){
    word=h.slice(i,i+d).join('')
    pron=local[word]||words[word]
    if(pron&&split(pron).length===d)break
    pron=null
   }
   if(!pron)throw Error('第 '+(j+1)+' 句「'+h[i]+'」查不到讀音。請在這句後加 | 和整句臺羅。')
   if(word.length===1&&alts[word]&&!local[word])notes.push(word+' 可讀 '+alts[word].join('、'))
   if(local[word])notes.push(word+' → '+pron)
   t.push(...split(pron));i+=Array.from(word).length
  }
  if(t.length!==h.length||t.some(x=>!/^([a-z]|[\u0300-\u036f]){1,16}$/.test(x.normalize('NFD'))||!/[aeiou]|^[ptkhslbgmn]*h?(m|ng)h?$/.test(plain(x))))throw Error('第 '+(j+1)+' 句需 '+h.length+' 個臺羅音節，請檢查拼寫和分隔。')
  if(notes.length)issues.push('第 '+(j+1)+' 句　'+[...new Set(notes)].join('。'))
  rows.push({h:h.join(''),t:t.join(' '),units:h.map((char,i)=>({char,tl:t[i]}))})
 }
 if(rows.reduce((a,r)=>a+r.units.length,0)>900)throw Error('一次最多 900 音節，請分段製作。')
 return {rows,issues}
}
// Small source-filter voice. Separate the consonant, vowel trajectory and coda.
const form={a:[780,1190,2580],i:[295,2310,3050],u:[315,780,2360],e:[450,2040,2720],o:[490,990,2460],O:[560,870,2480],m:[260,1060,2110],n:[290,1530,2460],l:[385,1380,2600]}
function parts(tl){
 const s=plain(tl).replace('oo','O'),stem=s.replace(/nn/g,'')
 const v=stem.match(/[aeiouO]+/)?.[0]||'m'
 return {v,on:stem.split(v)[0],nasal:s.includes('nn'),end:stem.split(v)[1]||''}
}
function sing(buf,u,seed){
 let {on,v,end,nasal}=parts(u.tl),phase=0,off=sample(u.s),n=sample(u.e)-off
 const asp=on.includes('h'),stop=/[ptkgb]/.test(on),hiss=/s|j/.test(on)
 const attack=on?Math.min(n*.29,(hiss||asp?.09:stop?.04:.064)*rate):0
 const len=Math.max(n*.6,Math.min(n*.93,n-0.055*rate,n*(/[ptkh]$/.test(end)?.77:.97)))
 let last=0,x=seed+11
 const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/2147483648-1}
 const y=[0,0,0],z=[0,0,0],coef=[0,0,0],r=[.985,.979,.968]
 for(let i=0;i<len;i++){
  let t=i/rate,p=Math.max(0,(i-attack)/(len-attack)),noise=rand(),q=i<attack
  let m=Math.min(1,Math.max(0,(p-.12)*1.7))*(v.length-1)
  let f=form[v[Math.floor(m)]],g=form[v[Math.ceil(m)]],mix=m%1
  if(q&&'lmng'.includes(on[0])){f=form[on[0]]||form.n;g=form[v[0]];mix=(i/attack)**3}
  if(/[mn]/.test(end)&&p>.67){g=form[end[0]]||form.n;mix=Math.min(1,(p-.67)*4)}
  let freq=u.hz*(1-.045*Math.exp(-t*27)+.008*Math.sin(32*t)*p)
  phase=(phase+freq/rate)%1
  let buzz=(phase<.38?Math.sin(phase*8.27):0)-.24
  if(q&&(asp||hiss||stop))buzz=noise*(hiss?.28:.12)
  let value=0
  for(let k=0;k<3;k++){
   if(i%12===0)coef[k]=2*r[k]*Math.cos(2*Math.PI*(f[k]+(g[k]-f[k])*mix)/rate)
   const w=buzz+coef[k]*y[k]-r[k]*r[k]*z[k]
   z[k]=y[k];y[k]=w;value+=w*[.011,.016,.013][k]
  }
  if(nasal)value=.72*value+.09*Math.sin(phase*6.283)
  if(q&&(hiss||asp||stop))value=(noise-last)*(hiss?.12:asp?.055:.024)+(stop&&i<160?noise*.15:0)
  last=noise
  const env=Math.min(1,i/110,(len-i)/340)
  buf[off+i]=.64*Math.tanh(value*1.45)*env
 }
}
function compose(rows,version='A'){
 const b=version==='B',pattern=b?[7,9,7,4,5,4,2,0]:[0,4,7,9,7,4,2,4]
 let pos=280,k=0
 const score=rows.map((r,j)=>{
  let units=r.units.map((u,i)=>{
   const s=pos,final=i===r.units.length-1
   pos+=Math.round((b?332:388)*(final?1.85:i%4===0?1.2:/[ptkh]$/.test(plain(u.tl))?.8:1))
   const pitch=final?(j%2?0:2):pattern[(i+2*(j%3))%8]
   return {...u,s,e:pos,hz:(b?196:164.81)*2**(pitch/12)}
  })
  pos+=b?290:360
  return {...r,units,s:units[0].s,e:units.at(-1).e}
 })
 const pcm=new Float32Array(sample(pos))
 for(const row of score)for(const u of row.units)sing(pcm,u,k++)
 return {score,pcm}
}
function wav(pcm){
 const out=new Uint8Array(44+pcm.length*2),v=new DataView(out.buffer)
 for(const [i,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])out.set(new TextEncoder().encode(s),i)
 for(const [i,x] of [[4,out.length-8],[16,16],[24,rate],[28,rate*2],[40,pcm.length*2]])v.setUint32(i,x,true)
 for(const [i,x] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(i,x,true)
 pcm.forEach((x,i)=>v.setInt16(44+2*i,Math.round(Math.min(1,Math.max(-1,x))*32767),true))
 return out
}
// Coarse phonetic classes: tolerate accent, aspiration and phone-set differences.
function phones(s){
 return s.replace(/t[ɕʃs]|d[ʒʑ]|tsh|ts/g,'C').replace(/[ɑɐæɒ]/g,'a').replace(/[ɛɜəɤœɘʌ]/g,'e').replace(/[ɔø]/g,'o').replace(/[ʊɯw]/g,'u').replace(/[ɪjy]/g,'i').replace(/ng|ŋ/g,'N').replace(/[ɹɾr]/g,'l').replace(/[ɡg]/g,'k').replace(/b/g,'p').replace(/d/g,'t').replace(/[xχ]/g,'h').replace(/[ʃɕz]/g,'s').replace(/[^CNaeiouhlsmtknp]/g,'').replace(/(.)\1+/g,'$1')
}
const isV=c=>'aeiou'.includes(c)
function phonetic(rows,data){
 let obs=[],want=[],us=rows.flatMap(r=>r.units)
 let previous=-100
 for(const [ms,s,confidence] of data.frames){
  if(!Number.isFinite(ms)||ms<previous||ms>=data.duration||!Number.isFinite(confidence))throw Error('音素時間資料有誤')
  for(const c of phones(s))if(c!==obs.at(-1)?.c||ms-previous>50)obs.push({c,ms,confidence})
  previous=ms
 }
 // Ignore isolated percussion transcribed as a lone phone.
 obs=obs.filter(({ms,c},i)=>obs.slice(Math.max(0,i-5),i+6).some(q=>q.ms!==ms&&Math.abs(q.ms-ms)<680&&isV(q.c)))
 if(obs.length<us.length*.35||obs.length>9000)throw Error('有效語音不足，請先切出有人聲的片段。')
 us.forEach((u,i)=>{
  const letters=phones(plain(u.tl).replace(/nn/g,'').replace(/([ptkC])h/g,'$1'))
  Array.from(letters).forEach((c,j)=>want.push({i,j,c}))
 })
 const n=obs.length+1,back=new Uint8Array((want.length+1)*n)
 let last=new Float32Array(n)
 for(let a=1;a<=want.length;a++){
  const now=new Float32Array(n),p=want[a-1]
  now[0]=last[0]-1
  for(let b=1;b<n;b++){
   const q=obs[b-1],v=isV(p.c)&&isV(q.c)
   const match=last[b-1]+(p.c===q.c?2+q.confidence:v?-.24:-2.2)
   const del=last[b]-1,ins=now[b-1]-(a===want.length?0:.82)
   now[b]=Math.max(match,del,ins)
   back[a*n+b]=match>=del&&match>=ins?1:del>=ins?2:3
  }
  last=now
 }
 const hits=us.map(()=>[])
 let a=want.length,b=n-1
 while(a&&b){
  const action=back[a*n+b]
  if(action===1){const w=want[--a],o=obs[--b];hits[w.i].push({...o,w})}
  else if(action===2)a--;else b--
 }
 const flags=[],marks=hits.map((h,i)=>{
  h.reverse()
  const first=h[0],v=h.find(x=>isV(x.c)&&x.confidence>.24)
  if(!first)return null
  const targets=phones(plain(us[i].tl))
  if(v&&!targets.includes(v.c)&&!/[iu].*[aeo]/.test(targets)&&v.confidence>=.45)
   flags.push({i,why:'預期 '+us[i].tl+'，模型較像 /'+v.c+'/，請核對母音',confidence:v.confidence})
  return Math.max(0,first.ms-Math.min(90,first.w.j*65))
 })
 const anchored=marks.filter(t=>t!=null).length
 let idx=0
 for(const r of rows){
  const stop=idx+r.units.length
  // Bridge missing phones locally. Never interpolate through an entire instrumental break.
  const known=marks.map((m,i)=>m==null?-1:i).filter(i=>i>=idx&&i<stop)
  if(known.length){
   for(let j=1;j<known.length;j++){
    const left=known[j-1],right=known[j]
    if(marks[right]-marks[left]>(right-left)*500+1700){
     if(right-idx<=Math.ceil(r.units.length/2))for(let z=idx;z<right;z++)marks[z]=null
     else for(let z=right;z<stop;z++)marks[z]=null
    }
   }
   const first=marks.findIndex((x,i)=>i>=idx&&i<stop&&x!=null)
   if(first>=0){
    for(let j=first-1;j>=idx;j--)marks[j]=marks[j+1]-350
    for(let j=stop-1;j>=first;j--)if(marks[j]!=null){
     for(let z=j+1;z<stop;z++)marks[z]=marks[z-1]+350
     break
    }
   }
  }
  idx=stop
 }
 return {score:timed(rows,marks,data.duration),flags,anchors:anchored}
}
function timed(rows,marks,duration){
 const n=marks.length,spacing=60
 if(!Number.isFinite(duration)||duration<n*spacing)throw Error('音檔太短，請檢查歌詞。')
 let x=marks.slice(),last=-1
 for(let i=0;i<=n;i++){
  if(i<n&&!Number.isFinite(x[i]))continue
  const left=last<0?Math.max(0,(x[i]??duration)-(i+1)*340):x[last]
  const right=i===n?Math.min(duration,left+(i-last)*380):x[i]
  for(let j=last+1;j<i;j++)x[j]=left+(right-left)*(j-last)/ (i-last)
  last=i
 }
 let k=0
 for(let i=0;i<n;i++)x[i]=Math.round(Math.min(duration-(n-i)*spacing,Math.max(i?x[i-1]+spacing:0,x[i])))
 return rows.map(r=>{
  const units=r.units.map((u,j)=>{
   const i=k++,s=x[i],e=Math.min(x[i+1]??duration,s+(j===r.units.length-1?850:1500))
   return {...u,s,e,estimated:marks[i]==null}
  })
  return {...r,units,s:units[0].s,e:units.at(-1).e}
 })
}
// Pick a monotonic path through amplitude and spectral-change peaks.
function detect(rows,pcm){
 const units=rows.flatMap(r=>r.units),n=units.length,len=Math.floor(pcm.length/160)
 if(len<10*n||len>48000)throw Error('錄音須有足夠的演唱時間，最長 8 分鐘。')
 const env=[],rise=[]
 let peak=0
 for(let f=0;f<len;f++){
  let s=0,d=0
  for(let i=f*160;i<(f+1)*160;i++){s+=pcm[i]**2;d+=(pcm[i]-(pcm[i-1]||0))**2}
  env.push(Math.sqrt(s/160));peak=Math.max(peak,env[f])
  rise.push(Math.sqrt(d/160))
 }
 if(peak<.0005)throw Error('錄音幾乎無聲。')
 let start=env.findIndex(x=>x>peak*.018),end=env.findLastIndex(x=>x>peak*.085)+1
 const unit=(end-start)/n
 if(unit<8)throw Error('歌詞比錄音長，請檢查行數。')
 const peaks=[start]
 for(let f=start+8;f<end-6;f++){
  const delta=env[f]+rise[f]-(env[f-2]+rise[f-2])
  if(delta>peak*.035&&delta>env[f+1]+rise[f+1]-(env[f-1]+rise[f-1])&&f-peaks.at(-1)>=8)peaks.push(f)
 }
 if(peaks.length===n)return timed(rows,peaks.map(v=>10*v),end*10)
 // In clean, separated syllables, use the silence boundaries directly.
 const edges=[start]
 for(let i=start+6;i<end;i++)if(env[i]>peak*.07&&env.slice(i-4,i).every(x=>x<=peak*.07))edges.push(i)
 if(edges.length===n)return timed(rows,edges.map(v=>10*v),end*10)
 const marks=[start*10];let prev=start
 for(let i=1;i<n;i++){
  const target=start+unit*i,win=Math.max(10,unit*.8)
  let best=-Infinity,at=Math.round(target)
  for(let j=Math.max(prev+6,Math.floor(target-win));j<Math.min(end-5*(n-i),target+win);j++){
   const val=(env[j]+rise[j]-env[j-3]-rise[j-3])/peak-.28*Math.abs(target-j)/win-.2*Math.abs(j-prev-unit)/unit
   if(val>best){at=j;best=val}
  }
  marks.push(at*10);prev=at
 }
 return timed(rows,marks,Math.min(pcm.length/16,end*10+40))
}
// Spectral shape comparison for close, unaccompanied guide vocals.
function spectrum(x,a,b){
 const out=new Float64Array(19)
 let total=0
 for(let frame=a;frame+400<=b;frame+=320){
  for(let j=0;j<400;j++)total+=x[frame+j]**2
  for(let bin=2;bin<78;bin++){
   const c=2*Math.cos(Math.PI*bin/200)
   let p=0,q=0
   for(let j=0;j<400;j++){const r=x[frame+j]+c*p-q;q=p;p=r}
   out[Math.floor((bin-2)/4)]+=Math.max(0,p*p+q*q-c*p*q)
  }
 }
 const sum=out.reduce((a,b)=>a+b,1e-15)
 return {total,v:out.map(z=>Math.sqrt(z/sum))}
}
function pitch(x,a,b){
 let best=0,lag=0
 for(let d=42;d<=185;d++){
  let xx=0,yy=0,xy=0
  for(let i=a;i<b-d;i+=2){xx+=x[i]*x[i];yy+=x[i+d]*x[i+d];xy+=x[i]*x[i+d]}
  const score=xy/Math.sqrt(xx*yy+1e-20)-.0004*d
  if(score>best){best=score;lag=d}
 }
 return best>.5?rate/lag:null
}
function compare(pcm,score,offset=0){
 const flags=[],dot=(a,b)=>a.reduce((s,z,i)=>s+z*b[i],0)
 let peak=0;for(const x of pcm)peak=Math.max(peak,Math.abs(x))
 if(!peak)throw Error('錄音無聲')
 score.flatMap(r=>r.units).forEach((u,i)=>{
  const a=sample(u.s),b=sample(u.e),n=b-a
  if(n<960||n>rate*4||b>pcm.length)return
  const left=Math.round(n*.23),right=Math.round(n*.77)
  const actual=spectrum(pcm,a+left,a+right)
  if(actual.total<(right-left)*peak*peak*.0002){flags.push({i,why:'音量過低，檢查漏唱或斷音'});return}
  const expected=parts(u.tl).v
  if(expected==='m')return
  const hz=u.hz||pitch(pcm,a+left,a+right)
  if(!hz)return
  let best={sim:0},base=0
  for(const v of new Set([expected,...'aiueoO'])){
   const tmp=new Float32Array(n)
   sing(tmp,{s:0,e:n/16,tl:v===expected?u.tl:v==='O'?'oo':v,hz},i+offset)
   const sim=dot(spectrum(tmp,left,right).v,actual.v)
   if(sim>best.sim)best={sim,v}
   if(v===expected)base=sim
  }
  if(best.sim>.79&&best.sim-base>.14)flags.push({i,why:'預期 '+u.tl+'，聲譜較接近 '+best.v.replace('O','oo')+'，請複聽',gap:+(best.sim-base).toFixed(2)})
 })
 return flags
}
function repair(pcm,score,indices){
 const out=pcm.slice(),units=score.flatMap(r=>r.units)
 for(const i of new Set(indices)){
  const u=units[i],a=sample(u.s),b=sample(u.e)
  if(!u||a<0||b>out.length||b-a<800)throw Error('修正區間錯誤')
  const tmp=new Float32Array(b-a)
  sing(tmp,{...u,s:0,e:u.e-u.s,hz:u.hz||pitch(pcm,a,b)||180},i)
  for(let j=0;j<tmp.length;j++){
   const w=Math.min(1,j/100,(tmp.length-1-j)/100)
   out[a+j]=pcm[a+j]*(1-w)+tmp[j]*w
  }
 }
 return out
}
function ass(score){
 const ts=ms=>{const c=Math.round(ms/10);return Math.floor(c/360000)+':'+[Math.floor(c/6000)%60,Math.floor(c/100)%60,c%100].map(x=>String(x).padStart(2,'0')).join(':').replace(/:(\d\d)$/,'.$1')}
 let s=`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
[V4+ Styles]
Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
Style: Han,Noto Sans CJK TC,76,&H0087DEFF,&H00FFFFFF,&H00201B17,&H66000000,-1,0,0,0,100,100,2,0,1,4,1,2,45,45,145,1
Style: TL,Arial,46,&H0087DEFF,&H00FFFFFF,&H00201B17,&H66000000,0,0,0,0,100,100,0,0,1,3,0,2,45,45,72,1
[Events]
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
`
 for(const row of score)for(let i=0;i<row.units.length;){
  let end=i+1
  while(end<row.units.length&&end-i<16&&row.units[end].s===row.units[end-1].e&&row.units.slice(i,end+1).map(u=>u.tl).join(' ').length<62)end++
  const chunk=row.units.slice(i,end)
  for(const style of ['Han','TL']){
   const lyric=chunk.map(u=>'{\\kf'+(Math.round(u.e/10)-Math.round(u.s/10))+'}'+(style==='Han'?u.char:u.tl+' ')).join('')
   s+='Dialogue: 0,'+ts(chunk[0].s)+','+ts(chunk.at(-1).e)+','+style+',,0,0,0,,'+lyric+'\n'
  }
  i=end
 }
 return s
}
return {prepare,draft,compose,detect,timed,phonetic,compare,repair,ass,wav,rate,parts}
})()
if(typeof module!=='undefined')module.exports=Song
