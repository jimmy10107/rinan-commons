window.tracks=(root,old)=>{
 if(root.dataset.started)return
 root.dataset.started='1'
 const logs=old.logs||[]
 root.innerHTML='<div class="card"><h2>記下今天的足跡</h2><p>只在這頁開著時記錄。離開前先結束並儲存。</p><div class="row"><button id="record">開始定位</button><button disabled id="stop">結束並儲存</button></div><label>匯入單段軌跡<input id="file" type="file" accept=".gpx,.json,.geojson"></label><p role="status"></p><canvas width="760" height="340" style="width:100%" aria-label="足跡分布，顏色越深表示越常經過"></canvas><div id="history"></div></div>'
 const $=s=>root.querySelector(s),note=t=>$('p[role]').textContent=t
 let watch=null,p=[]
 function render(){
 const canvas=$('canvas'),c=canvas.getContext('2d'),points=logs.flatMap(l=>l.p)
 canvas.hidden=!points.length
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
 for(const [a,b] of points){x=Math.min(x,a);X=Math.max(X,a);y=Math.min(y,b);Y=Math.max(Y,b)}
 const k=Math.min(730/((X-x)*.916||1e-6),310/(Y-y||1e-6))
 c.clearRect(0,0,760,340);c.strokeStyle='#ad3f2e77';c.lineWidth=5;c.lineJoin='round'
 $('#history').replaceChildren()
 for(const log of logs){c.beginPath();for(const [a,b] of log.p)c.lineTo(380+(a-(X+x)/2)*.916*k,170-(b-(Y+y)/2)*k);c.stroke()
 let a=document.createElement('a');a.textContent=log.name+'・下載軌跡';a.download='track.geojson';a.href=URL.createObjectURL(new Blob([JSON.stringify({type:'LineString',coordinates:log.p.map(v=>v.slice(0,2))})]));$('#history').append(a,document.createElement('br'))}
 }
 function keep(arr,name){
 if(!Array.isArray(arr)||arr.length<2||arr.length>30000||arr.some(a=>!Array.isArray(a)||!Number.isFinite(a[0])||!Number.isFinite(a[1])||Math.abs(a[0])>180||Math.abs(a[1])>90))return note('請提供 2 到 30000 點的單段軌跡。')
 logs.unshift({id:'U'+Date.now(),name,p:arr.map(([x,y,z])=>[x,y,Number.isFinite(z)?z:0])})
 try{localStorage.setItem('rinan-ride-02',JSON.stringify({...JSON.parse(localStorage.getItem('rinan-ride-02')||'{}'),logs}));note('已存到這台裝置。')}catch{note('儲存空間不足，請先下載。')}render()
 }
 $('#file').onchange=async e=>{let f=e.target.files[0];if(!f)return
 try{if(f.size>6000000)throw Error();let s=await f.text()
 if(s.trim().startsWith('<')){let xml=new DOMParser().parseFromString(s,'application/xml');if(xml.querySelectorAll('trkseg,rte').length!==1)throw Error();keep([...xml.querySelectorAll('trkpt,rtept')].map(t=>[parseFloat(t.getAttribute('lon')),parseFloat(t.getAttribute('lat'))]),f.name)}
 else{let j=JSON.parse(s);if(j.features?.length===1)j=j.features[0];j=j.geometry||j;keep(j.type==='LineString'?j.coordinates:j.type==='MultiLineString'&&j.coordinates.length===1?j.coordinates[0]:null,f.name)}}catch{note('請使用 6 MB 內的單段 GPX 或 GeoJSON。')}}
 function stop(){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;$('#record').disabled=false;$('#stop').disabled=true}
 $('#record').onclick=()=>{if(!navigator.geolocation)return note('這個瀏覽器無法定位。');p=[];$('#record').disabled=true;$('#stop').disabled=false
 watch=navigator.geolocation.watchPosition(({coords:v})=>{p.push([v.longitude,v.latitude,v.altitude]);note('已記錄 '+p.length+' 點');if(p.length>=30000)$('#stop').click()},()=>{stop();note('定位未成功，請檢查位置權限。')},{enableHighAccuracy:true})}
 $('#stop').onclick=()=>{stop();keep(p,new Date().toLocaleString('zh-TW'))};window.addEventListener('pagehide',stop);render()
}
