'use client';
import { trackInteraction } from '../analytics-navigation';
import {useEffect,useRef,useState} from 'react';
import assets from './assets.json';
import {sitePath} from '../site-path';
import {allowBackgroundModels} from './model-cache';
import type {PlantViewer} from './renderer';

const FILM_DURATION=12000, FRAME_DURATION=2400, HANDOFF_DURATION=300;
type State='idle'|'loading'|'ready'|'error'|'refining'|'refine-error';
const places:Record<string,string>={casuarina:'海風裡的枝梢',rice:'田間的稻穗',taro:'舒展的盾形葉',koelreuteria:'換季的樹色',saccharum:'河床的銀白穗',broussonetia:'路旁的葉與果'};
const focus:Record<string,string>={casuarina:'細看綠色小枝的節段，再找找木質果序上的裂口。',rice:'沿著分枝往下看，穀粒各自掛在細梗上。',taro:'從葉面中央往外看，細脈順著彎曲的葉面展開。',koelreuteria:'近看三瓣蒴果的紙質表面，再回到複葉的排列。',saccharum:'靠近銀白花序，看看分枝間細細的長毛。',broussonetia:'比較葉面的粗糙感，以及熟果上密集的橙紅突起。'};
const urls:Record<string,{title:string,url:string}>={casuarina:{title:'NParks｜Casuarina equisetifolia',url:'https://www.nparks.gov.sg/florafaunaweb/flora/2/7/2793'},rice:{title:'Julius Kühn-Institut｜BBCH 生育期圖譜',url:'https://www.julius-kuehn.de/media/Veroeffentlichungen/bbch%20epaper%20en/page.pdf'},taro:{title:'NC State Extension｜Colocasia esculenta',url:'https://plants.ces.ncsu.edu/plants/colocasia-esculenta/'},koelreuteria:{title:'中央研究院｜數位典藏植物資料',url:'https://digiarch.sinica.edu.tw/content/subject/resource_content.jsp?id=442'},saccharum:{title:'中國植物志｜甜根子草',url:'https://db.kib.ac.cn/CNFlora/SearchResult.aspx?cpni=CPNI-233-12069'},broussonetia:{title:'NC State Extension｜Broussonetia papyrifera',url:'https://plants.ces.ncsu.edu/plants/broussonetia-papyrifera/'}};
// Observations tied to modeled states, not equal-duration steps.
const observations:Record<string,{question:string,macro:string,cues:string[],details:string[]}>={
 casuarina:{question:'細細的枝條，怎麼長成一棵海岸樹？',macro:'看枝節與木質果序',cues:['細枝冒出','枝條增加','樹冠展開','木質果序','老枝更新'],details:['從幼苗細小的綠色枝條開始觀察。','枝條逐漸增加，樹形開始展開。','看看成樹垂拂的枝梢與樹冠。','在枝梢間找找木質果序。','比較新舊枝條，木麻黃並非整株落葉。']},
 rice:{question:'稻穗是什麼時候長出來的？',macro:'看一粒粒稻穀',cues:['細長新葉','基部多枝','稻穗抽出','穀粒充實','稻穗黃熟'],details:['秧苗以細長綠葉為主，還沒有稻穗。','從植株基部長出更多分蘗，葉叢變密。','穗從葉鞘抽出，開始開花。','穀粒逐漸充實，穗部重量增加。','稻穗轉黃、逐漸低垂，不等於病態枯萎。']},
 taro:{question:'芋葉如何從一片小葉，長成大大的葉傘？',macro:'看葉背與放射葉脈',cues:['小葉冒出','葉片展開','葉柄伸長','塊莖膨大','老葉退化'],details:['新芽剛長出，小葉尚未完全展開。','葉片舒展，盾形輪廓逐漸清楚。','大葉與長葉柄形成層次，看看整株葉面的方向。','此時地下塊莖持續膨大；外觀仍以葉片為主，不能只靠葉形辨認。','老葉逐漸黃化或下垂，觀察新舊葉的差異。']},
 koelreuteria:{question:'樹上的黃色和紅色，都是花嗎？',macro:'看黃花與三瓣蒴果',cues:['幼小葉片','複葉展開','黃色小花','紅色蒴果','葉片掉落'],details:['幼苗先長出葉片與細枝。','樹冠展開，留意複葉的排列。','樹冠出現黃色小花。','紅色部分主要是膨大的蒴果，而不是紅花。','落葉期樹冠變疏，枝幹更容易看見。']},
 saccharum:{question:'河床上的草，怎麼變成銀白色？',macro:'看花穗上的細毛',cues:['細葉冒出','草稈成叢','花穗伸出','銀白細毛','枯穗褐化'],details:['新芽與狹長葉從基部長出。','多根草稈形成一叢，留意葉片排列。','花序逐漸從草叢上方伸出。','銀白色的細毛讓成熟花序看起來蓬鬆。','花穗轉為較乾的色澤，與銀白期比較。']},
 broussonetia:{question:'同一棵構樹，葉子的形狀都一樣嗎？',macro:'看裂葉與橙紅果序',cues:['幼小葉片','不同葉形','雌花成球','橙紅果序','葉片掉落'],details:['從幼苗的葉片與細小枝條開始。','比較全緣與裂葉，同株可能出現不同葉形。','雌株出現球狀雌花序。','果序成熟轉為橙紅色，留意表面突起。','落葉後枝條更明顯；這套花果模型以雌株為例。']}
};
const assetURL=(file:string)=>sitePath('/plants/'+file);
const mb=(bytes:number)=>(bytes/1048576).toFixed(1)+' MB';
export default function PlantExplorer(){
 const [index,setIndex]=useState(2),[stage,setStage]=useState(0),[mode,setMode]=useState<'macro'|'whole'>('whole'),[quality,setQuality]=useState<'auto'|'lite'|'balanced'|'detail'>('auto');
 const [active,setActive]=useState(false),[auto3D,setAuto3D]=useState(true),[status,setStatus]=useState<State>('idle'),[rotating,setRotating]=useState(false),[backlit,setBacklit]=useState(false),[wire,setWire]=useState(false),[dark,setDark]=useState(false),[references,setReferences]=useState(false),[snapshotting,setSnapshotting]=useState(false),[mounted,setMounted]=useState(0),[zoomed,setZoomed]=useState(false),[generation,setGeneration]=useState(0);
 const [handoff,setHandoff]=useState(false),[playing,setPlaying]=useState(false),[frame,setFrame]=useState(0),[replay,setReplay]=useState(0),[autoFilm,setAutoFilm]=useState(false),[sceneVisible,setSceneVisible]=useState(false),[initialised,setInitialised]=useState(false);
 const [offline,setOffline]=useState(false),[reduced,setReduced]=useState(false),[snapshotMessage,setSnapshotMessage]=useState(''),[filmPreparing,setFilmPreparing]=useState(false),[filmMessage,setFilmMessage]=useState('');
 const filmRequest=useRef(0),filmTime=useRef(0);
 const sceneRef=useRef<HTMLDivElement>(null),host=useRef<HTMLDivElement>(null),dragStart=useRef<{x:number,y:number}|null>(null),dragTracked=useRef(''),viewer=useRef<PlantViewer|null>(null),keyRef=useRef(''),selectionRef=useRef({quality});selectionRef.current={quality};
 const plant=assets[index],observation=observations[plant.id],base=mode==='macro'?plant.organ:plant.stages[stage];
 const asset=quality==='lite'||quality==='auto'&&!zoomed?base.lite:mode==='macro'&&(quality==='detail'||quality==='auto'&&zoomed)?plant.detail:base;
 const key=plant.id+':'+mode+':'+stage;
 const frameURL=(n:number)=>assetURL('frames/'+plant.id+'_'+String(n+1).padStart(2,'0')+'.svg');
 const poster=mode==='macro'?assetURL('previews/'+plant.id+'-960.webp'):assetURL(plant.stages[stage].preview);
 const onStage=playing?frame:stage;
 const downloadAsset=playing?plant.stages[frame].lite:asset;
 const modelReady=active&&['ready','refining','refine-error'].includes(status);
 const ready=modelReady&&!playing&&!filmPreparing&&!autoFilm;
 const reference=plant.photos.find(p=>p.type==='photograph')??plant.photos[0];
 const heading=mode==='macro'?observation.macro:plant.stages[onStage].label+' · '+observation.cues[onStage];
 useEffect(()=>{
  const params=new URLSearchParams(location.search),i=assets.findIndex(p=>p.id===params.get('plant'));
  if(i>=0){setIndex(i);setDark(i===4);}
  const s=Number(params.get('stage')),hasStage=params.has('stage')&&Number.isInteger(s)&&s>=1&&s<=5,macro=params.get('mode')==='macro';
  if(hasStage)setStage(s-1);
  if(macro)setMode('macro');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  setAutoFilm(!hasStage&&!macro&&!motion.matches&&allowBackgroundModels());
  setAuto3D(allowBackgroundModels());setInitialised(true);
  const syncMotion=()=>{setReduced(motion.matches);if(motion.matches){filmRequest.current++;setAutoFilm(false);setFilmPreparing(false);setHandoff(false);setRotating(false);}};
  const syncNetwork=()=>{setOffline(!navigator.onLine);if(!navigator.onLine)setAutoFilm(false);};
  syncMotion();syncNetwork();motion.addEventListener('change',syncMotion);window.addEventListener('online',syncNetwork);window.addEventListener('offline',syncNetwork);
  return()=>{filmRequest.current++;motion.removeEventListener('change',syncMotion);window.removeEventListener('online',syncNetwork);window.removeEventListener('offline',syncNetwork);};
 },[]);
 // Start only when the observation area is actually visible.
 useEffect(()=>{
  if(!sceneRef.current)return;
  if(typeof IntersectionObserver==='undefined'){setSceneVisible(true);return;}
  const observer=new IntersectionObserver(entries=>setSceneVisible(entries.some(entry=>entry.isIntersecting)),{rootMargin:'0px',threshold:.15});
  observer.observe(sceneRef.current);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!initialised||!sceneVisible||!autoFilm)return;
  if(reduced||mode==='macro'||!allowBackgroundModels()){setAutoFilm(false);return;}
  setAutoFilm(false);void playFrom(0,true);
 },[initialised,sceneVisible,autoFilm,index,reduced,mode]);
 useEffect(()=>{
  if(!initialised||!sceneVisible||!auto3D||active||autoFilm||filmPreparing)return;
  if(!allowBackgroundModels()){setAuto3D(false);return;}
  setActive(true);setStatus('loading');
 },[initialised,sceneVisible,auto3D,active,autoFilm,filmPreparing]);
 useEffect(()=>{
  if(reduced&&playing){selectStage(frame);}
 },[reduced,playing,frame]);
 useEffect(()=>{
  if(!active)return;let stopped=false;setStatus('loading');
  import('./renderer').then(({createPlantViewer})=>{
   if(stopped||!host.current)return;
   const instance=createPlantViewer(host.current,state=>{if(!stopped)setStatus(state);},ratio=>{if(selectionRef.current.quality==='auto'&&ratio>1.45&&allowBackgroundModels())setZoomed(true);});
   viewer.current=instance;keyRef.current='';setMounted(n=>n+1);
  }).catch(()=>{if(!stopped)setStatus('error');});
  return()=>{stopped=true;viewer.current?.destroy();viewer.current=null;};
 },[active,generation]);
 // Single playback surface. Off-screen/hidden pages do not advance the film.
 useEffect(()=>{
  if(!playing||!sceneVisible)return;let last=performance.now(),raf=0,lastFrame=-1;
  function tick(now:number){
   const delta=Math.max(0,now-last);last=now;
   if(!document.hidden){
    filmTime.current=Math.min(FILM_DURATION,filmTime.current+delta);
    const next=Math.min(4,Math.floor(filmTime.current/FRAME_DURATION));
    if(next!==lastFrame){lastFrame=next;setFrame(next);}
   }
   if(filmTime.current<FILM_DURATION)raf=requestAnimationFrame(tick);
   else{setFrame(4);setHandoff(true);setPlaying(false);trackInteraction('plant_mode','film_complete:'+plant.id);}
  }
  const visibility=()=>{last=performance.now();};
  document.addEventListener('visibilitychange',visibility);raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);};
 },[playing,replay,plant.id,sceneVisible]);
 useEffect(()=>{
  const instance=viewer.current;if(!active||!instance||autoFilm||filmPreparing)return;let cancelled=false;
  const target=quality==='auto'&&!allowBackgroundModels()?base.lite:asset;
  instance.retain([...plant.stages.map(s=>assetURL(s.lite.file)),...plant.stages.map(s=>assetURL(s.file)),assetURL(plant.organ.lite.file),assetURL(plant.organ.file),assetURL(plant.detail.file)]);
  const same=keyRef.current===key;keyRef.current=key;
  void instance.load(assetURL(target.file),same).then(ok=>{if(!cancelled&&ok){trackInteraction('plant_model_ready',plant.id+':'+mode);}});
  return()=>{cancelled=true;};
 },[key,quality,zoomed,mounted,active,autoFilm,filmPreparing]);
 useEffect(()=>{viewer.current?.rotate(rotating&&!playing&&!reduced);},[rotating,status,playing,reduced]);
 useEffect(()=>{viewer.current?.backlight(backlit);},[backlit,status]);
 useEffect(()=>{viewer.current?.wireframe(wire);},[wire,status]);
 useEffect(()=>{viewer.current?.background(dark);},[dark,status]);
 useEffect(()=>{
  if(!handoff||playing)return;
  if(!modelReady){setHandoff(false);return;}
  const timer=setTimeout(()=>setHandoff(false),reduced?0:HANDOFF_DURATION);
  return()=>clearTimeout(timer);
 },[handoff,playing,modelReady,reduced]);
 function saveURL(id:string,m:'macro'|'whole',s:number){
  const u=new URL(location.href);u.searchParams.set('plant',id);
  if(m==='macro'){u.searchParams.delete('stage');u.searchParams.set('mode','macro');}else{u.searchParams.set('stage',String(s+1));u.searchParams.delete('mode');}
  history.replaceState(null,'',u);
 }
 function cancelFilmPreparation(){filmRequest.current++;setAutoFilm(false);setFilmPreparing(false);setFilmMessage('');}
 function resetSelection(){
  cancelFilmPreparation();setHandoff(false);setPlaying(false);setQuality('auto');setZoomed(false);setRotating(false);setSnapshotMessage('');
  if(active)setStatus('loading');
 }
 function select(i:number){
  if(i===index)return;trackInteraction('plant_model',assets[i].id);resetSelection();setIndex(i);setStage(0);setFrame(0);setMode('whole');setDark(i===4);setBacklit(false);setWire(false);setReferences(false);
  setAutoFilm(!matchMedia('(prefers-reduced-motion: reduce)').matches&&allowBackgroundModels());
  const u=new URL(location.href);u.searchParams.set('plant',assets[i].id);u.searchParams.delete('stage');u.searchParams.delete('mode');history.replaceState(null,'',u);
 }
 function selectStage(s:number){
  cancelFilmPreparation();
  if(!playing&&mode==='whole'&&s===stage)return;
  trackInteraction('plant_stage',plant.id+'-'+(s+1));
  if(mode!=='whole'||s!==stage){resetSelection();setStage(s);setMode('whole');}
  else{setHandoff(false);setPlaying(false);}
  setFrame(s);saveURL(plant.id,'whole',s);
 }
 function selectMode(m:'macro'|'whole'){
  if(m===mode&&!playing)return;
  trackInteraction('plant_mode',m);const selected=playing?frame:stage;
  resetSelection();setStage(selected);setMode(m);saveURL(plant.id,m,selected);
 }
 function start3D(){
  cancelFilmPreparation();trackInteraction('plant_mode','3d');setHandoff(false);setStatus('loading');setSnapshotMessage('');setActive(true);setAuto3D(false);setGeneration(n=>n+1);
 }
 function stop(){
  cancelFilmPreparation();trackInteraction('plant_mode','static');if(playing){setStage(frame);saveURL(plant.id,'whole',frame);}setPlaying(false);setHandoff(false);setActive(false);setAuto3D(false);setStatus('idle');setRotating(false);setBacklit(false);setWire(false);setZoomed(false);setSnapshotMessage('');
 }
 async function playFrom(start:number,automatic=false){
  if(reduced||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  setAutoFilm(false);const token=++filmRequest.current;setFilmPreparing(true);setFilmMessage('');
  trackInteraction('plant_mode',(automatic?'film_auto:':'replay:')+plant.id);
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   await Promise.race([Promise.all(plant.stages.map((_,i)=>{const image=new Image();image.src=frameURL(i);return image.decode();})),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('frame timeout')),8000);})]);
   if(token!==filmRequest.current)return;
   setFilmPreparing(false);
   if(mode!=='whole'||stage!==4)resetSelection();
   filmTime.current=start*FRAME_DURATION;setHandoff(false);setMode('whole');setStage(4);setRotating(false);setFrame(start);setReplay(n=>n+1);setPlaying(true);
  }catch{if(token===filmRequest.current){setFilmPreparing(false);setFilmMessage('動畫暫時無法載入，拖動時間軸仍可觀看各階段。');}}
  finally{if(timer)clearTimeout(timer);}
 }
 function toggleFilm(){
  if(playing){trackInteraction('plant_mode','film_pause:'+plant.id);selectStage(frame);return;}
  if(filmPreparing||autoFilm){cancelFilmPreparation();return;}
  void playFrom(stage===4?0:stage);
 }
 async function snapshot(){
  if(!viewer.current)return;setSnapshotting(true);setSnapshotMessage('');
  try{
   const blob=await viewer.current.snapshot();
   if(!blob)throw Error('snapshot unavailable');
   const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=plant.id+'-3D.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);setSnapshotMessage('已建立 PNG 下載。');
  }catch{setSnapshotMessage('無法儲存視角，請稍後重試，或下載 SVG。');}finally{setSnapshotting(false);}
 }
 const showFilm=playing||(handoff&&modelReady);
 function trackDrag(){if(dragTracked.current===key)return;dragTracked.current=key;trackInteraction('plant_controls','drag:'+plant.id);}

 return <section data-intro={playing} data-handoff={handoff} className="plant-observatory" aria-label="植物模型探索">
  <div className="plant-picker" role="group" aria-label="選擇植物">{assets.map((p,i)=><button key={p.id} aria-pressed={i===index} className={i===index?'selected':''} onClick={()=>select(i)}><img src={assetURL('previews/'+p.id+'-480.webp')} alt="" width={64} height={64} loading="lazy" decoding="async"/><span>{p.name}</span><span className="plant-selected-mark" aria-hidden="true">{i===index?'✓':''}</span></button>)}</div>
  <div className="plant-workbench">
   <div className="plant-visual-column">
    <div className="plant-identity"><div><p className="plant-place">{places[plant.id]}</p><h2>{plant.name}</h2><p className="plant-latin" lang="la">{plant.latin}</p></div><span className="plant-count">{String(index+1).padStart(2,'0')} / 06</span></div>
    <p className="plant-observation-question">{observation.question}</p>
    <div className="plant-scene" ref={sceneRef} data-state={status} data-dark={dark}
     onPointerDown={e=>{if(ready&&e.target instanceof HTMLCanvasElement)dragStart.current={x:e.clientX,y:e.clientY};}}
     onPointerMove={e=>{const p=dragStart.current;if(ready&&p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>8){trackDrag();dragStart.current=null;}}}
     onPointerUp={()=>{dragStart.current=null;}} onPointerCancel={()=>{dragStart.current=null;}}>
     <div ref={host} className="plant-canvas-host" style={{opacity:ready?1:0,pointerEvents:ready?undefined:'none'}} hidden={!active||status==='error'} aria-hidden={!ready}/>
     {!ready&&!showFilm&&<img className="plant-poster" src={poster} srcSet={mode==='macro'?assetURL('previews/'+plant.id+'-480.webp')+' 480w, '+poster+' 960w':undefined} sizes="(max-width:760px) 100vw, 65vw" alt={plant.name+'｜'+heading+'的模型預覽'} width={720} height={720} fetchPriority="high" decoding="async"/>}
     {showFilm&&<div className={'plant-film'+(!playing&&modelReady?' plant-film-release':'')} role="img" aria-label={plant.name+'・生長動畫・'+plant.stages[frame].label}>{plant.stages.map((s,i)=><img key={s.label} src={frameURL(i)} className={i===frame?'current':''} alt="" aria-hidden="true" width={1000} height={1040} fetchPriority={i===0?'high':'auto'}/>)}</div>}
     <span className="plant-scene-label">{heading}</span>
     {ready&&<span className="plant-image-caption">↔ 拖動旋轉・雙指放大</span>}
    </div>
    {mode==='whole'&&<div className="plant-player" role="group" aria-label="植物生長時間軸">
     {!reduced&&<button className="plant-play-toggle" onClick={toggleFilm} aria-label={playing?'暫停生長動畫':filmPreparing||autoFilm?'取消自動播放':stage===4?'重播生長動畫':'播放生長動畫'}><span aria-hidden="true">{playing?'Ⅱ':filmPreparing||autoFilm?'×':'▷'}</span><span>{playing?'暫停':filmPreparing||autoFilm?'取消':stage===4?'重播':'播放'}</span></button>}
     <div className="plant-time-control"><input type="range" min={0} max={4} step={1} value={onStage} onChange={e=>selectStage(Number(e.currentTarget.value))} aria-label="選擇生長階段" aria-valuetext={plant.stages[onStage].label+'，'+(onStage+1)+' / 5'} /><div className="plant-time-labels" aria-hidden="true"><span>{plant.stages[0].label}</span><span>{plant.stages[4].label}</span></div></div>
     <span className="plant-time-count" aria-hidden="true">{onStage+1}/5</span>
    </div>}
    <div className="plant-stage-caption" aria-live={playing?'off':'polite'}><p>{mode==='macro'?focus[plant.id]:observation.details[onStage]}</p></div>
    <div className="plant-primary-actions">
     {mode==='macro'?<button className="plant-primary" onClick={()=>selectMode('whole')}>← 回到全株</button>:<button className="plant-primary" onClick={()=>selectMode('macro')}>⌕ {observation.macro} →</button>}
     {!active&&!auto3D&&!playing&&<button className="plant-secondary" onClick={start3D}>開啟可旋轉模型</button>}
     {active&&status==='error'&&!playing&&<button className="plant-secondary" onClick={start3D}>重試 3D</button>}
    </div>
    {filmPreparing&&<p className="plant-message" role="status">正在準備生長動畫…</p>}{filmMessage&&<p className="plant-message" role="alert">{filmMessage}</p>}
    {offline&&<p className="plant-message" role="status">目前離線。已快取的內容仍可能可用，連線後可重試。</p>}
    {active&&!playing&&status!=='ready'&&!filmPreparing&&<p className="plant-message" role={status==='error'?'alert':'status'}>{status==='loading'?'正在準備可旋轉模型，仍可拖動時間軸。':status==='error'?'3D 暫時無法顯示，可重試或繼續看圖片。':status==='refining'?'正在補載細節…':status==='refine-error'?'精細模型載入失敗，仍可操作目前模型。' :''}</p>}
    {ready&&<div className="plant-view-controls" role="group" aria-label="3D 視角與縮放"><div><button onClick={()=>{viewer.current?.view('front');trackInteraction('plant_controls','front');}}>正面</button><button onClick={()=>{viewer.current?.view('back');trackInteraction('plant_controls','back');}}>葉背</button><button onClick={()=>{viewer.current?.view('side');trackInteraction('plant_controls','side');}}>側面</button></div><div><button aria-label="放大模型" onClick={()=>{viewer.current?.zoom(.78);trackInteraction('plant_controls','zoom_in');}}>＋</button><button aria-label="縮小模型" onClick={()=>{viewer.current?.zoom(1.28);trackInteraction('plant_controls','zoom_out');}}>－</button></div></div>}
   </div>
   <aside className="plant-info">
    <p className="plant-section-label">從模型回到真實植物</p>
    <button className="plant-reference-thumb" onClick={()=>{setReferences(true);requestAnimationFrame(()=>document.getElementById('plant-reference-heading')?.focus());}}><img src={assetURL(reference.file)} alt={plant.name+'的形態參考，非同一株的階段紀錄'} width={360} height={220} loading="lazy" decoding="async"/><span><strong>形態參考圖 ↗</strong><small>{reference.author} · {reference.license}</small></span></button>
    <details className="plant-disclosure"><summary>認識這株植物</summary><p className="plant-note">{plant.note}</p><p>學名：<i lang="la">{plant.latin}</i></p><p>五個觀察姿態並非等長生長時間；以實株觀察為準。</p></details>
    {active&&<details className="plant-disclosure" ><summary>進階 3D 工具</summary><button className="plant-static-button" onClick={stop}>{status==='loading'?'取消模型載入':'只看圖片（省流量）'}</button><div className="plant-advanced-controls" role="group" aria-label="進階觀察工具"><button disabled={!ready} aria-pressed={dark} onClick={()=>setDark(!dark)}>深色背景</button><button disabled={!ready} aria-pressed={wire} onClick={()=>setWire(!wire)}>網格</button><button disabled={!ready} aria-pressed={backlit} onClick={()=>setBacklit(!backlit)}>逆光</button>{!reduced&&<button disabled={!ready} aria-pressed={rotating} onClick={()=>setRotating(!rotating)}>{rotating?'停止旋轉':'自動旋轉'}</button>}</div><label className="plant-quality">模型細節<select value={quality} disabled={playing||filmPreparing||status==='loading'} onChange={e=>{setQuality(e.target.value as typeof quality);setZoomed(false);}}><option value="auto">自動・放大時補載</option><option value="lite">輕量（{mb(base.lite.bytes)}）</option><option value="balanced">細緻（{mb(base.bytes)}）</option>{mode==='macro'&&<option value="detail">精細（{mb(plant.detail.bytes)}）</option>}</select></label><p>慢速連線或省流量模式下，自動設定使用輕量模型。</p></details>}
    <details className="plant-disclosure"><summary>下載模型與圖片</summary><div className="plant-actions"><a href={assetURL(downloadAsset.file)} download={plant.id+'-'+(mode==='macro'?'macro':onStage+1)+'.glb'} onClick={()=>trackInteraction('plant_download','glb:'+plant.id)}>3D 模型 GLB <small>{mb(downloadAsset.bytes)}</small></a>{mode==='whole'&&<a href={assetURL('svg/'+plant.id+'_'+String(onStage+1).padStart(2,'0')+'.svg')} download onClick={()=>trackInteraction('plant_download','svg:'+plant.id)}>向量圖 SVG</a>}<button disabled={!ready||snapshotting} onClick={snapshot}>{snapshotting?'正在儲存…':'目前視角 PNG'}</button></div><p>{!ready?'開啟 3D 後可儲存目前視角。':'可儲存目前的 3D 視角。'}模型為美術重建，可用於支援 glTF 的三維軟體。</p>{snapshotMessage&&<p role="status">{snapshotMessage}</p>}</details>
   </aside>
  </div>
  <div className="plant-sources"><button id="plant-reference-heading" className="plant-sources-toggle" aria-expanded={references} aria-controls="plant-reference-content" onClick={()=>setReferences(!references)}><span>{plant.name}的照片與資料來源</span><b aria-hidden="true">{references?'−':'+'}</b></button>
   <div id="plant-reference-content" hidden={!references}>{references&&<><p>照片來自不同地區，保留作者與授權；並非日南同一株植物的連續紀錄。</p><div className="plant-reference-grid">{plant.photos.map(p=><figure key={p.file}><a href={p.source} target="_blank" rel="noopener noreferrer"><img src={assetURL(p.file)} alt={p.note||p.title} loading="lazy" width={360} height={270}/></a><figcaption><strong>{p.type==='illustration'?'植物圖示':p.note}</strong><span>{p.author}</span><a href={p.licenseUrl} target="_blank" rel="noopener noreferrer">{p.license}</a> · <a href={p.source} target="_blank" rel="noopener noreferrer">原圖與來源 ↗</a></figcaption></figure>)}</div><a className="underlined-link" href={urls[plant.id].url} target="_blank" rel="noopener noreferrer">{urls[plant.id].title} ↗</a></>}</div>
  </div>
 </section>
}
