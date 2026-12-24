(()=>{
'use strict'
const $=s=>document.querySelector(s),main=$('main'),toast=t=>{$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',3000)}
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{toast('裝置無法儲存，請先複製內容');return false}}
const json=async p=>{let r=await fetch('/bike/'+p+'.json');if(!r.ok)throw Error(p);return r.json()}
const load=name=>new Promise((ok,fail)=>{let s=document.createElement('script');s.onload=ok;s.onerror=fail;s.src='/bike/'+name+'.js';document.head.append(s)})
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const [key='',step='']=location.pathname.replace(/\/index\.html$/,'').split('/').slice(2)
const query=new URLSearchParams(location.search),store=read('rinan-ride-02',{}),fav=new Set(read('bikeFav',store.fav||[])),compare=new Set(read('bikeCompare',[])),reports=read('bikeNotes',[])
let catalog,timer,speed=read('bikeSpeed',16)===12?12:16,limit=read('bikeTime',120),selected=read('bikeLast','')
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
window.addEventListener('pageshow',e=>{if(e.persisted&&(!key||key==='mine'||step==='ready'))location.reload()})
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if(d.fav){let r=route(d.fav);fav.has(r.id)?fav.delete(r.id):fav.add(r.id);save('bikeFav',[...fav]);document.querySelectorAll('[data-fav="'+r.slug+'"]').forEach(x=>x.outerHTML=chip(r));if(key==="mine")b.closest("article")?.remove();return}
 if(d.compare||d.remove||'clear'in d){
 const s=d.compare||d.remove
 if(!s)compare.clear();else if(compare.has(s))compare.delete(s);else if(compare.size<3)compare.add(s);else return toast('最多比較三條，請先移除一條')
 save('bikeCompare',[...compare]);tray();if(d.remove)showCompare()
 }
 if('list'in d)showCompare()
 if('close'in d)$('dialog').close()
})
function home(){
 main.innerHTML=`<h1>今天想騎多久？</h1><p>從日南附近的 10 條路線開始挑。時間包含騎車和休息，到起點的車程另外算。</p>
 <div class="picker"><label>時間<select id="limit">${[30,45,60,90,120,180,240,9999].map(v=>'<option value="'+v+'">'+(v===9999?'不限':v+' 分')+'</option>').join('')}</select></label>
 <label>速度<select id="speed"><option value="12">慢慢騎 12 km/h</option><option value="16">一般 16 km/h</option></select></label>
 <label><input type="checkbox" id="quiet">不走幹道，也不跟汽車同路</label></div>
 <div id="selection" aria-live="polite"></div><h2 id="count"></h2><p>還沒現場查過，會不會跟汽車走同一條路仍需確認。</p>
 <div class="grid" id="local"></div><details id="uncertain" hidden><summary></summary><div class="grid"></div></details>
 <details id="extras"><summary>看臺中其他路線</summary><div class="row"><label>地區<select id="district"><option value="">全部</option>${[...new Set(catalog.filter(r=>!r.local).flatMap(r=>r.areas))].sort().map(x=>'<option>'+esc(x)+'</option>').join('')}</select></label><input id="search" type="search" aria-label="找路線或地點" placeholder="找路線或地點"></div><p id="extraCount"></p><div id="other" class="grid"></div></details>`
 $('#limit').value=limit;$('#speed').value=speed
 function render(){
 speed=+$('#speed').value;limit=+$('#limit').value;save('bikeSpeed',speed);save('bikeTime',limit)
 const r=route(selected),quiet=$('#quiet').checked
 const fits=x=>mins(x)<=limit&&!blocked(x)
 $('#selection').innerHTML=r?'<div class="notice row between"><span>已選 '+esc(r.name)+'　'+(blocked(r)?'曾回報封路，請改選':mins(r)>limit?'這條要 '+mins(r)+' 分，你選 '+limit+' 分':quiet?'還沒確認是否符合道路條件':'共 '+mins(r)+' 分'+(limit<9999?'，剩 '+(limit-mins(r))+' 分':''))+'</span><a class="btn '+(fits(r)&&!quiet?'primary':'')+'" href="/bike/'+r.slug+'">看路線</a></div>':''
 const a=catalog.filter(x=>x.local&&fits(x)),area=$('#district').value,word=$('#search').value.trim()
 const other=catalog.filter(x=>!x.local&&fits(x)&&(!area||x.areas.includes(area))&&[x.name,x.start,x.end].join(' ').includes(word))
 $('#count').textContent=quiet?'還沒有確認符合的路線':a.length?'找到 '+a.length+' 條':'這段時間騎不完一圈，試試多留一點時間'
 $('#local').innerHTML=quiet?'':a.map(card).join('')
 $('#uncertain').hidden=!quiet||!a.length
 $('#uncertain summary').textContent='還沒確認道路條件的 '+a.length+' 條'
 $('#uncertain .grid').innerHTML=quiet?a.map(card).join(''):''
 $('#extraCount').textContent=(quiet?'以下道路條件還沒確認，':'')+'符合時間與搜尋的有 '+other.length+' 條'
 $('#other').innerHTML=$('#extras').open?other.map(card).join(''):''
 }
 main.oninput=render;$('#extras').ontoggle=render
 main.onclick=e=>{let s=e.target.dataset.select;if(!s)return;selected=selected===s?'':s;save('bikeLast',selected);render();if(selected)$('#selection').scrollIntoView({block:'nearest'})}
 render()
}
async function detail(r){
 save('bikeLast',r.slug)
 const [{q,alerts},grid,services]=await Promise.all([json('paths/'+r.slug),json('terrain'),json('services'),load('atlas'),load('places')])
 q.slug=r.slug;q.alerts=alerts;window.bikeGrid=grid
 main.innerHTML=`<div class="row between"><a href="/bike">‹ 選別條路</a><a href="/bike/${r.slug}/ready" class="btn primary">出發前看風雨 ›</a></div>
 <h1>${esc(r.name)}</h1>${clock(r)}<p>${esc(r.note)}${r.id==='R05'?' 單程 10 公里，環線 17.3 公里。':''}</p>
 <div class="split"><div><div id="atlas"></div>
 ${r.id==='R05'?'<a class="btn" href="/bike/r05">從日南車站模擬騎到火炎山西麓</a>':''}
 <div class="row">${chip(r)}${add(r)}<a href="/bike/${r.slug}/done">騎完說一句</a></div></div>
 <div><div class="card"><strong class="warn">${blocked(r)?'你曾回報封路，請改選其他路線':'還沒現場查過'}</strong>
 ${alerts.length?'<p>小心路口，2024–2025 年路線兩側 30 公尺內有 '+alerts.length+' 筆自行車事故紀錄。</p>':''}
 <details><summary>沿途會經過哪裡？</summary>${esc(q[7].map(p=>p.name).join(' → ')||r.note)}${r.start==='日南車站'?'<div class="photos"><img loading="lazy" src="/images/rinan-station-front.jpg" alt="日南車站正面"><img loading="lazy" src="/images/commons-exterior-1200.webp" alt="日南稻站外觀"></div>':''}</details></div>
 <div id="places" class="card"></div>
 <details class="card"><summary>日南稻站何時開放？</summary>${esc(services.opening)}。<p>${esc(services.facilities)}</p><a href="/visit/">交通與到訪資訊</a></details></div></div>`
 window.atlas($('#atlas'),q);window.places($('#places'),q)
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
 load('tracks').then(()=>window.tracks($('#tracks'),store))
}
async function init(){
 catalog=await json('catalog')
 for(let s of compare)if(!route(s))compare.delete(s)
 document.querySelectorAll('nav a')[key==='mine'?2:key==='invite'?1:0].setAttribute('aria-current','page')
 if(key==='lab'){await load('lab');return window.lab(main,catalog)}
 tray()
 if(!key){
 if(location.hash==='#nine')return location.replace('/explore/')
 if(location.hash==='#r05')return location.replace('/bike/huoyan')
 return home()
}
 if(key==='mine')return mine()
 const r=route(key==='invite'?(query.get('route')||selected):key)
 if(!r){main.innerHTML='<h1>先選一條路線</h1><a href="/bike" class="btn primary">選路線</a>';return}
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
