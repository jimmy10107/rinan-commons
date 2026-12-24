import {layers} from './nlsc.js'
import * as T from './three.webgpu.min.js'
import {cockpit,atmosphere,asphalt} from './lens.js'
const $=id=>document.getElementById(id),V=T.Vector3,{clamp,lerp}=T.MathUtils
const bin=async p=>new Response((await fetch(p)).body.pipeThrough(new DecompressionStream('gzip')))
export async function start(){
 $('place').textContent='日南九里';$('caption').textContent='整理九里的道路、地形與水系…'
 const [db,buf,houses]=await Promise.all([bin('villages.bin').then(r=>r.json()),bin('relief.bin').then(r=>r.arrayBuffer()),fetch('buildings.json').then(r=>r.json())])
 const {vill,roads,rail,river}=db,N=385,H=new Int16Array(buf,0,N*N),cover=new Uint8Array(buf,N*N*2)
 const world=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.08,30000),small=innerWidth<800
 const renderer=new T.WebGPURenderer({antialias:!small,forceWebGL:location.search.includes('gl=1')})
 await renderer.init()
 const canvas=renderer.domElement;$('view').append(canvas)
 const hands=cockpit(world,camera),sky=atmosphere(world),sun=new T.DirectionalLight(0xffedca,2.05)
 sun.position.set(-8,12,5);world.add(sun,new T.HemisphereLight(0xf3fbff,0xd8ccaf,1.65))
 world.background=new T.Color(0xc6e5e9);world.fog=new T.Fog(0xd3e6e6,350,4200)
 function height(x,z){
  const u=clamp((x+6400)/32,0,383.999),v=clamp((z+8192)/32,0,383.999),i=Math.floor(u)+N*Math.floor(v)
  return lerp(lerp(H[i],H[i+1],u%1),lerp(H[i+N],H[i+N+1],u%1),v%1)*.1
 }
 function mesh(g,m){const o=new T.Mesh(g,m);world.add(o);return o}
 const material=color=>new T.MeshLambertMaterial({color,side:T.DoubleSide})
 function triangles(vertices,color){
  let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.computeVertexNormals()
  return mesh(g,material(color))
 }
 const terrain=new T.PlaneGeometry(12288,12288,384,384).rotateX(-Math.PI/2)
 for(let i=0;i<H.length;i++){const p=terrain.attributes.position;p.setXYZ(i,p.getX(i)-256,H[i]/10,p.getZ(i)-2048)}
 terrain.computeVertexNormals()
 const ground=document.createElement('canvas');ground.width=ground.height=1024
 const ctx=ground.getContext('2d'),bitmap=ctx.createImageData(1024,1024)
 const colors=[0xb6bea2,0x397c5f,0x729f64,0x96bc6e,0xabc369,0xcebd9e,0xbeaa88,0xece7ce,0x468ea1,0x65a292,0x78b2a7,0x7b9260]
 for(let i=0;i<cover.length;i++){
  let c=colors[cover[i]],k=cover[i]===4?.91+.09*Math.sin(Math.floor(i/4096)*7+Math.floor(i%1024/6)*29):1
  bitmap.data.set([(c>>16)*k,((c>>8)&255)*k,(c&255)*k,255],i*4)
 }
 ctx.putImageData(bitmap,0,0)
 const texture=new T.CanvasTexture(ground);texture.colorSpace=T.SRGBColorSpace
 mesh(terrain,new T.MeshLambertMaterial({map:texture}))
 // Drape each road segment onto the same sampled relief, separated by feature type.
 function strips(lines,color,boost=0){
  const a=[]
  for(let [width,bridge,points] of lines){
   for(let i=1;i<points.length;i++){
    let [x,z]=points[i-1],[u,v]=points[i],dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
    if(len<.02)continue
    const w=clamp(width||4,.45,38)/2,ax=-dz*w/len,az=dx*w/len,count=Math.ceil(len/17)
    let prev
    for(let k=0;k<=count;k++){
     let xx=x+dx*k/count,zz=z+dz*k/count,h=height(xx,zz)+.16+boost+(bridge?4.8:0)
     let pair=[xx-ax,h,zz-az,xx+ax,h,zz+az]
     if(prev)a.push(...prev,...pair.slice(0,3),...pair,...prev.slice(3))
     prev=pair
    }
   }
  }
  return triangles(a,color)
 }
 const streets=strips(roads,0x596465)
 strips(rail.map(p=>[5,0,p]),0x665448,.18);strips(rail.map(p=>[1.7,0,p]),0xd7bc91,.23)
 const v2=ring=>ring.slice(0,-1).map(([x,z])=>new T.Vector2(x,z))
 function polygon(top,ring,holes=[],lift=.1,walls){
  let a=v2(ring),b=holes.map(v2),all=[a,...b].flat(),faces=T.ShapeUtils.triangulateShape(a,b)
  for(let f of faces)for(let i of f){let p=all[i];top.push(p.x,height(p.x,p.y)+lift,p.y)}
  if(walls)for(let r of [ring,...holes])for(let j=1;j<r.length;j++){
   let [x,z]=r[j-1],[u,v]=r[j],h=height(x,z),y=height(u,v)
   walls.push(x,h-.5,z,u,y-.5,v,u,y+lift,v,x,h-.5,z,u,y+lift,v,x,h+lift,z)
  }
 }
 let water=[],roof=[],walls=[],foot=[]
 for(let r of river)polygon(water,r,[],.12)
 for(let [,p,h] of houses){polygon(foot,p,h,.24);polygon(roof,p,h,6,walls)}
 triangles(water,0x559aa5);const base=triangles(foot,0xa96b4b),volume=[triangles(walls,0xf2dbb9),triangles(roof,0xb65e43)]
 function buildings(){base.visible=!$('volume').checked;volume.forEach(o=>o.visible=!base.visible);dirty=true}
 let dirty=true;const stream=layers(world,height,()=>{dirty=true},true);buildings();$('volume').onchange=buildings
 // Only grow illustrative trees in cells classified as forest.
 let treeSites=[]
 for(let i=0;i<cover.length;i+=2)if(cover[i]===1){
  let x=(i%1024)*12-6394,z=Math.floor(i/1024)*12-8186
  treeSites.push([x,height(x,z),z])
 }
 for(let [g,c,y] of [[new T.IcosahedronGeometry(4.1,0),0x286951,5],[new T.CylinderGeometry(.35,.5,5,5),0x694e35,2]]){
  const trees=new T.InstancedMesh(g,material(c),treeSites.length)
  treeSites.forEach(([x,h,z],i)=>trees.setMatrixAt(i,new T.Matrix4().makeTranslation(x,h+y,z)))
  world.add(trees)
 }
 const bounds=new T.Group();world.add(bounds)
 for(let v of vill){
  let b=new T.BufferGeometry().setFromPoints(v.ring.map(([x,z])=>new V(x,height(x,z)+1,z)))
  const l=new T.Line(b,new T.LineBasicMaterial({color:0xffffff,depthTest:false}));l.renderOrder=4;bounds.add(l)
 }
 // Small on-demand orthophoto window. No server-side copy or prefetch of the nine villages.
 const photos=new Map(),loader=new T.TextureLoader()
 let photoKey='',bad=false
 function clearTile(o){o.cancelled=true;if(o.mesh){world.remove(o.mesh);o.mesh.geometry.dispose();o.mesh.material.map.dispose();o.mesh.material.dispose()}}
 function imagery(p,zoom){
  let q=2**zoom,u=(120.654078+p.x/101500+180)/360*q,v=(1-Math.asinh(Math.tan((24.378093-p.z/111200)*Math.PI/180))/Math.PI)*q/2
  const key=$('photo').checked?[zoom,Math.floor(u),Math.floor(v)].join('-'):''
  if(key===photoKey)return
  photoKey=key;bad=false
  const want=new Set()
  if(key)for(let x=Math.floor(u)-1;x<=Math.floor(u)+1;x++)for(let y=Math.floor(v)-1;y<=Math.floor(v)+1;y++){
   const id=zoom+'/'+y+'/'+x;want.add(id);if(photos.has(id))continue
   const rec={};photos.set(id,rec)
   loader.load('https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/'+id,tex=>{
    if(rec.cancelled){tex.dispose();return}
    tex.colorSpace=T.SRGBColorSpace
    const g=new T.PlaneGeometry(1,1,32,32),pos=g.attributes.position,uv=g.attributes.uv
    for(let i=0;i<pos.count;i++){
     let xx=((x+uv.getX(i))/q*360-180-120.654078)*101500
     let zz=(24.378093-Math.atan(Math.sinh(Math.PI*(1-2*(y+1-uv.getY(i))/q)))*180/Math.PI)*111200
     pos.setXYZ(i,xx,height(xx,zz)+.07,zz)
    }
    const m=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    rec.mesh=mesh(g,m);dirty=true
   },undefined,()=>{if(!rec.cancelled){bad=true;dirty=true}})
  }
  for(let [k,o] of photos)if(!want.has(k)){clearTile(o);photos.delete(k)}
 }
 let heading=new V(),selected=1,route,dist,total,mark,progress=0,run=false,view=0,span=0,focus=new V(),zoom=1,drag=null,dpr=1,last=0,angle=0,lastUi=0
 const drawer=$('drawer')
 function pause(){run=false;$('play').textContent='出發';dirty=true}
 function reset(){
  const v=vill[selected],xs=v.ring.map(p=>p[0]),zs=v.ring.map(p=>p[1])
  const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...zs),d=Math.max(...zs)
  focus.set((a+b)/2,0,(c+d)/2);span=Math.max((b-a)*1.13/camera.aspect,(d-c)*1.55);zoom=1;dirty=true
 }
 function adjust(){camera.aspect=innerWidth/innerHeight;dpr=Math.min(devicePixelRatio,small?1.2:1.5);renderer.setPixelRatio(dpr);renderer.setSize(innerWidth,innerHeight);if(route&&view===0)reset();dirty=true}
 adjust();addEventListener('resize',adjust)
 // Build a connected, distance-sampled road skin. The edges and verge are illustrative.
 const surface=new T.Group();world.add(surface)
 function corridor(){
  for(const c of [...surface.children]){surface.remove(c);c.geometry.dispose();c.material.dispose()}
  const lanes=[],sides=[],paint=[],rim=[],dens=[],grass=[],poles=[]
  let prev,prevW,prevD
  const across=new V(0,1,0)
  function band(arr,a,b,c,d){arr.push(...a,...b,...c,...c,...d,...b)}
  for(let i=0;i<=Math.ceil(total/1.8);i++){
   let d=Math.min(i*1.8,total),p=at(d),idx=dist.findLastIndex(v=>v<=d)
   const tangent=at(d+3).sub(at(d-3)).setY(0).normalize(),right=tangent.cross(across)
   const w=lerp(prevW||route[idx][3]/2,clamp(route[idx][3]/2,1.55,6),.2)
   const cross=(a,h=0)=>[p.x+right.x*a,p.y+.57+h,p.z+right.z*a]
   if(prev){
    band(lanes,prev(-prevW),prev(prevW),cross(-w),cross(w))
    for(let s of [-1,1]){
     band(sides,prev(s*prevW),prev(s*(prevW+1.7),-1.3),cross(s*w),cross(s*(w+1.7),-1.3))
     band(rim,prev(s*(prevW-.21),.023),prev(s*(prevW-.12),.023),cross(s*(w-.21),.023),cross(s*(w-.12),.023))
    }
    if(w>=3.45){
     for(const s of [-.12,.12])band(paint,prev(s-.055,.024),prev(s+.055,.024),cross(s-.055,.024),cross(s+.055,.024))
    }else if(w>=2.9&&i%5<2)band(paint,prev(-.069,.024),prev(.069,.024),cross(-.069,.024),cross(.069,.024))
   }
   if(i%22===0)poles.push(cross(-w-.36,-.32))
   for(let s of [-1,1]){
    let [x,y,z]=cross(s*(w+2.35+Math.abs(Math.sin(i*65.2))*3))
    let c=cover[Math.floor((z+8192)/12)*1024+Math.floor((x+6400)/12)]
    if(c===1||c===3||c===4){
     grass.push([x,height(x,z)+.08,z])
     if(i%8===0&&c!==4)dens.push([x,height(x,z),z])
    }
   }
   prev=cross;prevW=w
  }
  for(const [a,c] of [[lanes,0x4c555b],[sides,0x8e8964],[paint,0xffbf4f],[rim,0xfaf8d9]])if(a.length){
   const part=triangles(a,c)
   if(a===lanes){part.material.dispose();part.material=asphalt()}
   surface.add(part)
  }
  for(const [arr,g,col,h] of [[grass,new T.IcosahedronGeometry(.56,0),0x8eab48,0],[dens,new T.IcosahedronGeometry(3.1,1),0x478243,4.6],[dens,new T.CylinderGeometry(.18,.29,5,6),0x80583b,2.3],[poles,new T.BoxGeometry(.14,1.12,.14),0xf6f3dd,.48],[poles,new T.BoxGeometry(.15,.18,.15),0xff8433,.91]]){
   const group=new T.InstancedMesh(g,material(col),arr.length)
   arr.forEach(([x,y,z],i)=>group.setMatrixAt(i,new T.Matrix4().makeTranslation(x,y+h,z)));surface.add(group)
  }
 }
 const routeMarker=mesh(new T.SphereGeometry(1,12,10),new T.MeshBasicMaterial({color:0xff5a29,depthTest:false}));routeMarker.renderOrder=9
 function select(i){
  selected=i;const v=vill[i];route=v.route;dist=[0]
  for(let j=1;j<route.length;j++)dist.push(dist[j-1]+Math.hypot(route[j][0]-route[j-1][0],route[j][1]-route[j-1][1]))
  total=dist.at(-1);progress=0;view=0;angle=0;pause();reset();corridor()
  if(mark){world.remove(mark);mark.geometry.dispose();mark.material.dispose()}
  mark=strips([[12,0,route]],0xff7634,1)
  mark.material.dispose();mark.material=new T.MeshBasicMaterial({color:0xff702d,side:T.DoubleSide,depthTest:false});mark.renderOrder=7
  $('seek').max=total;$('seek').step='any';$('seek').value=0
  $('count9').textContent=v.name+'　'+v.area.toFixed(2)+' km² · '+v.count+' 段道路 · '+houses.filter(h=>h[0]===v.name).length+' 個內建輪廓。九里共 449 個，開啟線上圖層可查看畫面中心附近的模型。'
  Array.from($('vlist').children).forEach((b,j)=>b.classList.toggle('chosen',i===j))
  $('camera').textContent='車把';drawer.close();dirty=true;plot(at(0));$('place').textContent=v.name;$('distance').textContent='0.00 / '+(total/1000).toFixed(2)+' km'
 }
 vill.forEach((v,i)=>{
  const b=document.createElement('button');b.textContent=v.name
  const s=document.createElement('small');s.textContent=v.area.toFixed(2)+' km²';b.append(s);b.onclick=()=>select(i);$('vlist').append(b)
 })
 function at(d){
  d=clamp(d,0,total)
  let i=1;while(i<dist.length-1&&dist[i]<d)i++
  const a=route[i-1],b=route[i],k=(d-dist[i-1])/(dist[i]-dist[i-1]||1),x=lerp(a[0],b[0],k),z=lerp(a[1],b[1],k)
  return new V(x,height(x,z),z)
 }
 const mini=$('mini').getContext('2d')
 function plot(p){
  mini.clearRect(0,0,216,224)
  for(let [i,v] of vill.entries()){
   mini.beginPath();for(let [x,z] of v.ring)mini.lineTo(111+x*.017,150+z*.017)
   mini.fillStyle=selected===i?'#d3ef8b':'#608a7c';mini.fill();mini.strokeStyle='#243e36';mini.stroke()
  }
  mini.beginPath();mini.arc(111+p.x*.017,150+p.z*.017,6,0,7);mini.fillStyle='#ff7b44';mini.fill()
 }
 $('nine').onclick=()=>{pause();drawer.showModal()};$('nine').textContent='選里'
 $('mini').onclick=$('nine').onclick
 $('menu').textContent='圖層';$('menu').onclick=$('nine').onclick;$('map').textContent='西麓線';$('map').onclick=$('go5').onclick=()=>location.replace('/bike/r05/')
 $('close9').onclick=()=>drawer.close()
 $('stamp').textContent='步行';$('stamp').onclick=()=>{view=2;dirty=true}
 $('flight').hidden=false;$('profile').hidden=true;$('credit').hidden=false
 $('lines').onchange=$('photo').onchange=()=>{dirty=true;photoKey='refresh'}
 $('center').onclick=reset
 $('station3').onclick=()=>{
  select(0);focus.set(0,0,0);zoom=clamp(span/260,1,52)
  if(!$('building').checked)$('building').click()
  dirty=true
 }
 function zoomBy(a){zoom=clamp(zoom*a,.65,52);dirty=true}
 $('closer').onclick=()=>zoomBy(1.65);$('far').onclick=()=>zoomBy(1/1.65)
 canvas.onwheel=e=>{if(!view){e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))}}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
 canvas.onpointerup=canvas.onpointercancel=()=>drag=null
 canvas.onpointermove=e=>{
  if(!drag)return
  if(!view){
   focus.x=clamp(focus.x+(drag[0]-e.clientX)*span/zoom/innerHeight,-6100,5600)
   focus.z=clamp(focus.z+(drag[1]-e.clientY)*span/zoom/innerHeight,-7300,3000)
   pause()
  }else angle=clamp(angle+(drag[0]-e.clientX)*.006,-1.35,1.35)
  drag=[e.clientX,e.clientY];dirty=true
 }
 $('play').onclick=()=>{if(run)return pause();if(progress>=total)progress=0;run=true;$('play').textContent='暫停';dirty=true}
 $('camera').onclick=()=>{view=view?0:1;if(!view){focus.copy(at(progress));zoom=clamp(span/450,1,28)}angle=0;dirty=true}
 $('seek').oninput=e=>{pause();progress=+e.target.value;focus.copy(at(progress))}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 select(1)
 $('play').disabled=false;$('loading').hidden=true
 function draw(now){
  let dt=Math.min(.12,(now-last)/1000);last=now
  if(document.hidden||!dirty&&!run)return
  if(dt>.065&&run&&dpr>.85){dpr=Math.max(.85,dpr-.12);renderer.setPixelRatio(dpr)}
  const speed=view===2?4.6:18
  if(run){progress=Math.min(total,progress+speed/3.6*dt*parseInt($('rate').value));if(progress>=total)pause()}
  const p=at(progress),near=at(progress+4).sub(at(progress-4)).setY(0).normalize()
  const ahead=at(progress+13).sub(at(progress-5)).setY(0).normalize(),bend=near.x*ahead.z-near.z*ahead.x
  const aerial=view===0;surface.visible=!aerial
  if(aerial&&run)focus.copy(p)
  imagery(aerial?focus:p,aerial?(span/zoom>2000?14:span/zoom>680?16:17):17)
  bounds.visible=mark.visible=aerial&&$('lines').checked;routeMarker.visible=aerial
  $('flight').hidden=!aerial;document.body.classList.toggle('pov',!aerial)
  camera.fov=aerial?54:innerWidth<innerHeight?79:62;camera.near=aerial?3:.065;camera.updateProjectionMatrix()
  if(aerial){
   let h=Math.min(span/zoom,15600)
   camera.position.set(focus.x,height(focus.x,focus.z)+h,focus.z+h*(h<700&&($('building').checked||$('road2nd').checked)?.72:.28))
   camera.lookAt(focus.x,height(focus.x,focus.z),focus.z)
   world.fog.near=15000;world.fog.far=28000
   routeMarker.position.copy(p);routeMarker.scale.setScalar(h*.012)
  }else{
   world.fog.near=130;world.fog.far=2450
   const bearing=near.clone().lerp(ahead,.22).normalize()
   if(!run||heading.lengthSq()<.1||heading.dot(bearing)<-.6)heading.copy(bearing)
   else heading.lerp(bearing,1-Math.exp(-dt*8)).normalize()
   let target=p.clone().addScaledVector(heading.clone().applyAxisAngle(new V(0,1,0),angle),13)
   target.y=height(target.x,target.z)+(view===1?.75:.94)
   const lane=heading.clone().cross(new V(0,1,0)).multiplyScalar(view===1?Math.min(1.45,route[dist.findLastIndex(d=>d<=progress)][3]*.22):0)
   target.add(lane)
   let eye=p.clone().add(lane);eye.y+=view===1?2.06:2.24
   if(view===2&&run)eye.y+=.025*Math.sin(progress*7)
   camera.position.copy(eye);camera.lookAt(target)
  }
  sky(camera.position,!aerial);hands(view===1,progress,speed,bend*.4,dt,!run,(at(progress+18).y-at(progress-18).y)/Math.min(36,18+progress,18+total-progress),p.y)
  const official=stream(aerial?focus:p,aerial)
  base.visible=!official.built&&!$('volume').checked
  volume.forEach(o=>o.visible=!official.built&&$('volume').checked)
  $('volume').disabled=official.built
  if(dirty||now-lastUi>110){
   const v=vill[selected],j=Math.max(0,dist.findLastIndex(t=>t<=progress))
   $('region').textContent='日南九里　/　'+(aerial?'空拍':view===1?'第一人稱':'步行')
   $('place').textContent=v.name+(aerial?'':' · '+(route[j][2]||'未具名路段'))
   $('caption').textContent='拖曳平移 · ＋ 放大 · 按車把進入騎乘'
   $('stats').textContent=aerial?v.area.toFixed(2)+' km²　'+v.count+' 段道路':speed+' km/h　海拔約 '+Math.round(p.y)+' m'
   $('credit').textContent=($('photo').checked?(bad?'影像缺漏 · ':Array.from(photos.values()).some(o=>!o.mesh)?'載入中 · ':'')+'國土測繪中心 · ':'')+official.text+(official.built?'':($('volume').checked?' 6 m 示意':' 離線輪廓')+' · © OSM')
   $('distance').textContent=(progress/1000).toFixed(2)+' / '+(total/1000).toFixed(2)+' km'
   $('seek').value=progress;$('camera').textContent=aerial?'車把':'空拍';plot(p);lastUi=now
  }
  dirty=false;renderer.render(world,camera)
 }
 draw(performance.now());renderer.setAnimationLoop(draw)
}
