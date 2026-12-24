import {station} from './pilot/station.js'
import {cockpit,atmosphere,asphalt} from './lens.js'
import {layers} from './nlsc.js'
import * as T from './three.webgpu.min.js'
import {pair} from './team.js'
const $=id=>document.getElementById(id),V=T.Vector3,clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp
const world=new T.Scene(),cam=new T.PerspectiveCamera(59,1,.08,12000)
let renderer,run=false,meters=0,mode=1,cut=true,replay=null,time=0
const key='rinan.r05.v1',tags=new Set()
try{for(const i of JSON.parse(localStorage.getItem(key)||'[]'))if(Number.isInteger(i)&&i>=0&&i<5)tags.add(i)}catch{}
function stop(){run=false;$('play').textContent='出發'}
function fail(e){stop();console.error(e);$('loading').hidden=false;$('loading').textContent='無法建立 3D 場景，請更新瀏覽器或按地圖定位，回到原有地圖。'}
async function init(){
 const [data,raw]=await Promise.all([fetch('route.json').then(r=>r.json()),fetch('field.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())])
 if(raw.byteLength!==401*401*3)throw Error('field')
 const heights=new Int16Array(raw,0,401*401),land=new Uint8Array(raw,401*401*2)
 const {points,names,stops,labels}=data,[x0,y0]=points[0]
 const path=points.map(([x,y,h])=>new V((x-x0)*101500,h,(y0-y)*111200))
 const ds=[0];path.slice(1).forEach((p,i)=>ds.push(ds[i]+Math.hypot(p.x-path[i].x,p.z-path[i].z)))
 const end=ds.at(-1)
 const ix=d=>{let lo=0,hi=ds.length-1;while(hi-lo>1){let m=(lo+hi)>>1;if(ds[m]<=d)lo=m;else hi=m}return lo}
 const at=d=>{d=clamp(d,0,end);let i=ix(d);return path[i].clone().lerp(path[i+1],(d-ds[i])/(ds[i+1]-ds[i]))}
 const smooth=(d,r=4)=>at(d-r).addScaledVector(at(d),2).add(at(d+r)).multiplyScalar(.25)
 const dir=(d,r=8)=>{
  const a=smooth(d+r).sub(smooth(d-r)).setY(0)
  if(a.length()<.05)return at(d+1).sub(at(d)).setY(0).normalize()
  return a.normalize()
 }
 const bends=[ds[134],ds[174]]
 // Two out-and-back stops. Rotate the sightline gradually through the turnaround.
 const heading=(d,r)=>{
  const turn=bends.find(m=>Math.abs(m-d)<r)
  if(turn===undefined)return dir(d,r)
  const t=(d-turn+r)/(2*r)
  return dir(turn-r,r*.5).applyAxisAngle(new V(0,1,0),Math.PI*t*t*(3-2*t))
 }
 const cell=(x,z)=>clamp(Math.round((x+2500)/25),0,400)+401*clamp(Math.round((z+7500)/25),0,400)
 const height=(x,z)=>heights[cell(x,z)]*.1
 const mobile=matchMedia('(max-width:760px)').matches
 renderer=new T.WebGPURenderer({antialias:!mobile,forceWebGL:location.search.includes('gl=1')})
 await renderer.init()
 $('view').append(renderer.domElement)
 const hands=cockpit(world,cam),skyDome=atmosphere(world)
 const gpu=renderer.backend.isWebGPUBackend
 $('backend').textContent=(gpu?'WebGPU':'WebGL2')+'　·　Three.js　／　日南 → 火炎山西麓'
 let density=Math.min(devicePixelRatio,mobile?1.25:1.6)
 function resize(){renderer.setPixelRatio(density);renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();cut=true}
 resize();addEventListener('resize',resize)
 const sun=new T.DirectionalLight(0xffedc7,2),sky=new T.HemisphereLight(0xe4f7ff,0xb8a581,1.8)
 world.add(sun,sky);world.background=new T.Color();world.fog=new T.Fog(0xb7dfeb,100,4200)
 const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.95,flatShading:true})
 function mesh(g,m,parent=world){let obj=new T.Mesh(g,m);parent.add(obj);return obj}
 const palette=[0x82a678,0x37775a,0x739750,0xb5c77c,0xb7cc6c,0xc5b79d,0xb09377,0xeaeae5,0x599cab,0x729e89]
 let terrain=new T.PlaneGeometry(10000,10000,400,400).rotateX(-Math.PI/2)
 const pos=terrain.attributes.position,colors=new Float32Array(pos.count*3)
 for(let i=0;i<pos.count;i++)pos.setXYZ(i,pos.getX(i)+2500,heights[i]*.1,pos.getZ(i)-2500)
 terrain.setAttribute('color',new T.BufferAttribute(colors,3))
 mesh(terrain,new T.MeshStandardMaterial({vertexColors:true,flatShading:true}))
 function climate(){
  const hour=+$('hour').value||((new Date().getUTCHours()+8)%24),night=hour<6||hour>=19,dusk=hour>=16||hour<9,w=$('weather').selectedIndex
  const skyColor=night?0x152443:w?0xb6c9ce:dusk?0xffcca2:0x9fd7ef
  world.background.set(skyColor);world.fog.color.set(skyColor);world.fog.near=w?25:170;world.fog.far=w===1?520:w===2?950:4200
  sun.position.set(12-hour,night?6:dusk?4:12,-6);sun.intensity=night?.42:w?.82:2.1;sun.color.set(night?0x9cb7fe:dusk?0xffbb80:0xfff1d5)
  sky.intensity=night?.52:w?1.35:1.85
  $('rain').hidden=w!==2
  const crop=[0xb8ce74,0x80b556,0xe5bb56,0xba9b6f][$('season').selectedIndex]
  const c=new T.Color()
  for(let i=0;i<pos.count;i++){
   let t=land[i],h=heights[i]/10
   c.set(t===4?crop:t?palette[t]:h>320?0x517960:h>145?0x71935e:0xa3b781)
   c.multiplyScalar(.91+.11*Math.sin(Math.floor(i/401/3)*43+Math.floor(i%401/4)*29)).toArray(colors,i*3)
  }
  terrain.attributes.color.needsUpdate=true
 }
 climate();for(let id of ['hour','weather','season'])$(id).onchange=climate
 const up=new V(0,1,0)
 function ribbon(left,right,y,color,step=2,dash=false){
  let v=[],tri=[]
  for(let j=0;j<=Math.ceil(end/step)+18;j++){
   let d=clamp(j*step-24,0,end),p=smooth(d).addScaledVector(dir(d),j*step-24-d),side=dir(d,4).cross(up)
   for(let offset of [left,right])v.push(p.x+side.x*offset,p.y+y-(Math.abs(offset)>6?12:0),p.z+side.z*offset)
   if(j*step-24>18&&(!dash||j%5===1)){let k=2*j;tri.push(k-2,k-1,k,k,k-1,k+1)}
  }
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(tri)
  let m=color===0x626f70?asphalt():mat(color);m.side=T.DoubleSide;mesh(g,m)
 }
 ribbon(-8,-5,.09,0x949669);ribbon(5,8,.09,0x949669);ribbon(-5,5,.10,0x626f70);for(let offset of [-.125,.125])ribbon(offset-.055,offset+.055,.13,0xffc456)
 for(let s of [-4.55,4.55])ribbon(s-.08,s+.08,.15,0xfff8da)
 station(world,path[0].y-.1,true)
 let seed=571
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const box=new T.BoxGeometry(),ball=new T.IcosahedronGeometry(1,0),rod=new T.CylinderGeometry(1,1,1,7)
 const batches=new Map()
 function put(kind,g,col,x,y,z,a,b,c,yaw=0){
  if(!batches.has(kind))batches.set(kind,[g,col,[]])
  let obj=new T.Object3D();obj.position.set(x,y,z);obj.scale.set(a,b,c);obj.rotation.y=yaw;obj.updateMatrix();batches.get(kind)[2].push(obj.matrix)
 }
 // Only mapped features are shown. Do not extrapolate buildings beyond Rinan.
 const near=new Set()
 for(let d=0;d<end;d+=2){let p=at(d);near.add(Math.round(p.x/10)+','+Math.round(p.z/10))}
 const blocked=(x,z)=>{for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(near.has((Math.round(x/10)+i)+','+(Math.round(z/10)+j)))return true;return false}
 for(let d=0;d<end;d+=mobile?9:6){
  let p=at(d),s=dir(d).cross(up),r=(rand()<.5?-1:1)*(18+rand()**2*175),x=p.x+s.x*r,z=p.z+s.z*r,b=land[cell(x,z)],h=height(x,z)
  if(blocked(x,z)||b===8)continue
  if(b===1||b===3&&rand()<.15){
   let a=2+rand()*3
   put('wood',rod,0x79553b,x,h+1,z,.34,10,.34)
   put('crown',ball,0x327653,x,h+5,z,a,a*1.25,a)
   put('leaf',ball,0x69a455,x+1,h+6.7,z,a*.78,a,a*.78)
  }
 }
 for(let d=36;d<end;d+=32){
  let p=smooth(d).addScaledVector(dir(d).cross(up),-5.35)
  put('post',box,0xf9efd3,p.x,p.y+.2,p.z,.18,1.7,.18)
  put('cap',box,0xf17a34,p.x,p.y+.92,p.z,.2,.21,.2)
 }
 // Roadside landmarks are illustrative. Signs face the incoming direction.
 for(let [name,d] of stops){if(d===0)continue
  let m=clamp(d-9,24,end-10),f=dir(m),right=f.clone().cross(up),p=smooth(m).addScaledVector(right,6.55)
  const sign=document.createElement('canvas');sign.width=768;sign.height=288
  let ctx=sign.getContext('2d');ctx.fillStyle='#113d38';ctx.fillRect(0,0,768,288)
  ctx.fillStyle='#dafa8c';ctx.fillRect(0,0,768,12);ctx.textAlign='center';ctx.font='bold 52px system-ui';ctx.fillText('R05    /    '+(d/1000).toFixed(2)+' km',384,92)
  ctx.font='bold 78px system-ui';ctx.fillStyle='#fff';ctx.fillText(name,384,211,730)
  let texture=new T.CanvasTexture(sign);texture.colorSpace=T.SRGBColorSpace
  let board=mesh(new T.PlaneGeometry(4.8,1.8),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}))
  board.position.copy(p);board.position.y+=3.3;board.lookAt(board.position.clone().sub(f).addScaledVector(right,-.3))
  put('pylon',rod,0x435851,p.x,p.y-1,p.z,.095,7,.095)
 }
 // Gateposts, shelter belts, and hedges follow the local road normal.
 for(let d=6;d<end;d+=13){
  const a=smooth(d),side=dir(d).cross(up)
  let p=a.clone().addScaledVector(side,(rand()<.5?-1:1)*(9+rand()*4))
  if(near.has(Math.round(p.x/10)+","+Math.round(p.z/10)))continue
  let c=land[cell(p.x,p.z)],h=Math.min(p.y,height(p.x,p.z))
  if(c!==1&&c!==4&&c!==3)continue
  if(c===4&&rand()<.68){
   put('bush',ball,0x828e37,p.x,h+.2,p.z,1.6,.85,1.4);continue
  }
  put('wood',rod,0x79553b,p.x,h,p.z,.23,8,.23)
  put('crown',ball,0x327653,p.x,h+4,p.z,2.45,2.55,2.55)
  put('leaf',ball,0x69a455,p.x+.65,h+5.5,p.z,2,2.4,1.85)
 }
 for(let i=0;i<55;i++){
  let a=rand()*Math.PI*2,x=2400+3100*Math.cos(a),z=-2600+3100*Math.sin(a),y=525+rand()*320
  for(let k=0;k<4;k++)put('cloud',ball,0xfdf7ed,x+k*90,y+rand()*40,z,190,35+rand()*50,125)
 }
 for(let [g,c,items] of batches.values()){
  const inst=new T.InstancedMesh(g,mat(c),items.length);items.forEach((m,i)=>inst.setMatrixAt(i,m));world.add(inst)
 }
 const city=new T.Group();world.add(city)
 const stream=layers(city,height,()=>{cut=true},false)
 if(new URLSearchParams(location.search).has('buildings'))$('official5').click()
 let footprints
 fetch('buildings.json').then(r=>r.json()).then(houses=>{
  const v=[]
  for(let [,ring,holes] of houses){
   if(!ring.every(([x,z])=>x>-2450&&x<7400&&z>-7450&&z<2450))continue
   const profile=r=>r.slice(0,-1).map(([x,z])=>new T.Vector2(x,z))
   const a=profile(ring),b=holes.map(profile),points=[a,...b].flat()
   for(let t of T.ShapeUtils.triangulateShape(a,b))for(let i of t){
    let {x,y:z}=points[i];v.push(x,height(x,z)+.19,z)
   }
  }
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  footprints=mesh(g,new T.MeshBasicMaterial({color:0xaf805f,side:T.DoubleSide}));cut=true
 }).catch(()=>{})
 const shade=mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x132e2c,transparent:true,opacity:.34,side:T.DoubleSide}))
 shade.geometry.rotateX(-Math.PI/2);shade.scale.set(.44,1,1.09)
 const rider=new T.Group();world.add(rider)
 const rubber=mat(0x172e31),shirt=mat(0xfe6638),skin=mat(0xce8a60),chalk=mat(0xfff5d6),metal=mat(0xbcdc45)
 const pt=(x,y,z)=>new V(x,y,z)
 function pipe(a,b,r,m,parent=rider){let o=mesh(rod,m,parent);o.position.lerpVectors(a,b,.5);o.scale.set(r,a.distanceTo(b),r);o.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());return o}
 function orb(x,y,z,a,b,c,m){let o=mesh(new T.SphereGeometry(1,12,9),m,rider);o.position.set(x,y,z);o.scale.set(a,b,c);return o}
 const wheels=[]
 for(let z of [-.56,.56]){
  let group=new T.Group();rider.add(group);group.position.set(0,.36,z);wheels.push(group)
  mesh(new T.TorusGeometry(.34,.028,6,32),rubber,group).rotation.y=Math.PI/2
  for(let i=0;i<6;i++){let v=pt(0,.33*Math.cos(i*Math.PI/6),.33*Math.sin(i*Math.PI/6));pipe(v,v.clone().negate(),.004,chalk,group)}
 }
 const rear=pt(0,.36,.56),front=pt(0,.36,-.56),seat=pt(0,.96,.17),head=pt(0,.92,-.41),crank=pt(0,.36,0)
 for(let [a,b] of [[rear,seat],[rear,crank],[seat,crank],[seat,head],[crank,head],[head,front]])pipe(a,b,.026,metal)
 pipe(pt(-.34,.96,-.44),pt(.34,.96,-.44),.025,rubber)
 const torso=orb(0,1.21,-.02,.21,.39,.155,shirt);torso.rotation.x=-.57
 orb(0,1.59,-.27,.133,.16,.14,skin);orb(0,1.69,-.28,.16,.11,.2,chalk);orb(0,1.22,.125,.16,.2,.09,rubber).rotation.x=-.57
 const legs=[]
 for(let s of [-1,1]){
  let elbow=pt(.29*s,1.15,-.24)
  pipe(pt(.16*s,1.41,-.16),elbow,.064,shirt);pipe(elbow,pt(.31*s,.96,-.44),.046,skin)
  legs.push([s,pipe(seat,crank,.09,rubber),pipe(seat,crank,.053,skin),orb(0,0,0,.065,.045,.13,chalk)])
 }
 function spin(d){
  wheels.forEach(w=>w.rotation.x=-d/.34)
  for(let [s,a,b,shoe] of legs){
   let hip=pt(s*.102,.965,.15),foot=pt(s*.12,.41+s*.155*Math.cos(d*1.3),s*.155*Math.sin(d*1.3)),knee=hip.clone().lerp(foot,.5)
   knee.addScaledVector(pt(0,hip.z-foot.z,foot.y-hip.y).normalize(),Math.sqrt(Math.max(.005,.41**2-hip.distanceToSquared(foot)/4)))
   shoe.position.copy(foot);for(let [o,v,w] of [[a,hip,knee],[b,knee,foot]]){o.position.lerpVectors(v,w,.5);o.scale.y=v.distanceTo(w);o.quaternion.setFromUnitVectors(up,w.clone().sub(v).normalize())}
  }
 }
 const friend=rider.clone();world.add(friend);friend.visible=false
 friend.traverse(o=>{if(o.material===shirt)o.material=mat(0x287aca)})
 const team=pair(()=>meters,end)
 const stories=['沿鐵路聚落出發，留意屋頂與田區交錯的地方。','從幸福里看海線農地，耕地分類無法辨識作物。','藺草曾被編成帽子和草蓆，串起苑裡的家庭與街市。','往山腳靠近，留意磚瓦產業和聚落的關係。','抵達西麓外圍，行程止於入口，不進入登山步道。']
 function jump(d){stop();replay=null;meters=clamp(d,0,end);cut=true}
 $('seek').max=end;$('seek').step='any';$('seek').oninput=e=>jump(+e.target.value)
 $('play').onclick=()=>{if(run)return stop();if(meters>=end-.01||replay&&time>=replay.at(-1)[0]){time=0;meters=replay?.[0][1]||0;cut=true}run=true;$('play').textContent='暫停'}
 $('camera').onclick=()=>{mode=(mode+1)%3;cut=true;$('camera').textContent=['跟騎','第一人稱','空拍'][mode]}
 function passport(){
  question()
  $('stamp').textContent='護照 '+tags.size+'/5';$('stamps').replaceChildren()
  stops.forEach(([name,m],i)=>{let b=document.createElement('button');b.textContent=(tags.has(i)?'✓ ':'○ ')+name+'　'+(m/1000).toFixed(2)+' km';b.onclick=()=>{jump(m);passport()};$('stamps').append(b)})
  const i=stops.findIndex(s=>Math.abs(s[1]-meters)<=60)
  $('notice').textContent=tags.size===5?'已完成西麓五站！':i<0?'尚未抵達蓋章範圍':stops[i][0]+(tags.has(i)?' 已蓋章':' 可蓋章')
  $('collect').disabled=i<0||tags.has(i)
  $('collect').onclick=()=>{if(i<0)return;tags.add(i);passport();try{localStorage.setItem(key,JSON.stringify([...tags]))}catch{$('notice').textContent='裝置無法儲存，印章只保留至離開頁面。'}}
 }
 passport()
 for(let id of ['stamp','menu'])$(id).onclick=()=>{stop();passport();$('passport').hidden=id!=='stamp';$('settings').hidden=id==='stamp';$('panel').showModal();$('panel').scrollTop=0}
 $('done').onclick=()=>$('panel').close()
 $('export').onclick=()=>{
  const xml='<?xml version="1.0"?><gpx version="1.1" creator="Rinan Commons" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>R05 候選去程 非導航</name><trkseg>'+points.map(([x,y,h])=>'<trkpt lat="'+y+'" lon="'+x+'"><ele>'+h+'</ele></trkpt>').join('')+'</trkseg></trk></gpx>'
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([xml],{type:'application/gpx+xml'}));a.download='R05-west.gpx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 function quizData(){return [
 ['這趟從哪裡出發？','日南車站','大甲車站'],
 ['耕地分類能直接認出水稻嗎？','可以','無法判定'],
 ['苑裡的帽蓆工藝用什麼材料？','藺草','紅磚'],
 ['這一站呈現哪一種地方產業？','漁業','磚瓦'],
 ['這段示範路線到哪裡結束？','遊樂區入口','登山步道']]}
 function question(){
  const i=stops.findLastIndex(s=>s[1]<=meters+60),[title,...choices]=quizData()[i]
  $('quiz').replaceChildren(title)
  choices.forEach((label,j)=>{
   const b=document.createElement('button');b.textContent=label
   b.onclick=()=>{$('notice').textContent=j===i%2?'答對了！'+stories[i]:'再想一下。'+stories[i]}
   $('quiz').append(b)
  })
 }
 $('reset').onclick=()=>{jump(0);$('result').textContent='已回到起點'}
 $('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  try{
   if(file.size>3000000)throw Error()
   let xml=new DOMParser().parseFromString(await file.text(),'application/xml'),nodes=xml.querySelectorAll('trkpt')
   if(xml.querySelector('parsererror')||xml.querySelectorAll('trkseg').length!==1||nodes.length<2||nodes.length>15000)throw Error()
   let ts=[],start,prev=-1
   for(let n of nodes){
    let x=(parseFloat(n.getAttribute('lon'))-x0)*101500,z=(y0-parseFloat(n.getAttribute('lat')))*111200
    let best=80**2,d=-1
    for(let i=1;i<path.length;i++){
     const p=path[i-1],a=path[i].x-p.x,b=path[i].z-p.z,t=clamp(((x-p.x)*a+(z-p.z)*b)/(a*a+b*b),0,1)
     const gap=(p.x+t*a-x)**2+(p.z+t*b-z)**2
     const along=lerp(ds[i-1],ds[i],t)
     // Two spurs use the same road in both directions. Keep the forward match on ties.
     if(along<prev-35)continue
     const cost=gap+Math.max(0,prev-along)**2
     if(cost<best-1e-6){best=cost;d=along}
    }
    if(d<0||d<prev-35)throw Error()
    prev=Math.max(prev,d)
    let stamp=n.querySelector('time')?.textContent
    let seconds=stamp?Date.parse(stamp)/1000:null
    if(!ts.length)start=seconds
    if((start===null)!==(seconds===null)||stamp&&!Number.isFinite(seconds))throw Error()
    ts.push([stamp?seconds-start:prev/5,prev])
   }
   if(ts.at(-1)[1]-ts[0][1]<10||ts.some(([t],i)=>i&&t<ts[i-1][0]))throw Error()
   if(start===null)for(let i=ts.length-1;i>=0;i--)ts[i][0]-=ts[0][0]
   if(ts.at(-1)[0]<=0)throw Error()
   jump(ts[0][1]);time=0;replay=ts;$('result').textContent='已匯入 '+ts.length+' 點，'+(start===null?'缺時間，採 18 km/h':'依時間戳')+'。按出發回放。'
  }catch{$('result').textContent='請用 3 MB、15,000 點內的 R05 單段去程 GPX，距示範線需小於 80 公尺。'}
  e.target.value=''
 }
 const mini=$('mini').getContext('2d'),graph=$('profile').getContext('2d')
 function plot(){
  mini.clearRect(0,0,216,224);mini.beginPath()
  for(let p of path)mini.lineTo(20+p.x*.037,202+p.z*.037)
  mini.lineWidth=5;mini.strokeStyle='#ddf4a0';mini.stroke()
  for(let [d,c] of [[team(),'#66baff'],[meters,'#ff944e']]){
   if(d==null)continue;let p=at(d);mini.beginPath();mini.arc(20+p.x*.037,202+p.z*.037,10,0,7);mini.fillStyle=c;mini.fill();mini.strokeStyle='white';mini.lineWidth=3;mini.stroke()
  }
  graph.clearRect(0,0,700,42);graph.beginPath();graph.moveTo(0,42)
  path.forEach((p,i)=>graph.lineTo(ds[i]/end*700,40-(p.y-47)*.58));graph.lineTo(700,42);graph.fillStyle='#88b39a';graph.fill()
  graph.fillStyle='#ffcb75';graph.fillRect(meters/end*696,0,4,42)
 }
 let prevTime=0,last=0,focus=new V(),slow=0,priorPeer=null
 function draw(now){
  const dt=Math.min(.12,(now-prevTime)/1000);prevTime=now
  if(document.hidden){stop();return}
  if(!run&&!cut&&priorPeer===team())return
  if(dt>.048&&run&&++slow>25&&density>.76){density=Math.max(.75,density*.8);resize();slow=0}
  let grade=(at(meters+22).y-at(meters-22).y)/Math.min(44,22+meters,22+end-meters),wind=+$('wind').value*dir(meters).z
  let speed=clamp(+$('speed').value-100*grade+wind*1.4-($('weather').selectedIndex===2?2:0),5,45)
  if(bends.some(m=>Math.abs(m-meters)<15))speed=Math.min(speed,8)
  if(replay){
   if(run)time=Math.min(replay.at(-1)[0],time+dt*parseInt($('rate').value))
   let i=1;while(i<replay.length-1&&replay[i][0]<=time)i++
   let [a,x]=replay[i-1],[b,y]=replay[i];meters=lerp(x,y,clamp((time-a)/(b-a||1),0,1));speed=(y-x)*3.6/(b-a||1);if(time>=replay.at(-1)[0])stop()
  }else if(run){meters=Math.min(end,meters+speed/3.6*dt*parseInt($('rate').value));if(meters>=end)stop()}
  window.meters=meters
  window.street=()=>[y0-p.z/111200,x0+p.x/101500,Math.atan2(f.x,-f.z)*180/Math.PI]
  let p=smooth(meters),f=heading(meters,9),side=f.clone().cross(up),look=heading(meters,14)
  function pose(o,d,lane){
   let v=heading(d,5);o.position.copy(smooth(d)).addScaledVector(v.clone().cross(up),lane);o.position.y+=.16
   o.rotation.set(Math.atan2(at(d+3).y-at(d-3).y,6),Math.atan2(-v.x,-v.z),0,'YXZ')
  }
  pose(rider,meters,.95);shade.position.copy(rider.position);shade.position.y+=.021;shade.rotation.copy(rider.rotation);rider.visible=mode!==1;spin(meters)
  priorPeer=team();friend.visible=priorPeer!==null;if(friend.visible)pose(friend,priorPeer,-1.1)
  let eye=p.clone().addScaledVector(side,mode===1?1.72:.95),target=eye.clone()
  eye.addScaledVector(f,[-6.5,.15,-72][mode]);eye.y+=[3.15,1.52,98][mode]
  target.addScaledVector(look,[8,16,12][mode]);target.y+=mode===2?0:(mode===1?.32:1.18)+grade*10
  if(mode===2)eye.y=Math.max(eye.y,height(eye.x,eye.z)+45)
  let blend=cut?1:1-Math.exp(-dt*(mode===2?6:16))
  cam.position.lerp(eye,blend);focus.lerp(target,blend);if(mode!==2&&cam.position.distanceTo(p)>9){cam.position.copy(eye);focus.copy(target)}cam.fov=mode===1?(innerWidth<innerHeight?79:62):59;cam.updateProjectionMatrix();cam.lookAt(focus)
  if(!run&&meters===0&&mode===1){
   const r=clamp(11/(cam.aspect*Math.tan(cam.fov*Math.PI/360)),15,32)
   cam.position.set(6-.764*r,path[0].y+1.65,6-.645*r)
   cam.lookAt(6,path[0].y+2.6,6);cut=true
  }
  hands(mode===1&&(run||meters>0),meters,speed,f.x*look.z-f.z*look.x,dt,!run,grade,p.y)
  document.body.classList.toggle('pov',mode===1)
  const official=stream(p,mode===2)
  city.visible=run||meters!==0||mode!==1
  $('instruments').style.visibility=city.visible?'visible':'hidden'
  if(!run&&meters===0){
   const waiting=!city.visible&&$('official5').checked&&!official.built&&/讀取中|載入中/.test(official.text)
   $('play').disabled=waiting;$('play').textContent=waiting?'載入中':'出發'
  }else $('play').disabled=false
  if(footprints)footprints.visible=city.visible&&!official.built
  $('credit').hidden=!official.text;$('credit').textContent=official.text?official.text+' · 立面示意':''
  skyDome(cam.position,sun.intensity>1)
  if(now-last>100||cut||!run){
   let i=stops.findLastIndex(s=>s[1]<=meters+1),j=ix(meters),t=land[cell(p.x,p.z)]
   $('region').textContent='R05 · '+(names[j]||'九里範圍外')+(t?' · '+labels[t]:' · 示意')
   $('place').textContent=stops[i][0];$('caption').textContent=stories[i]
   $('stats').textContent=(replay?'回放 ':'')+speed.toFixed(1)+' km/h　'+Math.round(p.y)+' m　'+(grade*100).toFixed(1)+'%'+(priorPeer===null?'':'　同行 '+Math.round(priorPeer-meters)+' m')
   $('distance').textContent=(meters/1000).toFixed(2)+' / 9.98 km';$('seek').value=meters;plot();last=now
  }
  cut=false;renderer.render(world,cam)
 }
 for(let id of ['hour','season','weather','speed','wind'])$(id).addEventListener('change',()=>cut=true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();cut=true})
 draw(performance.now());$('loading').hidden=true
 renderer.setAnimationLoop(t=>{try{draw(t)}catch(e){renderer.setAnimationLoop(null);fail(e)}})
}
if(new URLSearchParams(location.search).has('nine'))import('./nine.js').then(m=>m.start()).catch(fail)
else init().catch(fail)
