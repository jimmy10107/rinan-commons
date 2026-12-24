/* Geographic overview of the same route segments used by the ride pages.
   Distances are for display only, using a local equirectangular projection. */
window.cityMap=function cityMap(root,allRoutes,onSelect){
 const {min,max,round,hypot}=Math,clamp=(n,a,b)=>max(a,min(b,n))
 const ink='#183E35',brick='#AD3F2E',gold='#E3BB68',paper='#F6F5EF'
 const project=([x,y])=>[(x-120.46)*101500,(24.51-y)*111200]
 const routes=new Map(allRoutes.filter(r=>r.traces?.length).map(r=>[r.slug,{...r,paths:r.traces.map(l=>l.map(project))}]))
 const labels=[]
 // Derive a representative point for single-district routes only. The median
 // keeps a long outlying cycleway from displacing a town's label.
 const towns=new Map()
 for(const r of routes.values()){
   if(r.areas?.length!==1)continue
   const name=r.areas[0],samples=towns.get(name)||[]
   for(const path of r.paths)if(path.length)samples.push(path[Math.floor(path.length/2)])
   towns.set(name,samples)
 }
 for(const [name,a] of towns)if(a.length){
   const med=k=>a.map(v=>v[k]).sort((a,b)=>a-b)[Math.floor(a.length/2)]
   const x=med(0),y=med(1),d=p=>hypot(p[0]-x,p[1]-y)
   labels.push({name,p:a.reduce((p,q)=>d(p)<d(q)?p:q),weight:a.length})
 }
 labels.sort((a,b)=>b.weight-a.weight)
 root.innerHTML=`<style>
 .tcGeo{font:14px/1.45 "Noto Sans TC",sans-serif;min-width:0;color:#183e35;border:1px solid #c9d4c8;border-radius:17px;overflow:hidden;background:#fffefa;container-type:inline-size}
 .tcGeo .tcChart{position:relative;height:460px;background:#e9ecde;overflow:hidden}
 .tcGeo canvas{display:block;width:100%;height:100%;cursor:grab;touch-action:none}
 .tcGeo canvas:focus-visible{outline-offset:-4px}
 .tcGeo canvas:active{cursor:grabbing}
 .tcGeo .tcCtrl{position:absolute;top:10px;right:10px;display:grid;gap:4px}
 .tcGeo button{display:grid;place-items:center;margin:0;font-size:22px;line-height:1;min-height:44px;min-width:44px;padding:0;width:44px;height:44px;border:1px solid #c4cfc0;border-radius:13px;background:#fffefaef;color:#183e35;box-shadow:0 1px 5px #183e3512}
 .tcGeo button:hover{background:#fff}
 .tcGeo .tcCtrl svg{width:21px;height:21px}
 .tcGeo .tcNote{display:flex;align-items:center;gap:12px;padding:0 14px;min-height:50px;border-top:1px solid #c9d4c8}
 .tcGeo .tcNote>span{flex-shrink:0;display:flex;align-items:center;gap:5px}
 .tcGeo .tcNote>span::before{content:"";width:18px;border-top:3px solid #183e35;border-radius:9px}
 .tcGeo .tcNote>span.tcTarget:before{border-color:#ad3f2e}
 .tcGeo .tcNote>div{flex:1;text-align:right;min-width:0;font-size:13px}
 .tcGeo .tcNote a{display:block;line-height:44px;color:#ad3f2e;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .tcGeo .tcNote a[hidden],.tcGeo .tcNote>span[hidden]{display:none}
 .tcGeo .tcTip{pointer-events:none;position:absolute;max-width:calc(100% - 80px);font-size:14px;background:#183e35;color:white;bottom:10px;right:10px;padding:8px 12px;border-radius:8px}
 @media(max-width:640px){.tcGeo .tcChart{height:300px}}
 @container(max-width:425px){.tcGeo .tcChart{height:300px}.tcGeo .tcNote{padding:0 9px;gap:8px;font-size:13px}.tcGeo .tcNote>span::before{width:12px}}
 </style><div class="tcGeo">
 <div class="tcChart"><canvas tabindex="0" role="img" aria-label="臺中自行車路線分布，北方朝上。可拖動，使用加減鍵縮放，左右鍵依序預覽，按 Enter 選取。"></canvas>
 <div class="tcCtrl"><button type="button" aria-label="放大路網">＋</button><button type="button" aria-label="縮小路網">−</button>
 <button type="button" aria-label="顯示全部符合路線" title="顯示全部符合路線"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="3"/></svg></button></div>
 <div class="tcTip" hidden></div></div>
 <div class="tcNote"><span class="tcTotal"></span><span class="tcTarget" hidden>已選</span><div aria-live="polite"><span></span><a hidden></a></div></div></div>`
 const $=s=>root.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),buttons=root.querySelectorAll('.tcCtrl button'),tip=$('.tcTip'),title=$('.tcNote div span'),link=$('.tcNote a')
 // Shared 0.003 degree elevation grid. A missing elevation sample does not
 // imply water or a road. No artificial coastlines or district boundaries.
 const grid=window.bikeGrid,topo=document.createElement('canvas')
 if(grid?.[0]?.length){
   const w=topo.width=grid[0].length,h=topo.height=grid.length,c=topo.getContext('2d'),image=c.createImageData(w,h)
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
     const z=max(0,grid[j][i]||0),n=clamp(Math.sqrt(z/920),0,1)
     const slope=clamp((z-(grid[j-1]?.[i-1]||z))*.26,-26,26)
     const k=(j*w+i)*4
     image.data.set([240-63*n-slope,240-40*n-slope,221-39*n-slope,round(245*min(1,i/9,j/9,(w-i-1)/9,(h-j-1)/9))],k)
   }
   c.putImageData(image,0,0)
 }
 let w=0,h=0,focus='',hover='',view=[...routes.values()],cx=0,cy=0,scale=1,minimum=1,frame=0,disposed=false
 const pix=([x,y])=>[w/2+(x-cx)*scale,h/2+(y-cy)*scale]
 const bounds=rows=>{
   let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
   for(const row of rows)for(const path of row.paths)for(const [x,y] of path){l=min(l,x);r=max(r,x);t=min(t,y);b=max(b,y)}
   return Number.isFinite(l)?[l,t,r,b]:[0,0,42000,56000]
 }
 const initial=bounds(view)
 const fitScale=([l,t,r,b])=>max(.0002,min((w-91)/max(340,r-l),(h-54)/max(340,b-t)))
 function fit(selected){
   const box=bounds(selected?[selected]:view),[l,t,r,b]=box
   minimum=fitScale(initial)*.82;scale=clamp(fitScale(box),minimum,1.2)
   cx=(l+r)/2+18/scale;cy=(t+b)/2
   preview('');queue()
 }
 function preview(id){
   if(hover===id)return
   hover=id;tip.hidden=!id
   tip.textContent=id?routes.get(id).name:''
   queue()
 }
 function update(filteredRoutes,focusSlug){
   view=filteredRoutes.map(r=>routes.get(r.slug)).filter(Boolean)
   const r=view.find(r=>r.slug===focusSlug)
   focus=r?.slug||''
   $('.tcTotal').textContent=view.length+' 條路線'
   $('.tcTarget').hidden=!r
   link.hidden=!r
   title.textContent=r?'':(view.length?'點路線看詳情':'試試調整條件')
   if(r){link.href='/bike/'+r.slug;link.textContent=r.name+' ›';link.title=r.name}
   fit(r)
 }
 function resize(){
   const box=canvas.getBoundingClientRect()
   if(!box.width||!box.height)return
   const dpr=clamp(devicePixelRatio||1,1,2)
   w=round(box.width);h=round(box.height)
   canvas.width=round(w*dpr);canvas.height=round(h*dpr)
   ctx.setTransform(dpr,0,0,dpr,0,0)
   fit(routes.get(focus))
 }
 function queue(){if(!frame&&!disposed)frame=requestAnimationFrame(draw)}
 function draw(){
   frame=0;if(!w||!h)return
   const c=ctx
   c.fillStyle='#f0f0dd';c.fillRect(0,0,w,h)
   if(grid?.length){
     const sx=304.5*scale,sy=333.6*scale,[x,y]=pix([0,0])
     c.drawImage(topo,x-sx/2,y-sy/2,topo.width*sx,topo.height*sy)
   }
   const step=10**Math.floor(Math.log10(90/scale)),size=[1,2,5,10].map(i=>step*i).filter(x=>x*scale<=90).at(-1)||step,unit=size*scale
   c.lineWidth=1;c.strokeStyle='#183e3510';c.beginPath()
   const [x0,y0]=pix([0,0])
   for(let x=x0%unit;x<w;x+=unit){c.moveTo(x,0);c.lineTo(x,h)}
   for(let y=y0%unit;y<h;y+=unit){c.moveTo(0,y);c.lineTo(w,y)}
   c.stroke()
   if(!view.length){
     c.textAlign='center';c.font='600 16px sans-serif';c.fillStyle=ink;c.fillText('沒有符合條件的路線',w/2,h/2);return
   }
   c.lineCap='round';c.lineJoin='round'
   function path(rows){
     c.beginPath()
     for(const route of rows)for(const line of route.paths)for(let i=0;i<line.length;i++){
       const [x,y]=pix(line[i]);if(!i)c.moveTo(x,y);else c.lineTo(x,y)
     }
   }
   const stroke=(color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke()}
   path(view);stroke('#fffefab5',4.5);stroke(focus?'#54796eaa':'#24574c',w<420?1.9:2.4)
   if(hover&&hover!==focus){path([routes.get(hover)]);stroke('#fffbef',7);stroke('#a86f10',4)}
   if(focus){
     const r=routes.get(focus);path([r]);stroke('#fffefa',8);stroke(brick,4)
     const start=r.paths[0]?.[0]
     if(start){c.beginPath();c.arc(...pix(start),5,0,2*Math.PI);c.fillStyle=gold;c.fill();stroke(ink,2)}
   }
   // Marker labels are positioned on nearby empty space. Keep route targets
   // visible, and at high zoom use the selected route's local context.
   const rects=[[w-64,0,w,161],[0,h-37,112,h],[0,0,49,43]]
   const busy=(x,y,r,b)=>rects.some(([l,t,a,d])=>x<a&&r>l&&y<d&&b>t)
   c.textAlign='center';c.font='600 13px "Noto Sans TC",sans-serif'
   const highlight=routes.get(focus),occupied=[]
   for(const r of view)for(const path of r.paths)for(let i=0;i<path.length;i+=3){
     const [x,y]=pix(path[i])
     if(x>=0&&x<=w&&y>=0&&y<=h)occupied.push([x,y])
   }
   for(const label of labels){
     const [x,y]=pix(label.p)
     if(x<0||x>w||y<0||y>h)continue
     const text=label.name.replace(/區$/,''),rx=c.measureText(text).width/2+4
     for(const [u,v] of [[x+rx+7,y],[x-rx-7,y],[x,y-18],[x,y+18],[x+rx+6,y+16],[x-rx-6,y-16]]){
       if(u-rx<5||u+rx>w-5||v<14||v>h-13||busy(u-rx,v-10,u+rx,v+10))continue
       if(highlight&&nearest(u,v,[highlight],rx))continue
       if(occupied.some(([a,b])=>Math.abs(u-a)<rx-5&&Math.abs(v-b)<5))continue
       rects.push([u-rx-7,v-14,u+rx+7,v+14])
       c.lineWidth=3.8;c.strokeStyle=paper;c.strokeText(text,u,v+4)
       c.fillStyle='#264c45';c.fillText(text,u,v+4);break
     }
   }
   c.fillStyle=ink;c.beginPath();c.moveTo(24,10);c.lineTo(30,28);c.lineTo(24,25);c.lineTo(18,28);c.closePath();c.fill()
   c.font='600 12px sans-serif';c.fillText('北',24,42)
   c.beginPath();c.moveTo(14,h-17);c.lineTo(14,h-12);c.lineTo(14+unit,h-12);c.lineTo(14+unit,h-17);stroke(paper,5);stroke(ink,1.5)
   c.textAlign='left';const text=size>=1000?(size/1000)+' 公里':size+' 公尺'
   c.strokeStyle=paper;c.lineWidth=4;c.strokeText(text,14,h-21);c.fillText(text,14,h-21)
 }
 function nearest(x,y,rows,range){
   const u=(x-w/2)/scale+cx,v=(y-h/2)/scale+cy
   let least=(range/scale)**2,hit=''
   for(const r of rows)for(const path of r.paths)for(let i=1;i<path.length;i++){
     const [a,b]=path[i-1],dx=path[i][0]-a,dy=path[i][1]-b
     const t=clamp(((u-a)*dx+(v-b)*dy)/(dx*dx+dy*dy||1),0,1)
     const d=(u-a-dx*t)**2+(v-b-dy*t)**2
     if(d<least){least=d;hit=r.slug}
   }
   return hit
 }
 function zoom(r,x=w/2,y=h/2){
   const next=clamp(scale*r,minimum,1.2)
   cx+=(x-w/2)*(1/scale-1/next);cy+=(y-h/2)*(1/scale-1/next);scale=next;preview('');queue()
 }
 function select(id){
   if(!id)return
   update(view,id)
   onSelect?.(id)
 }
 buttons[0].onclick=()=>zoom(1.6)
 buttons[1].onclick=()=>zoom(1/1.6)
 buttons[2].onclick=()=>fit()
 const touches=new Map(),xy=e=>{const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
 const gap=()=>{const [[a,b],[x,y]]=[...touches.values()];return max(2,hypot(x-a,y-b))}
 let drag=false,origin
 canvas.onpointerdown=e=>{
   const p=xy(e);canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,p);origin=p;drag=touches.size>1;preview('')
 }
 canvas.onpointermove=e=>{
   const [x,y]=xy(e),prev=touches.get(e.pointerId)
   if(!prev){
     if(e.pointerType==='mouse')preview(nearest(x,y,view,7));return
   }
   const oldGap=touches.size===2?gap():0;touches.set(e.pointerId,[x,y])
   if(oldGap){zoom(gap()/oldGap,x,y);return}
   if(!drag&&hypot(x-origin[0],y-origin[1])>6)drag=true
   if(drag){cx-=(x-prev[0])/scale;cy-=(y-prev[1])/scale;queue()}
 }
 canvas.onpointerup=e=>{
   if(!touches.delete(e.pointerId)||drag)return
   const position=xy(e);select((focus&&nearest(...position,[routes.get(focus)],4))||nearest(...position,view,e.pointerType==='mouse'?10:18))
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>touches.delete(e.pointerId)
 canvas.onpointerleave=()=>preview('')
 canvas.onkeydown=e=>{
   if(!view.length)return
   if(e.key==='+'||e.key==='=')zoom(1.6)
   else if(e.key==='-')zoom(1/1.6)
   else if(e.key==='Home')fit()
   else if(e.key==='Enter')select(hover||focus)
   else if(['ArrowRight','ArrowLeft'].includes(e.key)){
     const i=view.findIndex(r=>r.slug===(hover||focus)),step=e.key==='ArrowRight'?1:-1
     preview(view[i<0?0:(i+step+view.length)%view.length].slug)
   }else return
   e.preventDefault()
 }
 const observer=new ResizeObserver(resize)
 observer.observe(canvas);resize();update(allRoutes,'')
 return {update,destroy(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();touches.clear();if(root.contains(canvas))root.replaceChildren()}}
}
