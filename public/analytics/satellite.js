// First-party only. No query strings, text content, field values, raw URLs or user identifiers.
(() => {
  'use strict';
  if (!['train.rinancommons.com','speaker.rinancommons.com'].includes(location.hostname) ||
      window.rinanSatellite || !document.body || !crypto.randomUUID) return;
  window.rinanSatellite = true;
  const endpoint = 'https://rinan-first-party-analytics.jimmy10107-tw.workers.dev/events';
  const key = 'rinan-first-party-consent-v1', sessionKey = 'rinan-satellite-v1';
  const blocked = () => navigator.globalPrivacyControl || ['1','yes'].includes(navigator.doNotTrack);
  function enabled() {
    try { return !blocked() && localStorage.getItem(key) !== 'denied'; } catch { return false; }
  }
  const approvedPages=new Set(["/lesson/TB-W1/", "/lesson/TB-W2/", "/lesson/TB-W3/", "/lesson/TB-W4/", "/lesson/TB-W5/", "/lesson/TB-W6/", "/lesson/LC01/", "/lesson/LC02/", "/lesson/LC03/", "/lesson/LC04/", "/lesson/LC05/", "/lesson/LC06/", "/lesson/LC07/", "/lesson/LC08/", "/lesson/LC09/", "/lesson/CAREER-01/", "/lesson/CAREER-02/", "/lesson/CAREER-03/", "/lesson/EXT-01/", "/lesson/EXT-02/", "/lesson/EXT-03/", "/lesson/CN-01/", "/lesson/CN-02/", "/lesson/CN-03/", "/lesson/CN-04/", "/lesson/CN-05/", "/lesson/CN-06/", "/lesson/CN-07/", "/lesson/CN-08/", "/lesson/CN-09/", "/lesson/CN-10/", "/lesson/CN-11/", "/lesson/CN-12/", "/lesson/CN-13/", "/lesson/CN-14/", "/lesson/CN-15/", "/lesson/CN-16/", "/lesson/PS-01/", "/lesson/PS-02/", "/lesson/PS-03/", "/lesson/PS-04/", "/lesson/PS-05/", "/lesson/HR-01/", "/lesson/HR-02/", "/lesson/HR-03/", "/lesson/NT-01/", "/lesson/NT-02/", "/lesson/NT-03/", "/lesson/NT-04/", "/lesson/NT-05/", "/lesson/NT-06/", "/lesson/DL-01/", "/lesson/DL-02/", "/lesson/DL-03/", "/lesson/DL-04/", "/lesson/LD-01/", "/lesson/LD-02/", "/lesson/LD-03/", "/lesson/LD-04/", "/lesson/LD-05/", "/lesson/LD-06/", "/lesson/LD-07/", "/lesson/LD-08/", "/lesson/CV-01/", "/lesson/CV-02/", "/lesson/CV-03/", "/lesson/CV-04/", "/lesson/SE-01/", "/lesson/PY-01/", "/lesson/PY-02/", "/lesson/PY-03/", "/lesson/PY-04/", "/lesson/PY-05/", "/lesson/DA-01/", "/lesson/DA-02/", "/lesson/DA-03/", "/lesson/DA-04/", "/lesson/RB-01/", "/lesson/PL-01/", "/lesson/PL-02/", "/lesson/PH-01/", "/lesson/PH-02/", "/lesson/PH-03/", "/lesson/PH-04/", "/lesson/AI-01/", "/case/rinan/", "/case/career/", "/case/song/", "/case/books/", "/case/salary/", "/case/data/"]);
  const ids=new Set(["allStages", "applySenseBrandBtn", "auditNextPageBtn", "auditPrevPageBtn", "auditTabAll", "auditTabCore", "cancelResetBtn", "clearF", "clearMediaFilterBtn", "clearSkillSearchBtn", "closeAuditModalBtn", "closeMediaModalBtn", "closeSearchModalBtn", "closeShortcutsBtn", "confirmResetBtn", "copy", "copyCanvasSpecBtn", "copyEyesPromptBtn", "copyLlmsBtn", "copyModalTakeawayBtn", "copyPromptBtn", "copyStarterHtmlBtn", "coreCheckAllBtn", "coreResetBtn", "dkNext", "dkPause", "dkPrev", "downloadAuditMdBtn", "downloadLlmsBtn", "downloadPromptBtn", "downloadStarterHtmlBtn", "emilModeBad", "emilModeGood", "epBtn0", "epBtn1", "exportProgressBtn", "fillRinanHeroBtn", "finish", "fontScaleBtn", "footerAuditBtn", "heroMuteBtn", "heroPlayBtn", "highContrastBtn", "installTabA", "installTabB", "jumpBackBtn", "lbNext", "lbPrev", "loadSampleTestBtn", "menuBtn", "mobileCheck", "mobileMenuBtn", "modalBgmMuteBtn", "modalNextBtn", "modalPlayBtn", "modalPrevBtn", "modalReplayBtn", "modalSpeedBtn", "moveLeft", "moveRight", "openAuditBtn", "openSearchBtn", "openShortcutsBtn", "playAuditAudioBtn", "playPauseBtn", "print", "progressBtn", "reducedMotionBtn", "reopen", "replayRevealBtn", "reset", "resetAuditFiltersBtn", "resetFiveSecBtn", "resetProgressBtn", "resumeLastVideoBtn", "retryAudioBtn", "showAll", "simLangToggleBtn", "simOfflineBtn", "skipToSearchBtn", "speedBtn", "startFiveSecBtn", "startLearning", "tactileTestBtn", "theaterCenterPlay", "themeBtn", "toLesson", "toTop", "toastUndoBtn", "toggleAllMediaBtn", "togglePkgTableBtn", "toggleTranscriptBtn", "workshopExportProgressBtn"]);
  function route(hash){
    const path=hash.slice(1)+'/';
    return location.hostname==='speaker.rinancommons.com' && approvedPages.has(path)?path:'/';
  }
  let page=route(location.hash);
  let session, sequence=0, last=0, started=0;
  try {
    const saved=JSON.parse(sessionStorage.getItem(sessionKey));
    if (saved && enabled()) ({session,sequence,last}=saved);
  } catch {}
  function send(event, properties={}) {
    if (!enabled()) return;
    const now=Date.now();
    if (!session || now-last>=1800000 || !Number.isSafeInteger(sequence) || sequence>=100000) {
      session=crypto.randomUUID(); sequence=0;
    }
    last=now; sequence++;
    try { sessionStorage.setItem(sessionKey,JSON.stringify({session,sequence,last})); } catch {}
    const body=JSON.stringify({id:crypto.randomUUID(),session,event,page,properties:{...properties,sequence}});
    fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
      headers:{'Content-Type':'application/json'},body}).catch(()=>{});
  }
  const viewport=()=>innerWidth<640?'small':innerWidth<1024?'medium':'large';
  const pref=document.createElement('button');
  pref.type='button';
  pref.style.cssText='display:block;position:relative;margin:12px auto;padding:8px 12px;font:13px sans-serif;background:white;color:#333;border:1px solid #ccc;border-radius:6px;cursor:pointer';
  function label(){
    pref.textContent=blocked()?'已依瀏覽器偏好停用統計':enabled()?'瀏覽與點擊統計已開啟 · 關閉':'瀏覽與點擊統計已關閉 · 開啟';
    pref.disabled=!!blocked();
  }
  function view(){
    if(!enabled()) return;
    send('page_view'); send('device_class',{viewport:viewport()});
    started=document.hidden?0:Date.now();
  }
  function reset(){
    session=null; started=0;
    try { sessionStorage.removeItem(sessionKey); } catch {}
    label();
    if(enabled()) view();
  }
  pref.onclick=()=>{
    try { localStorage.setItem(key,enabled()?'denied':'granted'); reset(); }
    catch { pref.textContent='無法儲存偏好，統計已停用'; }
  };
  document.body.append(pref); label();
  addEventListener('storage',e=>{if(e.key===key) reset();});
  const controls='a,button,summary,[role="button"],[role="tab"],[onclick],input[type=submit],input[type=button],input[type=checkbox],input[type=radio]';
  document.addEventListener('click',e=>{
    if(!e.isTrusted || !enabled() || !(e.target instanceof Element) || e.target.closest('[contenteditable], [data-no-track]')) return;
    const el=e.target.closest(controls);
    if(el===pref) return;
    if(el){
      const kind=el.matches('a')?(el.protocol==='mailto:'?'email':el.protocol==='tel:'?'phone':el.host===location.host?'link':'external'):el.localName;
      const hash=el.getAttribute('href')||'';
      const anchor=/^#[a-z][a-z0-9_-]{0,40}$/i.test(hash)?hash.slice(1):'';
      const destination=route(hash);
      const target=ids.has(el.id)?el.id:destination!=='/'?destination.slice(1,-1).replace('/','_'):kind+'_'+(anchor || (Array.from(document.querySelectorAll(controls)).indexOf(el)+1));
      send('button_click',{target});
    }
    if(e.detail>0){
      const grid=(x,n)=>Math.min(9,Math.max(0,Math.floor(10*x/n)));
      send('click_heat',{viewport:viewport(),grid_x:grid(e.clientX,innerWidth),grid_y:grid(e.clientY,innerHeight)});
    }
  },true);
  function flush(){
    if(started) send('engagement',{duration_ms:Math.min(120000,Math.max(0,Date.now()-started))});
    started=0;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden) flush(); else if(enabled()) started=Date.now();});
  addEventListener('pagehide',flush);
  addEventListener('pageshow',e=>{if(e.persisted) view();});
  setInterval(()=>{if(started){flush(); started=Date.now();}},60000);
  const depths=new Set();
  addEventListener('hashchange',()=>{
    const next=route(location.hash);
    if(next===page) return;
    flush(); page=next; depths.clear(); view();
  });
  addEventListener('scroll',()=>{
    if(!enabled()) return;
    const pct=100*(scrollY+innerHeight)/document.documentElement.scrollHeight;
    for(const depth of [25,50,75,90,100]) if(pct>=depth && !depths.has(depth)){
      depths.add(depth);send('scroll_depth',{depth});
    }
  },{passive:true});
  view();
})();
