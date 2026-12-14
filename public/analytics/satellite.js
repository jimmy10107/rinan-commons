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
    const body=JSON.stringify({id:crypto.randomUUID(),session,event,page:'/',properties:{...properties,sequence}});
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
      const target=kind+'_'+(anchor || (Array.from(document.querySelectorAll(controls)).indexOf(el)+1));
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
  addEventListener('scroll',()=>{
    if(!enabled()) return;
    const pct=100*(scrollY+innerHeight)/document.documentElement.scrollHeight;
    for(const depth of [25,50,75,90,100]) if(pct>=depth && !depths.has(depth)){
      depths.add(depth);send('scroll_depth',{depth});
    }
  },{passive:true});
  view();
})();
