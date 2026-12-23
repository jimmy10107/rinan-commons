'use strict'
let pts,ways,adj,bins=new Map(),init
const sq=(x,y)=>x*x+y*y, distance=(a,b)=>Math.sqrt(sq((a[0]-b[0])*1.015,(a[1]-b[1])*1.112))
const code=(x,y)=>Math.floor(x/250)*100000+Math.floor(y/250)
async function start(){
 let r=await fetch('roads.bin?v=261222')
 if(!r.ok)throw Error('路網暫時無法讀取')
 ;[pts,ways]=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
 let sizes=new Uint32Array(pts.length+1)
 for(let [,,dir,way] of ways)for(let j=1;j<way.length;j++){if(dir>=0)sizes[way[j-1]+1]+=4;if(dir<=0)sizes[way[j]+1]+=4}
 for(let j=1;j<sizes.length;j++)sizes[j]+=sizes[j-1]
 let data=new Float32Array(sizes.at(-1)),offset=sizes.slice()
 function push(a,b,d,t,s){let i=offset[a];data[i]=b;data[i+1]=d;data[i+2]=t;data[i+3]=s;offset[a]+=4}
 adj=i=>data.subarray(sizes[i],offset[i])
 for(let i=0;i<pts.length;i++){
  const p=pts[i],k=code(...p)
  if(!bins.has(k))bins.set(k,[])
  bins.get(k).push(i)
 }
 for(let [type,sf,dir,way] of ways)for(let j=1;j<way.length;j++){
  let a=way[j-1],b=way[j],d=distance(pts[a],pts[b])
  if(!d||d>1500)continue
  if(dir>=0)push(a,b,d,type,sf)
  if(dir<=0)push(b,a,d,type,sf)
 }
 ways=null
}
function nearest(p,need=true){
 let a=[p[0]*1e5,p[1]*1e5],k=code(...a),best=1e6,id=-1
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let i of bins.get(k+100000*x+y)||[]){
 if(need&&!adj(i).length)continue
 let d=distance(pts[i],a);if(d<best){best=d;id=i}
 }
 return [id,best]
}
function route(from,to,pref){
 let [s,ds]=nearest(from),[end,de]=nearest(to)
 if(s<0||end<0||Math.max(ds,de)>180)throw Error('端點離可用路網超過 180 公尺，請靠近道路重選。')
 if(s===end)throw Error('兩點對應同一路口，請拉開距離。')
 let costs=new Float64Array(pts.length).fill(Infinity),prev=new Int32Array(pts.length).fill(-1),done=new Uint8Array(pts.length),deck=[[0,s]],attrs=[]
 costs[s]=0
 while(deck.length){
  let [,u]=deck[0],last=deck.pop()
  if(deck.length){
   let i=0
   while(2*i+1<deck.length){let c=2*i+1;if(c+1<deck.length&&deck[c+1][0]<deck[c][0])c++
    if(deck[c][0]>=last[0])break;deck[i]=deck[c];i=c}
   deck[i]=last
  }
  if(done[u])continue
  if(u===end)break
  done[u]=1
  let links=adj(u)
  for(let j=0;j<links.length;j+=4){
   let v=links[j],d=links[j+1],t=links[j+2],sf=links[j+3]
   if(done[v])continue
   let cost=costs[u]+d*(pref===0?1:([1,1.2,1.4,2.1,4.8][t]+(sf===2?1.2:0)+(pref===2&&t!==0?2:0)))+(pref?pts[v][2]*20:0)
   if(cost>=costs[v])continue
   prev[v]=u;costs[v]=cost;attrs[v]=[t,sf]
   let i=deck.length,priority=cost+distance(pts[v],pts[end])
   while(i&&deck[(i-1)>>1][0]>priority){deck[i]=deck[(i-1)>>1];i=(i-1)>>1}
   deck[i]=[priority,v]
  }
 }
 if(prev[end]<0)throw Error('未找到可連續通行的候選路網，請更換端點或移除途經點。')
 let path=[]
 for(let v=end;v>=0;v=prev[v])path.push([pts[v][0]/1e5,pts[v][1]/1e5,...(attrs[v]||[0,0]),pts[v][2]])
 return {path:path.reverse(),snap:[Math.round(ds),Math.round(de)]}
}
function classify(line){
 let stats=[0,0,0,0,0,0],sf=[0,0,0],signals=new Set(),segments=[]
 for(let i=1;i<line.length;i++){
  let a=line[i-1],b=line[i],d=distance(a,b)*1e5,n=Math.min(200,Math.max(1,Math.ceil(d/32)))
  for(let j=0;j<n;j++){
   let f=(j+.5)/n,[u,gap]=nearest([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],false),type=5,surf=0
   if(u>=0&&gap<55){
    let links=adj(u),best=24
    if(pts[u][2]&&gap<23)signals.add(u)
    for(let k=0;k<links.length;k+=4){
     let A=pts[u],B=pts[links[k]],dx=B[0]-A[0],dy=B[1]-A[1],x=(a[0]+(b[0]-a[0])*f)*1e5-A[0],y=(a[1]+(b[1]-a[1])*f)*1e5-A[1],m=Math.min(1,Math.max(0,(x*dx+y*dy)/sq(dx,dy)))
     let ds=Math.hypot(x-m*dx,y-m*dy)+Math.abs(dx*(b[1]-a[1])-dy*(b[0]-a[0]))/(Math.hypot(dx,dy)*Math.hypot(b[0]-a[0],b[1]-a[1])||1)*16
     if(ds<best){best=ds;type=links[k+2];surf=links[k+3]}
    }
   }
   stats[type]+=d/n;sf[surf]+=d/n
  }
 }
 return {stats,sf,signals:signals.size}
}
onmessage=async e=>{let {id,action,line,pref}=e.data
 try{await(init??=start())
 if(action==='route'){
  let a=route(line[0],line[1],pref)
  if(line.length===3){let b=route(line[1],line[2],pref);a.path.push(...b.path.slice(1));a.snap.push(b.snap[1])}
  postMessage({id,...a})
 }else postMessage({id,...classify(line)})
 }catch(err){if(!adj)init=null;postMessage({id,error:err.message})}}
