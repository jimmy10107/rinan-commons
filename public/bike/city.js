window.city=async function({catalog,route,mins,km,esc,chip,add,blocked,read,save,load,json,main,toast,cityTools,selected,choose,getSpeed,setSpeed}){
 const $=s=>main.querySelector(s), rows=catalog.filter(x=>!x.local)
 const areas=[...new Set(rows.flatMap(x=>x.areas))].sort(new Intl.Collator('zh-TW').compare)
 const url=new URL(location.href),params=url.searchParams
 let map=null,onlyFav=params.get('stars')==='1',focus=route(params.get('focus'))?.local===false?params.get('focus'):selected
 const options=(a,b='')=>a.map(x=>'<option value="'+esc(x)+'">'+esc(x)+b+'</option>').join('')
 main.classList.add('cityPage')
 main.innerHTML=`<div class="cityHeading"><div><h1>騎進臺中</h1><p>點地圖選線，或搜尋路名、地點。</p></div><button id="openKit" class="btn">進階工具 ↓</button></div>
 <div class="cityFilters">
 <input id="word" type="search" aria-label="搜尋路線、起點或終點" placeholder="搜尋路線或地點，例如后豐" maxlength="60">
 <select id="district" aria-label="行政區"><option value="">全部地區</option>${options(areas)}<option value="?">未列行政區</option></select>
 <select id="time" aria-label="可用時間"><option value="">時間不限</option>${options([30,45,60,90,120,180,240],' 分內')}</select>
 <button id="moreFilters" aria-controls="moreOptions" aria-expanded="false">篩選 ＋</button>
 <button id="resetFilters">清除</button></div>
 <div id="moreOptions" hidden><div class="row"><label>里程<select id="length"><option value="">不限</option><option value="s">未滿 5 公里</option><option value="m">5 至 15 公里</option><option value="l">超過 15 公里</option></select></label>
 <label>速度<select id="speed"><option value="12">慢慢騎 12 km/h</option><option value="16">一般 16 km/h</option></select></label>
 <label>軌跡<select id="format"><option value="">全部</option><option value="1">單段</option><option value="2">多段</option></select></label>
 <button id="favFilter">只看收藏</button></div><small>估時依登錄里程加上 10 分鐘休息，多段路線請先確認銜接方式。</small></div>
 <div class="cityColumns">
 <section class="mapCol"><div id="mapBody"><div id="cityMap">正在載入全市路線…</div><div id="pick" aria-live="polite"></div></div>
 <details id="cityKit"><summary>進階工具</summary><small id="toolFor"></small><div class="kitLinks"></div></details></section>
 <section class="results"><div class="resultBar"><h2 id="found" aria-live="polite"></h2><button id="mapToggle" aria-controls="mapBody" aria-expanded="true">收地圖</button><select id="order" aria-label="排序"><option value="">原始順序</option><option value="short">由短到長</option><option value="long">由長到短</option><option value="az">依名稱</option></select></div>
 <div id="cityList"></div><a href="#content">回到地圖與篩選 ↑</a></section></div>`
 $('#cityKit').open=innerWidth>900
 $('#openKit').onclick=()=>{$('#cityKit').open=true;$('#cityKit').scrollIntoView({block:'center'});$('#cityKit summary').focus({preventScroll:true})}
 const ids=['district','time','length','format','order','word']
 for(let id of ids){const x=$('#'+id),v=params.get(id)||'';if(id==='word'||[...x.options].some(o=>o.value===v))x.value=v.slice(0,60)}
 $('#speed').value=getSpeed()
 function expand(open){$('#moreOptions').hidden=!open;$('#moreFilters').setAttribute('aria-expanded',open);$('#moreFilters').textContent=open?'篩選 −':'篩選 ＋'}
 expand(onlyFav||!!$('#length').value||!!$('#format').value)
 $('#moreFilters').onclick=()=>expand($('#moreOptions').hidden)
 const distance=r=>km(r)+' 公里 · 約 '+mins(r)+' 分'
 const outline=r=>'<svg viewBox="-6 -6 112 112" aria-hidden="true">'+r.sketch.map(a=>'<polyline stroke="currentColor" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" points="'+a.join(' ')+'"/>').join('')+'</svg>'
 const normalize=s=>s.trim().replaceAll('台','臺').toLowerCase()
 const district=r=>esc(r.areas.join('、')||'未列行政區')
 const item=r=>`<article class="cityItem" id="row-${r.slug}"><div class="citySummary">${outline(r)}<div><small>${district(r)}${r.parts.length>1?' · '+r.parts.length+' 段':''}</small><h3><a href="/bike/${r.slug}">${esc(r.name)} ›</a></h3><span>${distance(r)}</span></div></div>
 <p>${esc(r.start)} → ${esc(r.end)}</p>
 ${blocked(r)?'<strong class="warn">你曾回報封路，請改選其他路線</strong>':''}
 <div class="row"><button data-focus="${r.slug}">看地圖</button>${add(r)}${chip(r)}</div></article>`
 let visible=[]
 function sync(){
   for(const id of ids){let v=$('#'+id).value;v?params.set(id,v):params.delete(id)}
   onlyFav?params.set('stars','1'):params.delete('stars')
   focus?params.set('focus',focus):params.delete('focus')
   history.replaceState(null,'',url);save('cityFilter',url.search)
 }
 function highlight(){
   const r=visible.find(x=>x.slug===focus)
   for(const b of main.querySelectorAll('[data-focus]')){
     let on=b.dataset.focus===r?.slug
     b.setAttribute('aria-pressed',on);b.textContent=on?'✓ 已選':'看地圖';b.closest('article').classList.toggle('picked',on)
   }
   $('#pick').innerHTML=r?`<div class="activeRide"><div><strong>${esc(r.name)}</strong><br>${distance(r)}</div><a class="btn primary" href="/bike/${r.slug}">看路線 ›</a></div>`:''
   const target=r||visible.find(v=>v.slug==='tc-1220')||visible[0]
   $('#toolFor').textContent=target?(r?'已選 ':'先以 ')+target.name+(r?'':' 開啟，可再換路線'):'請調整篩選條件'
   $('.kitLinks').innerHTML=(target?[['規劃路線','plan'],['沿途與定位',8],['風雨與借車','weather'],['分段地圖',0],['行前篩選',5],['約人與點名',1],['足跡與匯入',2],['探險與回報',3],['騎後回顧',6],['事故與延誤',7]].map(([t,v])=>'<a href="'+cityTools(target,v)+'">'+t+' ↗</a>').join(''):'')
   map?.update(visible,r?.slug||'')
   sync()
 }
 function toggleMap(open){
   $('#mapBody').hidden=!open
   $('#mapToggle').textContent=open?'收地圖':'開地圖'
   $('#mapToggle').setAttribute('aria-expanded',open)
   if(open)map?.update(visible,focus)
 }
 $('#mapToggle').onclick=()=>{const open=$('#mapBody').hidden;toggleMap(open);if(open)$('#mapBody').scrollIntoView({block:'start'})}
 function pick(slug,fromList=false){
   if(!visible.some(x=>x.slug===slug))return
   focus=slug;choose(slug)
   if($('#mapBody').hidden)toggleMap(true)
   highlight()
   if(fromList)$('#mapBody').scrollIntoView({block:'nearest'})
   if(!fromList&&innerWidth>900)$('#row-'+slug)?.scrollIntoView({block:'center'})
 }
 $('#cityList').onclick=e=>{let s=e.target.dataset.focus;if(s)pick(s,true)}
 function render(){
   const [area,time,length,format,order,word]=ids.map(id=>$('#'+id).value)
   setSpeed(+$('#speed').value)
   const favs=new Set(read('bikeFav',read('rinan-ride-02',{}).fav||[]))
   visible=rows.filter(r=>(!area||(area==='?'?!r.areas.length:r.areas.includes(area)))&&(!time||mins(r)<=Number(time))&&(!onlyFav||favs.has(r.id))&&(!length||length===(r.meters<5000?'s':r.meters<=15000?'m':'l'))&&(!format||(format==='1'?r.parts.length===1:r.parts.length>1))&&normalize([r.name,r.start,r.end,...r.areas].join(' ')).includes(normalize(word)))
   if(order)visible.sort((a,b)=>order==='az'?a.name.localeCompare(b.name,'zh-TW'):(a.meters-b.meters)*(order==='short'?1:-1))
   $('#moreFilters').textContent=(onlyFav||length||format?'已篩選':'篩選')+($('#moreOptions').hidden?' ＋':' −')
   $('#favFilter').setAttribute('aria-pressed',onlyFav)
   $('#found').textContent=visible.length+' 條路線'
   if($('#word').value.trim()&&innerWidth<=900&&document.activeElement===$('#word'))toggleMap(false)
   $('#cityList').innerHTML=visible.length?visible.map(item).join(''):'<div class="card">沒有符合的路線。<br><button id="startOver">清除篩選</button></div>'
   if($('#startOver'))$('#startOver').onclick=reset
   highlight()
 }
 function reset(){focus='';toggleMap(true);for(let id of ids)$('#'+id).value='';onlyFav=false;render()}
 $('#resetFilters').onclick=reset
 $('#favFilter').onclick=()=>{onlyFav=!onlyFav;render()}
 window.addEventListener('bike-favorite',()=>{if(onlyFav)render()})
 for(const id of [...ids,'speed'])$('#'+id).addEventListener('input',render)
 render()
 try{
   const [data,grid]=await Promise.all([json('city-traces'),json('terrain').catch(()=>null),load('city-map')])
   for(let r of rows)r.traces=data[r.slug]
   window.bikeGrid=grid
   $('#cityMap').replaceChildren()
   map=window.cityMap($('#cityMap'),rows,pick)
   highlight()
 }catch(e){console.error(e);$('#cityMap').innerHTML='全市地圖暫時無法顯示，仍可從清單開啟路線。<button onclick="location.reload()">重新載入</button>'}
}
