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
 tube([[-.33,0,0],[0,-.02,.01],[.33,0,0]],.022,black)
 tube([[0,-.02,0],[0,-.1,.045],[0,-.29,.07]],.035,black)
 for(let s of [-1,1]){
  tube([[s*.31,0,0],[s*.39,.015,-.04],[s*.40,.015,-.12],[s*.40,-.10,-.08],[s*.39,-.15,.035]],.027,black)
  tube([[s*.36,0,-.08],[s*.22,-.14,-.06],[s*.03,-.14,0]],.005,black)
  tube([[s*.4,.02,-.115],[s*.415,-.06,-.15],[s*.412,-.13,-.127]],.012,black)
  soft(black,s*.39,.042,-.102,.033,.068,.047)
  const arm=tube([[s*.62,-.26,.18],[s*.48,-.075,.038],[s*.405,.025,-.045]],.052,skin)
  soft(glove,s*.408,.027,-.048,.064,.056,.085).rotation.z=s*.25
  soft(black,s*.358,.039,-.023,.032,.029,.057).rotation.z=s*.5
  tube([[s*.45,-.039,.018],[s*.473,.0,.016]],.054,glove)
  tube([[s*.451,.04,-.032],[s*.407,.075,-.044],[s*.376,.062,-.065]],.007,accent)
  for(let k=0;k<3;k++)soft(skin,s*(.382+k*.021),-.016,-.112,.012,.023,.022)
 }
 part(new T.BoxGeometry(.085,.115,.04),black,0,.019,-.015)
 let canvas=document.createElement('canvas');canvas.width=128;canvas.height=160
 let ctx=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 part(new T.PlaneGeometry(.072,.098),new T.MeshBasicMaterial({map:tex}),0,.019,.006)
 let last=-1,roll=0
 return (on,d=0,v=0,bend=0,dt=.05,still=false)=>{
  bars.visible=on;if(!on)return
  let h=Math.tan(camera.fov*Math.PI/360)*.68,w=h*camera.aspect
  const ratio=Math.min(1.24,w*1.77),compact=innerHeight<535
  const bottom=(document.querySelector('footer').getBoundingClientRect().top/innerHeight*2-1)
  const sway=still||matchMedia('(prefers-reduced-motion: reduce)').matches?0:1
  roll+=(T.MathUtils.clamp(bend,-.09,.09)*sway-roll)*(1-Math.exp(-dt*7))
  bars.scale.setScalar(ratio)
  bars.position.set(.009*sway*Math.sin(d*.77),-bottom*h+.096*ratio+.003*sway*Math.cos(d*1.54),-.68)
  bars.rotation.z=-roll*.53;camera.rotateZ(roll)
  if(last!==Math.round(v)){
   last=Math.round(v);ctx.fillStyle='#dceaca';ctx.fillRect(0,0,128,160);ctx.fillStyle='#142925';ctx.font='bold 65px sans-serif';ctx.textAlign='center';ctx.fillText(last,64,86);ctx.font='24px sans-serif';ctx.fillText('km/h',64,123);tex.needsUpdate=true
  }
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
