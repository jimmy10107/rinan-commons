'use strict';
const COLORS={'學習方法':'#5f657f','心理成長':'#417575','溝通表達':'#44715e','文學小說':'#8c5450','詩與散文':'#927045','旅行地方':'#617445','歷史社會':'#88644c','地方文史':'#9a6949','藝術影像':'#716081','理財':'#967333','商業思考':'#426179','資料科學':'#4b648d'};
const shelfStatuses = new Map();
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let topic='',lastFocus=null;const categories=[...new Set(BASE.map(b=>b.cat))];
function coverImage(n,b,cls=''){const cover=COVERS[String(n)];return cover?`<img class="book-cover ${cls}" src="./assets/covers/${String(n).padStart(3,'0')}.webp" alt="《${esc(b.title)}》封面" width="180" height="260" loading="lazy">`:`<span class="cover-pending">${esc(b.title)}<small>日南選書</small></span>`;}
function plantedLabel(b){return b.planter?`${b.planted}・${b.planter}種下`:`種下 ${b.planted}`;}
function circulationLabel(b){
  const status=shelfStatuses.get('book-'+String(b.number).padStart(3,'0'));
  return status==='已出借'?'借閱中':status || (b.planter==='大澤'?'借閱狀態待查':'限館內閱讀');
}
function statusKind(label){
  switch(label){
    case '可借閱': return 'available';
    case '已出借': case '借閱中': case '借用中': return 'borrowed';
    case '限館內閱讀': return 'room-only';
    case '暫停借閱': return 'paused';
    default: return 'unknown';
  }
}
function statusBadge(b){
  const label=circulationLabel(b);
  return `<strong class="book-status" data-status="${b.number}" data-status-kind="${statusKind(label)}">${esc(label)}</strong>`;
}
function updateStatusLabels(){
  for (const label of document.querySelectorAll('[data-status]')){
    const book=BASE.find(b=>b.number===Number(label.dataset.status));
    if (!book) continue;
    const status=circulationLabel(book);
    label.textContent=status;
    label.dataset.statusKind=statusKind(status);
  }
}
function bookCard(b){const n=b.number;const meta=[b.author,b.pub].filter(Boolean).map(esc).join('<br>');return `<article class="book" style="--accent:${COLORS[b.cat]}"><div class="cover-stage"><button type="button" class="cover-button" data-book="${n}" aria-label="查看《${esc(b.title)}》">${coverImage(n,b)}</button><span class="book-no">${String(n).padStart(3,'0')}</span></div><div class="book-top"><span class="book-category">${esc(b.cat)}</span><span class="planted">${esc(plantedLabel(b))}</span></div><h3>${esc(b.title)}</h3>${b.sub?`<p class="subtitle">${esc(b.sub)}</p>`:''}${meta?`<p class="meta">${meta}</p>`:''}${b.sum?`<p class="summary">${esc(b.sum)}</p>`:''}<div class="book-bottom">${statusBadge(b)} <button class="open-book" data-book="${n}" aria-label="閱讀《${esc(b.title)}》簡介">翻開看看 ↗</button></div></article>`;}
function topicButtons(){ $('topics').innerHTML=['',...categories].map(cat=>`<button type="button" class="chip" data-topic="${esc(cat)}" aria-pressed="${topic===cat}">${cat||'全部主題'}<small>${cat?BASE.filter(b=>b.cat===cat).length:BASE.length}</small></button>`).join(''); }
function render(){const q=$('search').value.trim().normalize('NFKC').toLocaleLowerCase();const list=BASE.filter(b=>(!topic||b.cat===topic)&&(!q||[b.title,b.sub,b.author,b.pub,b.cat].join(' ').normalize('NFKC').toLocaleLowerCase().includes(q)));$('books').innerHTML=list.map(bookCard).join('');$('empty').hidden=list.length>0;$('result').textContent=`${topic||'全部藏書'}・${list.length} 本`;topicButtons();}
function reset(){topic='';$('search').value='';render();}
function openBook(n){const b=BASE.find(book=>book.number===n);if(!b)return;lastFocus=document.activeElement;const code=String(n).padStart(3,'0');const meta=[b.author&&`作者｜${esc(b.author)}`,b.pub&&`出版社｜${esc(b.pub)}`].filter(Boolean).join('<br>');$('detail-body').innerHTML=`<div class="detail-grid"><div class="detail-cover">${coverImage(n,b)}<span>RINAN READING ROOM</span></div><div class="detail-text"><p class="eyebrow">NO. ${code} / ${esc(b.cat)} / ${esc(plantedLabel(b))}</p><h2 id="detail-title">${esc(b.title)}</h2>${b.sub?`<p class="subtitle">${esc(b.sub)}</p>`:''}${meta?`<p class="meta">${meta}</p>`:''}${b.sum?`<p class="detail-summary">${esc(b.sum)}</p>`:''}<p>${statusBadge(b)}</p><div class="detail-links"><a href="${esc(COVERS[String(n)]?.page||'https://search.books.com.tw/search/query/key/'+encodeURIComponent(b.title)+'/cat/BKA')}" target="_blank" rel="noopener noreferrer">查看書籍資料 ↗</a><button class="share" type="button" data-share="${n}">複製這本書的連結 ↗</button></div><p class="share-status" id="share-status" role="status"></p><p class="detail-note">簡介為短介紹，非出版社文案原文。封面供選書辨識，可能與現場藏書的再版設計不同。</p></div></div>`;history.replaceState(null,'',`#book-${code}`);if(!$('detail').open)$('detail').showModal();document.body.style.overflow='hidden';}
function closeBook(){if($('detail').open)$('detail').close();}
$('detail').addEventListener('close',()=>{document.body.style.overflow='';if(location.hash.startsWith('#book-'))history.replaceState(null,'',location.pathname+location.search);if(lastFocus instanceof HTMLElement&&lastFocus.isConnected)lastFocus.focus();});
$('detail').querySelector('.close').addEventListener('click',closeBook);
$('detail').addEventListener('click',ev=>{if(ev.target===$('detail')){const r=$('detail').getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)closeBook();}});
$('books').addEventListener('click',ev=>{const el=ev.target.closest('[data-book]');if(el){window.RinanAnalytics?.track('book_open','book-'+el.dataset.book);openBook(Number(el.dataset.book));}});
$('topics').addEventListener('click',ev=>{const el=ev.target.closest('[data-topic]');if(el){window.RinanAnalytics?.track('book_filter',categories.includes(el.dataset.topic)?'topic-'+(categories.indexOf(el.dataset.topic)+1):'all');topic=el.dataset.topic;render();const fresh=[...$('topics').querySelectorAll('button')].find(x=>x.dataset.topic===topic);fresh?.focus();}});
$('search').addEventListener('input',render);
$('search').addEventListener('change',()=>{if($('search').value.trim())window.RinanAnalytics?.track('book_search',$('empty').hidden?'results':'no_results');});
$('reset').addEventListener('click',reset);$('empty-reset').addEventListener('click',reset);
document.querySelectorAll('.random').forEach(el=>el.addEventListener('click',()=>openBook(BASE[Math.floor(Math.random()*BASE.length)].number)));
$('detail').addEventListener('click',async ev=>{const el=ev.target.closest('[data-share]');if(!el)return;const url=location.href;try{await navigator.clipboard.writeText(url);window.RinanAnalytics?.track('book_share');$('share-status').textContent='已複製連結，可以分享這本書了。';}catch{ $('share-status').innerHTML=`請複製下方連結：<input class="share-url" readonly aria-label="書籍分享連結" value="${esc(url)}">`;$('share-status').querySelector('input').select();}});
function readHash(){const m=location.hash.match(/^#book-(\d+)$/);if(m)openBook(Number(m[1]));else if($('detail').open)closeBook();}
window.addEventListener('hashchange',readHash);render();readHash();

async function refreshShelfStatus(){
  if(refreshing)return;
  refreshing=true;
  try {
    const response = await fetch('https://rinan-library.jimmy10107-tw.workers.dev/api/shelf-status',{cache:'no-store'});
    if (!response.ok) throw new Error('Shelf status unavailable');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Invalid shelf status');
    const latest=new Map();
    for (const row of rows){
      if (row && typeof row.id==='string' && typeof row.status==='string' && statusKind(row.status)!=='unknown') latest.set(row.id,row.status);
    }
    shelfStatuses.clear();
    for (const [id,status] of latest) shelfStatuses.set(id,status);
    updateStatusLabels();
  } catch {
    // Never present stale availability as a fresh status after a failed refresh.
    shelfStatuses.clear();
    updateStatusLabels();
  } finally {refreshing=false;}
}
let refreshing=false;
refreshShelfStatus();
setInterval(()=>{if(!document.hidden)refreshShelfStatus();},10000);
window.addEventListener("online",refreshShelfStatus);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refreshShelfStatus();});
