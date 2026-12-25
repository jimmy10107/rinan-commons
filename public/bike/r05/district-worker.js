// Read only the public Taichung 3D Tiles 1.1 index. No tileset is persisted.
onmessage=async({data:url})=>{
 try{
  const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'})
  if(!res.ok)throw Error()
  const data=await res.json(),items=[]
  function walk(t,level){
   const [x,y,z,r]=t.boundingVolume.sphere
   if(r<.5||Math.hypot(x+2963665,y-5000600,z-2616504)>12500+r)return
   if(level<8&&t.children?.length){for(const child of t.children)walk(child,level+1);return}
   for(const {uri} of t.contents||[t.content].filter(Boolean)){
    if(/^[0-9_]+\.glb$/.test(uri))items.push({uri,x,y,z,r})
   }
  }
  walk(data.root,0)
  postMessage(items)
 }catch{postMessage(null)}
}
