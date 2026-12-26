'use strict';
(()=>{
const $=id=>document.getElementById(id),say=(id,s)=>$(id).textContent=s,now=Date.now
const raw=location.hash.slice(1), query=new URLSearchParams(location.search)
history.replaceState(null,'',location.pathname)
const host=!raw, peers=new Map(),blocked=new Set(),warnings=new Map()
const enc=s=>new TextEncoder().encode(s)
const base=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const ec={name:'ECDH',namedCurve:'P-256'},sub=crypto.subtle
const wsURL='wss://cptumhxogztdwzeeauhd.supabase.co/realtime/v1/websocket?apikey=sb_publishable_8OIYYidIrxNWkJltzJpH9A_dGn25DSA&vsn=1.0.0'
let socket,topic,keyPair,me,leader,slug,expires,link,seq=0,serial=0,lastBeat=0,lastSeen=0,started=0,online=false,closed=false,locked=false,allowed=host,watch=null,fix=null,roster=[],name,lines=[],lastMap=0,code,dirty=false,sending=false
async function derive(id){
 const pub=await sub.importKey('raw',bytes(id),ec,false,[])
 const shared=await sub.deriveBits({name:'ECDH',public:pub},keyPair.privateKey,256)
 const key=await sub.importKey('raw',shared,'HKDF',false,['deriveKey'])
 const aes=await sub.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc(topic),info:enc([leader,host?id:me,slug,expires].join('.'))},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 const digest=await sub.digest('SHA-256',enc(topic+(host?id:me)))
 return {key:aes,code:Array.from(new Uint8Array(digest,0,4),v=>v.toString(16).padStart(2,'0')).join(''),last:0,seen:now(),ok:!host}
}
function config(iv,dir){return {name:'AES-GCM',iv,additionalData:enc(dir)}}
async function wrap(peer,payload){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 return [base(iv),base(await sub.encrypt(config(iv,host?'down':'up'),peer.key,enc(JSON.stringify({...payload,n:++seq,t:now()}))))]
}
function wire(event,payload,channel=topic){
 if(socket?.readyState===1)socket.send(JSON.stringify({topic:channel,event,payload,ref:String(++serial)}))
}
function send(data){if(online)wire('broadcast',{type:'broadcast',event:'ride',payload:data})}
function current(){
 return [{name,pos:fix,code,host:true},...Array.from(peers.values()).filter(p=>p.ok).map(p=>({name:p.name,pos:p.pos,code:p.code}))]
}
async function publish(){
 if(!online||closed)return
 if(sending){dirty=true;return}
 sending=true
 try{
  if(host){
   const rows=current(), out={}
   await Promise.all([...peers].map(async ([id,p])=>{
    const packet=await wrap(p,p.ok?{rows}:{wait:true})
    if(peers.get(id)===p)out[id]=packet
   }))
   if(!closed&&Object.keys(out).length)send({out})
  }else{
   const msg=await wrap(peers.get(leader),{name,pos:allowed?fix:null})
   if(!closed)send({from:me,msg})
  }
 }finally{sending=false;if(dirty){dirty=false;publish()}}
}
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=180&&Math.abs(p.y)<=90&&p.a>=0&&p.a<5000&&Number.isFinite(p.t)&&p.t<=now()+3000&&now()-p.t<30000
const clean=s=>String(s||'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,12)
let pending=0,refresh=()=>{}
async function receive(data){
 const id=host?data.from:leader, msg=host?data.msg:data.out?.[me]
 if(!msg||!id||blocked.has(id)||!/^B[A-Za-z0-9_-]{86}$/.test(id)||msg[1]?.length>9000)return
 let p=peers.get(id)
 if(!p){
  if(!host||locked||peers.size+pending>=7||blocked.size>=64)return
  pending++;try{p=await derive(id)}finally{pending--}
 }
 const d=JSON.parse(new TextDecoder().decode(await sub.decrypt(config(bytes(msg[0]),host?'up':'down'),p.key,bytes(msg[1]))))
 if(closed||blocked.has(id)||!Number.isSafeInteger(d.n)||d.n<=p.last||Math.abs(now()-d.t)>30000)return
 if(!peers.has(id)){
  if(locked||!host||peers.size>=7)return
  peers.set(id,p)
 }else if(peers.get(id)!==p)return
 p.last=d.n;p.seen=now()
 if(d.end){
  if(!host)return end('房主已結束或移除你，位置已清除。',false)
  peers.delete(id);blocked.add(id);publish()
 }else if(host){
  p.name=clean(d.name)||'隊友'
  p.pos=p.ok&&valid(d.pos)?d.pos:null
  publish()
 }else{
  lastSeen=now()
  if(d.wait)say('note','等候房主核准 · 請核對代碼 '+code)
  if(!d.wait){
   allowed=true;roster=d.rows
   say('note','我的代碼 '+code+'　·　已加入')
  }
 }
 render()
}
function connect(){
 if(closed)return
 online=false;say('status','連線中…')
 const s=socket=new WebSocket(wsURL)
 const timer=setTimeout(()=>{if(s===socket&&!online)s.close()},50000)
 s.onopen=()=>{if(s===socket)wire('phx_join',{config:{broadcast:{self:false,ack:false},presence:{key:''},postgres_changes:[]}})}
 s.onmessage=e=>{
  if(closed||s!==socket||typeof e.data!=='string'||e.data.length>80000)return
  let m;try{m=JSON.parse(e.data)}catch{return}
  if(m.topic==='phoenix'&&m.event==='phx_reply'){lastBeat=now();return}
  if(m.topic!==topic)return
  if(m.event==='phx_reply'&&m.payload.status==='ok'){
   clearTimeout(timer);online=true;lastBeat=now();say('status','已連線');say('error','');render();publish()
  }else if(m.event==='broadcast'&&m.payload.event==='ride')receive(m.payload.payload).catch(()=>{})
  else if(['phx_error','phx_close','phx_reply'].includes(m.event))s.close()
 }
 s.onclose=()=>{
  clearTimeout(timer)
  if(closed||s!==socket)return
  online=false;stop();roster=[];for(const p of peers.values())p.pos=null
  say('status','已斷線');say('error','連線中斷，定位已停止。正在重新連線…');render()
  setTimeout(connect,3000)
 }
}
async function end(reason,notify=true){
 if(closed)return
 closed=true;stop();say('status','已結束');say('error',reason)
 $('setup').hidden=$('live').hidden=true;$('reset').hidden=false
 $('url').value='';$('people').replaceChildren();say('alert','');roster=[];warnings.clear();draw([])
 const all=[...peers];peers.clear();link=keyPair=null
 try{
  if(notify&&online)await Promise.all(all.map(async ([id,p])=>{
   const msg=await wrap(p,{end:true})
   send(host?{out:{[id]:msg}}:{from:me,msg})
  }))
 }finally{socket?.close();online=false}
}
function stop(text='定位已停止'){
 if(watch!==null)navigator.geolocation.clearWatch(watch)
 refresh=()=>{};watch=null;fix=null;say('gps',text);say('share','開始分享我的位置');$('share').className=''
 if(!closed){publish();render()}
}
$('share').onclick=()=>{
 if(watch!==null)return stop()
 if(!navigator.geolocation)return say('gps','此瀏覽器不支援定位')
 say('gps','等待定位授權與 GPS 訊號…');say('share','停止分享');$('share').className='on'
 const update=({coords:c,timestamp})=>{
  if(watch!==handle||closed||document.hidden)return
  const point={x:+c.longitude.toFixed(5),y:+c.latitude.toFixed(5),a:Math.ceil(c.accuracy),t:timestamp}
  if(fix&&point.t<fix.t)return
  if(!valid(point))return stop('訊號不足，請移到戶外再試。')
  retries=0;const first=!fix;fix=point;say('gps','分享中 · 定位誤差約 '+fix.a+' 公尺')
  if(first)publish();render()
 }
 let retries=0
 const fail=e=>{
  if(watch!==handle)return
  if(e.code===1)return stop('定位未授權，請在瀏覽器設定開啟。')
  if(++retries>3)return stop('定位中斷，請到空曠處再試。')
  say('gps','訊號不穩，正在重新定位…')
  setTimeout(()=>{if(watch===handle&&retries&&!document.hidden)navigator.geolocation.getCurrentPosition(update,fail,options)},1000)
 }
 const options={enableHighAccuracy:true,maximumAge:0,timeout:20000}
 const handle=navigator.geolocation.watchPosition(update,fail,options)
 refresh=()=>{if(fix&&now()-fix.t>8000&&!document.hidden)navigator.geolocation.getCurrentPosition(update,fail,options)}
 watch=handle
}
function draw(rows){
 const c=document.querySelector('canvas'),g=c.getContext('2d')
 g.clearRect(0,0,960,660)
 const points=lines.flat().concat(rows.filter(r=>valid(r.pos)).map(r=>[r.pos.x,r.pos.y]))
 if(!points.length)return
 let l=180,b=90,r=-180,t=-90
 for(const [x,y] of points){l=Math.min(l,x);b=Math.min(b,y);r=Math.max(r,x);t=Math.max(t,y)}
 const k=Math.min(850/Math.max(.001,(r-l)*.91),550/Math.max(.001,t-b)),xy=(x,y)=>[480+(x-(r+l)/2)*k*.91,330-(y-(t+b)/2)*k]
 g.lineWidth=9;g.lineJoin='round';g.strokeStyle='#93b6a5'
 for(const seg of lines){g.beginPath();for(const [x,y] of seg)g.lineTo(...xy(x,y));g.stroke()}
 g.font='bold 32px sans-serif';g.textAlign='center'
 rows.forEach(({pos:p},i)=>{
  if(!valid(p))return
  const [x,y]=xy(p.x,p.y)
  g.fillStyle=i?'#154e40':'#ac3928';g.beginPath();g.arc(x,y,29,0,7);g.fill();g.lineWidth=4;g.strokeStyle='white';g.stroke();g.fillStyle='white';g.fillText(i+1,x,y+11)
 })
}
function row(text){
 const d=document.createElement('div'),s=document.createElement('span')
 d.className='member';s.textContent=text;d.append(s);$('people').append(d);return d
}
function button(d,label,fn){
 const el=document.createElement('button');el.textContent=label;el.onclick=fn;d.append(el)
}
async function remove(id,p){
 if(p.ok&&!confirm('移除這位隊友？'))return
 peers.delete(id);blocked.add(id);render()
 send({out:{[id]:await wrap(p,{end:true})}});publish()
}
function render(){
 if(!started||closed)return
 $('approved').hidden=!allowed;$('admin').hidden=!host
 $('share').disabled=!online||!allowed||document.hidden;$('copy').disabled=locked||!online
 say('lock',locked?'解除鎖定':'鎖定房間')
 if(!allowed)return
 const rows=host?current():roster,lead=rows[0]?.pos,alerts=[],items=[]
 $('people').replaceChildren()
 for(const [id,p] of peers)if(host&&!p.ok){
  const d=row('待核對　'+p.name+' · '+p.code)
  button(d,'核准',()=>{p.ok=true;publish();render()})
  button(d,'拒絕',()=>remove(id,p))
 }
 say('count','同行隊友　'+rows.length+' / 8')
 rows.forEach(({name,pos,code:id},i)=>{
  let info='未分享或訊號過期'
  if(!valid(pos))pos=null
  if(pos)info=Math.max(0,Math.floor((now()-pos.t)/1000))+' 秒前'
  if(i&&valid(lead)&&pos){
   const distance=Math.round(111195*Math.hypot((pos.x-lead.x)*Math.cos(lead.y*Math.PI/180),pos.y-lead.y))
   info+=' · 距房主 '+distance+' 公尺'
   if(distance-lead.a-pos.a>+$('range').value){
    let w=warnings.get(id)
    if(!w)warnings.set(id,w={t:pos.t,l:lead.t})
    if(pos.t>w.t||lead.t>w.l)alerts.push(name+' 距房主 '+distance+' 公尺')
    items.push(id)
   }
  }
  const d=row((i+1)+'　'+name+(id===code?'（我）':'')+(i?'':' · 房主')+'　'+info)
  if(i&&host){const pair=[...peers].find(([,p])=>p.code===id);if(pair)button(d,'移除',()=>remove(...pair))}
 })
 for(const id of warnings.keys())if(!items.includes(id))warnings.delete(id)
 say('alert',alerts.length?'掉隊提醒 · '+alerts.join('、')+'。請停妥後聯絡確認。':rows.length>1&&!valid(lead)?'房主尚無有效定位，暫停距離提醒。':'')
 draw(rows)
}
$('range').onchange=()=>{warnings.clear();render()}
$('lock').onclick=()=>{locked=!locked;$('url').hidden=true;say('note',locked?'已停止接受新申請。':'可再次邀請隊友。');render()}
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(link);say('note','已複製，請私下傳給隊友。')}
 catch{$('url').hidden=false;$('url').value=link;$('url').select();say('note','請長按上方連結複製。')}
}
$('leave').onclick=()=>{if(!host||confirm('結束全隊分享並清除位置？'))end(host?'團騎結束，位置已清除。':'已離開，位置已清除。')}
$('reset').onclick=()=>location.replace(location.pathname+'?route='+slug)
document.addEventListener('visibilitychange',()=>{
 if(!started||closed)return
 if(document.hidden&&watch!==null)stop('已切到背景，分享停止。請重新開啟。')
 tick()
})
window.addEventListener('pagehide',()=>{if(started)end('已離開，請重新開房。')})
let previous=0
function tick(){
 if(!started||closed)return
 const t=now()
 if(t>=expires||t-previous>120000||(!host&&t-lastSeen>120000)||(!online&&t-lastBeat>120000))return end('房間已到期或失聯，位置已清除。',false)
 previous=t
 if(online&&t-lastBeat>37000)socket.close()
 if(fix&&!valid(fix))stop('定位逾時，請重新分享。')
 for(const [id,p] of peers){
  if(!valid(p.pos))p.pos=null
  if(host&&t-p.seen>120000){blocked.add(id);peers.delete(id)}
 }
 for(const r of roster)if(!valid(r.pos))r.pos=null
 if(!host&&!allowed&&t-lastSeen>16000)say('note','等待房主回應 · '+code+'，請確認房間未鎖定、未滿員。')
 render()
}
$('setup').onsubmit=async e=>{
 e.preventDefault()
 name=clean($('nick').value)
 if(!name||started)return
 $('go').disabled=true
 try{
  keyPair=await sub.generateKey(ec,false,['deriveBits'])
  me=base(await sub.exportKey('raw',keyPair.publicKey))
  if(host){
   leader=me;topic='realtime:ride-'+base(crypto.getRandomValues(new Uint8Array(24)))
   expires=now()+14400000;code='房主'
   link=location.origin+location.pathname+'#'+[topic.slice(14),leader,slug,expires].join('.')
   say('leave','結束全隊分享')
  }else{
   const p=await derive(leader);peers.set(leader,p);code=p.code;say('note','等候房主核准 · 請核對代碼 '+code)
  }
  started=previous=lastSeen=lastBeat=now();$('setup').hidden=true;$('live').hidden=false
  say('limit','最晚 '+new Date(expires).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'})+' 結束 · 請保持此頁開啟')
  render();connect()
  setInterval(()=>refresh(),10000);setInterval(tick,1000);setInterval(publish,5000);setInterval(()=>{if(online)wire('heartbeat',{},'phoenix')},15000)
 }catch{end('無法建立安全連線，請重新開啟。',false)}
}
async function select(){
 slug=$('route').value
 const item=$('route').selectedOptions[0]
 $('home').href='/bike/'+slug;say('home',slug.startsWith('tc-')?'‹ 騎進臺中':'‹ 騎進日南')
 say('title',item.textContent)
 const id=++lastMap;lines=[];draw([])
 try{const data=await (await fetch('/bike/paths/'+slug+'.json')).json();if(id===lastMap){lines=data.q[6];draw([]);render()}}
 catch{say('error','路線示意圖讀取失敗，仍可使用名單。')}
}
async function init(){
 if(!sub||self!==top)throw Error()
 const list=await (await fetch('/bike/catalog.json')).json()
 let initial=query.get('route')
 if(!host){
  const [room,pub,s,endAt]=raw.split('.')
  expires=Number(endAt);initial=s;leader=pub;topic='realtime:ride-'+room
  if(!/^[\w-]{32}$/.test(room)||!/^B[\w-]{86}$/.test(pub)||!list.some(r=>r.slug===s)||!Number.isFinite(expires)||expires<=now()||expires>now()+14460000)throw Error()
  say('go','申請加入');$('route').disabled=true
 }
 const city=initial?initial.startsWith('tc-'):query.get('area')==='city'
 for(const local of [!city,city]){
  if(!list.some(r=>r.local===local))continue
  const group=document.createElement('optgroup');group.label=local?'騎進日南':'騎進臺中'
  for(const r of list.filter(r=>r.local===local))group.append(new Option(r.name,r.slug))
  $('route').append(group)
 }
 if(list.some(r=>r.slug===initial))$('route').value=initial
 $('route').onchange=select;select();$('go').disabled=false;say('status',host?'尚未開房':'收到邀請')
}
init().catch(()=>end('邀請無效、已逾期或瀏覽器無法安全連線。',false))
})()
