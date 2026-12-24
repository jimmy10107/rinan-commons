import {styleTile} from './pilot/detail.js'
import * as T from './three.webgpu.min.js'
// Display only. Shared local east/up/south frame with the Rinan terrain.
const rad=Math.PI/180,l=120.654078*rad,b=24.378093*rad,s=Math.sin(l),c=Math.cos(l),u=Math.sin(b),v=Math.cos(b)
const e=.00669437999014,n=6378137/Math.sqrt(1-e*u*u),m=n*(1-e)/(1-e*u*u)
const basis=new T.Matrix4().set(-s,0,-c,0,v*c,u,-v*s,0,u*c,-v,-u*s,0,0,0,0,1)
const origin=new T.Vector3(n*v*c,n*(1-e)*u,-n*v*s)
const frame=new T.Matrix4().makeScale(101500/(rad*n*v),1,111200/(rad*m)).multiply(basis).multiply(new T.Matrix4().makeTranslation(...origin.clone().negate().toArray()))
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
 scene.matrix.elements[13]+=T.MathUtils.clamp((road?.27:-.25)-gaps[Math.floor(gaps.length*(road?.5:.17))],-18,18)
 scene.updateMatrixWorld(true);return true
}
export function layers(world,height,wake,nine){
 const $=id=>document.getElementById(id),small=innerWidth<760
 const states=[],limit=small?5:9
 let last=null
 for(const key of nine?['building','road2nd']:['building']){
  const box=$(nine?key:'official5'),root='https://3dtiles.nlsc.gov.tw/'+key+'/tiles3d/1/'
  const state={box,key,root,cache:new Map(),busy:0,wanted:[],label:key==='building'?'建物':'道路'}
  states.push(state)
  box.onchange=()=>{
   last=null;wake()
   state.worker?.terminate();state.abort?.abort()
   for(const obj of state.cache.values())if(obj)dispose(obj)
   state.cache.clear();state.items=null;state.failed=false;state.wanted=[]
   if(!box.checked)return
   const abort=state.abort=new AbortController()
   const finish=data=>{
    if(abort.signal.aborted)return
    clearTimeout(timer);state.worker?.terminate()
    if(!data?.length)state.failed=true
    else state.items=data.map(t=>({...t,p:new T.Vector3(t.x,t.z,-t.y).applyMatrix4(frame)}))
    last=null;wake()
   }
   const timer=setTimeout(()=>finish(null),75000)
   abort.signal.onabort=()=>clearTimeout(timer)
   try{
    state.worker=new Worker(new URL('./district-worker.js',import.meta.url))
    state.worker.onmessage=e=>finish(e.data);state.worker.onerror=()=>finish(null)
    state.worker.postMessage(root+'tileset.json')
   }catch{finish(null)}
  }
 }
 async function load(a,t){
  const {signal}=a.abort
  a.busy++;a.cache.set(t.uri,null)
  try{
   const {GLTFLoader}=await import('./tiles.js')
   const res=await fetch(a.root+t.uri,{signal:AbortSignal.any([signal,AbortSignal.timeout(40000)]),credentials:'omit',referrerPolicy:'no-referrer'})
   if(!res.ok)throw Error()
   const {scene}=await new GLTFLoader().parseAsync(await res.arrayBuffer(),a.root)
   if(signal.aborted||!a.cache.has(t.uri)||!align(scene,height,a.key==='road2nd'))return dispose(scene)
   if(!nine&&a.key!=='road2nd')styleTile(scene,height)
   scene.visible=a.key!=='road2nd'||!!last?.aerial;world.add(scene);a.cache.set(t.uri,scene)
  }catch{if(!signal.aborted)a.failed=true}
  finally{a.busy--;wake()}
 }
 return (p,aerial)=>{
  const changed=!last||last.distanceToSquared(p)>45**2||last.aerial!==aerial
  if(changed){last=p.clone();last.aerial=aerial}
  const labels=[]
  let built=false
  for(const a of states){
   if(!a.box.checked)continue
   if(!a.items){labels.push(a.label+(a.failed?'無法連線':'讀取中'));continue}
   const hide=a.key==='road2nd'&&!aerial
   if(changed){
    if(hide){for(const obj of a.cache.values())if(obj)obj.visible=false;continue}
    a.wanted=a.items.filter(t=>t.p.distanceTo(p)<t.r+450).sort((i,j)=>i.p.distanceTo(p)-j.p.distanceTo(p)).slice(0,limit)
    const ids=new Set(a.wanted.map(t=>t.uri))
    for(const [id,obj] of a.cache)if(!ids.has(id)){
     if(obj)dispose(obj)
     a.cache.delete(id)
    }else if(obj)obj.visible=true
   }
   if(hide)continue
   for(const t of a.wanted)if(a.busy<2&&!a.cache.has(t.uri))load(a,t)
   const count=[...a.cache.values()].filter(Boolean).length
   if(a.key==='building')built=count>0
   labels.push(a.label+(count?count+' 幅':a.busy?'載入中':a.failed?'連線異常':'無圖')+(count&&a.failed?'・部分缺漏':''))
  }
  return {built,text:labels.length?'內政部國土測繪中心 · '+labels.join(' / '):''}
 }
}
