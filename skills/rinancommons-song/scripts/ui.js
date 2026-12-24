const el=id=>document.getElementById(id),audio=el('player'),field=el('text'),message=el('message')
const example=field.value,prompt='下雨了，阿母到火車站接我。回家的路上，換我替她提傘。'
let story=false,dict,job,current,url,frame,active=-2,busy=false,stopAt=Infinity
const card=el('result'),fmt=ms=>(ms/1000).toFixed(2)+' 秒'
const set=(id,v)=>el(id).textContent=v
function mode(on){
 if(on!==story&&field.value===(story?prompt:example))field.value=on?prompt:example
 story=on
 for(const id of ['lyric','story'])el(id).setAttribute('aria-pressed',String((id==='story')===story))
 set('help',on?'用幾句話寫下場景。離線版只會分句、套用簡單句型，長故事請用 GitHub 的 AI 教學。':'一句一行。可接「|」指定整句臺羅。')
}
el('story').onclick=()=>mode(true);el('lyric').onclick=()=>mode(false)
el('demo').onclick=()=>{field.value=story?prompt:example}
el('clear').onclick=()=>{el('file').value=el('frames').value=''}
function button(box,label,action){
 const node=document.createElement('button');node.textContent=label;node.onclick=action;el(box).append(node);return node
}
function save(name,data){
 const u=URL.createObjectURL(new Blob([data],{type:name.endsWith('.wav')?'audio/wav':'text/plain;charset=utf-8'}))
 const a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)
}
async function decode(file){
 if(file.size>65000000)throw Error('請使用 65 MB 以內的音檔。')
 const ctx=new AudioContext()
 try{
  const x=await ctx.decodeAudioData(await file.arrayBuffer())
  if(x.duration>480)throw Error('請先截成 8 分鐘內的片段。')
  const off=new OfflineAudioContext(1,Math.ceil(x.duration*Song.rate),Song.rate),src=off.createBufferSource()
  src.buffer=x;src.connect(off.destination);src.start()
  return (await off.startRendering()).getChannelData(0).slice()
 }finally{await ctx.close()}
}
function listen(ms,until=Infinity){
 stopAt=until;audio.currentTime=ms/1000
 audio.play().catch(()=>set('info','請按播放器的播放鍵。'))
}
function tick(){
 const time=audio.currentTime*1000
 if(time>=stopAt){audio.pause();stopAt=Infinity}
 const j=current.score.findIndex(r=>time>=r.s&&time<r.e)
 const i=j>=0?j:time<current.score[0].s?0:-1
 if(active!==i){
  active=i
  for(const [id,key] of [['han','char'],['tl','tl']]){
   el(id).replaceChildren()
   for(const u of current.score[i]?.units||[]){
    const span=document.createElement('span');span.textContent=u[key];el(id).append(span)
   }
  }
  Array.from(el('timeline').children).forEach((x,n)=>x.classList.toggle('active',n===i))
 }
 current.score[i]?.units.forEach((u,k)=>{
  const fill=Math.min(100,Math.max(0,100*(time-u.s)/(u.e-u.s)))+'%'
  for(const id of ['han','tl'])el(id).children[k].style.setProperty('--fill',fill)
 })
}
function play(){tick();if(!audio.paused)frame=requestAnimationFrame(play)}
audio.onplay=()=>{cancelAnimationFrame(frame);play()}
audio.onseeked=()=>{if(current)tick()}
audio.onpause=()=>cancelAnimationFrame(frame)
function update(){
 const u=current.score.flatMap(r=>r.units),last=el('which').selectedIndex
 for(const id of ['flags','timeline','which','files'])el(id).replaceChildren()
 set('info',current.label+' · '+u.length+' 字。'+(current.flags.length?'下列位置建議重聽，點一下聽前後文。':'沒有標記，仍需聽校口音與變調。'))
 current.score.forEach((r,j)=>button('timeline',fmt(r.s)+'　'+r.h,()=>{el('which').value=String(u.indexOf(r.units[0]));listen(r.s)}))
 u.forEach((x,i)=>el('which').add(new Option((i+1)+'　'+x.char+' '+x.tl+'　'+fmt(x.s),i)))
 el('which').selectedIndex=Math.max(last,0)
 for(const {i,why} of current.flags.slice(0,45)){
  button('flags',fmt(u[i].s)+'「'+u[i].char+'」'+why,()=>{el('which').value=String(i);listen(Math.max(0,u[i].s-450),u[i].e+400)})
 }
 if(current.pcm)button('files','試聽 WAV',()=>save(current.id+'.wav',Song.wav(current.pcm)))
 button('files','KTV · ASS',()=>save(current.id+'.ass',Song.ass(current.score)))
 for(const f of ['srt','vtt','lrc'])button('files',f.toUpperCase(),()=>save(current.id+'.'+f,render(current.score,'both',f)))
 button('files','逐字紀錄',()=>save(current.id+'.json',JSON.stringify({score:current.score,flags:current.flags},null,2)))
 button('files','歌詞與臺羅',()=>save('lyrics.txt',current.score.map(x=>x.h+'|'+x.t).join('\n')))
 active=-2;tick()
}
function show(t){
 audio.pause();if(url)URL.revokeObjectURL(url)
 current=t;stopAt=Infinity
 if(t.pcm){url=URL.createObjectURL(new Blob([Song.wav(t.pcm)],{type:'audio/wav'}));audio.src=url}
 else audio.removeAttribute('src')
 audio.hidden=!t.pcm
 for(const v of job.versions)v.btn.setAttribute('aria-pressed',String(t===v))
 update()
}
function move(delta){
 const units=current.score.flatMap(r=>r.units),k=Number(el('which').value),u=units[k],prev=units[k-1]
 const ms=u.s+delta
 if(ms<0||ms>u.e-50||prev&&ms<prev.s+50){set('info','已到相鄰字的時間邊界。');return}
 if(prev&&(prev.e===u.s||prev.e>ms))prev.e=ms
 u.s=ms
 for(const r of current.score){r.s=r.units[0].s;r.e=r.units.at(-1).e}
 update();if(current.pcm)listen(Math.max(0,u.s-250),u.e+300)
}
el('early').onclick=()=>move(-50);el('late').onclick=()=>move(50)
el('edit').onclick=()=>{mode(false);field.value=job.rows.map(r=>r.h+'|'+r.t).join('\n');field.focus()}
async function inspect(pcm,score,title){
 const units=score.flatMap(r=>r.units),result=[]
 for(let i=0;i<units.length;i+=12){
  message.textContent=title+'　'+Math.min(units.length,i+12)+' / '+units.length+' 字'
  await new Promise(r=>setTimeout(r,12))
  const batch=Song.compare(pcm,[{units:units.slice(i,i+12)}],i)
  for(const f of batch)result.push({...f,i:f.i+i})
 }
 return result
}
el('make').onclick=async()=>{
 if(busy)return
 busy=true;const inputs=[field,el('file'),el('frames'),el('clear'),el('demo'),el('story'),el('lyric'),el('edit')];inputs.forEach(x=>x.disabled=true);audio.pause();el('make').disabled=true;message.textContent='正在查讀音與合成試唱…'
 try{
  if(!dict){
   if(!globalThis.DecompressionStream)throw Error("這個瀏覽器無法解開詞庫，請改用新版 Safari、Chrome 或 Firefox。")
   const data=Uint8Array.from(atob(LEX),x=>x.charCodeAt(0))
   dict=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  }
  const {rows,issues}=Song.prepare(field.value,dict,story)
  const versions=[],file=el('file').files[0],meta=el('frames').files[0]
  if(meta&&!file)throw Error('請一起選擇時間資料對應的音檔。')
  if(file){
   const pcm=await decode(file)
   let score,flags,label
   if(meta){
    if(meta.size>4000000)throw Error('時間檔太大。')
    const data=JSON.parse(await meta.text())
    if(data.words){score=fromWords(rows,data.words);label='逐詞時間，合併字為推估'}
    else{
     if(Math.abs(data.duration-pcm.length/16)>250)throw Error('音檔與音素時間長度不同。')
     const fit=Song.phonetic(rows,data);score=fit.score;flags=fit.flags;label='音素對時草稿'
    }
    if(score.at(-1).e>pcm.length/16+1)throw Error('時間超出音檔。')
   }else{score=Song.detect(rows,pcm);label='聲音起點估算，請重聽'}
   flags=flags??await inspect(pcm,score,'比對錄音')
   versions.push({name:'我的錄音',id:'input',pcm,score,flags,label})
   if(flags.length){
    const fixed=Song.repair(pcm,score,flags.map(f=>f.i))
    versions.push({name:'試改對照',id:'guide',pcm:fixed,score:structuredClone(score),flags:await inspect(fixed,score,'重聽試改'),label:'以合成音替換待聽字，該段伴奏也會替換，僅供對照'})
   }
  }
  for(const id of ['A','B']){
   const v=Song.compose(rows,id)
   versions.push({...v,id,name:id==='A'?'A · 舒緩':'B · 輕快',label:'合成導唱，按音符對時',flags:await inspect(v.pcm,v.score,'試唱 '+id)})
  }
  job={rows,issues,versions}
  set('notes',rows.map(r=>r.h+'\n'+r.t).join('\n\n')+'\n\n'+issues.join('\n'))
  el('edit').hidden=el('ready').hidden=false;el('empty').hidden=true
  el('takes').replaceChildren()
  for(const t of versions)t.btn=button('takes',t.name,()=>show(t))
  el('which').replaceChildren();show(versions[0]);message.textContent='已完成 '+rows.length+' 句。改詞後請重新產生。'
  if(innerWidth<=760)card.scrollIntoView({block:'start'})
 }catch(err){message.textContent=(err.message||'讀取失敗，請改用 WAV 或 MP3。')+(job?' 下方保留上一版。':'')}
 finally{inputs.forEach(x=>x.disabled=false);el('make').disabled=busy=false}
}
