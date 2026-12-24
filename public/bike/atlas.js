// Distances accumulate within each segment. Disconnected paths never gain a virtual connecting road.
window.atlas = function atlas(root, q) {
 const segments=q[6].filter(a=>a.length), line=segments.flat(), marks=Array.isArray(q[7])?q[7]:[];
 const min=Math.min,max=Math.max,clamp=(x,a,b)=>max(a,min(b,x)), dist=[];
 let total=0;
 for(const s of segments)s.forEach(([x,y],i)=>{
   if(i)total+=Math.hypot((x-s[i-1][0])*101500,(y-s[i-1][1])*111200);
   dist.push(total);
 });
 const xs=line.map(p=>p[0]),ys=line.map(p=>p[1]),zs=line.map(p=>p[2]).filter(Number.isFinite);
 const x0=(min(...xs)+max(...xs))/2,y0=(min(...ys)+max(...ys))/2,z0=(min(...zs)+max(...zs))/2||0;
 const xSpan=(max(...xs)-min(...xs))*101500,ySpan=(max(...ys)-min(...ys))*111200;
 const risk=q.alerts||[],grid=q.grid||window.bikeGrid||[];
 root.classList.add('rnAtlas');
 root.innerHTML=`<style>
 .rnAtlas{min-width:0;color:#183e35;font-size:14px;line-height:1.5}
 .rnAtlas .plot{background:#e7ebda;position:relative;overflow:hidden;border-radius:14px;height:clamp(245px,36vh,415px)}
 .rnAtlas canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
 .rnAtlas .marker{position:absolute;left:0;top:0;width:17px;height:17px;border:3px solid white;box-shadow:0 0 0 2px #183e35;border-radius:100%;background:#e3bb68;pointer-events:none}
 .rnAtlas .controls{display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin:5px 0}
 .rnAtlas button{min-width:44px;min-height:44px;font:inherit;font-weight:600;border-radius:10px;line-height:1.2;padding:6px 9px;color:#183e35;background:#fffef9;border:1px solid #bfcac1;cursor:pointer}
 .rnAtlas button:hover{background:#f4e9ca}
 .rnAtlas .tools{position:absolute;right:7px;top:7px;display:grid;gap:4px}
 .rnAtlas .tools button{font-size:21px;padding:0}
 .rnAtlas .tools button:last-child{font-size:14px}
 .rnAtlas .profile{width:100%;height:44px;position:relative;overflow:hidden}
 .rnAtlas input[type=range]{position:absolute;margin:0;inset:0;padding:0;border:0;width:100%;height:44px;min-width:0;accent-color:#183e35;background:transparent;cursor:pointer}
 .rnAtlas .legend{display:flex;justify-content:space-between;gap:5px;flex-wrap:wrap;font-size:13px;margin-top:5px}
 .rnAtlas .consent{font-size:13px;padding-bottom:5px}
 .rnAtlas [hidden]{display:none!important}
 .rnAtlas .notice{position:absolute;bottom:6px;left:6px;max-width:95%;border-radius:6px;background:#fffef9e8;font-size:12px;padding:2px 5px;pointer-events:none}
 .rnAtlas .notice:empty{display:none}
 </style>
 <div class="controls"><button data-id="play">播放預覽</button><button data-id="tilt" aria-pressed="false">立體地形</button><button data-id="photo" aria-pressed="false">打開空拍</button></div>
 <div class="consent">空拍圖由國土測繪中心提供，開啟後會傳送檢視區域。</div>
 <div class="plot"><canvas role="img" aria-label="路線地形圖，北方朝上"></canvas><div class="marker"></div>
 <div class="tools"><button data-id="plus" aria-label="放大地圖">＋</button><button data-id="minus" aria-label="縮小地圖">−</button><button data-id="fit">聚焦</button></div><div role="status" class="notice"></div></div>
 <div class="legend"><span>━ 騎乘路線</span>${risk.length?'<strong style="color:#ad3f2e">● 小心・曾有事故</strong>':''}<span>↑ 北</span></div>
 <div class="profile"><canvas aria-hidden="true"></canvas><input type="range" aria-label="沿線位置與海拔" value="0" min="0" max="1000"></div>
 <div class="legend"><span data-id="reading"></span><span data-id="place"></span></div>
 <div class="controls"><button data-id="gpx">下載 GPX</button><button data-id="geo">下載 GeoJSON</button><span role="status" data-id="result"></span></div>`;
 const sel=s=>root.querySelector(s),el=id=>sel('[data-id="'+id+'"]'),canvas=sel('.plot canvas'),slider=sel('input'),marker=sel('.marker');
 let w,h,g,scale,fraction=0,dx=0,dy=0,zoom=1,tilt=false,photo=false,disposed=false,playing=false,frame=0,paint=0;
 const tiles=new Map();
 function queue(){if(!disposed&&!paint)paint=requestAnimationFrame(()=>{paint=0;draw()})}
 function fit(){dx=dy=0;zoom=1;queue()}
 function ctx(c){
   const r=Math.min(2,devicePixelRatio||1),a=c.clientWidth,b=c.clientHeight;
   if(!a||!b)return null;
   c.width=Math.round(a*r);c.height=Math.round(b*r);
   let t=c.getContext('2d');t.scale(r,r);return t;
 }
 function zAt(x,y){
   let i=(x-120.46)/.003,j=(24.51-y)/.003,a=Math.floor(i),b=Math.floor(j);
   const mix=(s,t,k)=>(s??z0)*(1-k)+(t??z0)*k,row=m=>mix(grid[m]?.[a],grid[m]?.[a+1],i-a);
   return mix(row(b),row(b+1),j-b);
 }
 function project([x,y,z]){
   const v=tilt&&!photo;
   return [w/2+dx+(x-x0)*101500*scale,h/2+dy-(y-y0)*111200*scale*(v?.69:1)-(v?clamp(((z??zAt(x,y))-z0)*scale*3,-.14*h,.14*h):0)];
 }
 function terrain(){
   // Oblique mesh from the local DEM. Draw the far rows first.
   const step=clamp(scale*300/10,.035,30),s=.003/step;
   const x=x0-dx/scale/101500,y=y0+dy/scale/111200/(tilt?.69:1);
   const a=Math.ceil(w/scale/101500/s/2)+2,b=Math.ceil(h/scale/111200/s*(tilt?1:.5))+2;
   let prev;
   for(let j=-b;j<=b;j++){
     let row=[];
     for(let i=-a;i<=a;i++){
       let u=x+i*s,v=y-j*s,z=zAt(u,v),p=project([u,v,z]),k=row.length;
       row.push({p,z});
       if(!prev||!k)continue;
       let shade=clamp(87-z*.028+(prev[k-1].z-z)*step*.44,49,92);
       g.fillStyle=g.strokeStyle='hsl('+(98+z*.05)+' 22% '+shade+'%)';
       g.beginPath();for(let t of [prev[k-1],prev[k],row[k],row[k-1]])g.lineTo(...t.p);
       g.closePath();g.lineWidth=1;g.fill();g.stroke();
     }
     prev=row;
   }
 }
 function aerial(){
   const res=360*101500*scale,z=clamp(Math.ceil(Math.log2(res/256)),7,18),n=2**z;
   const tx=(x0+180)/360*n,ty=(1-Math.asinh(Math.tan(y0*Math.PI/180))/Math.PI)*n/2;
   const size=res/n,ox=w/2+dx-tx*size,oy=h/2+dy-ty*size;
   let loading=0,missing=0;
   for(let i=Math.floor(-ox/size);i<(w-ox)/size;i++)for(let j=Math.floor(-oy/size);j<(h-oy)/size;j++){
     let key=z+'/'+j+'/'+i,img=tiles.get(key);
     if(!img){
       img=new Image();img.referrerPolicy='no-referrer';tiles.set(key,img);
       img.onload=img.onerror=()=>{if(photo)queue()};
       img.src='https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/'+key;
     }
     if(!img.complete)loading++;
     else if(!img.naturalWidth||!img.naturalHeight)missing++;
     else g.drawImage(img,ox+i*size,oy+j*size,size+.6,size+.6);
   }
   while(tiles.size>max(96,(Math.ceil(w/size)+2)*(Math.ceil(h/size)+2)))tiles.delete(tiles.keys().next().value);
   sel('.notice').textContent='© 國土測繪中心'+(missing?' · 空拍未完整載入，缺圖處保留地形':loading?' · 載入中…':'');
 }
 function draw(){
   if(disposed)return;
   w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
   g=ctx(canvas);if(!g)return;
   scale=zoom*min(max(24,w-110)/max(140,xSpan),max(32,h-84)/max(140,ySpan*(tilt&&!photo?.69:1)));
   g.fillStyle='#e5eada';g.fillRect(0,0,w,h);
   if(grid.length)terrain();
   sel('.notice').textContent='';
   if(photo)try{aerial()}catch{photo=false;mode();fit();return}
   g.lineCap=g.lineJoin='round';
   for(let [color,size] of [['#fffef9',8],['#183e35',4]]){
     g.strokeStyle=color;g.lineWidth=size;
     for(const path of segments){g.beginPath();for(const p of path)g.lineTo(...project(p));g.stroke()}
   }
   function dot(p,c,r){g.beginPath();g.arc(...project(p),r,0,2*Math.PI);g.fillStyle=c;g.fill();g.strokeStyle='#fff';g.lineWidth=1.5;g.stroke()}
   for(const p of risk)dot(p,'#ad3f2e',4);
   const rects=[[w-57,0,w,151]],seen=new Set();
   if(photo)rects.push([0,h-30,140,h]);
   for(const p of risk){let [x,y]=project(p);rects.push([x-5,y-5,x+5,y+5])}
   g.font='bold 13px sans-serif';g.textBaseline='middle';
   let labels=marks.length?marks:[{name:q[3],coordinate:line[0]},{name:q[4],coordinate:line.at(-1)}];
   for(let a of labels){
     let p=a.route_coordinate||a.coordinate;if(!p||!a.name||seen.has(a.name))continue;
     let [x,y]=project(p);if(x<0||x>w||y<0||y>h)continue;
     seen.add(a.name);dot(p,'#183e35',4);
     let width=g.measureText(a.name).width+12;
     for(let [u,v] of [[x+7,y-11],[x-width-7,y-11],[x-width/2,y-30],[x-width/2,y+7]]){
       u=clamp(u,4,w-width-4);
       if(v<4||v>h-25||rects.some(([l,t,r,b])=>u<r&&u+width>l&&v<b&&v+22>t))continue;
       rects.push([u-3,v-3,u+width+3,v+25]);g.fillStyle='#fffef9e8';g.fillRect(u,v,width,22);g.fillStyle='#183e35';g.fillText(a.name,u+6,v+11);break;
     }
   }
   const c=sel('.profile canvas'),t=ctx(c);
   if(t&&zs.length){
     const low=min(...zs),range=max(1,max(...zs)-low);
     t.beginPath();t.moveTo(0,44);
     line.forEach((p,i)=>t.lineTo(dist[i]/(total||1)*c.clientWidth,40-((p[2]??low)-low)*33/range));
     t.lineTo(c.clientWidth,44);t.fillStyle='#ceddcb';t.fill();
   }
   seek(fraction);
 }
 function seek(f){
   fraction=clamp(Number(f)||0,0,1);slider.value=Math.round(1000*fraction);
   let m=total*fraction,i=dist.findIndex(d=>d>=m),a=line[max(0,i-1)],b=line[i]||a;
   let r=i>0?(m-dist[i-1])/(dist[i]-dist[i-1]||1):0;
   let p=a.map((v,k)=>v==null||b[k]==null?null:v+(b[k]-v)*r);
   if(scale){let [x,y]=project(p);marker.style.transform='translate('+(x-8.5)+'px,'+(y-8.5)+'px)'}
   let s=(m/1000).toFixed(2)+' 公里'+(Number.isFinite(p[2])?' · 海拔 '+Math.round(p[2])+' 公尺':'');
   el('reading').textContent=s;slider.setAttribute('aria-valuetext',s);
   let next=fraction===1?null:marks.find(k=>k.at_m>m+10);
   el('place').textContent=next?'往 '+next.name:'';
 }
 function stop(){playing=false;cancelAnimationFrame(frame);el('play').textContent='播放預覽'}
 el('play').onclick=()=>{
   if(playing)return stop();
   if(fraction>=1)seek(0);
   playing=true;el('play').textContent='暫停';let last=performance.now();
   function tick(t){
     if(!playing)return;
     seek(fraction+clamp(t-last,0,150)/35000);last=t;
     if(fraction>=1)stop();else frame=requestAnimationFrame(tick);
   }
   frame=requestAnimationFrame(tick);
 };
 slider.oninput=()=>{stop();seek(+slider.value/1000)};
 window.atlasSeek=f=>{stop();seek(f);fit()};
 function mode(){
   el('photo').textContent=photo?'回地形圖':'打開空拍';
   el('photo').setAttribute('aria-pressed',photo);
   el('tilt').hidden=photo;el('tilt').textContent=tilt?'平面地形':'立體地形';
   el('tilt').setAttribute('aria-pressed',tilt);
   try{sel('.consent').hidden=localStorage.getItem('rnPhotoOK')==='1'}catch{}
 }
 el('photo').onclick=()=>{photo=!photo;if(photo)try{localStorage.setItem('rnPhotoOK','1')}catch{}mode();fit()};
 el('tilt').onclick=()=>{tilt=!tilt;mode();fit()};
 el('fit').onclick=fit;
 for(const [id,m] of [['plus',1.45],['minus',1/1.45]])el(id).onclick=()=>{
   let z=clamp(zoom*m,.65,24);dx*=z/zoom;dy*=z/zoom;zoom=z;queue();
 };
 let pan;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pan=[e.clientX-dx,e.clientY-dy]};
 canvas.onpointermove=e=>{if(pan){dx=e.clientX-pan[0];dy=e.clientY-pan[1];queue()}};
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>pan=null;
 function download(ext){
   const gpx=ext==='gpx',blob=new Blob([gpx?
     '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Rinan Commons" xmlns="http://www.topografix.com/GPX/1/1"><trk>'+
     segments.map(s=>'<trkseg>'+s.map(([x,y,z])=>'<trkpt lon="'+x+'" lat="'+y+'">'+(Number.isFinite(z)?'<ele>'+z+'</ele>':'')+'</trkpt>').join('')+'</trkseg>').join('')+'</trk></gpx>':
     JSON.stringify({type:'Feature',properties:{name:q[1]},geometry:{type:'MultiLineString',coordinates:segments.map(s=>s.map(p=>p.slice(0,Number.isFinite(p[2])?3:2)))}})],{type:gpx?'application/gpx+xml':'application/geo+json'});
   let a=document.createElement('a');a.download=q[1]+'.'+ext;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   el('result').textContent=(gpx?'GPX':'GeoJSON')+' 已加到下載';
 }
 el('gpx').onclick=()=>download('gpx');el('geo').onclick=()=>download('geojson');
 const observer=new ResizeObserver(queue);observer.observe(canvas);
 mode();draw();
 return ()=>{disposed=true;stop();observer.disconnect();cancelAnimationFrame(paint);tiles.clear();delete window.atlasSeek};
};
