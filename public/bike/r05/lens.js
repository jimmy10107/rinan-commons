import * as T from './three.webgpu.min.js'
// Camera-mounted road-bike controls. Local dimensions scale with the visible frustum.
export function cockpit(scene,camera){
 scene.add(camera)
 const bars=new T.Group();camera.add(bars)
 const coat=c=>new T.MeshStandardMaterial({color:c,roughness:.7})
 const black=coat(0x18242a),glove=coat(0x344744),skin=coat(0xc08562),accent=coat(0xe89948)
 function part(g,m,x=0,y=0,z=0){let a=new T.Mesh(g,m);bars.add(a);a.position.set(x,y,z);return a}
 function soft(m,x,y,z,w,h,d){let a=part(new T.SphereGeometry(1,16,12),m,x,y,z);a.scale.set(w,h,d);return a}
 function tube(coords,r,m){return part(new T.TubeGeometry(new T.CatmullRomCurve3(coords.map(v=>new T.Vector3(...v))),18,r,9,false),m)}
 const tire=new T.Group();bars.add(tire)
 const wheel=new T.Mesh(new T.TorusGeometry(.34,.017,10,52),black)
 tire.add(wheel);wheel.rotation.y=Math.PI/2
 for(let s of [-1,1]){
  const group=new T.Group();bars.add(group)
  const before=bars.children.length
  tube([[s*.14,-.17,.05],[s*.28,-.12,.025],[s*.368,-.07,-.02],[s*.374,.013,-.053]],.021,black)
  tube([[s*.36,-.04,-.02],[s*.315,-.077,-.025],[s*.16,-.19,-.02]],.004,black)
  // Drop-bar hoods, levers and curled fingers.
  tube([[s*.373,-.055,-.05],[s*.374,.025,-.064],[s*.374,.075,-.092]],.034,black)
  soft(black,s*.375,.073,-.091,.037,.037,.042)
  tube([[s*.365,.042,-.104],[s*.353,.012,-.138],[s*.339,-.073,-.122]],.010,black)
  tube([[s*.57,-.19,.2],[s*.455,-.063,.084],[s*.403,.015,-.004]],.051,skin)
  soft(glove,s*.408,.024,-.02,.054,.052,.075).rotation.z=s*.35
  soft(black,s*.369,.008,-.009,.036,.037,.051)
  tube([[s*.448,-.028,.056],[s*.433,-.01,.042]],.054,glove)
  tube([[s*.444,.041,-.015],[s*.414,.069,-.021],[s*.392,.067,-.041]],.005,accent)
  for(let k=0;k<4;k++){
   let x=s*(.348+k*.016),y=-.005-k*.012
   tube([[x+s*.013,y,-.036],[x,y-.005,-.052],[x,y-.016,-.067]],.010,skin)
   soft(glove,x+s*.016,y+.006,-.036,.015,.015,.018)
  }
  for(let o of bars.children.slice(before))group.add(o)
 }
 const dial=document.getElementById('dial'),speed=document.getElementById('roadSpeed')
 const grade=document.getElementById('roadGrade'),alt=document.getElementById('roadAlt')
 let roll=0,steer=0,limit=0
 return (on,d=0,v=0,bend=0,dt=.05,still=false,slope=0,elevation=0)=>{
  bars.visible=on;if(!on)return
  const h=Math.tan(camera.fov*Math.PI/360)*.64,w=h*camera.aspect
  const ratio=Math.min(w*2.53,1.9)
  if(!limit||limit!==innerHeight){limit=innerHeight}
  const lower=document.querySelector('footer').getBoundingClientRect().top/innerHeight*2-1
  const sway=still||matchMedia('(prefers-reduced-motion: reduce)').matches?0:1
  const phase=d*1.06
  const target=T.MathUtils.clamp(bend*.78,-.112,.112)
  roll+=(target*sway-roll)*(1-Math.exp(-dt*5.5))
  steer+=(T.MathUtils.clamp(bend,-.2,.2)-steer)*(1-Math.exp(-dt*9))
  bars.position.set(.006*sway*Math.sin(phase),-lower*h+.019*ratio+.002*sway*Math.cos(phase*2),-.64)
  for(let [i,g] of bars.children.entries())if(i){
   const s=i===1?-1:1
   g.scale.setScalar(ratio);g.position.x=s*(w*.918-.375*ratio)
   g.position.y=.003*sway*Math.sin(phase)*s
  }
  tire.position.set(0,-.32+.014*h,-.013);tire.scale.set(.98,1,1);tire.rotation.y=steer*.38
  bars.rotation.z=-roll*.44;bars.rotation.y=steer*.19;camera.rotateZ(roll)
  const values=[[speed,v.toFixed(0)],[grade,(slope>0?'+':'')+(100*slope).toFixed(1)+'%'],[alt,Math.round(elevation)+' m']]
  for(const [node,label] of values)if(node.textContent!==label)node.textContent=label
  dial.style.setProperty('--angle',Math.min(270,Math.max(0,v*4.5))+'deg')
 }
}
export function atmosphere(scene){
 const {positionLocal,color,mix,smoothstep,uniform}=T.TSL
 const low=uniform(new T.Color(0xf8f3e6)),high=uniform(new T.Color(0x337cba))
 const m=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false,fog:false})
 const ray=positionLocal.normalize(),uv=ray.xz.div(ray.y.max(.06))
 const sample=k=>T.TSL.texture(pattern(),uv.mul(k)).r
 const n=sample(.009).mul(.44).add(sample(.021).mul(.30)).add(sample(.046).mul(.16)).add(sample(.092).mul(.10))
 const veil=smoothstep(.48,.69,n).mul(smoothstep(.035,.21,ray.y))
 const blue=mix(low,high,smoothstep(-.12,.54,ray.y))
 m.colorNode=mix(blue,color(0xfdfbf7),veil.mul(.90))
 const sky=new T.Mesh(new T.SphereGeometry(7600,32,20),m)
 sky.renderOrder=-5;sky.frustumCulled=false;scene.add(sky)
 return (p,day=true)=>{sky.position.copy(p);sky.visible=day}
}

// Shared deterministic texture seed for the sky and road aggregate.
let grain
function pattern(){
 if(grain)return grain
 const n=256,b=new Uint8Array(n*n*4)
 let s=21030
 for(let i=0;i<b.length;i+=4){s=s*16807%2147483647;b[i]=b[i+1]=b[i+2]=s%256;b[i+3]=255}
 grain=new T.DataTexture(b,n,n);grain.wrapS=grain.wrapT=T.RepeatWrapping
 grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true
 return grain
}
export function asphalt(){
 const {positionWorld,texture,color,mix}=T.TSL
 const m=new T.MeshLambertNodeMaterial({side:T.DoubleSide})
 const p=positionWorld.xz
 const n=texture(pattern(),p.mul(.14)).r.mul(.64).add(texture(pattern(),p.mul(.015)).r.mul(.36))
 m.colorNode=mix(color(0x343b40),color(0x727777),n)
 return m
}
