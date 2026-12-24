import * as T from '../three.webgpu.min.js'
// Street-facing material study. No signs, business identities or individual addresses.
function wallAtlas(){
 const a=document.createElement('canvas');a.width=1024;a.height=1024
 const c=a.getContext('2d')
 function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 box(0,0,1024,1024,'#f6f2e9')
 for(let k=0;k<4;k++){
  const x=k*256
  for(let j=0;j<5;j++){
   let y=j*200
   box(x,y,256,197,['#e5ded3','#c7ccc2','#e8d4c2','#ddd9ce'][k])
   for(let i=0;i<197;i+=10)box(x,y+i,256,1,'#65554f18')
   box(x,y+1,7,198,'#82786b66')
   if(j===4&&k%2===0){
    box(x+12,y+13,228,182,'#9f9c91')
    for(let i=0;i<180;i+=5)box(x+12,y+i+14,228,2,'#676257')
   }else{
    const h=j===4?169:91
    box(x+36,y+26,186,h+11,'#f8f4e9')
    box(x+40,y+30,178,h,'#384848')
    for(let u=0;u<4;u++){
     const win=c.createLinearGradient(0,y+28,0,y+30+h)
     win.addColorStop(0,'#293739');win.addColorStop(.52,['#617b81','#799190','#54696f'][(u+j+k)%3]);win.addColorStop(1,'#334044')
     box(x+43+u*44,y+33,41,h-6,win)
    }
    box(x+37,y+58,182,4,'#b6b7ad')
    box(x+30,y+35+h,198,8,'#7c817e')
    if(j!==4&&k!==2)for(let z=0;z<7;z++)box(x+48+z*26,y+89,2,46,'#bfc0b7')
   }
   const grad=c.createLinearGradient(0,y,0,y+54)
   grad.addColorStop(0,'#29272688');grad.addColorStop(1,'#29272600')
   box(x,y,256,54,grad)
   box(x,y,256,8,j===4?['#567269','#9b5943','#646e74','#61717b'][k]:'#9d9488')
  }
 }
 box(0,996,1024,28,'#6f7069')
 const texture=new T.CanvasTexture(a)
 texture.wrapS=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace
 return texture
}
const V=T.Vector3
export function styleTile(root,ground){
 const p=new V(),n=new V()
 let atlas
 root.traverse(o=>{
  if(!o.isMesh||o.material.map||!o.geometry.attributes.normal)return
  const g=o.geometry,a=g.attributes.position,normal=g.attributes.normal
  const uv=new Float32Array(a.count*2),color=new Float32Array(a.count*3),src=g.attributes.color
  for(let i=0;i<a.count;i++){
   p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
   n.fromBufferAttribute(normal,i).transformDirection(o.matrixWorld)
   const wall=Math.abs(n.y)<.18
   uv[2*i]=wall?(p.x*n.z-p.z*n.x)/17:.01
   uv[2*i+1]=wall?Math.min(.97,Math.max(.01,(p.y-ground(p.x,p.z)+.32)/17)):.992
   const shade=.83+.14*n.x+.15*n.z
   for(let j=0;j<3;j++)color[i*3+j]=wall?shade*(.58+.47*(src?.getComponent(i,j)??.7)):(src?.getComponent(i,j)??.8)
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(color,3))
  atlas??=wallAtlas()
  const prev=o.material
  o.material=new T.MeshLambertMaterial({vertexColors:true,map:atlas,side:prev.side})
  prev.dispose()
 })
}
// Merge rigid subparts, retaining the separate steering pivots.
export function batch(group){
 const positions=[],normals=[],colors=[],indices=[],q=new V()
 for(const m of group.children){
  if(!m.isMesh)return
  m.updateMatrix()
  const g=m.geometry,a=g.attributes.position,n=g.attributes.normal,offset=positions.length/3
  const matrix=new T.Matrix3().getNormalMatrix(m.matrix)
  for(let i=0;i<a.count;i++){
   positions.push(...q.fromBufferAttribute(a,i).applyMatrix4(m.matrix))
   normals.push(...q.fromBufferAttribute(n,i).applyNormalMatrix(matrix))
   colors.push(...m.material.color)
  }
  if(g.index)for(const i of g.index.array)indices.push(i+offset)
  else for(let i=0;i<a.count;i++)indices.push(i+offset)
 }
 if(!indices.length)return
 const g=new T.BufferGeometry()
 for(const [name,arr]of Object.entries({position:positions,normal:normals,color:colors}))g.setAttribute(name,new T.Float32BufferAttribute(arr,3))
 g.setIndex(indices);group.clear();group.add(new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true})))
}
export function skyTexture(){
 const cv=document.createElement('canvas');cv.width=1024;cv.height=512
 const ctx=cv.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,268)
 grad.addColorStop(0,'#366887');grad.addColorStop(.57,'#529ad4');grad.addColorStop(.92,'#c7dfef');grad.addColorStop(1,'#fff4dc')
 ctx.fillStyle=grad;ctx.fillRect(0,0,1024,512)
 let seed=3904;const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let k=0;k<32;k++){
  const x=rand()*1024,y=130+rand()*111,s=(260-y)*.45
  for(let j=0;j<38;j++){
   const a=x+(rand()-.5)*s*4,b=y+rand()*s*.25,r=s*(rand()*.45+.18)
   const c=ctx.createRadialGradient(a,b,0,a,b,r);c.addColorStop(0,'#fffaf3a2');c.addColorStop(1,'#fffffe00')
   ctx.save();ctx.translate(a,b);ctx.scale(1,.52);ctx.translate(-a,-b);ctx.fillStyle=c;ctx.fillRect(a-r,b-r,2*r,2*r);ctx.restore()
  }
 }
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping
 return t
}
// Cull triangles in spatial bins. The GLB stays in memory for the current session only.
export function bins(o){
 const g=o.geometry,a=g.attributes.position,idx=g.index
 if(!idx||idx.count<450)return
 const cells=new Map(),p=new V(),pos=[]
 for(let i=0;i<a.count;i++)pos.push(p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).clone())
 for(let i=0;i<idx.count;i+=3){
  const j=idx.getX(i),k=idx.getX(i+1),l=idx.getX(i+2)
  const ix=Math.floor(pos[j].x/40),iz=Math.floor(pos[j].z/40),id=ix*4096+iz
  if(!cells.has(id))cells.set(id,{list:[],x:ix*40+20,z:iz*40+20,r:30})
  const cell=cells.get(id)
  cell.list.push(j,k,l)
  for(const q of [pos[k],pos[l]])cell.r=Math.max(cell.r,Math.hypot(q.x-cell.x,q.z-cell.z))
 }
 o.userData.clip=(eye,dir,radius,slope)=>{
  let n=0
  for(const c of cells.values()){
   const x=c.x-eye.x,z=c.z-eye.z,fwd=x*dir.x+z*dir.z
   if(fwd < -c.r||Math.abs(x*dir.z-z*dir.x)>Math.max(0,fwd)*slope+c.r*2||Math.hypot(x,z)>radius+c.r)continue
   idx.array.set(c.list,n);n+=c.list.length
  }
  idx.needsUpdate=true;g.setDrawRange(0,n);o.visible=n>0
 }
}
