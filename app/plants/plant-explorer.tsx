'use client';
import { trackInteraction } from '../analytics-navigation';
import {useEffect,useRef,useState} from 'react';
import assets from './assets.json';
import {sitePath} from '../site-path';
import {allowBackgroundModels} from './model-cache';
import type {PlantViewer} from './renderer';

const FILM_DURATION=12000, FRAME_DURATION=2400, HANDOFF_DURATION=800;
type State='idle'|'loading'|'ready'|'error'|'refining'|'refine-error';
const places:Record<string,string>={casuarina:'海風裡的枝梢',rice:'田間的稻穗',taro:'舒展的盾形葉',koelreuteria:'換季的樹色',saccharum:'河床的銀白穗',broussonetia:'路旁的葉與果'};
const focus:Record<string,string>={casuarina:'細看綠色小枝的節段，再找找木質果序上的裂口。',rice:'沿著分枝往下看，穀粒各自掛在細梗上。',taro:'從葉面中央往外看，細脈順著彎曲的葉面展開。',koelreuteria:'近看三瓣蒴果的紙質表面，再回到複葉的排列。',saccharum:'靠近銀白花序，看看分枝間細細的長毛。',broussonetia:'比較葉面的粗糙感，以及熟果上密集的橙紅突起。'};
const urls:Record<string,{title:string,url:string}>={casuarina:{title:'NParks｜Casuarina equisetifolia',url:'https://www.nparks.gov.sg/florafaunaweb/flora/2/7/2793'},rice:{title:'Julius Kühn-Institut｜BBCH 生育期圖譜',url:'https://www.julius-kuehn.de/media/Veroeffentlichungen/bbch%20epaper%20en/page.pdf'},taro:{title:'NC State Extension｜Colocasia esculenta',url:'https://plants.ces.ncsu.edu/plants/colocasia-esculenta/'},koelreuteria:{title:'中央研究院｜數位典藏植物資料',url:'https://digiarch.sinica.edu.tw/content/subject/resource_content.jsp?id=442'},saccharum:{title:'中國植物志｜甜根子草',url:'https://db.kib.ac.cn/CNFlora/SearchResult.aspx?cpni=CPNI-233-12069'},broussonetia:{title:'NC State Extension｜Broussonetia papyrifera',url:'https://plants.ces.ncsu.edu/plants/broussonetia-papyrifera/'}};
const assetURL=(file:string)=>sitePath('/plants/'+file);
const mb=(bytes:number)=>(bytes/1048576).toFixed(1)+' MB';
export default function PlantExplorer(){
 const [index,setIndex]=useState(2),[stage,setStage]=useState(2),[mode,setMode]=useState<'macro'|'whole'>('whole'),[quality,setQuality]=useState<'auto'|'lite'|'balanced'|'detail'>('auto');
 const [active,setActive]=useState(false),[status,setStatus]=useState<State>('idle'),[rotating,setRotating]=useState(false),[backlit,setBacklit]=useState(false),[wire,setWire]=useState(false),[dark,setDark]=useState(false),[references,setReferences]=useState(false),[snapshotting,setSnapshotting]=useState(false),[mounted,setMounted]=useState(0),[zoomed,setZoomed]=useState(false),[shown,setShown]=useState(''),[generation,setGeneration]=useState(0);
 const [handoff,setHandoff]=useState(false),[playing,setPlaying]=useState(false),[frame,setFrame]=useState(0),[elapsed,setElapsed]=useState(0),[replay,setReplay]=useState(0);
 const [offline,setOffline]=useState(false),[reduced,setReduced]=useState(false),[snapshotMessage,setSnapshotMessage]=useState(''),[filmPreparing,setFilmPreparing]=useState(false),[filmMessage,setFilmMessage]=useState('');
 const filmRequest=useRef(0);
 const host=useRef<HTMLDivElement>(null),viewer=useRef<PlantViewer|null>(null),keyRef=useRef(''),selectionRef=useRef({quality});selectionRef.current={quality};
 const plant=assets[index],base=mode==='macro'?plant.organ:plant.stages[stage];
 const asset=quality==='lite'||quality==='auto'&&!zoomed?base.lite:mode==='macro'&&(quality==='detail'||quality==='auto'&&zoomed)?plant.detail:base;
 const key=plant.id+':'+mode+':'+stage;
 const frameURL=(n:number)=>assetURL('frames/'+plant.id+'_'+String(n+1).padStart(2,'0')+'.svg');
 const poster=mode==='macro'?assetURL('previews/'+plant.id+'-960.webp'):assetURL(plant.stages[stage].preview);
 const onStage=playing?frame:stage;
 const downloadAsset=playing?plant.stages[frame].lite:asset;
 const modelReady=active&&['ready','refining','refine-error'].includes(status);
 const ready=modelReady&&!playing;
 const heading=mode==='macro'?'葉與花果特寫':plant.stages[onStage].label;
 useEffect(()=>{
  const params=new URLSearchParams(location.search),i=assets.findIndex(p=>p.id===params.get('plant'));
  if(i>=0){setIndex(i);setDark(i===4);}
  const s=Number(params.get('stage'));if(params.has('stage')&&Number.isInteger(s)&&s>=1&&s<=5)setStage(s-1);
  if(params.get('mode')==='macro')setMode('macro');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const syncMotion=()=>{setReduced(motion.matches);if(motion.matches){filmRequest.current++;setFilmPreparing(false);setPlaying(false);setHandoff(false);setRotating(false);}};
  const syncNetwork=()=>setOffline(!navigator.onLine);
  syncMotion();syncNetwork();motion.addEventListener('change',syncMotion);window.addEventListener('online',syncNetwork);window.addEventListener('offline',syncNetwork);
  return()=>{filmRequest.current++;motion.removeEventListener('change',syncMotion);window.removeEventListener('online',syncNetwork);window.removeEventListener('offline',syncNetwork);};
 },[]);
 useEffect(()=>{
  if(!active)return;let stopped=false;setStatus('loading');
  import('./renderer').then(({createPlantViewer})=>{
   if(stopped||!host.current)return;
   const instance=createPlantViewer(host.current,state=>{if(!stopped)setStatus(state);},ratio=>{if(selectionRef.current.quality==='auto'&&ratio>1.45&&allowBackgroundModels())setZoomed(true);});
   viewer.current=instance;keyRef.current='';setMounted(n=>n+1);
  }).catch(()=>{if(!stopped)setStatus('error');});
  return()=>{stopped=true;viewer.current?.destroy();viewer.current=null;};
 },[active,generation]);
 // Opt-in film: no model or five-frame download before visitors choose to explore.
 useEffect(()=>{
  if(!playing)return;let last=performance.now(),time=0,raf=0,lastPercent=-1;
  function tick(now:number){
   const delta=Math.max(0,now-last);last=now;
   if(!document.hidden){time+=delta;const percent=Math.floor(Math.min(time/FILM_DURATION,1)*100);if(percent!==lastPercent){lastPercent=percent;setElapsed(percent/100);}setFrame(Math.min(4,Math.floor(time/FRAME_DURATION)));}
   if(time<FILM_DURATION)raf=requestAnimationFrame(tick);else{setFrame(4);setHandoff(active);setPlaying(false);trackInteraction('plant_mode','film_complete:'+plant.id);}
  }
  const visibility=()=>{last=performance.now();};document.addEventListener('visibilitychange',visibility);raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);};
 },[index,playing,replay,active,plant.id]);
 useEffect(()=>{
  const instance=viewer.current;if(!active||!instance)return;let cancelled=false;
  const target=quality==='auto'&&!allowBackgroundModels()?base.lite:asset;
  instance.retain([...plant.stages.map(s=>assetURL(s.lite.file)),...plant.stages.map(s=>assetURL(s.file)),assetURL(plant.organ.lite.file),assetURL(plant.organ.file),assetURL(plant.detail.file)]);
  const same=keyRef.current===key;keyRef.current=key;
  void instance.load(assetURL(target.file),same).then(ok=>{if(!cancelled&&ok){setShown(target.file);trackInteraction('plant_model_ready',plant.id+':'+mode);}});
  return()=>{cancelled=true;};
 },[key,quality,zoomed,mounted,active]);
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
 function cancelFilmPreparation(){filmRequest.current++;setFilmPreparing(false);setFilmMessage('');}
 function resetSelection(){
  cancelFilmPreparation();setHandoff(false);setPlaying(false);setQuality('auto');setZoomed(false);setShown('');setRotating(false);setSnapshotMessage('');
  if(active)setStatus('loading');
 }
 function select(i:number){
  if(i===index)return;trackInteraction('plant_model',assets[i].id);resetSelection();setIndex(i);setStage(2);setMode('whole');setDark(i===4);setBacklit(false);setWire(false);setReferences(false);saveURL(assets[i].id,'whole',2);
 }
 function selectStage(s:number){
  if(!playing&&mode==='whole'&&s===stage)return;
  trackInteraction('plant_stage',plant.id+'-'+(s+1));
  if(mode!=='whole'||s!==stage){resetSelection();setStage(s);setMode('whole');}
  else {setHandoff(false);setPlaying(false);}
  saveURL(plant.id,'whole',s);
 }
 function selectMode(m:'macro'|'whole'){
  if(m===mode&&!playing)return;
  trackInteraction('plant_mode',m);if(m===mode){selectStage(frame);return;}
  resetSelection();setMode(m);saveURL(plant.id,m,stage);
 }
 function start3D(){
  cancelFilmPreparation();trackInteraction('plant_mode','3d');setHandoff(false);setStatus('loading');setSnapshotMessage('');setActive(true);setGeneration(n=>n+1);
 }
 function stop(){
  cancelFilmPreparation();trackInteraction('plant_mode','static');setHandoff(false);setActive(false);setStatus('idle');setRotating(false);setBacklit(false);setWire(false);setZoomed(false);setSnapshotMessage('');
 }
 async function play(){
  if(playing){selectStage(frame);return;}
  if(filmPreparing){cancelFilmPreparation();return;}
  if(reduced){selectStage(0);return;}
  trackInteraction('plant_mode','replay');const token=++filmRequest.current;setFilmPreparing(true);setFilmMessage('');
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   await Promise.race([Promise.all(plant.stages.map((_,i)=>{const image=new Image();image.src=frameURL(i);return image.decode();})),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('frame timeout')),8000);})]);
   if(token!==filmRequest.current)return;
   setFilmPreparing(false);
   if(mode!=='whole'||stage!==4)resetSelection();
   setHandoff(false);setMode('whole');setStage(4);setRotating(false);setFrame(0);setElapsed(0);setReplay(n=>n+1);setPlaying(true);saveURL(plant.id,'whole',4);
  }catch{if(token===filmRequest.current){setFilmPreparing(false);setFilmMessage('動畫暫時無法載入，仍可直接切換生長階段。');}}
  finally{if(timer)clearTimeout(timer);}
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
 return <section data-intro={playing} data-handoff={handoff} className="plant-observatory" aria-label="植物模型探索">
  <div className="plant-picker" role="group" aria-label="選擇植物">{assets.map((p,i)=><button key={p.id} aria-pressed={i===index} className={i===index?'selected':''} onClick={()=>select(i)}><img src={assetURL('previews/'+p.id+'-480.webp')} alt="" width={64} height={64} loading="lazy" decoding="async"/><span>{p.name}</span><span className="plant-selected-mark" aria-hidden="true">{i===index?'✓':''}</span></button>)}</div>
  <div className="plant-workbench">
   <div className="plant-visual-column">
    <div className="plant-identity"><div><p className="plant-place">{places[plant.id]}</p><h2>{plant.name}</h2><p className="plant-latin" lang="la">{plant.latin}</p></div><span className="plant-count">{String(index+1).padStart(2,'0')} / 06</span></div>
    <div className="plant-modes" role="group" aria-label="觀察範圍"><button aria-pressed={mode==='whole'} onClick={()=>selectMode('whole')}>全株生長</button><button aria-pressed={mode==='macro'} onClick={()=>selectMode('macro')}>葉與花果特寫</button></div>
    <div className="plant-scene" data-state={status} data-dark={dark&&active}>
     <div ref={host} className="plant-canvas-host" style={{opacity:playing||!modelReady?0:1,pointerEvents:playing||!modelReady?'none':undefined}} hidden={!active||status==='error'}/>
     {!ready&&!showFilm&&<img className="plant-poster" src={poster} srcSet={mode==='macro'?assetURL('previews/'+plant.id+'-480.webp')+' 480w, '+poster+' 960w':undefined} sizes="(max-width:760px) 100vw, 65vw" alt={plant.name+'｜'+heading+'的模型預覽'} width={720} height={720} fetchPriority="high" decoding="async"/>}
     {showFilm&&<div className={'plant-film'+(!playing&&modelReady?' plant-film-release':'')} aria-label="植物生長影格動畫">{plant.stages.map((s,i)=><img key={s.label} src={frameURL(i)} className={i===frame?'current':''} alt={i===frame?plant.name+'・'+s.label:''} aria-hidden={i!==frame} width={1000} height={1040} fetchPriority={i===0?'high':'auto'}/>)}</div>}
     <span className="plant-scene-label">{heading}{mode==='whole'?' · '+(onStage+1)+' / 5':''}</span>
     {playing&&<div className="plant-film-track" role="progressbar" aria-label="生長影格播放進度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(elapsed*100)}><i style={{transform:'scaleX('+elapsed+')'}}/></div>}
     {ready&&<span className="plant-image-caption">拖曳旋轉・雙指縮放</span>}
    </div>
    <div className="plant-primary-actions">
     {playing?<button className="plant-primary" onClick={()=>selectStage(frame)}>■ 停在這個階段</button>:active&&status==='error'?<button className="plant-primary" onClick={start3D}>重試 3D</button>:active?<button className="plant-primary" onClick={stop}>{status==='loading'?'取消載入':'回到圖片'}</button>:<button className="plant-primary" onClick={start3D}>◉ 旋轉看 3D</button>}
     {mode==='whole'&&!playing&&!reduced&&<button className="plant-secondary" onClick={play}>{filmPreparing?'取消準備動畫':'▷ 看生長動畫'} {!filmPreparing&&<small>12 秒</small>}</button>}
    </div>
    {filmPreparing&&<p className="plant-message" role="status">正在準備生長影格…</p>}{filmMessage&&<p className="plant-message" role="alert">{filmMessage}</p>}
    {offline&&<p className="plant-message" role="status">目前離線。已快取的內容仍可能可用，連線後可重試。</p>}
    {active&&!playing&&<p className="plant-message" role={status==='error'?'alert':'status'}>{status==='loading'?'正在載入 3D，圖片仍可瀏覽。':status==='error'?'3D 暫時無法顯示，可重試或繼續看圖片。':status==='refining'?'正在補載細節…':status==='refine-error'?'精細模型載入失敗，仍可操作目前模型。':shown.includes('-lite')?'輕量 3D 已就緒':'3D 已就緒'}</p>}
    {mode==='whole'&&<div className="plant-stage-block"><p className="plant-section-label">選擇生長階段</p><div className="plant-stages" role="group" aria-label={plant.name+'的生長狀態'}>{plant.stages.map((s,i)=><button key={s.label} aria-pressed={onStage===i} onClick={()=>selectStage(i)}><small>{String(i+1).padStart(2,'0')}</small><span>{s.label}</span></button>)}</div></div>}
    {ready&&<div className="plant-view-controls" role="group" aria-label="3D 視角與縮放"><div><button onClick={()=>{viewer.current?.view('front');trackInteraction('plant_controls','front');}}>正面</button><button onClick={()=>{viewer.current?.view('back');trackInteraction('plant_controls','back');}}>葉背</button><button onClick={()=>{viewer.current?.view('side');trackInteraction('plant_controls','side');}}>側面</button></div><div><button aria-label="放大模型" onClick={()=>viewer.current?.zoom(.78)}>＋</button><button aria-label="縮小模型" onClick={()=>viewer.current?.zoom(1.28)}>－</button></div></div>}
   </div>
   <aside className="plant-info">
    <p className="plant-section-label">找找看</p><h3>{mode==='macro'?'靠近一點':heading}</h3><p className="plant-focus">{focus[plant.id]}</p>
    <button className="plant-reference-thumb" onClick={()=>{setReferences(true);requestAnimationFrame(()=>document.getElementById('plant-reference-heading')?.focus());}}><img src={assetURL(plant.photos[onStage%plant.photos.length].file)} alt={plant.name+"的參考照片"} width={360} height={220} loading="lazy" decoding="async"/><span><strong>對照真實照片 ↗</strong><small>{plant.photos[onStage%plant.photos.length].author} · {plant.photos[onStage%plant.photos.length].license}</small></span></button>
    <details className="plant-disclosure"><summary>認識這株植物</summary><p className="plant-note">{plant.note}</p><p>學名：<i lang="la">{plant.latin}</i></p><p>五個觀察姿態並非等長生長時間；以實株觀察為準。</p></details>
    {active&&<details className="plant-disclosure" ><summary>進階 3D 工具</summary><div className="plant-advanced-controls" role="group" aria-label="進階觀察工具"><button disabled={!ready} aria-pressed={dark} onClick={()=>setDark(!dark)}>深色背景</button><button disabled={!ready} aria-pressed={wire} onClick={()=>setWire(!wire)}>網格</button><button disabled={!ready} aria-pressed={backlit} onClick={()=>setBacklit(!backlit)}>逆光</button>{!reduced&&<button disabled={!ready} aria-pressed={rotating} onClick={()=>setRotating(!rotating)}>{rotating?'停止旋轉':'自動旋轉'}</button>}</div><label className="plant-quality">模型細節<select value={quality} disabled={playing||status==='loading'} onChange={e=>{setQuality(e.target.value as typeof quality);setZoomed(false);}}><option value="auto">自動・放大時補載</option><option value="lite">輕量（{mb(base.lite.bytes)}）</option><option value="balanced">細緻（{mb(base.bytes)}）</option>{mode==='macro'&&<option value="detail">精細（{mb(plant.detail.bytes)}）</option>}</select></label><p>慢速連線或省流量模式下，自動設定使用輕量模型。</p></details>}
    <details className="plant-disclosure"><summary>下載模型與圖片</summary><div className="plant-actions"><a href={assetURL(downloadAsset.file)} download={plant.id+'-'+(mode==='macro'?'macro':onStage+1)+'.glb'} onClick={()=>trackInteraction('plant_download','glb:'+plant.id)}>3D 模型 GLB <small>{mb(downloadAsset.bytes)}</small></a>{mode==='whole'&&<a href={assetURL('svg/'+plant.id+'_'+String(onStage+1).padStart(2,'0')+'.svg')} download onClick={()=>trackInteraction('plant_download','svg:'+plant.id)}>向量圖 SVG</a>}<button disabled={!ready||snapshotting} onClick={snapshot}>{snapshotting?'正在儲存…':'目前視角 PNG'}</button></div><p>{!ready?'開啟 3D 後可儲存目前視角。':'可儲存目前的 3D 視角。'}模型為美術重建，可用於支援 glTF 的三維軟體。</p>{snapshotMessage&&<p role="status">{snapshotMessage}</p>}</details>
   </aside>
  </div>
  <div className="plant-sources"><button id="plant-reference-heading" className="plant-sources-toggle" aria-expanded={references} aria-controls="plant-reference-content" onClick={()=>setReferences(!references)}><span>{plant.name}的照片與資料來源</span><b aria-hidden="true">{references?'−':'+'}</b></button>
   <div id="plant-reference-content" hidden={!references}>{references&&<><p>照片來自不同地區，保留作者與授權；並非日南同一株植物的連續紀錄。</p><div className="plant-reference-grid">{plant.photos.map(p=><figure key={p.file}><a href={p.source} target="_blank" rel="noopener noreferrer"><img src={assetURL(p.file)} alt={p.note||p.title} loading="lazy" width={360} height={270}/></a><figcaption><strong>{p.type==='illustration'?'植物圖示':p.note}</strong><span>{p.author}</span><a href={p.licenseUrl} target="_blank" rel="noopener noreferrer">{p.license}</a> · <a href={p.source} target="_blank" rel="noopener noreferrer">原圖與來源 ↗</a></figcaption></figure>)}</div><a className="underlined-link" href={urls[plant.id].url} target="_blank" rel="noopener noreferrer">{urls[plant.id].title} ↗</a></>}</div>
  </div>
 </section>
}
