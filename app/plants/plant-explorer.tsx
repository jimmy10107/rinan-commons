'use client';
import { trackInteraction } from '../analytics-navigation';
import {useEffect,useRef,useState} from 'react';
import assets from './assets.json';
import {sitePath} from '../site-path';
import {allowBackgroundModels} from './model-cache';
import type {PlantViewer} from './renderer';

const FILM_DURATION=12000, FRAME_DURATION=2400;
const featuredStages:Record<string,number>={casuarina:2,rice:4,taro:2,koelreuteria:3,saccharum:3,broussonetia:3};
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
// One summary for a wheel burst or completed pinch; camera changes alone are not user actions.
function createZoomGestureTracker(initialRatio:number,report:(kind:'wheel'|'pinch')=>void){
 let ratio=initialRatio,pending:{kind:'wheel'|'pinch';start:number;changed:boolean}|null=null,timer:ReturnType<typeof setTimeout>|undefined;
 function finish(){
  clearTimeout(timer);timer=undefined;
  const gesture=pending;pending=null;
  if(gesture?.changed)report(gesture.kind);
 }
 return {
  start(kind:'wheel'|'pinch'){
   if(pending&&pending.kind!==kind)finish();
   if(!pending)pending={kind,start:ratio,changed:false};
   if(kind==='wheel'){clearTimeout(timer);timer=setTimeout(finish,240);}
  },
  change(next:number){
   if(!Number.isFinite(next))return;
   ratio=next;if(pending&&Math.abs(next-pending.start)>.002)pending.changed=true;
  },
  end(kind:'wheel'|'pinch'){if(pending?.kind===kind)finish();},
  cancel(){clearTimeout(timer);pending=null;},
 };
}
export default function PlantExplorer(){
 const [index,setIndex]=useState(2),[stage,setStage]=useState(featuredStages.taro),[mode,setMode]=useState<'macro'|'whole'>('whole'),[quality,setQuality]=useState<'auto'|'lite'|'balanced'|'detail'>('auto');
 const [active,setActive]=useState(false),[status,setStatus]=useState<State>('loading'),[loadedKey,setLoadedKey]=useState(''),[rotating,setRotating]=useState(false),[backlit,setBacklit]=useState(false),[wire,setWire]=useState(false),[dark,setDark]=useState(false),[references,setReferences]=useState(false),[snapshotting,setSnapshotting]=useState(false),[mounted,setMounted]=useState(0),[zoomed,setZoomed]=useState(false),[generation,setGeneration]=useState(0);
 const [filmOpen,setFilmOpen]=useState(false),[playing,setPlaying]=useState(false),[frame,setFrame]=useState(0),[replay,setReplay]=useState(0);
 const [offline,setOffline]=useState(false),[reduced,setReduced]=useState(false),[snapshotMessage,setSnapshotMessage]=useState(''),[filmPreparing,setFilmPreparing]=useState(false),[filmMessage,setFilmMessage]=useState(''),[advanced,setAdvanced]=useState(false);
 const filmRequest=useRef(0),filmTime=useRef(0);
 const host=useRef<HTMLDivElement>(null),dragStart=useRef<{x:number,y:number}|null>(null),dragTracked=useRef(''),viewer=useRef<PlantViewer|null>(null),keyRef=useRef(''),selectionRef=useRef({quality});selectionRef.current={quality};
 const zoomRatio=useRef(1),zoomGesture=useRef<ReturnType<typeof createZoomGestureTracker>|null>(null),touches=useRef(new Set<number>());
 const plant=assets[index],observation=observations[plant.id],base=mode==='macro'?plant.organ:plant.stages[stage];
 const asset=quality==='lite'||quality==='auto'&&!zoomed?base.lite:mode==='macro'&&(quality==='detail'||quality==='auto'&&zoomed)?plant.detail:base;
 const key=plant.id+':'+mode+':'+stage;
 const frameURL=(n:number)=>assetURL('frames/'+plant.id+'_'+String(n+1).padStart(2,'0')+'.svg');
 const poster=mode==='macro'?assetURL('previews/'+plant.id+'-960.webp'):assetURL(plant.stages[stage].preview);
 const onStage=stage;
 const downloadAsset=asset;
 // The 3D viewer is independent of optional animation playback.
 const ready=active&&loadedKey===key&&['ready','refining','refine-error'].includes(status);
 const heading=mode==='macro'?'器官特寫':observation.cues[onStage];
 // Start the representative lightweight 3D model immediately on hydration.
 // Low-data connections still get the small model; only refinement is deferred.
 useEffect(()=>{
  const params=new URLSearchParams(location.search),i=assets.findIndex(p=>p.id===params.get('plant'));
  if(i>=0){setIndex(i);setDark(i===4);setStage(featuredStages[assets[i].id]??2);}
  const s=Number(params.get('stage')),hasStage=params.has('stage')&&Number.isInteger(s)&&s>=1&&s<=5,macro=params.get('mode')==='macro';
  if(hasStage)setStage(s-1);
  if(macro)setMode('macro');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const syncMotion=()=>{setReduced(motion.matches);if(motion.matches){filmRequest.current++;setFilmPreparing(false);setPlaying(false);setRotating(false);}};
  const syncNetwork=()=>setOffline(!navigator.onLine);
  syncMotion();syncNetwork();motion.addEventListener('change',syncMotion);window.addEventListener('online',syncNetwork);window.addEventListener('offline',syncNetwork);
  setActive(true);setStatus('loading');
  return()=>{filmRequest.current++;motion.removeEventListener('change',syncMotion);window.removeEventListener('online',syncNetwork);window.removeEventListener('offline',syncNetwork);};
 },[]);
 useEffect(()=>{
  if(!active)return;let stopped=false;setStatus('loading');setLoadedKey('');
  import('./renderer').then(({createPlantViewer})=>{
   if(stopped||!host.current)return;
   const instance=createPlantViewer(host.current,state=>{if(!stopped)setStatus(state);},ratio=>{
    zoomRatio.current=ratio;zoomGesture.current?.change(ratio);
    if(selectionRef.current.quality==='auto'&&ratio>1.45&&allowBackgroundModels())setZoomed(true);
   });
   viewer.current=instance;keyRef.current='';setMounted(n=>n+1);
  }).catch(()=>{if(!stopped)setStatus('error');});
  return()=>{stopped=true;viewer.current?.destroy();viewer.current=null;};
 },[active,generation]);
 // Optional animation is a separate panel, never an overlay on the 3D canvas.
 useEffect(()=>{
  if(!playing||!filmOpen)return;let last=performance.now(),raf=0,lastFrame=-1;
  function tick(now:number){
   const delta=Math.max(0,now-last);last=now;
   if(!document.hidden){
    filmTime.current=Math.min(FILM_DURATION,filmTime.current+delta);
    const next=Math.min(4,Math.floor(filmTime.current/FRAME_DURATION));
    if(next!==lastFrame){lastFrame=next;setFrame(next);}
   }
   if(filmTime.current<FILM_DURATION)raf=requestAnimationFrame(tick);
   else{setFrame(4);setPlaying(false);trackInteraction('plant_mode','film_complete:'+plant.id);}
  }
  const visibility=()=>{last=performance.now();};
  document.addEventListener('visibilitychange',visibility);raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);};
 },[playing,replay,plant.id,filmOpen]);
 useEffect(()=>{
  const instance=viewer.current;if(!active||!instance)return;let cancelled=false;
  const target=quality==='auto'&&!allowBackgroundModels()?base.lite:asset;
  instance.retain([...plant.stages.map(s=>assetURL(s.lite.file)),...plant.stages.map(s=>assetURL(s.file)),assetURL(plant.organ.lite.file),assetURL(plant.organ.file),assetURL(plant.detail.file)]);
  const timer=setTimeout(()=>{
   const same=keyRef.current===key;keyRef.current=key;
   void instance.load(assetURL(target.file),same).then(ok=>{if(!cancelled&&ok){setLoadedKey(key);trackInteraction('plant_model_ready',plant.id+':'+mode);}});
  },keyRef.current?150:0);
  return()=>{cancelled=true;clearTimeout(timer);};
 },[key,quality,zoomed,mounted,active]);
 useEffect(()=>{
  if(!ready)return;
  const gesture=createZoomGestureTracker(zoomRatio.current,kind=>trackInteraction('plant_controls',kind+':'+plant.id));
  zoomGesture.current=gesture;
  return()=>{gesture.cancel();zoomGesture.current=null;touches.current.clear();};
 },[ready,key,plant.id]);
 useEffect(()=>{viewer.current?.rotate(rotating&&!reduced);},[rotating,status,reduced]);
 useEffect(()=>{viewer.current?.backlight(backlit);},[backlit,status]);
 useEffect(()=>{viewer.current?.wireframe(wire);},[wire,status]);
 useEffect(()=>{viewer.current?.background(dark);},[dark,status]);
 function saveURL(id:string,m:'macro'|'whole',s:number){
  const u=new URL(location.href);u.searchParams.set('plant',id);
  if(m==='macro'){u.searchParams.delete('stage');u.searchParams.set('mode','macro');}else{u.searchParams.set('stage',String(s+1));u.searchParams.delete('mode');}
  history.replaceState(null,'',u);
 }
 function closeFilm(){filmRequest.current++;setFilmOpen(false);setPlaying(false);setFilmPreparing(false);setFilmMessage('');}
 function resetSelection(){
  setQuality('auto');setZoomed(false);setRotating(false);setSnapshotMessage('');setLoadedKey('');
  if(active)setStatus('loading');
 }
 function select(i:number){
  if(i===index)return;
  trackInteraction('plant_model',assets[i].id);closeFilm();resetSelection();
  const selected=featuredStages[assets[i].id]??2;
  setIndex(i);setStage(selected);setFrame(0);setMode('whole');setDark(i===4);setBacklit(false);setWire(false);setReferences(false);setAdvanced(false);
  saveURL(assets[i].id,'whole',selected);
 }
 function selectStage(s:number){
  if(mode==='whole'&&s===stage)return;
  trackInteraction('plant_stage',plant.id+'-'+(s+1));resetSelection();setStage(s);setMode('whole');saveURL(plant.id,'whole',s);
 }
 function selectMode(m:'macro'|'whole'){
  if(m===mode)return;
  trackInteraction('plant_mode',m);resetSelection();setMode(m);saveURL(plant.id,m,stage);
 }
 function selectQuality(value:string){
  if(!['auto','lite','balanced','detail'].includes(value)||value===quality||(value==='detail'&&mode!=='macro'))return;
  setQuality(value as typeof quality);setZoomed(false);trackInteraction('plant_controls','quality-'+value);
 }
 function start3D(){
  trackInteraction('plant_mode','3d');setLoadedKey('');setStatus('loading');setSnapshotMessage('');setActive(true);setGeneration(n=>n+1);
 }
 function stop(){
  trackInteraction('plant_mode','static');setLoadedKey('');setActive(false);setStatus('idle');setRotating(false);setBacklit(false);setWire(false);setZoomed(false);setSnapshotMessage('');
 }
 async function playFrom(start:number){
  if(reduced||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  setFilmOpen(true);const token=++filmRequest.current;setFilmPreparing(true);setFilmMessage('');setFrame(start);
  trackInteraction('plant_mode','replay:'+plant.id);
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   await Promise.race([Promise.all(plant.stages.map((_,i)=>{const image=new Image();image.src=frameURL(i);return image.decode();})),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('frame timeout')),8000);})]);
   if(token!==filmRequest.current)return;
   setFilmPreparing(false);filmTime.current=start*FRAME_DURATION;setReplay(n=>n+1);setPlaying(true);
  }catch{if(token===filmRequest.current){setFilmPreparing(false);setFilmMessage('動畫暫時無法載入，仍可使用 3D 的生長時間軸。');}}
  finally{if(timer)clearTimeout(timer);}
 }
 function toggleFilm(){
  if(playing){setPlaying(false);trackInteraction('plant_mode','film_pause:'+plant.id);return;}
  if(filmPreparing){filmRequest.current++;setFilmPreparing(false);return;}
  void playFrom(frame===4?0:frame);
 }
 async function snapshot(){
  if(!viewer.current)return;setSnapshotting(true);setSnapshotMessage('');
  try{
   const blob=await viewer.current.snapshot();
   if(!blob)throw Error('snapshot unavailable');
   const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=plant.id+'-3D.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000);setSnapshotMessage('已建立 PNG 下載。');trackInteraction('plant_download','png:'+plant.id);
  }catch{setSnapshotMessage('無法儲存視角，請稍後重試，或下載 SVG。');}finally{setSnapshotting(false);}
 }
 function trackDrag(){if(dragTracked.current===key)return;dragTracked.current=key;trackInteraction('plant_controls','drag:'+plant.id);}

 return <section data-animation={playing} data-3d-ready={ready} className="plant-observatory" aria-label="植物模型探索">
  <div className="plant-picker" role="group" aria-label="選擇植物">{assets.map((p,i)=><button key={p.id} aria-pressed={i===index} className={i===index?'selected':''} onClick={()=>select(i)}><img src={assetURL('previews/'+p.id+'-480.webp')} alt="" width={64} height={64} loading="lazy" decoding="async"/><span>{p.name}</span><span className="plant-selected-mark" aria-hidden="true">{i===index?'✓':''}</span></button>)}</div>
  <div className="plant-identity"><h2>{plant.name}</h2><p className="plant-observation-question">{observation.question}</p></div>
  <div className="plant-workbench">
   <div className="plant-visual-column">
    <div className="plant-scene" data-state={status} data-dark={dark}
     onWheelCapture={e=>{if(e.isTrusted&&ready&&e.target instanceof HTMLCanvasElement)zoomGesture.current?.start('wheel');}}
     onPointerDownCapture={e=>{
      if(!e.isTrusted||!ready||e.pointerType!=='touch'||!(e.target instanceof HTMLCanvasElement))return;
      touches.current.add(e.pointerId);if(touches.current.size===2){dragStart.current=null;zoomGesture.current?.start('pinch');}
     }}
     onPointerUpCapture={e=>{touches.current.delete(e.pointerId);if(touches.current.size<2)zoomGesture.current?.end('pinch');}}
     onPointerCancelCapture={e=>{touches.current.delete(e.pointerId);if(touches.current.size<2)zoomGesture.current?.end('pinch');}}
     onPointerDown={e=>{if(ready&&e.target instanceof HTMLCanvasElement)dragStart.current={x:e.clientX,y:e.clientY};}}
     onPointerMove={e=>{const p=dragStart.current;if(ready&&touches.current.size<2&&p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>8){trackDrag();dragStart.current=null;}}}
     onPointerUp={()=>{dragStart.current=null;}} onPointerCancel={()=>{dragStart.current=null;}}>
     <div ref={host} className="plant-canvas-host" style={{opacity:ready?1:0,pointerEvents:ready?undefined:'none'}} hidden={!active||status==='error'} aria-hidden={!ready}/>
     {!ready&&<img className="plant-poster" src={poster} srcSet={mode==='macro'?assetURL('previews/'+plant.id+'-480.webp')+' 480w, '+poster+' 960w':undefined} sizes="(max-width:760px) 100vw, 65vw" alt={plant.name+'｜'+(mode==='macro'?observation.macro:plant.stages[onStage].label)+'的模型預覽'} width={720} height={720} fetchPriority="high" decoding="async"/>}
     <span className="plant-scene-label">{heading}</span>
     <span className="plant-3d-label" role="status">{ready?'3D・可操作':status==='error'?'圖片預覽':status==='idle'?'圖片模式':'3D 載入中…'}</span>
     {ready&&<span className="plant-image-caption"><span className="plant-mouse-hint">滑鼠拖曳旋轉・滾輪縮放</span><span className="plant-touch-hint">拖曳旋轉・雙指縮放</span></span>}
    </div>
    {mode==='whole'&&<div className="plant-player" role="group" aria-label="植物生長時間軸">
     <span className="plant-stage-title">生長階段</span>
     <div className="plant-time-control"><input type="range" min={0} max={4} step={1} value={onStage} onChange={e=>selectStage(Number(e.currentTarget.value))} aria-label="選擇生長階段" aria-valuetext={plant.stages[onStage].label+'，'+(onStage+1)+' / 5'} /><div className="plant-time-labels" aria-hidden="true"><span>{plant.stages[0].label}</span><span>{plant.stages[4].label}</span></div></div>
     <span className="plant-time-count" aria-hidden="true">{onStage+1}/5</span>
    </div>}
   </div>
   <aside className="plant-observation-panel" aria-label="觀察與操作">
    <div className="plant-stage-caption" aria-live="polite">
     <p className="plant-current-heading">{mode==='macro'?'器官特寫':heading}</p>
     <p>{mode==='macro'?focus[plant.id]:observation.details[onStage]}</p>
    </div>
    <div className="plant-primary-actions">
     <button className="plant-primary" onClick={()=>selectMode(mode==='macro'?'whole':'macro')}>{mode==='macro'?'← 回到全株':'近看：'+observation.macro.replace(/^看/,'')+' →'}</button>
    </div>
    <div className="plant-local-tools" aria-label="模型操作">
     <div className="plant-tools-heading"><h3>視角與縮放</h3>{ready&&!reduced&&<button className="plant-rotate-toggle" aria-pressed={rotating} onClick={()=>{setRotating(!rotating);trackInteraction('plant_controls',rotating?'rotate-off':'rotate-on');}}>{rotating?'停止旋轉':'自動旋轉'}</button>}</div>
     <div className="plant-view-controls" role="group" aria-label="3D 視角與縮放">
      <div className="plant-view-angles"><button disabled={!ready} onClick={()=>{viewer.current?.view('front');trackInteraction('plant_controls','front');}}>正面</button><button disabled={!ready} onClick={()=>{viewer.current?.view('back');trackInteraction('plant_controls','back');}}>背面</button><button disabled={!ready} onClick={()=>{viewer.current?.view('side');trackInteraction('plant_controls','side');}}>側面</button></div>
      <div className="plant-view-zoom"><button disabled={!ready} aria-label="縮小模型" onClick={()=>{viewer.current?.zoom(1.28);trackInteraction('plant_controls','zoom_out');}}>−</button><button disabled={!ready} aria-label="重置視角" onClick={()=>{viewer.current?.view('front');trackInteraction('plant_controls','reset_view');}}>重置</button><button disabled={!ready} aria-label="放大模型" onClick={()=>{viewer.current?.zoom(.78);trackInteraction('plant_controls','zoom_in');}}>＋</button></div>
     </div>
     <div className="plant-feedback" aria-label="載入狀態">
      {status==='error'?<p role="alert">3D 暫時無法顯示，可重試或繼續看圖片。</p>:offline?<p role="status">目前離線，仍可使用已載入的模型或圖片。</p>:status==='refining'?<p role="status">正在補載細節…</p>:status==='refine-error'?<p role="status">細節未載入，仍可操作目前模型。</p>:null}
      {((!active&&status==='idle')||status==='error')&&<button className="plant-retry" onClick={start3D}>{status==='error'?'重試 3D':'開啟可旋轉模型'}</button>}
     </div>
    </div>
    <details className="plant-disclosure plant-advanced-disclosure" open={advanced} onToggle={e=>setAdvanced(e.currentTarget.open)}>
     <summary>進階顯示設定</summary>
     <div className="plant-tool-panel">
      {active?<><div className="plant-advanced-controls" role="group" aria-label="進階顯示設定"><button disabled={!ready} aria-pressed={dark} onClick={()=>{setDark(!dark);trackInteraction('plant_controls',dark?'dark-off':'dark-on');}}>深色背景</button><button disabled={!ready} aria-pressed={wire} onClick={()=>{setWire(!wire);trackInteraction('plant_controls',wire?'wire-off':'wire-on');}}>網格</button><button disabled={!ready} aria-pressed={backlit} onClick={()=>{setBacklit(!backlit);trackInteraction('plant_controls',backlit?'backlight-off':'backlight-on');}}>逆光</button></div><label className="plant-quality">模型細節<select value={quality} disabled={!ready} onChange={e=>selectQuality(e.target.value)}><option value="auto">自動（放大時補載）</option><option value="lite">輕量（{mb(base.lite.bytes)}）</option><option value="balanced">細緻（{mb(base.bytes)}）</option>{mode==='macro'&&<option value="detail">精細（{mb(plant.detail.bytes)}）</option>}</select></label><button className="plant-static-button" onClick={stop}>只看圖片（省流量）</button></>:<p>開啟 3D 後可調整顯示方式。</p>}
     </div>
    </details>
    {!reduced&&<div className="plant-optional-film">
     <button className="plant-film-link" aria-expanded={filmOpen} aria-controls="plant-film-panel" onClick={()=>filmOpen?closeFilm():void playFrom(0)}>{filmOpen?'收起生長動畫':'▷ 看生長動畫（12 秒）'}</button>
     {filmOpen&&<div id="plant-film-panel" className="plant-film-panel">
      <div className="plant-film-mini" data-dark={dark} role="img" aria-label={plant.name+'・'+plant.stages[frame].label}>
       <img src={frameURL(frame)} alt="" width={1000} height={1040} decoding="async"/>
      </div>
      <div className="plant-film-mini-controls"><button aria-label={playing?'暫停生長動畫':filmPreparing?'取消載入動畫':'播放生長動畫'} onClick={toggleFilm}>{playing?'暫停':filmPreparing?'取消':frame===4?'重播':'播放'}</button><span>{observation.cues[frame]} · {frame+1}/5</span></div>
      {filmPreparing&&<p role="status">正在準備動畫…</p>}{filmMessage&&<p role="alert">{filmMessage}</p>}
     </div>}
    </div>}
   </aside>
  </div>
  <div className="plant-extra" aria-label="更多探索">
   <details key={plant.id} className="plant-disclosure" onToggle={e=>setReferences(e.currentTarget.open)}>
    <summary>植物資料與參考照片</summary>
    {references&&<div className="plant-reference-content"><p><strong>{plant.name}</strong> · {places[plant.id]}<br/><i lang="la">{plant.latin}</i></p><p>{plant.note}</p><p>照片來自不同地區，並非日南同一株植物的連續紀錄。模型依植物資料及照片作美術重建，含生成紋理；五個觀察姿態並不代表相同的時間長度，仍須回到實株觀察。</p><div className="plant-reference-grid">{plant.photos.map(p=><figure key={p.file}><a href={p.source} target="_blank" rel="noopener noreferrer"><img src={assetURL(p.file)} alt={p.note||p.title} loading="lazy" width={360} height={270}/></a><figcaption><strong>{p.type==='illustration'?'植物圖示':p.note}</strong><span>{p.author}</span><a href={p.licenseUrl} target="_blank" rel="noopener noreferrer">{p.license}</a> · <a href={p.source} target="_blank" rel="noopener noreferrer">原圖與來源 ↗</a></figcaption></figure>)}</div><a className="underlined-link" href={urls[plant.id].url} target="_blank" rel="noopener noreferrer">{urls[plant.id].title} ↗</a></div>}
   </details>
   <details className="plant-disclosure">
    <summary>下載素材</summary>
    <div className="plant-actions"><a href={assetURL(downloadAsset.file)} download={plant.id+'-'+(mode==='macro'?'macro':onStage+1)+'.glb'} onClick={()=>trackInteraction('plant_download','glb:'+plant.id)}>3D 模型 GLB <small>{mb(downloadAsset.bytes)}</small></a>{mode==='whole'&&<a href={assetURL('svg/'+plant.id+'_'+String(onStage+1).padStart(2,'0')+'.svg')} download onClick={()=>trackInteraction('plant_download','svg:'+plant.id)}>向量圖 SVG</a>}<button disabled={!ready||snapshotting} onClick={snapshot}>{snapshotting?'正在儲存…':'目前視角 PNG'}</button></div>
    {!ready&&<p>3D 就緒後可儲存目前視角。</p>}{snapshotMessage&&<p role="status">{snapshotMessage}</p>}
   </details>
  </div>
 </section>
}
