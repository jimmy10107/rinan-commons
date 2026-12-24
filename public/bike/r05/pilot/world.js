import * as T from '../three.webgpu.min.js'
const V=T.Vector3,up=new V(0,1,0),{clamp,lerp,smoothstep}=T.MathUtils
export function build(scene,data){
 let seed=8293
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 function ground(x,z){
  const u=clamp(40+x/20,0,79.999),v=clamp(40+z/20,0,79.999),i=Math.floor(v)*81+Math.floor(u),h=data.grid
  return lerp(lerp(h[i],h[i+1],u%1),lerp(h[i+81],h[i+82],u%1),v%1)/10
 }
 const path=data.route.map(([x,z,y])=>new V(x,y+.16,z))
 function at(d){
  const i=clamp(Math.floor(d),0,509)
  return path[i].clone().lerp(path[i+1],d-i)
 }
 function dir(d,r=3){return at(d+r).sub(at(d-r)).setY(0).normalize()}
 function width(d){
  let w=10
  for(const [k,v] of data.splits)w=lerp(w,v,smoothstep(d,k-9,k+9))
  return w*.5
 }
 function point(d,x,h=0){const a=at(d).addScaledVector(dir(d).cross(up),x);a.y+=h;return a}
 function mesh(g,m,parent=scene){const obj=new T.Mesh(g,m);parent.add(obj);return obj}
 const flat=c=>new T.MeshLambertMaterial({color:c,side:T.DoubleSide})
 const terrain=new T.PlaneGeometry(840,900,42,45).rotateX(-Math.PI/2)
 const pos=terrain.attributes.position
 for(let i=0;i<pos.count;i++)pos.setXYZ(i,pos.getX(i)+50,ground(pos.getX(i)+50,pos.getZ(i)-220)-.18,pos.getZ(i)-220)
 terrain.computeVertexNormals()
 mesh(terrain,flat(0xa29f89))
 const bunch=new Map(),cube=new T.BoxGeometry(),stem=new T.CylinderGeometry(.75,1,1,7),leaves=new T.IcosahedronGeometry(1,0)
 function put(g,c,x,y,z,w,h,l,rot=0){
  if(!bunch.has(g))bunch.set(g,[])
  const a=new T.Object3D();a.position.set(x,y,z);a.rotation.y=rot;a.scale.set(w,h,l);a.updateMatrix()
  bunch.get(g).push([a.matrix,new T.Color(c)])
 }
 const wires=[]
 const groups=new Map()
 function quad(key,a,b,c,d){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(...a,...b,...c,...c,...b,...d)}
 function road(coords,w,c,raise){
  for(let j=1;j<coords.length;j++){
   let [x,z]=coords[j-1],[xx,zz]=coords[j],dx=xx-x,dz=zz-z,len=Math.hypot(dx,dz)
   if(len<.05)continue
   const pos=(t,s)=>{let a=x+t*dx,b=z+t*dz;return [a-s*dz/len,ground(a,b)+raise,b+s*dx/len]}
   const n=Math.ceil(len/6)
   for(let i=0;i<n;i++)quad(c,pos(i/n,-w),pos(i/n,w),pos((i+1)/n,-w),pos((i+1)/n,w))
  }
 }
 for(const [,w,line]of data.roads)road(line,(w||5)*.5,0x747875,.025)
 road(data.rail,2.4,0x70665e,.065)
 const rail=new T.CurvePath()
 for(let i=1;i<data.rail.length;i++){
  const r=([x,z])=>new V(x,ground(x,z),z)
  rail.add(new T.LineCurve3(r(data.rail[i-1]),r(data.rail[i])))
 }
 let closest=0,min=Infinity
 for(let d=0;d<rail.getLength();d+=2){const q=rail.getPoint(d/rail.getLength()),l=Math.hypot(q.x,q.z);if(l<min){min=l;closest=d}}
 const junctions=[20,66,155,165,185,373,464,484]
 for(let i=0;i<535;i++){
  const w=width(i),v=width(i+1),isCross=junctions.some(d=>Math.abs(i-d)<5)
  const strip=(key,a,b,c,d,y)=>quad(key,point(i,a,y),point(i,b,y),point(i+1,c,y),point(i+1,d,y))
  strip('asphalt',-w,w,-v,v,0)
  if(isCross)continue
  for(const s of [-1,1]){
   strip(0xebe8d8,s*(w-.52),s*(w-.42),s*(v-.52),s*(v-.42),.011)
   strip(0x595b54,s*(w-.32),s*w,s*(v-.32),s*v,.006)
   strip(0xbdb6a6,s*w,s*(w+1.2),s*v,s*(v+1.2),.07)
   if(i%4===0)strip(0x434949,s*(w-.31),s*(w-.04),s*(v-.31),s*(v-.04),.015)
   if(i>70)strip(0xffc858,s*.064,s*.17,s*.064,s*.17,.012)
  }
  if(i>20&&i<60&&i%6<3)strip(0xf2edda,-.05,.05,-.05,.05,.011)
 }
 // Signs, street furniture and paint are illustrative. Junctions come from the municipal network.
 for(const d of [77,196,384,452]){
  const w=width(d)-.7
  for(let x=-w;x<w-.45;x+=.88)quad(0xe5e3d7,point(d,x,.026),point(d,x+.44,.026),point(d+2.8,x,.026),point(d+2.8,x+.44,.026))
 }
 const grain=document.createElement('canvas');grain.width=grain.height=512
 const ctx=grain.getContext('2d'),pixels=ctx.createImageData(512,512)
 for(let i=0;i<pixels.data.length;i+=4){
  const c=91+(random()+random()-1)*44
  pixels.data.set([c,c+2,c+6,255],i)
 }
 ctx.putImageData(pixels,0,0)
 const map=new T.CanvasTexture(grain);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
 const paving=new T.MeshLambertMaterial({map,side:T.DoubleSide})
 for(const [k,verts]of groups){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  if(k==='asphalt'){
   const uv=[];for(let i=0;i<verts.length;i+=3)uv.push(verts[i]/6,verts[i+2]/6)
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  }
  g.computeVertexNormals()
  mesh(g,k==='asphalt'?paving:flat(k)).receiveShadow=true
 }
 let prev
 for(let i=8;i<535;i+=29){
  const q=point(i,-width(i)-.65),x=q.x,z=q.z,h=q.y
  put(stem,0x97988e,x,h+4.3,z,.148,8.6,.148)
  const yaw=Math.atan2(-dir(i).x,-dir(i).z)
  put(cube,0x5b686c,x,h+7.7,z,2.3,.12,.13,yaw)
  for(let j=0;j<6;j++)put(stem,j%2?0x303536:0xe9b52a,x,h+.2+j*.2,z,.161,.2,.161)
  const next=[-.8,.68].map(s=>point(i,-width(i)-.65+s,7.8))
  if(prev&&i!==66&&i!==95)for(let j=0;j<2;j++){
   const ps=[];for(let t=0;t<=8;t++){let p=prev[j].clone().lerp(next[j],t/8);p.y-=.56*Math.sin(t*Math.PI/8);ps.push(p)}
   for(let u=1;u<ps.length;u++)wires.push(ps[u-1],ps[u])
  }
  prev=next
 }
 scene.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(wires),new T.LineBasicMaterial({color:0x373c3e})))
 function sign(d,label){
  const a=point(d,width(d)+.35),cv=document.createElement('canvas');cv.width=512;cv.height=144
  const c=cv.getContext('2d');c.fillStyle='#205c4d';c.fillRect(0,0,512,144);c.strokeStyle='#fff';c.lineWidth=5;c.strokeRect(6,6,500,132)
  c.font='bold 72px sans-serif';c.fillStyle='#fff';c.textBaseline='middle';c.textAlign='center';c.fillText(label,256,72)
  const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace
  const o=mesh(new T.PlaneGeometry(2.55,.72),new T.MeshBasicMaterial({map:texture}));o.position.copy(a);o.position.y+=3.25;o.lookAt(o.position.clone().sub(dir(d)))
  put(stem,0x84928e,a.x,a.y+1.5,a.z,.054,3,.054)
 }
 for(const [d,s]of [[57,'中山路二段 →'],[176,'← 臨江路'],[364,'通天路'],[474,'慈德路']])sign(d,s)
 const shadow=new T.CircleGeometry(1,12).rotateX(-Math.PI/2)
 for(const [x,z,h]of data.trees){
  if(Math.abs(x-at(clamp(-z+48,0,500)).x)>126)continue
  const y=ground(x,z),r=Math.min(h*.37,3.8)
  put(stem,0x6c5941,x,y+h*.26,z,.13,h*.58,.13)
  put(shadow,0x666c50,x,y+.013,z,r*1.2,1,r)
  for(let i=0;i<3;i++){
   let a=i*2.4+random(),k=i===0?0:r*.58
   put(leaves,[0x658343,0x3d633e,0x486635,0x345237,0x597540][i],x+k*Math.cos(a),y+h*(i===0?.79:.58+random()*.1),z+k*Math.sin(a),r*.8,h*.23,r*.8,a)
  }
 }
 // Small timber portico faces the square. Details are interpretive.
 const angle=.76,station=(x,h,z,w,b,l,c)=>put(cube,c,6+x*Math.cos(angle)+z*Math.sin(angle),ground(6,6)+h,6-x*Math.sin(angle)+z*Math.cos(angle),w,b,l,angle)
 for(let x=-9;x<=9;x+=3){station(x,1.85,-3,.22,3.7,.22,0x513f32);station(x,2.05,-1,2.89,2.6,.2,0xf5e7c7);station(x,2,-1.15,2.15,1.77,.12,0x43565a);for(let j=-1;j<=1;j++)station(x+j*.67,2,-1.23,.07,1.82,.12,0x80583d)}
 station(0,3.58,-3,20,.24,.32,0x48372f);station(0,.21,0,22,.46,8,0xb4aa98)
 for(let j=0;j<14;j++)station(0,3.8+j*.16,0,22-j*.48,.25,9-j*.58,0x404950)
 // Front gable, timber beams and round attic window. Interpretive dimensions.
 const front=document.createElement('canvas');front.width=768;front.height=512
 const ct=front.getContext('2d')
 ct.fillStyle='#f0e5c5';ct.beginPath();ct.moveTo(0,260);ct.lineTo(384,0);ct.lineTo(768,260);ct.fill()
 ct.strokeStyle='#593a29';ct.lineWidth=30;ct.stroke()
 ct.fillStyle='#48382f';ct.fillRect(30,240,708,38);ct.fillRect(70,260,32,252);ct.fillRect(666,260,32,252)
 ct.beginPath();ct.arc(384,148,58,0,Math.PI*2);ct.fill();ct.fillStyle='#cec8a4';ct.fillRect(340,145,88,6);ct.fillRect(381,104,6,88)
 ct.fillStyle='#fcf8eb';ct.fillRect(218,253,332,104);ct.fillStyle='#154e8a';ct.font='bold 82px sans-serif';ct.textAlign='center';ct.fillText('日 南',384,334)
 const tex=new T.CanvasTexture(front);tex.colorSpace=T.SRGBColorSpace
 const fa=mesh(new T.PlaneGeometry(6,4),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,alphaTest:.5}))
 fa.rotation.y=angle+Math.PI;fa.position.set(6-4.85*Math.sin(angle),ground(6,6)+3.7,6-4.85*Math.cos(angle))
 for(const [g,list]of bunch){
  const inst=new T.InstancedMesh(g,flat(0xffffff),list.length)
  list.forEach(([matrix,c],i)=>{inst.setMatrixAt(i,matrix);inst.setColorAt(i,c)})
  inst.castShadow=g!==shadow
  inst.userData.clip=(eye,dir,radius,slope)=>{
   let n=0
   for(const [matrix,c] of list){
    const x=matrix.elements[12]-eye.x,z=matrix.elements[14]-eye.z,fwd=x*dir.x+z*dir.z
    if(fwd < -14||Math.abs(x*dir.z-z*dir.x)>Math.max(0,fwd)*slope+25||x*x+z*z>radius*radius)continue
    inst.setMatrixAt(n,matrix);inst.setColorAt(n++,c)
   }
   inst.count=n;inst.visible=n>0;inst.instanceMatrix.needsUpdate=true;inst.instanceColor.needsUpdate=true
  }
  inst.computeBoundingSphere()
  scene.add(inst)
 }
 return {at,dir,point,width,ground,rail,closest}
}
