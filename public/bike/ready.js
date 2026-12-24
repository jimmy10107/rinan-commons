(()=>{
 const iso=t=>new Date(t+28800000).toISOString().slice(0,16)
 const stamp=t=>iso(t).replace('T',' ')
 const parse=s=>Date.parse(s+':00+08:00')
 const read=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))??def}catch{return def}}
 const save=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));return true}catch{return false}}
 const dist=(p,v)=>Math.hypot((p[0]-v[0])*101.5,(p[1]-v[1])*111.2)
 const get=async url=>{
   const response=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(22000)})
   if(!response.ok)throw Error('未取得資料')
   return response.json()
 }
 function departure(root,q){
   const $=s=>root.querySelector('[data-b="'+s+'"]')
   const date=$('date'),key='bikeTime:'+q.slug
   date.min=iso(Date.now()+60000)
   const prev=read(key,'')
   date.value=prev>=date.min?prev:iso(Math.ceil((Date.now()+600000)/1800000)*1800000)
   function valid(){
     const ok=date.validity.valid && parse(date.value)>Date.now()
     $('err').textContent=ok?'':'請選現在以後的時間。'
     if(ok)save(key,date.value)
     return ok
   }
   return {$,date,valid}
 }
 const when='<label>集合時間（臺灣）<input data-b="date" type="datetime-local" required></label><small data-b="err" role="alert"></small>'
 const style='<style>.bikePrep{display:grid;gap:14px;min-width:0}.bikePrep label{display:grid;gap:4px;max-width:100%;min-width:0}.bikePrep :is(input,select,textarea){box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:44px;font-size:16px}.bikePrep .bgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:10px}.bikePrep :is(h2,p){margin:0 0 8px}.bikePrep [role=alert],.bikePrep .danger{color:#AD3F2E}.bikePrep [hidden]{display:none!important}.bikePrep small{display:block}.bikePrep [data-b=wind]{font-size:1.18em;line-height:1.55}.bikePrep [data-b=msg]{white-space:pre-line;overflow-wrap:anywhere}.bikePrep a.primary{display:inline-flex;align-items:center;min-height:44px}.bikePrep [data-b=members]{overflow-wrap:anywhere}</style>'
 function samples(q){
   const line=[]
   let length=0
   for(const s of q[6])for(let i=1;i<s.length;i++){
     const a=s[i-1],b=s[i],d=dist(a,b)
     if(d>0){length+=d;line.push({a,b,length})}
   }
   return [1/6,.5,5/6].map(t=>{
     const {a,b}=line.find(o=>o.length>=t*length)
     return {x:a[0],y:a[1],t,angle:Math.atan2((b[0]-a[0])*101.5,(b[1]-a[1])*111.2)}
   })
 }
 window.ready=(root,q,mins)=>{
   root.innerHTML=style+'<div class="bikePrep">'+
    '<section class="card"><h2>騎前提醒</h2><div role="status"><strong data-b="wind"></strong><p data-b="rain"></p><small data-b="updated"></small></div><div class="row"><button data-b="action" class="primary">看其他日子</button><button data-b="retry">再查一次</button></div></section>'+
    '<section class="card"><div class="bgrid"><div>'+when+'</div><label>到起點要多久？（分鐘）<input type="number" data-b="travel" value="0" step="1" min="0" max="1440" required></label></div><p data-b="estimate" role="status"></p></section>'+
    '<section class="card"><h2>附近有車可借嗎？</h2><p data-b="bike" role="status" style="white-space:pre-line"></p><small>臺中市政府 YouBike 即時資料，實際以現場為準。</small><button data-b="refresh">更新借車資訊</button></section></div>'
   const {$,date,valid}=departure(root,q)
   const points=samples(q),weatherKey='bikeWx:'+q.slug
   const action=$('action'),travel=$('travel')
   let record,seq=0,failed=false
   function estimate(){
     const good=valid()&&travel.validity.valid
     const start=parse(date.value)-travel.valueAsNumber*60000
     $('estimate').textContent=good?'騎乘與休息 '+mins+' 分，含前往起點共 '+(mins+Number(travel.value))+' 分。建議 '+stamp(start).slice(5)+' 出門。'+(start<Date.now()?'來不及集合，請往後調整時間。':''):'請確認時間和交通分鐘數。'
     return good&&start>Date.now()
   }
   function warn(msg,detail='',time='',ok=false){
     $('wind').textContent=msg
     $('wind').classList.toggle('danger',!ok)
     $('rain').textContent=detail
     $('updated').textContent=time
     action.textContent=ok?'約人':'看其他日子'
     action.onclick=()=>{
       if(ok&&estimate()&&record&&Date.now()-record.at<3600000){
         location.assign('/bike/invite?route='+encodeURIComponent(q.slug)+'&at='+encodeURIComponent(date.value))
       }else{
         if(ok)paint()
         date.focus()
         try{date.showPicker()}catch{}
       }
     }
   }
   function paint(){
     const canMeet=estimate()
     if(!valid())return warn('請先調整集合時間')
     if(!record){
       const last=read(weatherKey,null)
       return failed?warn('暫時查不到風雨','請再查一次，出發前先確認天氣。',last?'上次查詢 '+stamp(last):''):warn('風雨預報讀取中…')
     }
     const note='Open-Meteo 預報，沿途三處取樣。查詢於 '+stamp(record.at)+'。'
     if(Date.now()-record.at>3600000)return warn('風雨預報已過期','請再查一次。',note)
     const rows=points.map((p,j)=>{
       const h=record.data[j].hourly
       const k=h.time.indexOf(iso(Math.round((parse(date.value)+mins*p.t*60000)/3600000)*3600000))
       const v=h.wind_speed_10m[k],dir=h.wind_direction_10m[k]
       if(!Number.isFinite(v)||!Number.isFinite(dir))return null
       return {v,cross:Math.abs(Math.sin(dir*Math.PI/180-p.angle))*v,rain:h.precipitation_probability[k]}
     })
     const present=rows.filter(Boolean)
     const wind=Math.max(...present.map(r=>r.v)),cross=Math.max(...present.map(r=>r.cross))
     const high=wind>=39
     if(!high&&present.length!==3)return warn('這個時段的風雨預報還不完整','請改選未來七天內的時間，或稍後再查。',note)
     const wet=present.length===3&&present.every(r=>Number.isFinite(r.rain))?'最高降雨機率 '+Math.max(...present.map(r=>r.rain))+'%。':'部分降雨資料未取得。'
     warn((high?'風很大，改天比較好。':'')+'最大風速 '+wind.toFixed(1)+' km/h，側風最高約 '+cross.toFixed(1)+' km/h。',wet+(high?'本頁以 39 km/h 作為提醒門檻。':''),note,!high&&canMeet)
   }
   async function weather(){
     const n=++seq
     record=null;failed=false;paint()
     $('retry').hidden=true
     try{
       const data=await get('https://api.open-meteo.com/v1/forecast?latitude='+points.map(p=>p.y.toFixed(4))+'&longitude='+points.map(p=>p.x.toFixed(4))+'&hourly=wind_speed_10m,wind_direction_10m,precipitation_probability&timezone=Asia%2FTaipei&forecast_days=7')
       if(n!==seq)return
       record={data,at:Date.now()};paint();save(weatherKey,record.at)
     }catch{
       record=null;failed=true;paint()
     }finally{$('retry').hidden=false}
   }
   async function rental(){
     const key='bikeRent:'+q.slug
     $('refresh').disabled=true
     $('bike').textContent='查詢中…'
     try{
       const data=await get('https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=bf0fee92-9980-418c-a095-2eacf2eb49f6')
       const sites=data.filter(a=>a.lat&&a.lng&&a.sna)
       if(!sites.length)throw Error()
       const rows=[q[6][0][0],q[6].at(-1).at(-1)].map((p,i)=>{
          let near,km=Infinity
          for(const a of sites){const d=dist(p,[a.lng,a.lat]);if(d<km){near=a;km=d}}
          const at=Date.parse(String(near.mday).replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/,'$1-$2-$3T$4:$5:$6+08:00'))
          const age=Date.now()-at
          const available=i?near.bemp:near.sbi
          const info=!(age>=-120000&&age<600000)?'資料已過期，請再查一次':String(near.act)!=='1'?'暫停服務':/^\d+$/.test(available)?(i?'可還 '+available+' 格':'可借 '+available+' 台'):'數量未更新'
          return (i?'終點':'起點')+'附近的 '+near.sna.replace(/^.*?_/,'')+'（直線 '+km.toFixed(2)+' 公里）'+info+(Number.isFinite(at)?' · '+stamp(at).slice(5):'')
       })
       $('bike').textContent=rows.join('\n');save(key,Date.now())
     }catch{
       const last=read(key,null)
       $('bike').textContent='查不到借還車資訊，請再查一次。'+(last?'上次查詢 '+stamp(last):'')
     }finally{$('refresh').disabled=false;$('refresh').textContent='再查一次借車資訊'}
   }
   date.oninput=travel.oninput=paint
   $('retry').onclick=weather;$('refresh').onclick=rental
   weather();rental()
   const panel=$('bike')
   let lastUpdate=Date.now()
   function recheck(){
     if(!panel.isConnected){
       clearInterval(timer)
       document.removeEventListener('visibilitychange',recheck)
       return
     }
     if(document.hidden)return
     if(Date.now()-lastUpdate>=300000){lastUpdate=Date.now();rental()}
     if(record&&Date.now()-record.at>=3600000)weather()
     else paint()
   }
   const timer=setInterval(recheck,60000)
   document.addEventListener('visibilitychange',recheck)
 }
 function ics(time,mins,name,meet,url){
   const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
   const esc=s=>s.replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,'\\n')
   const fold=s=>{
     let out='',n=0
     for(const ch of s){
       const bytes=new TextEncoder().encode(ch).length
       if(n+bytes>75){out+='\r\n ';n=1}
       out+=ch;n+=bytes
     }
     return out
   }
   return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Rinan Commons//Bike//ZH','BEGIN:VEVENT','UID:'+utc(time)+'-'+url.split('/').pop()+'@rinancommons.com','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(time),'DTEND:'+utc(time+mins*60000),'SUMMARY:'+esc('騎進日南・'+name),'LOCATION:'+esc(meet),'URL:'+url,'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n')
 }
 window.invite=(root,q,mins)=>{
   root.innerHTML=style+'<div class="bikePrep"><section class="card"><div class="bgrid"><div>'+when+'</div><label>集合地點<input data-b="meet" required maxlength="80"></label><label>騎乘速度<select data-b="pace"><option value="12">慢慢騎（12 公里／小時）</option><option value="16">一般（16 公里／小時）</option></select></label><label>提醒大家帶什麼？<input data-b="bring" maxlength="100" value="水、安全帽和車燈"></label></div></section>'+
    '<section class="card"><h2>傳給朋友</h2><p data-b="msg"></p><div class="row"><button data-b="copy" class="primary">複製邀請</button><button data-b="cal">匯出行事曆</button><button data-b="book">下載路書</button></div><p role="status" data-b="sent"></p></section>'+
    '<section class="card"><h2>隊伍點名</h2><p>名單只存在這支手機。</p><form class="row"><label>成員暱稱<input data-b="name" maxlength="32" autocomplete="off"></label><button>加入</button></form><div role="status" data-b="error"></div><p data-b="count"></p><div data-b="members"></div></section></div>'
   const {$,date,valid}=departure(root,q)
   const at=new URLSearchParams(location.search).get('at')
   if(at&&parse(at)>Date.now())date.value=at
   const url=location.origin+'/bike/'+encodeURIComponent(q.slug)
   $('meet').value=q[3]==='日南車站'?'日南車站前':q[3]||'路線起點'
   $('pace').value=Number(read('bikeSpeed',16))===12?'12':'16'
   let listKey,list
   function render(){
     const box=$('members');box.replaceChildren()
     $('count').textContent=list.length+' 人，已到 '+list.filter(m=>m.here).length+' 人'+(list.length>15?'。超過 15 人，建議分組出發。':'')
     list.forEach((m,i)=>{
       const row=document.createElement('div');row.className='row'
       const b=document.createElement('button'),del=document.createElement('button')
       b.textContent=m.name+(m.here?' ✓ 已到':' · 未到')
       b.setAttribute('aria-pressed',String(m.here));b.onclick=()=>{m.here=!m.here;commit();box.children[i]?.firstChild.focus()}
       del.textContent='移除';del.setAttribute('aria-label','移除'+m.name);del.onclick=()=>{list.splice(i,1);commit()}
       row.append(b,del);box.append(row)
     })
   }
   function commit(){$('error').textContent=save(listKey,list)?'':'目前只能暫存於本頁。';render()}
   function update(){
     $('sent').textContent=''
     const meet=$('meet').value.trim(),speed=Number($('pace').value)
     const ok=valid()&&meet.length&&[12,16].includes(speed)
     if(!meet)$('err').textContent='請先填集合地點。'
     for(const k of ['copy','cal','book'])$(k).disabled=!ok
     if(!ok){$('msg').textContent='請確認集合時間與地點。';return false}
     save('bikeSpeed',speed);mins=Math.ceil(q[5]*.06/speed)+10
     const d=new Date(parse(date.value)+28800000)
     const h=d.getUTCHours(),minute=d.getUTCMinutes()
     const slot=h<5?'凌晨':h<12?'早上':h===12?'中午':h<18?'下午':'晚上'
     const bring=$('bring').value.trim()
     $('msg').textContent=(d.getUTCMonth()+1)+'/'+d.getUTCDate()+'（'+'日一二三四五六'[d.getUTCDay()]+'）'+slot+' '+(h%12||12)+' 點'+(minute?' '+minute+' 分':'')+'，'+meet+'集合，一起騎'+q[1]+'。\n全程約 '+(q[5]/1000).toFixed(1)+' 公里，'+(speed===12?'慢慢騎':'一般速度')+'，含休息約 '+mins+' 分鐘。'+(bring?'記得帶'+bring+'！':'')+'\n'+url
     return true
   }
   function refreshList(){
     listKey='bikeRoll:'+q.slug+':'+date.value.slice(0,10);list=read(listKey,[]);render()
   }
   for(const k of ['meet','pace','bring','date'])$(k).oninput=()=>{update();if(k==='date')refreshList()}
   $('copy').onclick=async()=>{
     if(!update())return
     try{await navigator.clipboard.writeText($('msg').textContent);$('sent').textContent='已複製，可以貼到群組了。'}
     catch{getSelection().selectAllChildren($('msg'));$('sent').textContent='已選取邀請文字，請手動複製。'}
   }
   for(const key of ['cal','book'])$(key).onclick=()=>{
     if(!update())return
     const calendar=key==='cal',a=document.createElement('a')
     const body=calendar?ics(parse(date.value),mins,q[1],$('meet').value.trim(),url):$('msg').textContent+'\n起點　'+q[3]+'\n終點　'+q[4]+'\n出發前請再確認風雨及道路狀況。\n'+url+'/ready'
     a.href=URL.createObjectURL(new Blob([body],{type:calendar?'text/calendar;charset=utf-8':'text/plain;charset=utf-8'}))
     a.download=q.slug+(calendar?'.ics':'.txt');root.append(a);a.click();a.remove()
     setTimeout(()=>URL.revokeObjectURL(a.href),30000)
     $('sent').textContent=(calendar?'行事曆':'路書')+'已加到下載。'
   }
   root.querySelector('form').onsubmit=e=>{
     e.preventDefault()
     const name=$('name').value.trim().normalize('NFKC')
     if(!valid())return
     if(!name){$('error').textContent='先填名字';return}
     if(list.some(m=>m.name===name)){$('error').textContent='已經有'+name+'了';return}
     list.push({name,here:false});$('name').value='';commit()
   }
   refreshList();update()
 }
})()
