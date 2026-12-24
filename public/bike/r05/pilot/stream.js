import {styleTile,bins} from './detail.js'
import * as T from '../three.webgpu.min.js'
// Display only. Shared local east/up/south frame with the Rinan terrain.
const rad=Math.PI/180,l=120.654078*rad,b=24.378093*rad,s=Math.sin(l),c=Math.cos(l),u=Math.sin(b),v=Math.cos(b)
const e=.00669437999014,n=6378137/Math.sqrt(1-e*u*u),m=n*(1-e)/(1-e*u*u)
const basis=new T.Matrix4().set(-s,0,-c,0,v*c,u,-v*s,0,u*c,-v,-u*s,0,0,0,0,1)
const origin=new T.Vector3(n*v*c,n*(1-e)*u,-n*v*s)
const frame=new T.Matrix4().makeRotationY(-.002492).multiply(new T.Matrix4().makeScale(.999915,1,.999915)).multiply(basis).multiply(new T.Matrix4().makeTranslation(...origin.clone().negate().toArray()))
function dispose(obj){
 obj.removeFromParent()
 obj.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}})
}
export function align(scene,height,road){
 scene.matrixAutoUpdate=false;scene.matrix.copy(frame);scene.updateMatrixWorld(true)
 // Estimate one vertical datum correction per tile. Never scale the model height.
 const gaps=[],p=new T.Vector3()
 scene.traverse(o=>{
  if(!o.isMesh)return
  const a=o.geometry.attributes.position
  for(let i=0;i<a.count;i+=Math.max(1,Math.floor(a.count/1600))){
   p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
   if(Math.abs(p.x)<12000&&Math.abs(p.z)<12000)gaps.push(p.y-height(p.x,p.z))
  }
 })
 if(!gaps.length)return false
 gaps.sort((a,b)=>a-b)
 scene.matrix.elements[13]+=T.MathUtils.clamp((road?.27:-.10)-gaps[Math.floor(gaps.length*(road?.5:.17))],-18,18)
 scene.updateMatrixWorld(true);return true
}
// Fixed corridor links from the public Taichung level-8 index. Fetch live, never redistribute tiles.
export function layers(world,height,wake){
 const box=document.querySelector('#official5'),root='https://3dtiles.nlsc.gov.tw/building/tiles3d/1/'
 let active,failed=0,ready=0,bytes=0
 function reset(){
  active?.abort();for(const obj of [...world.children])dispose(obj)
  active=null;failed=ready=bytes=0;wake()
 }
 async function start(signal){
  const queue=[2,0,1,3]
  async function next(){
   while(queue.length&&!signal.aborted){
    const id=queue.shift()
    try{
     const {GLTFLoader}=await import('../tiles.js')
     const res=await fetch(root+'0_0_0_1_1_2_2_2_'+id+'__0.glb',{signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),credentials:'omit',referrerPolicy:'no-referrer'})
     if(!res.ok)throw Error()
     const buffer=await res.arrayBuffer()
     if(signal.aborted)return
     bytes+=buffer.byteLength
     const {scene}=await new GLTFLoader().parseAsync(buffer,root)
     if(signal.aborted){dispose(scene);return}
     if(!align(scene,height,false)){dispose(scene);throw Error()}
     styleTile(scene,height);scene.traverse(o=>{if(o.isMesh){o.castShadow=true;bins(o)}})
     world.add(scene);ready++
    }catch(err){if(!signal.aborted){console.warn('3D Tiles',id,err);failed++}}
    wake()
   }
  }
  await Promise.all([next(),next()])
 }
 box.onchange=()=>{reset();if(box.checked){active=new AbortController();start(active.signal)}}
 window.addEventListener('pagehide',e=>{if(!e.persisted)reset()})
 return ()=>({bytes,waiting:box.checked&&!ready&&!failed,built:ready>0,text:box.checked?'內政部國土測繪中心 · '+(ready?'建物'+ready+' 幅':'')+(failed?' 圖幅缺漏':ready<4?' 載入中':''):''})
}
