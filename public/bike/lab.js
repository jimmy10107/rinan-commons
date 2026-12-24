window.lab=async function(root,catalog){
 root.innerHTML=`<style>
 .rideLab{max-width:960px;margin:auto}.rideLab .labForm{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(185px,100%),1fr));gap:12px}
 .rideLab label{display:block;min-width:0}.rideLab :is(select,input){display:block;width:100%;min-width:0;max-width:100%}
 .rideLab :is(select,input,button,summary){min-height:44px}.rideLab summary{padding:.6em 0;cursor:pointer;font-weight:600}
 .rideLab table{width:100%;border-collapse:collapse;text-align:left}.rideLab :is(th,td){padding:7px 4px;border-bottom:1px solid #183e352a}
 .rideLab output{display:block;white-space:pre-line;padding:12px;background:#f6f5ef;margin:12px 0;border-left:4px solid #e3bb68}
 .rideLab .stimulus{display:flex;justify-content:space-around;font-size:38px;background:#183e35;color:white;padding:14px 0}
 .rideLab .stimulus b{width:25%;text-align:center}.rideLab .stimulus .lit{color:#e3bb68}
 .rideLab mark{background:#e3bb68;color:#183e35}.rideLab details{overflow-wrap:anywhere}.rideLab .card{margin-block:14px;display:block}
 </style><div class="rideLab"><h1>單車研究室</h1><p>研究用試算，數值可調整。試算與反應紀錄只留在這個頁面。</p>
 <section class="card"><h2>每月能接幾團？</h2><div class="labForm" data-form="cost"></div><output id="cost"></output></section>
 <section class="card"><h2>十二週後還有多少回報待查？</h2><div class="labForm" data-form="load"></div><p>假設每週有兩件固定工作，另有兩成來客留下回報。減量時，若上週待查量超過一週查核能力，下一週觸及人數減半。</p><output id="load"></output><details><summary>逐週待查量</summary><div id="weeks"></div></details></section>
 <section class="card"><h2>哪些路段要優先現勘？</h2><div class="labForm"><label>路線<select id="labRoute"></select></label><label>分段<select id="labPart"></select></label><label>離路線多遠<select id="labRadius"><option>15 公尺</option><option selected>30 公尺</option><option>50 公尺</option></select></label></div>
 <p>依每 500 公尺區間比對臺中自行車傷亡事故。鄰近事故可能發生在別條道路，沒有紀錄也無法證明安全。</p>
 <div id="labRisk">載入事故資料中…</div></section>
 <section class="card"><h2>騎完與排隊要留多久？</h2><p id="simTitle"></p><div class="labForm" data-form="sim"></div><output id="sim"></output>
 <details><summary>查看每個人的停靠時間</summary><div id="riderTable"></div></details>
 <p>全隊同時出發，在補給點等齊，以最慢的速度完成後段。另以固定亂數種子模擬 1,000 次，騎乘降速與延誤各自從零到上限均勻抽樣，沿用基準等待時間。這是情境比較。</p></section>
 <section class="card"><h2>箭頭會影響你注意到提示的速度嗎？</h2><p>請坐定操作。看到左右任一側出現「！」時，點「看到了」或按空白鍵。中間的箭頭隨機指向，六回合各限時 1.5 秒。</p>
 <div class="stimulus" aria-hidden="true"><b>○</b><b>＋</b><b>○</b></div>
 <div class="row"><button id="trialGo">開始實驗</button><button id="trialSeen" disabled>看到了</button><button id="trialStop" disabled>停止實驗</button></div><output id="trialMsg">每種提示各三次，僅供介面比較。</output></section>
 <section class="card"><h2>研究文獻與限制</h2><div class="labForm"><label>關鍵字<input type="search" id="labSearch"></label><label>研究分類<select id="labTopic"><option value="">全部分類</option></select></label><label>階段<select id="labStage"><option value="">全部階段</option></select></label></div>
 <p id="labCount" role="status">載入文獻中…</p><div id="labRefs"></div></section></div>`
 const $=s=>root.querySelector(s),make=(p,t,v='')=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e}
 function table(parent,headers,rows){
   parent.replaceChildren()
   const t=make(parent,'table'),h=make(t,'tr')
   for(const v of headers)make(h,'th',v)
   for(const row of rows){const r=make(t,'tr');for(const v of row)make(r,'td',v)}
 }
 function form(key,fields,calc){
   const f=$('[data-form="'+key+'"]'),out=$('#'+key)
   const inputs=fields.map(([label,v,min=0,max=10000000])=>{
    const el=make(make(f,'label',label),'input')
    el.type=typeof v==='string'?'text':'number';el.min=min;el.max=max;el.required=true;el.value=v;return el
   })
   f.oninput=()=>{out.textContent=inputs.every(x=>x.validity.valid)?calc(...inputs.map(x=>x.type==='text'?x.value:x.valueAsNumber)):'請逐欄填入範圍內的整數。'}
   f.oninput()
   return f.oninput
 }
 form('cost',[['每團收入（元）',3600],['每團成本含人力（元）',2700],['固定月支出（元）',9000],['每月需求（團）',12],['每月接待上限（團）',6]],(fee,cost,fixed,n,cap)=>{
   const m=fee-cost,b=Math.ceil(fixed/m),count=Math.min(n,cap)
   return '每團貢獻 '+m+' 元，每月接 '+count+' 團，結餘 '+(m*count-fixed).toLocaleString('zh-TW')+' 元。\n'+(m<=0?'每團貢獻未達正值，請檢查成本與定價。':'損益兩平需要 '+b+' 團。'+(b>cap?'超過接待上限。':b>n?'超過目前需求。':''))
 })
 form('load',[['起始待查件數',0],['每週來客人數',40],['每週可查件數',8]],(start,n,cap)=>{
   let a=start,b=start
   const rows=Array.from({length:12},(_,i)=>{a=Math.max(0,a+.2*n+2-cap);b=Math.max(0,b+(b>cap?.1:.2)*n+2-cap);return [i+1,a.toFixed(1),b.toFixed(1)]})
   table($('#weeks'),['週次','持續推廣','適時減量'],rows)
   return '第 12 週末，持續推廣預計還有 '+a.toFixed(1)+' 件，適時減量預計還有 '+b.toFixed(1)+' 件。'
 })
 const route=$('#labRoute'),part=$('#labPart'),radius=$('#labRadius'),lookup=new Map(catalog.map(q=>[q.id,q]))
 for(const q of [...catalog].sort((a,b)=>Number(b.local)-Number(a.local)))route.add(new Option(q.name,q.id))
 const sim=form('sim',[['各人時速（逗號分隔）','12,14,16,18'],['補給位置（%）',50,1,99],['服務台數',1,1,20],['每人服務分鐘',5,0,60],['接駁分鐘',10],['可用分鐘',90,1],['降速上限（%）',20,0,95],['延誤上限（分）',10]],(v,pos,slots,cost,buffer,budget,slow,delay)=>{
   const speeds=v.split(/[,，]/).map(Number),q=lookup.get(route.value),km=q.meters/1000
   $('#simTitle').textContent=q.name+' · 全程 '+km.toFixed(1)+' 公里'
   $('#riderTable').replaceChildren()
   if(speeds.length>100||!speeds.every(s=>s>0&&s<=60))return '請輸入 1 至 100 個時速，各時速須大於 0 且不超過 60。'
   const times=speeds.map((s,i)=>({i,t:60*km*pos/100/s})).sort((a,b)=>a.t-b.t),free=Array(slots).fill(0)
   let longest=0
   const rows=times.map(({i,t})=>{const j=free.indexOf(Math.min(...free)),wait=Math.max(0,free[j]-t);free[j]=t+wait+cost;longest=Math.max(longest,wait);return [i+1,t.toFixed(1),wait.toFixed(1),free[j].toFixed(1)]})
   table($('#riderTable'),['編號','到達（分）','等候（分）','完成（分）'],rows)
   const ride=60*km/Math.min(...speeds),extra=buffer+Math.max(...free)-ride*pos/100
   let seed=813
   const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
   const a=Array.from({length:1000},()=>Math.ceil(ride/(1-slow*rng()/100)+extra+delay*rng())).sort((a,b)=>a-b)
   return '最久排隊 '+longest.toFixed(1)+' 分，含接駁預計 '+Math.ceil(ride+extra)+' 分。\n模擬中位數 '+a[499]+' 分，第 90 百分位 '+a[899]+' 分。共 '+a.filter(v=>v>budget).length+' 次超過 '+budget+' 分。'
 })
 route.onchange=sim
 const start=$('#trialGo'),stop=$('#trialStop'),seen=$('#trialSeen'),msg=$('#trialMsg'),scene=$('.stimulus').children
 let timer,records,style,miss,shown,control
 function clear(){clearTimeout(timer);shown=0;[...scene].forEach((e,i)=>{e.textContent=i===1?'＋':'○';e.className=''})}
 function end(s){clear();control?.abort();start.disabled=false;stop.disabled=seen.disabled=true;msg.textContent=s}
 function next(){
   clear()
   if(!root.isConnected||document.hidden)return end('實驗中斷，請重新開始。')
   if(records.length===6){
     const summary=[0,1].map(i=>{const a=records.filter(r=>r.style===i&&r.ms!==null).map(r=>r.ms);return (i?'箭頭':'無提示')+'漏看 '+(3-a.length)+' 次，'+(a.length?'平均 '+Math.round(a.reduce((p,c)=>p+c,0)/a.length)+' 毫秒。':'無有效反應。')})
     return end(summary.join('\n')+'\n提前按下 '+miss+' 次。逐次紀錄（毫秒） '+records.map(r=>r.ms??'漏看').join('、'))
   }
   msg.textContent='第 '+(records.length+1)+' / 6 回合'
   style=1-style
   if(style)scene[1].textContent=Math.random()<.5?'←':'→'
   timer=setTimeout(()=>{const side=scene[Math.random()<.5?0:2];side.textContent='！';side.className='lit';shown=performance.now();timer=setTimeout(()=>{records.push({style,ms:null});next()},1500)},900+Math.random()*1500)
 }
 start.onclick=()=>{
   records=[];style=Math.round(Math.random());miss=0;control=new AbortController()
   const opts={signal:control.signal}
   document.addEventListener('visibilitychange',()=>{if(document.hidden)stop.click()},opts)
   document.addEventListener('keydown',e=>{if(e.code==='Space'&&document.activeElement===seen){e.preventDefault();if(!e.repeat)seen.click()}},opts)
   start.disabled=true;stop.disabled=seen.disabled=false;seen.focus();next()
 }
 seen.onclick=()=>{if(shown){records.push({style,ms:Math.round(performance.now()-shown)});next()}else miss++}
 stop.onclick=()=>end('已停止，本輪不留紀錄。')
 let data
 try{data=await (await fetch('/bike/research.json')).json()}
 catch{$('#labRisk').textContent=$('#labCount').textContent='讀不到研究資料，請重新整理。';return}
 const {annual,refs}=data,topic=$('#labTopic'),stage=$('#labStage'),search=$('#labSearch')
 for(const t of new Set(refs.map(r=>r[5])))topic.add(new Option(t,t))
 for(const t of [...new Set(refs.flatMap(r=>r[4].split('/')))].sort())stage.add(new Option(t,t))
 function literature(){
   const box=$('#labRefs');box.replaceChildren()
   for(const [name,url,content,limit,phases,type] of refs){
     if(topic.value&&type!==topic.value||stage.value&&!phases.split('/').includes(stage.value)||![name,content,limit].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))continue
     const d=make(box,'details');make(d,'summary',name);make(d,'small',type+' · '+phases);make(d,'p',content);make(d,'p',limit)
     if(/^https?:\/\//.test(url)){const a=make(d,'a','查看原始來源 ↗');a.href=url;a.target='_blank';a.rel='noopener'}
   }
   $('#labCount').textContent=box.children.length+' 筆研究與限制'
 }
 topic.onchange=stage.onchange=search.oninput=literature;literature()
 const keys=Object.keys(annual[0].data)
 function risk(){
   const box=$('#labRisk'),i=radius.selectedIndex,k=part.value
   box.replaceChildren()
   if(!k){box.textContent='這條路線還沒有事故比對資料。';return}
   function rows(key,j){
     const bins=new Set(annual.flatMap(a=>Object.keys(a.data[key]||{})))
     return [...bins].map(n=>{
       const [a,b]=annual.map(y=>y.data[key]?.[n]?.[j]||[0,0,0,0]),both=!!(a[0]&&b[0]),fatal=a[1]+b[1],count=a[0]+b[0]
       return {n:+n,a:a[0],b:b[0],fatal,both,count,cross:a[2]+b[2],electric:a[3]+b[3],score:(fatal?3000:both?2000:1000)+count}
     }).filter(r=>r.count).sort((a,b)=>b.score-a.score)
   }
   const list=rows(k,i),tot=key=>list.reduce((sum,r)=>sum+r[key],0)
   make(box,'output','2024 年 '+tot('a')+' 件，2025 年 '+tot('b')+' 件。合計涉及 A1 '+tot('fatal')+' 件、路口 '+tot('cross')+' 件、電輔車 '+tot('electric')+' 件。\n'+[15,30,50].map((m,j)=>m+' 公尺內 '+rows(k,j).reduce((s,r)=>s+r.count,0)+' 件').join(' ／ '))
   const matrix=make(box,'div'),top=list[0]
   table(matrix,['有事故紀錄','僅 A2','含 A1'],[['單一年份','查道路位置','查事故後果'],['兩年皆有','查動線衝突','優先現勘']])
   if(top){
     const cell=matrix.querySelector('table').rows[top.both?2:1].cells[top.fatal?2:1],t=cell.textContent
     cell.replaceChildren();make(cell,'mark','● '+t)
     make(box,'p','優先查第 '+(top.n*.5).toFixed(1)+' 公里起的區間，共 '+top.count+' 件。')
     const details=make(box,'details');make(details,'summary','查看有紀錄的區間')
     table(make(details,'div'),['起點（公里）','2024','2025','A1','路口'],list.map(r=>[(r.n*.5).toFixed(1),r.a,r.b,r.fatal,r.cross]))
   }else make(box,'p','本段未配對到事故，現況仍需查證。')
   make(box,'small',annual.map(a=>a.meta.year+' 年全市 '+a.meta.bikes+' 件，所有路線在所選距離內跨段去重共 '+a.meta.unique[i]+' 件。').join(' '))
   const a=make(box,'a','回路線查看地圖');a.href='/bike/'+lookup.get(route.value).slug
 }
 route.onchange=()=>{part.replaceChildren();for(const k of keys.filter(k=>k.startsWith(route.value+'-')))part.add(new Option('第 '+k.split('-').at(-1)+' 段',k));risk();sim()}
 part.onchange=radius.onchange=risk;route.onchange()
}
