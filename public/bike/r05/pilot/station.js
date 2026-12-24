import * as T from '../three.webgpu.min.js'
import {batch} from './detail.js'
// Plaza side. Proportions inferred from the two 2016 views, not a building survey.
export function station(scene,y,flat=false){
 const group=new T.Group()
 group.position.set(6,y,6);group.rotation.y=Math.PI+.87;scene.add(group)
 const timber=0x452b24,cream=0xf6deb2,glass=0x203232,roof=0x55453c
 const cube=new T.BoxGeometry(),sphere=new T.IcosahedronGeometry(1,1)
 function box(x,h,z,w,b,l,color,g=cube){
  const o=new T.Mesh(g,new T.MeshLambertMaterial({color}))
  o.scale.set(w,b,l);o.position.set(x,h,z);group.add(o);return o
 }
 box(0,0,0,16,.5,9,0x858581)
 box(0,2.41,0,15,4.4,5,cream)
 box(0,.78,2.54,15,1,.1,0xb39563)
 for(let i=0;i<23;i++)box(0,.35+.19*i,2.565,15,.014,.02,0x977c58)
 for(let x=-7.5;x<=7.5;x+=1.5)box(x,2.48,2.59,.095,4.52,.14,0x86613d)
 for(const x of [-5.25,-1.5,.75,-3.75,2.25,5.25]){
  const top=x===-3.75||x===2.25,h=top?4.03:2.18,b=top?.81:1.65,w=x===-1.5?2.89:1.38
  box(x,h,2.68,w,b,.13,timber);box(x,h,2.76,w-.14,b-.16,.03,glass)
  for(let j=-2;j<3;j++)box(x+j*w/5,h,2.8,.038,b,.05,timber)
  box(x,h+.11,2.81,w,.052,.04,timber)
 }
 for(let x of [-6.75,-3.75,3.75,6.75])box(x,2.2,2.71,.12,2.28,.1,0xa57b4c).rotation.z=x<0?.65:-.65
 box(4.54,1.8,2.82,2.7,3.2,.2,timber);box(4.54,1.7,2.94,2.45,3,.1,0x151e1b)
 for(let x of [-7.5,-4.5,-1.5,1.5,4.5,7.5]){
  box(x,1.72,4.22,.18,3.24,.18,timber)
  box(x,.24,4.22,.33,.45,.33,0x87837c)
  for(let s of [-1,1])box(x+s*.32,2.81,4.22,.13,.95,.13,timber).rotation.z=-s*.79
  const a=x+.43
  box(a,.28,4.8,.76,.55,.69,0xe8e4ce);box(a,.49,4.8,.78,.08,.71,0x5087ae)
  for(let j=0;j<8;j++){
   const t=j*2.4
   box(a+.25*Math.sin(t),.69+j*.019,4.8+.19*Math.cos(t),.18,.19,.18,[0x3b5725,0x4c7332,0x25492b][j%3],sphere)
   box(a+.21*Math.sin(t),.88+j*.019,4.9+.2*Math.cos(t),.052,.055,.052,j%2?0xe37363:0xd24446,sphere)
  }
 }
 box(0,3.24,4.33,17.6,.26,.26,timber)
 box(0,3.43,3.68,17.6,.15,2.9,0x884a38).rotation.x=.13
 box(0,4.53,2.68,16,.24,.33,timber)
 for(let s of [-1,1]){
  box(0,5.31,s*1.57,16.2,.23,3.6,roof).rotation.x=s*.45
  for(let i=-40;i<=40;i++)box(i*.2,5.44,s*1.57,.063,.082,3.6,0x695549).rotation.x=s*.45
 }
 box(0,6.2,0,16.4,.18,.28,roof)
 for(let i=-40;i<=40;i++)box(i*.21,3.54,3.68,.04,.04,2.89,0x63372c).rotation.x=.13
 for(let i=0;i<32;i++){
  const z=4+i*.76
  box(0,flat?.25:.44-z*.029,z,32,.15,.765,i%5===0?0xc2beb1:0x979695)
 }
 for(let s of [-1,1]){
  box(s*12,.27,13,6,.24,9,0x54753a)
  box(s*12.1,3,11,.58,6,.6,0x544433)
  for(let j=0;j<27;j++){
   const a=j*2.4,k=j%5
   box(s*12.1+k*Math.cos(a),5.8+Math.sin(j)*1.35,11+k*Math.sin(a),2.2,1.65,2.1,[0x355834,0x537136,0x3f632d][j%3],sphere)
  }
 }
 // Station annex and platform fence, visible on either side of the entrance.
 box(-13,2.4,0,8,5,7,0xcebea3)
 box(-13,4.84,0,8.3,.25,7.5,0x90846e)
 box(-10,1.8,3.53,1.7,3.4,.1,0x403b35)
 box(-11,3.8,4.2,4,.13,1.75,0x554e49).rotation.x=.16
 for(let j=0;j<40;j++)box(8+j*.25,1,1,.065,2,.07,0x5e5e59)
 for(const h of [.45,1.84])box(13,h,1,10,.08,.1,0x52514a)
 batch(group);group.children[0].castShadow=group.children[0].receiveShadow=true
 const cv=document.createElement('canvas');cv.width=1024;cv.height=256
 const c=cv.getContext('2d');c.fillStyle='#fffdee';c.fillRect(0,0,1024,256);c.fillStyle='#142e73'
 c.font='bold 212px serif';c.textAlign='center';c.textBaseline='middle'
 const sign=new T.PlaneGeometry(.79,.79),tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace
 const mat=new T.MeshBasicMaterial({map:tex})
 Array.from('日南車站').forEach((letter,i)=>{
  c.fillText(letter,128+256*i,137)
  const g=sign.clone(),uv=g.attributes.uv
  for(let j=0;j<uv.count;j++)uv.setX(j,(i+uv.getX(j))/4)
  const o=new T.Mesh(g,mat);o.position.set(-6.45+4.3*i,4.06,2.96);group.add(o)
 })
}
