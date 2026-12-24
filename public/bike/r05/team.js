export function pair(read,max){
 let pc,channel,remote=null,timer,local,last=0
 const $=id=>document.getElementById(id),note=t=>$('peer').textContent=t,code=$('signal')
 function close(){
  clearInterval(timer);local?.close();local=null;channel?.close();pc?.close();pc=channel=null;remote=null;code.value='';note('已離線')
 }
 function bind(c){
  channel=c
  c.onopen=()=>{note('已連線，關閉設定開始同行');timer=setInterval(()=>{if(c.readyState==='open')c.send(String(Math.round(read())))},200)}
  c.onmessage=e=>{if(typeof e.data==='string'&&e.data.length<12&&+e.data>=0&&+e.data<=max)remote=+e.data}
  c.onclose=()=>{if(channel===c)close()}
 }
 async function start(answer){
  const input=code.value.trim()
  close();note('準備連線碼中…')
  let link=pc=new RTCPeerConnection({iceServers:[]})
  link.onconnectionstatechange=()=>{if(link===pc&&['failed','disconnected'].includes(link.connectionState)){close();note('無法直連，請確認同一網路並重新邀請')}}
  if(answer){link.ondatachannel=e=>bind(e.channel);await link.setRemoteDescription(parse(input,'offer'))}
  else bind(link.createDataChannel('R05'))
  await link.setLocalDescription(answer?await link.createAnswer():await link.createOffer())
  if(link.iceGatheringState!=='complete')await new Promise(resolve=>{link.onicegatheringstatechange=()=>{if(link.iceGatheringState==='complete')resolve()};setTimeout(resolve,5000)})
  if(link!==pc)return
  if(!link.localDescription.sdp.includes('a=candidate:')){close();note('瀏覽器沒有可用的網路位址。請連上 Wi-Fi 或改用同機雙視窗。');return}
  code.value=btoa(JSON.stringify(link.localDescription));note(answer?'請將回覆碼交給邀請方':'請將邀請碼交給同行者')
 }
 function parse(v,type){if(v.length>32000)throw Error();const obj=JSON.parse(atob(v));if(obj.type!==type||!obj.sdp.includes('m=application')||/m=(audio|video)/.test(obj.sdp))throw Error();return obj}
 for(let [id,fn] of Object.entries({invite:()=>start(false),answer:()=>start(true),connect:()=>pc.setRemoteDescription(parse(code.value.trim(),'answer')),bye:close}))$(id).onclick=async()=>{try{await fn()}catch{note('連線碼有誤或瀏覽器不支援，請重新配對。')}}
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(code.value);note('已複製')}catch{code.select();note('請手動複製')}}
 $('twin').onclick=()=>{
  const room=$('room').value.trim()
  if(!/^[0-9]{6}$/.test(room))return note('兩個視窗請填入相同六位數。')
  close()
  if(!window.BroadcastChannel)return note('目前瀏覽器不支援雙視窗。')
  local=new BroadcastChannel('R05-'+room)
  note('等候同一瀏覽器的另一個視窗加入…')
  local.onmessage=({data})=>{
   if(Number.isFinite(data)&&data>=0&&data<=max){
    if(remote===null)note('雙視窗已連線，回到旅程即可同行。')
    remote=data;last=Date.now()
   }
  }
  timer=setInterval(()=>{
   local?.postMessage(read())
   if(remote!==null&&Date.now()-last>4000){remote=null;note('等候同行者返回…')}
  },250)
 }
 addEventListener('pagehide',close)
 return ()=>remote
}
