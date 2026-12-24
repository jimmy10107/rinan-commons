import * as T from '../three.webgpu.min.js'
import {batch,skyTexture} from './detail.js'
import {cockpit} from '../lens.js'
import {layers} from './stream.js'
import {build} from './world.js'
import {animate,audio} from './motion.js'
const $=id=>document.getElementById(id),{clamp,lerp}=T.MathUtils,V=T.Vector3
$('exit').onclick=()=>window===parent?location.href='../../':parent.postMessage({ride:'exit'},location.origin)
async function start(){
 const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<720,opts=new URLSearchParams(location.search)
 const renderer=new T.WebGPURenderer({antialias:false,forceWebGL:opts.has('gl'),powerPreference:'high-performance'})
 const [data]=await Promise.all([fetch('field.json').then(r=>r.json()),renderer.init()])
 renderer.shadowMap.enabled=true
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(64,1,.048,1500),canvas=renderer.domElement
 $('view').append(canvas)
 const field=build(scene,data),{ground,at,dir,point,width}=field,hands=cockpit(scene,cam),life=animate(scene,field),sound=audio()
 const sun=new T.DirectionalLight(0xffedce,1.74),hemi=new T.HemisphereLight(0xfffcf5,0x999885,1.65)
 sun.shadow.mapSize.set(1024,1024);sun.shadow.autoUpdate=false;sun.shadow.normalBias=.045;sun.shadow.bias=-.0004
 Object.assign(sun.shadow.camera,{left:-48,right:48,top:48,bottom:-48,near:1,far:205});sun.shadow.camera.updateProjectionMatrix()
 scene.add(sun,hemi,sun.target);scene.background=new T.Color(0xa0c8df);scene.fog=new T.FogExp2(0xd3dfdf,.0043)
 const clouds=skyTexture(),skyColor=new T.Color()
 const dome=new T.Mesh(new T.SphereGeometry(840,32,16),new T.MeshBasicMaterial({map:clouds,fog:false,side:T.BackSide,depthWrite:false}));scene.add(dome);dome.renderOrder=-2
 for(const g of cam.children[0].children.slice(1))batch(g)
 const blocks=new T.Group();scene.add(blocks)
 let run=false,dirty=true,d=0,v=0,clock=0,mode=1,last=0,look=0,drag,scale=1,level=mobile?1:2
 const stream=layers(blocks,ground,()=>{dirty=true},false)
 const rain=document.createElement('div');document.body.prepend(rain)
 rain.style.cssText='position:absolute;pointer-events:none;inset:0;background:repeating-linear-gradient(103deg,transparent 0 45px,#f7fafb32 46px,transparent 47px 78px);opacity:.35'
 const pixels=mobile?[.6,.85,1,1.3]:[.55,.75,1,1.35]
 function resize(){
  scale=pixels[level];renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight)
  cam.aspect=innerWidth/innerHeight;cam.fov=cam.aspect<.8?77:cam.aspect>2?57:63;cam.updateProjectionMatrix();dirty=true
 }
 resize();window.addEventListener('resize',resize)
 if(opts.has('buildings'))$('official5').click()
 const frames=[],backend=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
 let changed=0,ui=0,settle=0,calls=0,faces=0
 function stats(){
  const fps=frames.length?1000*frames.length/frames.reduce((a,b)=>a+b):0
  $('numbers').textContent=backend+' · '+canvas.width+' × '+canvas.height+' · '+(fps?fps.toFixed(1)+' FPS':'待騎乘')+' · '+calls+' 次繪製 · '+faces+' 面 · 圖幅 '+(Number($('numbers').dataset.modelBytes||0)/1e6).toFixed(2)+' MB'
  return fps
 }
 function stop(){run=false;v=0;$('play').textContent=d>=500?'再騎':'出發';sound.update(0,false);dirty=true}
 function view(m){mode=m;look=0;dirty=true;$('cam').textContent=['看車站','空拍','回車把'][m]}
 view(1)
 $('cam').onclick=()=>{stop();view((mode+1)%3);if(mode===1)d=0}
 $('play').onclick=()=>{if(run)return stop();if(d>=500)d=0;if(mode===1)view(0);frames.length=0;run=true;changed=performance.now();last=changed;$('play').textContent='暫停'}
 $('seek').oninput=e=>{stop();d=+e.target.value;if(mode===1)view(0);stop()}
 $('set').onclick=()=>{stop();stats();$('panel').showModal()}
 $('resume').onclick=()=>$('panel').close()
 $('sound').onclick=async()=>{try{$('sound').textContent=await sound.toggle()?'靜音':'開聲音'}catch{$('sound').textContent='無音訊'}}
 $('steady').checked=matchMedia('(prefers-reduced-motion:reduce)').matches
 for(const k of ['steady','weather','hour','life','quality','official5'])$(k).addEventListener('change',()=>{
  dirty=true
  if(k==='quality'){level=[mobile?1:2,0,1,3][$('quality').selectedIndex];resize()}
 })
 canvas.onpointerdown=e=>{drag=[e.clientX,look];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(drag){look=clamp(drag[1]+(drag[0]-e.clientX)*.005,-1.45,1.45);dirty=true}}
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;look=0;dirty=true}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 document.addEventListener('keydown',e=>{if(e.code==='Space'&&!$('panel').open&&!e.target.closest('select,button,input')){e.preventDefault();$('play').click()}})
 let hour=0,weather=0,clipKey='',lightKey=''
 function draw(now){
  const elapsed=now-last,dt=clamp(elapsed/1000,0,.125);last=now
  if(document.hidden)return
  if(!dirty&&!run){
   if(settle>0){renderer.render(scene,cam);settle--}
   return
  }
  if(run&&elapsed>0){
   frames.push(elapsed);if(frames.length>120)frames.shift()
   if(!$('quality').selectedIndex&&frames.length>=6&&now-changed>1800){
    const fps=stats(),target=mobile?30:50,n=clamp(level+(fps<target*.94?-1:fps>target*1.14?1:0),0,2)
    if(level!==n){level=n;resize();frames.length=0}
    changed=now
   }
  }
  const grade=(at(d+7).y-at(d-7).y)/14
  if(run){
   const slow=clamp((Math.abs(66-d)-3)/22,0,1)
   const target=Math.min(lerp(10,35,slow),+$('speed').value-grade*95-($('weather').selectedIndex===2?3:0))/3.6
   v+=clamp(target-v,-dt*3.8,dt*2.4);d=Math.min(500,d+v*dt);clock+=dt
   if(d===500)stop()
  }
  const steady=$('steady').checked,h=$('hour').selectedIndex,w=$('weather').selectedIndex
  hour=lerp(hour,h,run?1-Math.exp(-dt):1);weather=lerp(weather,w,run?1-Math.exp(-dt):1)
  sun.intensity=(1.96-hour*.32)*(1-weather*.39)
  sun.color.set(0xfff0d8).lerp(new T.Color(0xff915b),hour*.45)
  hemi.intensity=1.63-hour*.20-weather*.16
  scene.fog.density=[.0105,.0078,.0057,.0041][level]+weather*.0026;skyColor.set(h===2?0xffb48c:w?0x9eafb7:0x90bfdc)
  rain.hidden=w!==2;if(w===2&&!steady)rain.style.backgroundPosition=clock*290+'px 0'
  const p=at(d),f=dir(d,4),a=dir(d+3,5),turn=f.x*a.z-f.z*a.x
  const pitch=run&&!steady?Math.sin(d*1.35)*.008+Math.sin(d*12)*.0018:0
  if(mode===0){
   const eye=point(d,Math.min(width(d)*.48,2.15),1.51+pitch)
   const gaze=dir(d+2.2,7);gaze.y=grade-.083;gaze.applyAxisAngle(new V(0,1,0),look)
   cam.position.copy(eye);cam.lookAt(eye.clone().add(gaze))
  }else if(mode===1){const r=clamp(11/(cam.aspect*Math.tan(cam.fov*Math.PI/360)),15,32);cam.position.set(6-.764*r,at(0).y+1.65,6-.645*r);cam.lookAt(6,at(0).y+2.6,6)}
  else{cam.position.copy(p).addScaledVector(f,-38);cam.position.y+=65;cam.lookAt(p)}
  scene.background=skyColor;dome.visible=!w&&h!==2;dome.position.copy(cam.position);blocks.visible=mode!==1
  hands(!mode,d,v*3.6,steady?0:turn,dt,!run||steady,grade,p.y-.16)
  life(clock,$('life').checked,d);sound.update(v,w===2)
  const official=stream()
  const beam=cam.getWorldDirection(new V()).setY(0).normalize()
  const q=[Math.floor(d/12),level,mode,Math.round(look*5),official.bytes,innerWidth,innerHeight].join('/')
  if(q!==clipKey){
   clipKey=q
   const slope=mode===2?100:Math.tan(cam.fov*Math.PI/360)*cam.aspect+.5
   scene.traverse(o=>o.userData.clip?.(cam.position,beam,mode===2?360:[145,200,260,340][level],slope))
  }
  const key=[q,h,w].join('/')
  if(key!==lightKey){
   lightKey=key
   sun.target.position.copy(at(d+14))
   sun.position.set(48-52*h,64-18*h,24).add(sun.target.position)
   sun.castShadow=level>=2&&w===0
   sun.shadow.needsUpdate=true
  }
  $('numbers').dataset.modelBytes=official.bytes
  
  if(dirty||now-ui>140){
   if(mode===1){
    $('play').disabled=official.waiting
    $('play').textContent=official.waiting?'載入中':'出發'
   }else $('play').disabled=false
   window.meters=d
   window.street=()=>[24.378093-p.z/111200,120.654078+p.x/101500,Math.atan2(f.x,-f.z)*180/Math.PI]
   for(const id of ['road','dial'])$(id).style.visibility=mode===1?'hidden':'visible'
   const text=mode===1?'依 2016 照片重建 · 尺寸估算':official.text?official.text+' · 立面示意':'內建示意地景'
   $('credit').textContent=text+'　·　模擬，非導航'
   $('seek').value=d;$('meters').textContent=Math.floor(d)+' / 500 m'
   $('place').textContent=mode===1?'日南站前 · 木造站房':d===500?'完成站前五百米':d<66?'日南車站':d<184?'中山路二段':d<373?'臨江路至通天路':'往慈德路'
   $('tip').textContent=mode===1?(official.waiting?'正在載入建物，可在設定關閉':official.built?'按出發，轉身往中山路':'未載入三維建物，僅顯示示意地景'):d<66?'前方右轉　↱':d<184?'留意臨江路口':d<373?'路幅變寬，向前直行':d<480?'前方慈德路口':'示範路段終點'
   ui=now
  }
  dirty=false;renderer.render(scene,cam)
  calls=renderer.info.render.drawCalls;faces=renderer.info.render.triangles
  settle=run?0:2
 }
 $('alert').hidden=true;$('play').disabled=stream().waiting
 renderer.setAnimationLoop(t=>{try{draw(t)}catch(e){renderer.setAnimationLoop(null);fail(e)}})
}
function fail(e){console.error(e);$('alert').hidden=false;$('alert').textContent='暫時無法建立街景，請返回地圖。'}
start().catch(fail)
