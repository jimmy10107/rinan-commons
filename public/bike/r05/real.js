const params=new URLSearchParams(location.search),pilot=location.pathname.includes('/pilot')
if(params.has('nine'))import('./ride.js')
else gallery()
function gallery(){
 const el=id=>document.getElementById(id)
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'})
 document.body.append(host)
 const btn=document.createElement('button')
 btn.textContent='實景';btn.id='real'
 document.querySelector('header .row').prepend(btn)
 const slim=document.createElement('style')
 slim.textContent='@media(max-width:450px){header .row{gap:3px}header button{font-size:12px;padding:0 7px}header{left:6px;right:6px}}'
 document.head.append(slim)
 root.innerHTML=`<style>
 *{box-sizing:border-box}
 dialog{width:100%;height:100%;max-width:none;max-height:none;padding:0;border:0;background:#182c29;color:white;font:15px/1.5 system-ui,sans-serif;overflow:auto}
 section{min-height:100%;position:relative;display:flex;flex-direction:column;justify-content:space-between;padding:max(20px,env(safe-area-inset-top)) 4vw max(18px,env(safe-area-inset-bottom))}
 img,section:before{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:42% 48%}
 section:before{content:'';background:linear-gradient(#06171188,transparent 21%,transparent 48%,#061712eb 96%)}
 nav,article{position:relative;display:flex;align-items:center;gap:9px;flex-wrap:wrap}
 nav{justify-content:space-between}b{letter-spacing:.14em;font-size:13px}
 a,button{color:inherit;font:inherit;cursor:pointer}
 button,.pano{display:inline-block;font-weight:650;text-decoration:none;background:#072421b8;border:1px solid #ffffff7a;border-radius:32px;padding:11px 18px;min-height:44px}
 button:hover,.pano:hover{border-color:white;background:#25493c}button[aria-pressed=true]{background:#fffdf2;color:#15342a}
 #short,#long.resume{color:#17392d;background:#dcf78b;border-color:transparent}
 #short.switch{color:white;background:#19342c}
 h1{font-size:clamp(26px,4vw,54px);letter-spacing:.06em;margin:0 0 10px;line-height:1.3}
 footer{position:relative}small{display:block;margin-top:14px;color:#eceee8;font-size:12px}
 aside{display:flex;gap:5px}aside button{font-size:14px;padding:7px 14px}
 p{margin:0 0 7px;font-weight:600;letter-spacing:.09em}
 @media(max-aspect-ratio:4/5){img{height:69%;object-position:40% center}section:before{background:linear-gradient(#06171177,transparent 20%,transparent 44%,#182c29 69%)}article{gap:7px}article>*{flex:auto;text-align:center;font-size:14px;padding:12px 9px}.pano{flex-basis:100%}small{font-size:11px}}
 @media(max-height:500px){section{padding:8px 18px}h1{font-size:22px}small{margin-top:5px}button,.pano{padding:6px 12px;font-size:14px}p{font-size:12px}}
 </style><dialog aria-label="日南車站現地照片"><img><section>
 <nav><button id="back">← 地圖</button><aside><button id="square">站前廣場</button><button id="near">屋簷下</button></aside></nav>
 <footer><p>臺中・大甲　 /　2016.10.30 實拍</p><h1>日南車站</h1>
 <article><button id="short">500 m 騎乘模擬 →</button><button id="long">全程 9.98 km 模擬</button><a class="pano" target="_blank" rel="noopener">站前 Google 街景 ↗</a></article>
 <small>模擬會向國土測繪中心讀取建物圖幅，立面為示意。<br><a id="author" target="_blank" rel="noopener">Bevis Chen</a>　/　<a href="https://creativecommons.org/licenses/by-sa/2.0/" target="_blank" rel="noopener">CC BY-SA 2.0</a>　縮圖轉檔，廣場照車牌模糊處理・街景位置依 Google 覆蓋範圍而定</small></footer></section></dialog>`
 const q=s=>root.querySelector(s),modal=q('dialog')
 function photo(i){
  q('img').src='/bike/r05/station-'+i+'.webp'
  q('img').alt=i?'日南車站的木柱和屋簷':'從廣場望向日南車站'
  q('#author').href='https://commons.wikimedia.org/wiki/File:'+['Square_in_front_of_the_Rinan_Station','Front_and_side_of_the_building_of_Rinan_Station'][i]+'.jpg'
  ;['#square','#near'].forEach((s,j)=>q(s).setAttribute('aria-pressed',i===j))
 }
 q('#square').onclick=()=>photo(0);q('#near').onclick=()=>photo(1)
 q('#back').onclick=()=>parent===window?location.assign('/bike/'):parent.postMessage({ride:'exit'},location.origin)
 let loaded=false
 function start(short){
  if(short!==pilot)return location.replace(short?'/bike/r05/pilot/?buildings=1&ride=1':'/bike/r05/?ride=1&buildings=1')
  modal.close()
  if(!loaded){if(!params.has('buildings')){params.set('buildings','1');history.replaceState(null,'','?'+params)}loaded=true;import(pilot?'./pilot/pilot.js':'./ride.js').catch(()=>{loaded=false;open();q('h1').textContent='模擬載入失敗，請重試'})}
 }
 q('#short').onclick=()=>start(true);q('#long').onclick=()=>start(false)
 function open(){
  if(el('play').textContent==='暫停')el('play').click()
  photo(0)
  const m=Number(window.meters)||0,link=q('.pano')
  link.href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=24.378186%2C120.653931&heading=125&pitch=3&fov=84'
  link.textContent='站前 Google 街景 ↗'
  if(m>5&&window.street){
   const [lat,lng,heading]=window.street()
   link.href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+lat.toFixed(6)+'%2C'+lng.toFixed(6)+'&heading='+Math.round((heading+360)%360)
   link.textContent=Math.round(m)+' m 附近 Google 街景 ↗'
  }
  if(loaded){q(pilot?'#short':'#long').textContent='回到騎乘 →';if(!pilot){q('#long').className='resume';q('#short').className='switch'}}
  modal.showModal()
 }
 btn.onclick=open
 modal.oncancel=e=>{e.preventDefault();if(loaded)modal.close();else q('#back').click()}
 modal.addEventListener('keydown',e=>e.stopPropagation())
 if(params.has('ride'))start(pilot);else open()
}
