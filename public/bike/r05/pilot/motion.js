import {batch} from './detail.js'
import * as T from '../three.webgpu.min.js'
export function animate(scene,world){
 const {point,dir,rail,closest,width}=world,all=new T.Group();scene.add(all)
 const box=new T.BoxGeometry(),ball=new T.SphereGeometry(1,7,5)
 function group(){const g=new T.Group();all.add(g);return g}
 function add(g,x,y,z,a,b,c,color,geo=box){
  const m=new T.Mesh(geo,new T.MeshLambertMaterial({color}));m.position.set(x,y,z);m.scale.set(a,b,c);g.add(m);return m
 }
 const train=[]
 for(let i=0;i<3;i++){
  const g=group();train.push(g)
  add(g,0,2.2,0,2.85,3.1,17.9,0xd5d6cc)
  add(g,0,2.7,0,2.88,.88,17.5,0x254048)
  add(g,0,1.65,0,2.9,.32,17.9,0x257191)
  for(let j=-7;j<=7;j+=2)add(g,0,2.7,j,2.92,1,.24,0xd5d6cc)
 }
 const car=group()
 add(car,0,.74,0,1.62,.83,3.85,0xe7e3ce);add(car,0,1.28,.09,1.48,.57,2.45,0x304551)
 add(car,0,1.6,.08,1.5,.12,2.5,0xe7e3ce)
 for(let s of [-1,1]){
  add(car,.59*s,.82,-1.94,.35,.13,.06,0xfff4c2)
  for(let z of [-1.23,1.23])add(car,.77*s,.35,z,.13,.33,.33,0x222525,ball)
 }
 for(const g of [...train,car])batch(g)
 const walker=group()
 add(walker,0,1.13,0,.24,.39,.17,0x975533,ball);add(walker,0,1.64,0,.125,.162,.13,0xbd926e,ball)
 const limbs=[-1,1].flatMap(s=>[add(walker,.104*s,.9,0,.147,.91,.14,0x2b424b,box.clone().translate(0,-.5,0)),add(walker,.234*s,1.4,0,.09,.6,.1,0x995a39,box.clone().translate(0,-.5,0))])
 const birds=Array.from({length:6},()=>{
  const g=group()
  return [g,[-1,1].map(s=>add(g,0,0,0,.32,.029,.12,0x293638,box.clone().translate(.5*s,0,0)))]
 })
 function orient(obj,p,f){obj.position.copy(p);obj.rotation.y=Math.atan2(-f.x,-f.z)}
 return (t,enabled,d)=>{
  all.visible=enabled;if(!enabled)return
  train.forEach((g,i)=>{
   const u=(closest+(t%45)*9-40-i*18.4)/rail.getLength()
   g.visible=u>0&&u<.99&&d<195
   if(g.visible)orient(g,rail.getPoint(u),rail.getTangent(u))
  })
  const a=450-(t%52)*7.1
  orient(car,point(a,-1.65),dir(a).negate());car.visible=Math.abs(a-d)<185
  const b=239+(t%80)*1.13
  orient(walker,point(b,width(b)+.38,.08),dir(b));walker.visible=Math.abs(b-d)<130
  limbs.forEach((p,i)=>p.rotation.x=Math.sin(t*4.9)*(i===0||i===3?1:-1)*(i%2?.31:.49))
  birds.forEach(([g,w],i)=>{
   g.position.set(-92+(t%40)*5+i*3,85+i*.48+Math.sin(t+i),-185+i*5)
   w.forEach((p,j)=>p.rotation.z=(j?1:-1)*Math.sin(13*t+i)*.58)
  })
 }
}
export function audio(){
 let ctx,volume,low,enabled=false
 return {
  async toggle(){
   if(!ctx){
    ctx=new AudioContext()
    const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true
    volume=ctx.createGain();volume.gain.value=0;low=ctx.createBiquadFilter();low.type='lowpass';src.connect(low).connect(volume).connect(ctx.destination);src.start()
    const roll=ctx.createOscillator(),gain=ctx.createGain();gain.gain.value=.14;roll.type='triangle';roll.frequency.value=47;roll.connect(gain).connect(volume);roll.start()
   }
   await ctx.resume();enabled=!enabled;return enabled
  },
  update(speed,rain){if(ctx){low.frequency.setTargetAtTime(230+speed*80+(rain?900:0),ctx.currentTime,.18);volume.gain.setTargetAtTime(enabled&&speed>0?.012*speed:0,ctx.currentTime,.12)}}
 }
}
