(()=>{
'use strict'
const $=s=>document.querySelector(s),main=$('main'),toast=t=>{$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',3000)}
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{toast('裝置無法儲存，請先複製內容');return false}}
const json=async p=>{let r=await fetch('/bike/'+p+'.json');if(!r.ok)throw Error(p);return r.json()}
const load=name=>new Promise((ok,fail)=>{let s=document.createElement('script');s.onload=ok;s.onerror=fail;s.src='/bike/'+name+'.js';document.head.append(s)})
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const [key='',step='']=location.pathname.replace(/\/index\.html$/,'').split('/bike').pop().split('/').slice(1)
const query=new URLSearchParams(location.search),store=read('rinan-ride-02',{}),fav=new Set(read('bikeFav',store.fav||[])),compare=new Set(read('bikeCompare',[])),reports=read('bikeNotes',[])
let catalog,timer,speed=read('bikeSpeed',16)===12?12:16,limit=read('bikeTime',120),selected=read('bikeLast','')
const cityHome='/bike/taichung'
// 火炎山模擬騎乘暫時下架；恢復時改成 true，並還原 build.cjs 的頁尾連結與 next.config.ts 的轉址。
const HUOYAN_RIDE=false
const returnCity=r=>{
 const restored=new URLSearchParams(read('cityFilter','')||'')
 if(restored.has('focus'))restored.set('focus',r.slug)
 return cityHome+(restored.size?'?'+restored:'')
}
const cityTools=(r,view='8')=>'/bike/tools?route='+encodeURIComponent(r?.slug||'tc-1220')+'&view='+view
const scopeKey=city=>city?'bikeLastCity':'bikeLastLocal'
const route=s=>catalog.find(r=>r.slug===s),mins=r=>Math.ceil(r.meters*.06/speed)+10,km=r=>(r.meters/1000).toFixed(1)
const clock=r=>'<span class="meta"><b>'+km(r)+'</b> 公里　騎 '+(mins(r)-10)+' 分，休息 10 分</span>'
const chip=r=>'<button data-fav="'+r.slug+'" aria-pressed="'+fav.has(r.id)+'">'+(fav.has(r.id)?'★ 已收藏':'☆ 收藏')+'</button>'
const add=r=>'<button data-compare="'+r.slug+'" aria-pressed="'+compare.has(r.slug)+'">'+(compare.has(r.slug)?'已加入 '+compare.size+'/3':'加入比較')+'</button>'
const blocked=r=>reports.find(n=>n.slug===r.slug)?.blocked
const card=r=>`<article class="card route ${r.slug===selected?'chosen':''}">
<small>${r.slug===selected?'✓ 已選　':''}${esc(r.start||r.areas[0])} 出發</small>
<svg aria-hidden="true" viewBox="-5 -5 110 110">${r.sketch.map(l=>'<polyline stroke="#387660" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="4" points="'+l.join(' ')+'"/>').join('')}<circle cx="${r.sketch[0][0][0]}" cy="${r.sketch[0][0][1]}" r="6" fill="#e3bb68" stroke="#183e35" stroke-width="2"/></svg>
<h3><a href="/bike/${r.slug}">${esc(r.name)} ›</a></h3>${clock(r)}<p>${esc(r.note)}</p>
<div class="row"><button data-select="${r.slug}">${r.slug===selected?'取消選取':'選這條'}</button>${add(r)}${chip(r)}</div></article>`
function tray(){
 let t=$('#tray');t.hidden=!compare.size;t.innerHTML='已加入 '+compare.size+'/3<button data-list>比較路線</button><button data-clear>清空</button>'
 document.querySelectorAll('[data-compare]').forEach(b=>b.outerHTML=add(route(b.dataset.compare)))
}
function showCompare(){
 const d=$('dialog')
 d.innerHTML='<div class="row between"><h2>比較路線</h2><button data-close>關閉</button></div>'+[...compare].map(s=>{let r=route(s);return '<hr><div class="row between"><a href="/bike/'+s+'">'+esc(r.name)+'</a><button data-remove="'+s+'">移除</button></div>'+clock(r)+'<p>'+esc(r.note)+'</p>'}).join('')
 if(compare.size&&!d.open)d.showModal()
 if(!compare.size)d.close()
}
window.addEventListener('pageshow',e=>{if(e.persisted&&(!key||key==='taichung'||key==='mine'||step==='ready'))location.reload()})
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if(d.fav){let r=route(d.fav);const ancestor=b.closest("article");fav.has(r.id)?fav.delete(r.id):fav.add(r.id);save('bikeFav',[...fav]);document.querySelectorAll('[data-fav="'+r.slug+'"]').forEach(x=>x.outerHTML=chip(r));if(key==="mine")ancestor?.remove();if(key==='taichung')window.dispatchEvent(new Event('bike-favorite'));return}
 if(d.compare||d.remove||'clear'in d){
 const s=d.compare||d.remove
 if(!s)compare.clear();else if(compare.has(s))compare.delete(s);else if(compare.size<3)compare.add(s);else return toast('最多比較三條，請先移除一條')
 save('bikeCompare',[...compare]);tray();if(d.remove)showCompare()
 }
 if('list'in d)showCompare()
 if('close'in d)$('dialog').close()
})
function home(){
 main.innerHTML=(HUOYAN_RIDE?`<a class="ride-preview" href="/bike/r05/?from=rinan">
 <img src="/bike/huoyan.svg" width="520" height="180" alt="">
 <span class="ride-copy"><span>R05　／　3D 騎乘體驗</span><strong>火炎山模擬騎乘</strong><span>日南車站 → 火炎山西麓・9.98 km</span></span>
 <span class="ride-go">進入體驗 <span aria-hidden="true">→</span></span>
 </a>`:'')+`
 <h1>今天想騎多久？</h1><p>從日南附近的 10 條路線開始挑。時間包含騎車和休息，到起點的車程另外算。</p>
 <div class="picker"><label>時間<select id="limit">${[30,45,60,90,120,180,240,9999].map(v=>'<option value="'+v+'">'+(v===9999?'不限':v+' 分')+'</option>').join('')}</select></label>
 <label>速度<select id="speed"><option value="12">慢慢騎 12 km/h</option><option value="16">一般 16 km/h</option></select></label>
 <label><input type="checkbox" id="quiet">不走幹道，也不跟汽車同路</label></div>
 <div id="selection" aria-live="polite"></div><h2 id="count"></h2><p>還沒現場查過，會不會跟汽車走同一條路仍需確認。</p>
 <div class="grid" id="local"></div><details id="uncertain" hidden><summary></summary><div class="grid"></div></details>
 ${catalog.some(r=>!r.local)?'<a class="regionNext" href="/bike/taichung">到騎進臺中，探索 104 條路線 ↗</a>':''}`
 $('#limit').value=limit;$('#speed').value=speed
 function render(){
 speed=+$('#speed').value;limit=+$('#limit').value;save('bikeSpeed',speed);save('bikeTime',limit)
 const r=route(selected),quiet=$('#quiet').checked
 const fits=x=>mins(x)<=limit&&!blocked(x)
 $('#selection').innerHTML=r?'<div class="notice row between"><span>已選 '+esc(r.name)+'　'+(blocked(r)?'曾回報封路，請改選':mins(r)>limit?'這條要 '+mins(r)+' 分，你選 '+limit+' 分':quiet?'還沒確認是否符合道路條件':'共 '+mins(r)+' 分'+(limit<9999?'，剩 '+(limit-mins(r))+' 分':''))+'</span><a class="btn '+(fits(r)&&!quiet?'primary':'')+'" href="/bike/'+r.slug+'">看路線</a></div>':''
 const a=catalog.filter(x=>x.local&&fits(x))
 $('#count').textContent=quiet?'還沒有確認符合的路線':a.length?'找到 '+a.length+' 條':'這段時間騎不完一圈，試試多留一點時間'
 $('#local').innerHTML=quiet?'':a.map(card).join('')
 $('#uncertain').hidden=!quiet||!a.length
 $('#uncertain summary').textContent='還沒確認道路條件的 '+a.length+' 條'
 $('#uncertain .grid').innerHTML=quiet?a.map(card).join(''):''
 }
 main.oninput=render
 main.onclick=e=>{let s=e.target.dataset.select;if(!s)return;selected=selected===s?'':s;remember(selected,false);render();if(selected)$('#selection').scrollIntoView({block:'nearest'})}
 render()
}
function remember(slug,city){
 save(scopeKey(city),slug);save('bikeLast',slug)
 $('nav a:nth-child(2)').href='/bike/invite?area='+(city?'city':'local')+(slug?'&route='+slug:'')
 const room=$('nav a:nth-child(4)');if(room)room.href=$('nav a:nth-child(2)').href.replace('/invite','/team')
}
function styleArea(city){
 document.body.className=city?'state-city':'state-local'
 document.querySelectorAll('.regions a')[city?1:0]?.setAttribute('aria-current','location')
 $('nav a').href=city?cityHome:'/bike'
 $('nav a:nth-child(2)').href='/bike/invite?area='+(city?'city':'local')+(selected?'&route='+selected:'')
 const room=$('nav a:nth-child(4)');if(room)room.href=$('nav a:nth-child(2)').href.replace('/invite','/team')
 $('nav a:nth-child(3)').href='/bike/mine?area='+(city?'city':'local')
}
async function detail(r){
 remember(r.slug,!r.local)
 const [{q,alerts},grid,services]=await Promise.all([json('paths/'+r.slug),json('terrain'),json('services'),load('atlas'),load('places')])
 q.slug=r.slug;q.alerts=alerts;window.bikeGrid=grid
 main.innerHTML=`<div class="row between"><a href="${r.local?'/bike':esc(returnCity(r))}">‹ 選別條路</a><a href="/bike/${r.slug}/ready" class="btn primary">出發前看風雨 ›</a></div>
 <h1>${esc(r.name)}</h1>${clock(r)}
 ${r.local?'':`<div class="route-info">${r.parts.length>1?'全線共 '+r.parts.length+' 段，軌跡不一定相連。':''}${r.differs?'登錄與圖上里程差異較大。':''}圖上合計 ${(r.measured/1000).toFixed(2)} 公里，時間按登錄里程估算。</div>`}
 <p>${esc(r.note)}${r.id==='R05'?' 單程 10 公里，環線 17.3 公里。':''}</p>
 <div class="split"><div><div id="atlas"></div>
 ${HUOYAN_RIDE&&r.id==='R05'?'<a class="btn" href="/bike/r05">從日南車站模擬騎到火炎山西麓</a>':''}
 <div class="row">${chip(r)}${add(r)}<a href="/bike/${r.slug}/done">騎完說一句</a></div></div>
 <div>${r.local?'':`<div class="card cityActions"><h3>規劃這趟騎乘</h3><div class="row"><a href="${cityTools(r,'plan')}">自訂途經點</a><a href="${cityTools(r)}">沿途與定位</a><a href="${cityTools(r,7)}">事故與延誤</a><a href="${cityTools(r,0)}">分段地圖</a></div></div>`}
 <div class="card"><strong class="warn">${blocked(r)?'你曾回報封路，請改選其他路線':'還沒現場查過'}</strong>
 ${alerts.length?'<p>小心路口，2024–2025 年路線兩側 30 公尺內有 '+alerts.length+' 筆自行車事故紀錄。</p>':''}
 <details><summary>沿途會經過哪裡？</summary>${esc(q[7].map(p=>p.name).join(' → ')||r.note)}${r.start==='日南車站'?'<div class="photos"><img loading="lazy" src="/images/rinan-station-front.jpg" alt="日南車站正面"><img loading="lazy" src="/images/commons-exterior-1200.webp" alt="日南稻站外觀"></div>':''}</details></div>
 <div id="places" class="card"></div>
 <details class="card"><summary>日南稻站何時開放？</summary>${esc(services.opening)}。<p>${esc(services.facilities)}</p><a href="/visit/">交通與到訪資訊</a></details></div></div>`
 const showPart=i=>{
   const piece=i<0?q:Object.assign(q.slice(),{slug:r.slug,alerts:alerts.filter(([x,y])=>q[6][i].some(([a,b],j,line)=>{if(!j)return false;const dx=(line[j-1][0]-a)*101500,dy=(line[j-1][1]-b)*111200,u=(x-a)*101500,v=(y-b)*111200,t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy||1)));return Math.hypot(u-t*dx,v-t*dy)<=30}))})
   if(i>=0){piece[6]=[q[6][i]];piece[1]+='・第 '+(i+1)+' 段';piece[3]=piece[4]=''}
   const a=document.createElement('div'),b=document.createElement('div')
   $('#atlas').replaceChildren(a);$('#places').replaceChildren(b)
   const dispose=window.atlas(a,piece)
   window.places(b,piece)
   return dispose
 }
 let cleanup=showPart(-1)
 if(!r.local&&r.parts.length>1){
   $('#atlas').insertAdjacentHTML('beforebegin','<label class="part">地圖範圍<select id="part"><option value="-1">全線（'+r.parts.length+' 段）</option>'+r.parts.map((v,i)=>'<option value="'+i+'">第 '+(i+1)+' 段 · '+(v/1000).toFixed(2)+' 公里</option>').join('')+'</select></label>')
   const part=$('#part')
   const segmentLinks=()=>document.querySelectorAll('.cityActions a').forEach(a=>{const u=new URL(a.href);if(+part.value>=0)u.searchParams.set('part',+part.value+1);else u.searchParams.delete('part');a.href=u.href})
   part.onchange=()=>{segmentLinks();cleanup();cleanup=showPart(+part.value);const url=new URL(location.href);if(+part.value>=0)url.searchParams.set('part',+part.value+1);else url.searchParams.delete('part');history.replaceState(null,'',url)}
   if(query.has('part')&&r.parts[Number(query.get('part'))-1]){part.value=String(Number(query.get('part'))-1);part.onchange()}
 }
 if(query.has('m'))window.atlasSeek(Math.max(0,Math.min(1,+query.get('m')/r.meters)))
}
function done(r){
 main.innerHTML='<h1>騎完說一句</h1><p>'+esc(r.name)+'</p><form class="card"><label for="note">哪裡要小心？別填姓名或聯絡方式。</label><textarea id="note" required maxlength="360" rows="4"></textarea><label><input id="closed" type="checkbox">遇到封路，先從我的推薦移除</label><button class="primary">存到我的騎乘</button><div id="result" role="status"></div></form><a href="/bike/'+r.slug+'">回路線</a>'
 $('form').onsubmit=e=>{e.preventDefault();const note=$('#note').value.trim();if(!note)return toast('先寫下路況')
 reports.unshift({slug:r.slug,blocked:$('#closed').checked,note,date:new Date().toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei'})})
 if(!save('bikeNotes',reports))return
 $('form button').disabled=true;$('#result').innerHTML='<p>已存到這台裝置，稻站尚未收到。請複製後私訊稻站。</p><button type="button" id="copy">複製回報</button>　<a target="_blank" rel="noopener" href="https://www.instagram.com/rinan.commons/">開啟稻站 Instagram</a>'
 $('#copy').onclick=async()=>{if(!navigator.clipboard){$('#note').select();return toast('請手動複製')}await navigator.clipboard.writeText(r.name+' '+reports[0].date+($('#closed').checked?' 封路 ':' ')+note).then(()=>toast('已複製')).catch(()=>$('#note').select())}}
}
function mine(){
 main.innerHTML='<h1>我的騎乘</h1><p>收藏、足跡和回報只存在這台裝置。</p><h2>收藏的路線</h2><div class="grid">'+(catalog.filter(r=>fav.has(r.id)).map(card).join('')||'還沒收藏路線。')+'</div><h2>騎過的路</h2>'+reports.map(x=>'<p>'+esc(x.date)+'　'+esc(route(x.slug)?.name)+'　'+esc(x.note)+'</p>').join('')+'<div id="tracks"></div>'
 main.querySelectorAll('[data-select]').forEach(b=>b.remove())
 load('tracks').then(()=>window.tracks($('#tracks'),store))
}
async function init(){
 catalog=await json('catalog')
 const aux=['mine','invite','lab'].includes(key)
 const city=catalog.some(r=>!r.local)&&(key==='taichung'||key.startsWith('tc-')||(aux&&(route(query.get('route'))?.local===false||query.get('area')==='city'||(!query.has('area')&&!query.has('route')&&route(selected)?.local===false))))
 const recent=read(scopeKey(city),selected)
 selected=route(recent)?.local===!city?recent:''
 styleArea(city)
 if(key==='taichung'){
   tray()
   $('nav a').setAttribute('aria-current','page')
   await load('city')
   return window.city({catalog,route,mins,km,esc,chip,add,blocked,read,save,load,json,main,toast,cityTools,selected,choose:s=>remember(s,true),getSpeed:()=>speed,setSpeed:v=>{speed=v;save('bikeSpeed',v)}})
 }
 for(let s of compare)if(!route(s))compare.delete(s)
 document.querySelectorAll('nav a')[key==='mine'?2:key==='invite'?1:0].setAttribute('aria-current','page')
 if(key==='lab'){await load('lab');return window.lab(main,catalog)}
 tray()
 if(!key){
 if(location.hash==='#nine')return location.replace('/explore/')
 if(HUOYAN_RIDE&&location.hash==='#r05')return location.replace('/bike/r05/?from=rinan')
 return home()
}
 if(key==='mine')return mine()
 const r=route(key==='invite'?(query.get('route')||selected):key)
 if(r&&$('nav a:nth-child(4)'))$('nav a:nth-child(4)').href='/bike/team?route='+r.slug
 if(!r){main.innerHTML='<h1>先選一條路線</h1><a href="'+(city?cityHome:'/bike')+'" class="btn primary">選路線</a>';return}
 if(step==='done')return done(r)
 if(key==='invite'||step==='ready'){
 const [{q}]=await Promise.all([json('paths/'+r.slug),load('ready')]);q.slug=r.slug
 main.innerHTML='<a href="/bike/'+r.slug+'">‹ '+esc(r.name)+'</a><h1>'+(step?'出發前':'約人')+'</h1><div id="prep"></div>'
 return window[step?'ready':'invite']($('#prep'),q,mins(r))
 }
 return detail(r)
}
init().catch(e=>{console.error(e);main.innerHTML='暫時讀不到這一頁。<button onclick="location.reload()">再查一次</button>'})
})()
