;(()=>{
let routing
async function load(){
 const [{prepare},...parts]=await Promise.all([import('/bike/ways-1224.js'),...Array.from({length:9},async(_,i)=>{
  const r=await fetch('/bike/v41/roads-0'+i+'.bin',{cache:'force-cache',signal:AbortSignal.timeout(60000)})
  if(!r.ok)throw Error()
  return r.arrayBuffer()
 })])
 return prepare(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).json())
}
const dist=(a,b)=>Math.hypot((a[0]-b[0])*101500,(a[1]-b[1])*111200)
window.places=async function(root,q){
 root.innerHTML=`<style>
 .bikePlaces{overflow-wrap:anywhere}.bikePlaces :is(summary,button,select,input,a){min-height:44px;min-width:44px;max-width:100%;cursor:pointer}
 .bikePlaces summary{padding:.65em 0}.bikePlaces small{display:block;color:#49615a}
 .bikePlaces .nearCard{border-top:1px solid #183e352b;padding:.6em 0}
 .bikePlaces .nearTools{display:flex;flex-wrap:wrap;gap:5px;align-items:center}.bikePlaces .nearTools button{margin:0;font-size:14px;padding:6px 10px}
 .bikePlaces [role=status]{position:sticky;top:60px;background:#fbefce;color:#183e35;z-index:4;padding:8px}.bikePlaces [role=status]:empty{display:none}
 .bikePlaces svg{width:100%;max-height:200px;background:#f6f5ef}.bikePlaces a{display:inline-flex;align-items:center}
 </style><section class="bikePlaces"><h3>沿途哪裡能休息？</h3><div role="status"></div><div class="nearTools"><select aria-label="更多沿途資訊"></select><select aria-label="路線兩側的距離"><option value="500">500 公尺內</option><option value="150">150 公尺內</option><option value="1000">1 公里內</option><option value="3000">3 公里內</option></select></div>
 <div data-list>正在查沿線地點…</div><details data-plan><summary>自己排一條</summary><small>第一次會下載約 5.6 MB 路網。選沿途地點或搜尋地名，可避開指定地點周圍 30 公尺。</small>
 <div data-pair></div><input type="search" aria-label="搜尋公車站及沿線設施" placeholder="輸入地名，例如日南國中"><div data-found></div><div data-result></div></details>
 <small>名錄與歷史快照 2026/12/23 · <a href="https://data.gov.tw/dataset/84010">公廁資料</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></small></section>`
 const $=s=>root.querySelector(s),add=(parent,tag,t)=>{const e=document.createElement(tag);e.textContent=t;parent.append(e);return e}
 const btn=(parent,t,f)=>{const b=add(parent,'button',t);b.type='button';b.onclick=f;return b}
 const list=$('[data-list]'),plan=$('[data-plan]'),pair=$('[data-pair]'),result=$('[data-result]'),status=$('[role=status]'),layer=$('select'),radius=$('select+select')
 const types={all:'廁所與補給',shop:'維修與醫療',local:'在地服務',rail:'臺鐵車站',bus:'公車站',bike:'借車站',aed:'自動體外心臟電擊去顫器',works:'施工紀錄',alerts:'警廣紀錄',vd:'車流測站',flood:'淹水測站'}
 layer.add(new Option(types.all,'all'))
 const more=add(layer,'optgroup','');more.label='更多'
 Object.entries(types).slice(1).forEach(([id,t])=>more.append(new Option(t,id)))
 let feeds
 try{feeds=await (await fetch('/bike/points-1224.json')).json()}
 catch{list.textContent='沿線名錄暫時讀不到。';btn(list,'再查一次',()=>window.places(root,q));plan.hidden=true;return}
 const seg=q[6].filter(l=>l.length>1),nearby=[],all=[],wc=new Map()
 const edges=[],box=[180,90,-180,-90]
 for(const l of seg)l.forEach(([x,y],i)=>{
   box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y)
   if(i){let [a,b]=l[i-1],dx=(x-a)*101500,dy=(y-b)*111200;edges.push([a,b,dx,dy,dx*dx+dy*dy||1])}
 })
 function gap([x,y]){
   if(x<box[0]-.03||x>box[2]+.03||y<box[1]-.028||y>box[3]+.028)return Infinity
   let min=Infinity
   for(const [a,b,dx,dy,s] of edges){
     const u=(x-a)*101500,v=(y-b)*111200,t=Math.min(1,Math.max(0,(u*dx+v*dy)/s))
     min=Math.min(min,(u-t*dx)**2+(v-t*dy)**2)
   }
   return Math.sqrt(min)
 }
 for(const [id,rows] of Object.entries(feeds))for(const [x,y,label,note] of rows){
   const xy=[x,y],d=gap(xy),p={xy,d,label,note,id}
   if(id==='wc'||(id==='local'&&label.includes('公廁'))){
     p.id='wc';p.label=label.replace(/(?:[-－・ ][A-Z]?[（(]?(?:男|女|無障礙|混合|親子|性別友善|公)(?:廁所?)?[)）]?[0-9A-Z]*|(?:男|女|無障礙|混合|親子|性別友善|公)廁所?)$/,'')||label
     const k=p.label.replace(/台/g,'臺').replace(/\s/g,''),old=wc.get(k),kind=label.slice(p.label.length).replace(/^[-－・ ]/,'')||'公廁'
     if(old&&dist(old.xy,xy)<180){old.kind.add(kind);continue}
     p.kind=new Set([kind]);wc.set(k,p)
   }
   if(id==='shop'&&note==='飲水點')p.id='water'
   if(!['alerts','vd','works','flood'].includes(id))all.push(p)
   if(d<=3000)nearby.push(p)
 }
 const l=seg[0],first=l[0],last=l.at(-1),loop=dist(first,last)<80
 const cumulative=[0];for(let i=1;i<l.length;i++)cumulative.push(cumulative.at(-1)+dist(l[i-1],l[i]))
 let mid=l[cumulative.findIndex(m=>m>=cumulative.at(-1)/2)]
 if(dist(first,mid)<80)mid=l.reduce((a,b)=>dist(a,first)>dist(b,first)?a:b)
 function nameAt(xy,fallback){
   let d=500,s=fallback
   for(const p of all)if(['bus','rail','local'].includes(p.id)&&dist(xy,p.xy)<d){d=dist(xy,p.xy);s=p.label+'附近'}
   return s
 }
 const initial=[{xy:first,label:q[3]||nameAt(first,q[1]+'起點')},{xy:loop?mid:last,label:loop?nameAt(mid,q[1]+'中途折返點'):(q[4]||nameAt(last,q[1]+'終點'))}]
 let points=initial,prev,revision=0
 function note(t,undo=false){
   status.textContent=t
   if(undo)btn(status,'復原',()=>{points=prev;prev=null;refresh();note('已復原')})
   if(status.getBoundingClientRect().bottom<0||status.getBoundingClientRect().top>innerHeight)status.scrollIntoView({block:'center'})
 }
 function change(next,msg){prev=points;points=next;refresh();note(msg,true)}
 function set(p,i){
   if(points.some(r=>dist(p.xy,r.xy)<15))return note('地點重複或太接近，請另選位置。')
   const next=points.slice();next[i]=p
   change(next,'已設為'+(['起點','終點'][i]||'避開點')+'：'+p.label)
 }
 function card(parent,p){
   const c=add(parent,'div','');c.className='nearCard'
   add(c,'b',p.label)
   const kind=p.kind?[...p.kind].join('、'):p.id==='shop'?p.note:p.id==='water'?'飲水點':types[p.id]
   add(c,'small',kind+(p.d<=3000?' · 距路線約 '+Math.round(p.d)+' 公尺':'')+(p.note&&p.id!=='shop'&&p.id!=='water'?' · '+p.note.slice(0,10):''))
   const tools=add(c,'div','');tools.className='nearTools'
   if(!['alerts','works','flood','vd'].includes(p.id)){btn(tools,'設起點',()=>set(p,0));btn(tools,'設終點',()=>set(p,1))}
   btn(tools,'避開',()=>set(p,points.length))
   const map=add(tools,'a','位置');map.target='_blank';map.rel='noopener';map.href='https://maps.google.com/?q='+p.xy[1]+','+p.xy[0]
 }
 function render(){
   const a=nearby.filter(p=>p.d<=+radius.value&&(layer.value==='all'?['wc','water'].includes(p.id):p.id===layer.value)).sort((a,b)=>a.d-b.d)
   list.replaceChildren()
   if(!a.length){add(list,'p',layer.value==='shop'?'這段附近的維修與醫療還沒整理完整。名錄只有部分店家與院所，可放寬範圍再查。':'這個範圍的資料還沒整理完整，試試放寬距離。');return}
   const top=a.splice(Math.max(0,a.findIndex(p=>p.id==='wc')),1)[0];card(list,top)
   if(a.length){const more=add(list,'details','');add(more,'summary','還有 '+a.length+' 處');const box=add(more,'div','')
     function next(){for(const p of a.splice(0,6))card(box,p);if(a.length){let b=btn(box,'再看更多',()=>{b.remove();next()})}}
     more.ontoggle=()=>{if(more.open&&!box.childElementCount)next()}
   }
 }
 layer.onchange=radius.onchange=render;render()
 function refresh(){
   revision++;pair.replaceChildren();result.replaceChildren()
   points.forEach((p,i)=>{const row=add(pair,'p',(['起點','終點'][i]||'避開')+'　'+p.label);if(i>1)btn(row,'移除',()=>change(points.filter((_,j)=>i!==j),'已移除避開點'))})
   btn(pair,'還原路線兩端',()=>change(initial,'已帶入'+(loop?'起點和中途折返點':'路線兩端')))
   btn(pair,'比較兩條走法',compare)
 }
 refresh()
 const search=$('input[type=search]'),found=$('[data-found]')
 search.oninput=()=>{found.replaceChildren();let term=search.value.trim();if(!term)return
   const matches=all.filter(p=>p.label.includes(term)).sort((a,b)=>dist(a.xy,first)-dist(b.xy,first)).slice(0,5)
   if(!matches.length)found.textContent='查不到這個地名，請試附近站牌。'
   matches.forEach(p=>card(found,p))
 }
 async function compare(){
   const token=++revision
   result.textContent='正在準備路網…'
   try{
     const route=await (routing??=load())
     if(token!==revision)return
     result.replaceChildren()
     for(const mode of ['calm','fast']){
       const r=route(points[0].xy,points[1].xy,mode,points.slice(2).map(p=>p.xy))
       if(r.error){add(result,'p',r.error);break}
       add(result,'h4',(mode==='fast'?'距離優先':'減少幹道')+' · '+r.km.toFixed(2)+' 公里')
       const coords=r.points.map(([x,y])=>[(x-points[0].xy[0])*101500,(points[0].xy[1]-y)*111200])
       const xs=coords.map(a=>a[0]),ys=coords.map(a=>a[1]),x=Math.min(...xs)-20,y=Math.min(...ys)-20
       const map=add(result,'div','');map.innerHTML='<svg role="img" aria-label="路線示意，北方朝上" viewBox="'+[x,y,Math.max(...xs)-x+20,Math.max(...ys)-y+20].join(' ')+'"><polyline vector-effect="non-scaling-stroke" stroke="#183e35" stroke-width="3" fill="none" points="'+coords.join(' ')+'"/></svg>'
       add(result,'small',r.note)
       const details=add(result,'details','');add(details,'summary','查看轉彎與里程')
       r.steps.forEach(s=>add(details,'p',s))
     }
   }catch{routing=null;if(token===revision){result.textContent='目前讀不到路網。';btn(result,'再試一次',compare)}}
 }
 plan.ontoggle=()=>{if(plan.open&&!routing)compare()}
}
})()
