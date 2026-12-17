/** Scoped UI enhancement; never calls a collect/auth/loan API. */
export function setupHomeExperience(root, sitePath) {
 const controller=new AbortController();
 const on=(node,type,fn)=>node.addEventListener(type,fn,{signal:controller.signal});
 const $=id=>root.querySelector('#'+id);
 const systemReduce=matchMedia('(prefers-reduced-motion: reduce)'),desktopPointer=matchMedia('(hover: hover) and (pointer: fine)');
 let reduce=systemReduce.matches,frame=0;
 const reduced=()=>reduce||systemReduce.matches;
 const toggle=$('home-motion-toggle'),hero=$('hero-visual');
 function setMotion(value) {
  reduce=value;root.classList.toggle('reduce-motion',reduce);
  toggle.setAttribute('aria-pressed',String(reduce));
  $('home-motion-label').textContent=reduce?'已減少動態':'減少動態';
  hero.style.setProperty('--px','0px');hero.style.setProperty('--py','0px');
 }
 setMotion(reduce);
 on(toggle,'click',()=>setMotion(!reduce));
 on(systemReduce,'change',e=>setMotion(e.matches));
 on(hero,'pointermove',e=>{
  if(reduced()||!desktopPointer.matches)return;
  const rect=hero.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width-.5,y=(e.clientY-rect.top)/rect.height-.5;
  cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{hero.style.setProperty('--px',x*12+'px');hero.style.setProperty('--py',y*12+'px')});
 });
 on(hero,'pointerleave',()=>{cancelAnimationFrame(frame);hero.style.setProperty('--px','0px');hero.style.setProperty('--py','0px')});
 function updateOpening(){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
  const time=Number(p.hour)*60+Number(p.minute),regular=['Mon','Wed'].includes(p.weekday),open=regular&&time>=840&&time<1320;
  $('open-label').textContent=open?'目前為固定開放時段':regular&&time<840?'今日 14:00 起固定開放':'目前非固定開放時段，請先預約';
  $('open-dot').classList.toggle('is-open',open);
  if(Number(p.year)*10000+Number(p.month)*100+Number(p.day)>20261224){
   $('notice-title').textContent='走傱護照兌換活動已截止';
   $('notice-subtitle').textContent='現場換章與徽章兌換已於 12/24 截止。';
   $('event-title').textContent='走傱護照兌換活動（已截止）';root.querySelector('.current-ticket .event-type').textContent='活動公告';
  }
 }
 updateOpening();const timer=setInterval(updateOpening,60000);
 const stageData={
  gallery:{title:'走進線上互動展廳',description:'地方地圖、時間軸與人物掛幅，線上自主觀展。',label:'進入展廳',href:'https://datzuo.com/work/rinan/exhibition/?enter=1',images:[['gallery-1200.webp','《往・返》線上互動展廳',1200,750]]},
  passage:{title:'日南車站地下道照片',description:'旅程從車站地下道的影像開始，看看往返途中的日南。',label:'看地下道展件',href:'https://www.rinancommons.com/exhibition/to-and-from/#underpass',layout:'is-portrait',images:[['underpass-poster.webp','日南車站地下道攝影策展的實際影像',360,640]]},
  outdoor:{title:'稻站戶外地圖',description:'走到營房旁，從地方地圖辨認日南的聚落與環境。',label:'閱讀戶外地圖',href:'https://www.rinancommons.com/exhibition/to-and-from/#outdoor-maps',images:[['outdoor.webp','日南稻站戶外地方地圖展件',1050,788]]},
  people:{title:'走傱的日南人｜人物掛幅',description:'陳隆安留守、鄭筱萱遠行、娜翎落腳。三個人，三種與日南的關係。',label:'閱讀人物故事',href:'https://www.rinancommons.com/exhibition/to-and-from/#people',layout:'is-triptych',images:[['chen-600.webp','留守・陳隆安人物掛幅',600,1200],['cheng-600.webp','遠行・鄭筱萱人物掛幅',600,1200],['narin-600.webp','落腳・娜翎人物掛幅',600,1200]]},
  history:{title:'地方文史展板',description:'回看日南地方歷史與生活的來路。',label:'閱讀文史展板',href:'https://www.rinancommons.com/exhibition/to-and-from/#history-panels',images:[['panels.webp','日南稻站地方文史展板',1050,788]]}
 };
 const stageButtons=[...root.querySelectorAll('[data-stage]')];
 function selectStage(key){const entry=stageData[key];if(!entry)return;stageButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.stage===key)));const m=$('stage-media');m.className='stage-media'+(entry.layout?' '+entry.layout:'');m.replaceChildren(...entry.images.map(([src,alt,width,height])=>{const image=new Image(width,height);image.src=sitePath('/exhibit/'+src);image.alt=alt;image.decoding='async';return image}));$('stage-title').textContent=entry.title;$('stage-description').textContent=entry.description;const link=$('stage-link');link.textContent=entry.label;link.href=entry.href.startsWith('https://www.rinancommons.com/')?sitePath(entry.href.slice('https://www.rinancommons.com'.length)):entry.href;if(key==='gallery'){link.target='_blank';link.rel='noopener noreferrer'}else{link.removeAttribute('target');link.removeAttribute('rel')}}
 stageButtons.forEach(b=>on(b,'click',()=>selectStage(b.dataset.stage)));
 const details=$('event-details'),expand=$('event-expand');
 on(expand,'click',()=>{const open=details.hidden;details.hidden=!open;expand.setAttribute('aria-expanded',String(open));expand.textContent=open?'收起活動內容':'查看活動內容';});
 const storyFilter=[...root.querySelectorAll('[data-story]')],storyCards=[...root.querySelectorAll('[data-story-category]')];
 storyFilter.forEach(b=>on(b,'click',()=>{const key=b.dataset.story;storyFilter.forEach(o=>o.setAttribute('aria-pressed',String(o===b)));storyCards.forEach(c=>c.hidden=key!=='all'&&c.dataset.storyCategory!==key);$('story-grid').classList.toggle('filter-local',key==='local')}));
 // Local nine-village data is copied from the public official map, not invented or fetched dynamically.
 const mapViewport=$('map-viewport'),villageFilter=$('village-filter'),categoryButtons=[...root.querySelectorAll('.map-filters [data-category]')];
 let mapData=null,selectedVillage='',selectedCategory='',selectedId='rinan-commons',paths=[],markerLayer=null,project=null,svg=null;
 const categoryNames={place:'據點',food:'美食',select:'選物'};
 const colors={place:'#355f75',food:'#A63D2F',select:'#42734f'};
 const SV='http://www.w3.org/2000/svg';
 function el(name,attrs={},content){const n=document.createElementNS(SV,name);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));if(content!=null)n.textContent=content;return n;}
 function centroid(points){
   let area=0,x=0,y=0;
   for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],c=a[0]*b[1]-b[0]*a[1];area+=c;x+=(a[0]+b[0])*c;y+=(a[1]+b[1])*c}
   return Math.abs(area)>1e-6?[x/(3*area),y/(3*area)]:points.reduce((s,p)=>[s[0]+p[0]/points.length,s[1]+p[1]/points.length],[0,0]);
 }
 function initMap(){
   const latlngs=mapData.boundaries.flatMap(b=>b.latlngs),lats=latlngs.map(c=>c[0]),lngs=latlngs.map(c=>c[1]);
   const minLat=Math.min(...lats),maxLat=Math.max(...lats),minLng=Math.min(...lngs),maxLng=Math.max(...lngs),cos=Math.cos((minLat+maxLat)/2*Math.PI/180);
   const W=680,H=495,pad=36,scale=Math.min((W-2*pad)/((maxLng-minLng)*cos),(H-2*pad)/(maxLat-minLat)),width=(maxLng-minLng)*cos*scale,height=(maxLat-minLat)*scale,offsetX=(W-width)/2,offsetY=(H-height)/2;
   project=(lat,lng)=>[offsetX+(lng-minLng)*cos*scale,offsetY+(maxLat-lat)*scale];
   svg=el('svg',{viewBox:'0 0 680 495',preserveAspectRatio:'xMidYMid meet','aria-hidden':'true'});
   const defs=el('defs');const filter=el('filter',{id:'map-shadow',x:'-15%',y:'-15%',width:'130%',height:'130%'});filter.append(el('feDropShadow',{dx:0,dy:5,stdDeviation:3,'flood-color':'#52614b','flood-opacity':.16}));defs.append(filter);svg.append(defs);
   let grid=el('g',{class:'map-gridline'});for(let i=40;i<W;i+=48)grid.append(el('path',{d:'M'+i+' 0 V'+H}));for(let i=35;i<H;i+=48)grid.append(el('path',{d:'M0 '+i+' H'+W}));svg.append(grid);
   const outlines=el('g',{filter:'url(#map-shadow)'});
   const labels=el('g');
   const palette=['#dae4d0','#c8d8c1','#e6e1ce','#d6ddc4','#c0d0bc','#e3e5ce','#cddbc4','#d7e2cf','#e2ddc6'];
   mapData.boundaries.forEach((b,i)=>{
    const pts=b.latlngs.map(([lat,lng])=>project(lat,lng));const d='M'+pts.map(p=>p.map(x=>x.toFixed(1)).join(',')).join(' L')+' Z';
    const path=el('path',{d,class:'map-boundary',fill:palette[i%palette.length],'data-village':b.name});path.append(el('title',{},b.name));on(path,'click',()=>{selectedVillage=selectedVillage===b.name?'':b.name;selectedId=null;renderMap();});outlines.append(path);paths.push(path);
    const [x,y]=centroid(pts);labels.append(el('text',{x:x.toFixed(1),y:y.toFixed(1),class:'map-label','text-anchor':'middle'},b.name));
    const option=document.createElement('option');option.value=b.name;option.textContent=b.name;villageFilter.append(option);
   });svg.append(outlines,labels);
   const compass=el('g',{transform:'translate(630 45)'});compass.append(el('text',{x:0,y:-12,'text-anchor':'middle',fill:'#47604b','font-size':13,'font-weight':700},'北'),el('path',{d:'M0 -6 L-5 8 L0 4 L5 8 Z',fill:'#47604b'}));svg.append(compass);markerLayer=el('g');svg.append(markerLayer);
   mapViewport.replaceChildren(svg);renderMap();
 }
 function visiblePlaces(){return mapData.places.filter(p=>(!selectedVillage||p.village===selectedVillage)&&(!selectedCategory||p.category===selectedCategory));}
 function selectPlace(id){selectedId=id;renderMap();}
 function renderSelected(place,visible){
   const host=$('selected-place');host.replaceChildren();
   if(!place){const h=document.createElement('h4');h.textContent=visible.length?'選取一個據點':'尚無對應據點';const p=document.createElement('p');p.textContent=visible.length?'點地圖標記或下方列表，查看地方故事。':'目前首頁地圖未收錄符合條件的據點；可切換里別、類別或前往完整九里地圖。';host.append(h,p);return;}
   const type=document.createElement('span');type.className='place-type';type.textContent=place.village+'・'+categoryNames[place.category];const h=document.createElement('h4');h.textContent=place.name;const p=document.createElement('p');p.textContent=place.summary||'查看官網的據點資訊。';host.append(type,h,p);
   const link=place.links.find(l=>l.kind==='story')||place.links.find(l=>l.kind==='passport')||place.links.find(l=>l.kind==='visit');
   if(link&&/^https:\/\//.test(link.href)){const a=document.createElement('a');a.href=link.href.startsWith('https://www.rinancommons.com/')?sitePath(link.href.slice('https://www.rinancommons.com'.length)):link.href;a.textContent=link.label;host.append(a);}
 }
 function renderMap(){
   if(!mapData)return;
   const visible=visiblePlaces();
   if(!visible.some(p=>p.id===selectedId))selectedId=null;
   villageFilter.value=selectedVillage;
   $('map-selection-title').textContent=selectedVillage||'日南九里';
   $('map-selection-count').textContent='地圖收錄 '+visible.length+' 處符合條件的據點';
   paths.forEach(path=>{path.classList.toggle('is-active',path.dataset.village===selectedVillage);path.classList.toggle('is-dimmed',!!selectedVillage&&path.dataset.village!==selectedVillage)});
   categoryButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===selectedCategory)));
   markerLayer.replaceChildren();
   // Cluster close points instead of stacking multiple unusable markers. Full list remains keyboard accessible.
   const clusters=[];
   for(const p of visible){const [x,y]=project(p.lat,p.lng);const c=clusters.find(g=>Math.hypot(g.x-x,g.y-y)<16&&g.items[0].village===p.village);if(c){c.items.push(p);c.x=(c.x*(c.items.length-1)+x)/c.items.length;c.y=(c.y*(c.items.length-1)+y)/c.items.length;}else clusters.push({x,y,items:[p]});}
   clusters.sort((a,b)=>Number(a.items.some(p=>p.id===selectedId))-Number(b.items.some(p=>p.id===selectedId)));
   for(const c of clusters){
    const group=el('g',{class:'map-marker'+(c.items.some(p=>p.id===selectedId)?' is-selected':''),transform:'translate('+c.x.toFixed(2)+' '+c.y.toFixed(2)+')'});
    const cluster=c.items.length>1;
    const fill=cluster?'#183e35':colors[c.items[0].category];
    group.append(el('title',{},cluster?c.items.map(p=>p.name).join('、'):c.items[0].name),el('circle',{class:'hit',r:15}),el('circle',{class:'visible',r:cluster?9:6,fill}));
    if(cluster)group.append(el('text',{x:0,y:0},c.items.length));
    on(group,'click',e=>{e.stopPropagation();if(cluster){selectedVillage=c.items[0].village;selectedId=c.items[0].id;renderMap();}else selectPlace(c.items[0].id);});markerLayer.append(group);
   }
   let list=$('place-list');const focused=document.activeElement?.dataset.placeId;list.replaceChildren();
   for(const p of visible){const item=document.createElement('li'),button=document.createElement('button');button.type='button';button.dataset.placeId=p.id;button.dataset.rinanAction='map_place';button.dataset.rinanItem=p.id;button.setAttribute('aria-pressed',String(p.id===selectedId));const title=document.createElement('span'),type=document.createElement('small');title.textContent=p.name;type.textContent=selectedVillage?categoryNames[p.category]:p.village;button.append(title,type);on(button,'click',()=>selectPlace(p.id));item.append(button);list.append(item);}
   if(!visible.length){const empty=document.createElement('li');empty.className='empty-state';empty.textContent='沒有符合條件的據點。';list.append(empty);}
   if(focused){list.querySelector('[data-place-id="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});}
   renderSelected(visible.find(p=>p.id===selectedId),visible);
 }
 on(villageFilter,'change',()=>{selectedVillage=villageFilter.value;selectedId=null;renderMap();});
 categoryButtons.forEach(b=>on(b,'click',()=>{selectedCategory=b.dataset.category;selectedId=null;renderMap();}));
 on($('map-reset'),'click',()=>{selectedVillage='';selectedCategory='';selectedId='rinan-commons';renderMap();});
 fetch(sitePath('/home-v2/map-data.json'),{signal:controller.signal}).then(r=>{if(!r.ok)throw new Error('資料載入失敗');return r.json()}).then(data=>{if(controller.signal.aborted)return;mapData=data;villageFilter.replaceChildren(new Option('全部九里',''));initMap();}).catch(()=>{if(!controller.signal.aborted && $('map-status'))$('map-status').textContent='目前無法載入地圖，請使用上方完整九里地圖。';});
 // Passport: all interactions stay in memory. No account, API, storage, claims or QR code.
 const openButton=$('passport-open'),coverButton=$('passport-cover-button'),passportPanel=$('passport-interaction'),closeBook=$('passport-close'),stampGroups=$('stamp-groups');
 const categories=[{label:'美食章',count:3,color:'#A63D2F'},{label:'選物章',count:3,color:'#42734f'},{label:'據點章',count:6,color:'#355f75'},{label:'活動章',count:3,color:'#26221E'}];
 let opener=openButton;const stamped=new Set();
 function setBook(open,trigger){passportPanel.hidden=!open;[openButton,coverButton].forEach(b=>b.setAttribute('aria-expanded',String(open)));openButton.textContent=open?'合上護照':'翻開護照';coverButton.querySelector('.cover-hint').textContent=open?'點一下合上':'點一下翻開';if(open){opener=trigger||openButton;requestAnimationFrame(()=>{passportPanel.scrollIntoView({block:'start',behavior:reduced()?'auto':'smooth'});if(!controller.signal.aborted)closeBook.focus({preventScroll:true});});}else{opener.focus({preventScroll:true});}}
 on(openButton,'click',()=>setBook(passportPanel.hidden,openButton));on(coverButton,'click',()=>setBook(passportPanel.hidden,coverButton));on(closeBook,'click',()=>setBook(false));
 function updateStamps(){const n=stamped.size;$('stamp-count').querySelector('strong').textContent=n+' / 15';$('stamp-progress').value=n;$('stamp-result').textContent=n===15?'已試蓋全部 15 格（試蓋示意）。':n===0?'尚未試蓋章格。':'已試蓋 '+n+' 格（試蓋示意）。';}
 stampGroups.replaceChildren();updateStamps();
 for(const cat of categories){const group=document.createElement('div');group.className='stamp-group';const heading=document.createElement('h4');heading.textContent=cat.label+'・'+cat.count+' 格';const cells=document.createElement('div');cells.className='stamp-cells';for(let i=1;i<=cat.count;i++){const id=cat.label+i,b=document.createElement('button');b.type='button';b.className='stamp-cell';b.style.setProperty('--stamp-color',cat.color);b.dataset.stamp=id;b.textContent=i;b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','試蓋'+cat.label+'第 '+i+' 格');on(b,'click',()=>{if(stamped.has(id)){stamped.delete(id);b.textContent=i;b.setAttribute('aria-pressed','false');}else{stamped.add(id);b.textContent='試蓋';b.setAttribute('aria-pressed','true');}updateStamps();});cells.append(b);}group.append(heading,cells);stampGroups.append(group);}
 on($('stamp-reset'),'click',()=>{stamped.clear();[...stampGroups.querySelectorAll('button')].forEach(b=>{b.setAttribute('aria-pressed','false');b.textContent=b.dataset.stamp.slice(-1)});updateStamps();});
 on(passportPanel,'keydown',e=>{if(e.key==='Escape'){setBook(false);}});

 return ()=>{controller.abort();clearInterval(timer);cancelAnimationFrame(frame);root.classList.remove('reduce-motion');};
}
