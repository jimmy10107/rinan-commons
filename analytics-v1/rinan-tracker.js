/* Rinan first-party analytics v1: explicit opt-in, no cookies or persistent IDs. */
(()=>{"use strict";if(window.RinanAnalytics)return;
const script=document.currentScript, endpoint=script?.dataset.endpoint;
const token=/^[a-z][a-z0-9_]{0,63}$/; let enabled=false,session=null,start=0,active=0,visibleSince=0,depth=0;
const route=()=>{const p=location.pathname;return /^\/(?:[a-z0-9_-]+\/?){0,6}$/i.test(p)&&!/(?:token|reset|callback|admin|auth)/i.test(p)?p.split('/').map(x=>x.length>40||/\d{5,}/.test(x)?':id':x).join('/'):'/other';};
function send(event,fields={}){if(!enabled||!endpoint||!token.test(event))return;const properties={};for(const k of ['target','layer','village','action','category','stage','result'])if(typeof fields[k]==='string'&&/^[a-z0-9_-]{1,64}$/i.test(fields[k]))properties[k]=fields[k];for(const k of ['depth','duration_ms'])if(Number.isFinite(fields[k]))properties[k]=Math.max(0,Math.round(fields[k]));const payload={id:crypto.randomUUID(),session,event,page:route(),properties};fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'}).catch(()=>{});}
function stopClock(){if(visibleSince){active+=performance.now()-visibleSince;visibleSince=0;}}
function begin(){start=performance.now();active=0;depth=0;visibleSince=document.hidden?0:start;send('page_view');}
function finish(){stopClock();if(start){send('engagement',{duration_ms:Math.min(active,86400000)});start=0;}}
window.RinanAnalytics={setConsent(value){if(value===true&&!enabled){session=crypto.randomUUID();enabled=true;begin();}else if(value!==true){enabled=false;session=null;start=0;active=0;visibleSince=0;}},track:send,pageView(){if(enabled){finish();begin();}}};
document.addEventListener('click',e=>{const el=e.target instanceof Element?e.target.closest('[data-track]'):null;if(el)send(el.dataset.track,{target:el.dataset.trackTarget,layer:el.dataset.trackLayer,village:el.dataset.trackVillage,action:el.dataset.trackAction});});
document.addEventListener('visibilitychange',()=>{if(!enabled||!start)return;if(document.hidden)stopClock();else visibleSince=performance.now();});
window.addEventListener('pagehide',finish);window.addEventListener('pageshow',e=>{if(e.persisted&&enabled)begin();});
window.addEventListener('scroll',()=>{if(!enabled)return;const h=document.documentElement.scrollHeight-innerHeight;if(h<=0)return;const pct=100*scrollY/h;for(const n of [25,50,75,100])if(pct>=n&&depth<n){depth=n;send('scroll_depth',{depth:n});}},{passive:true});
})();