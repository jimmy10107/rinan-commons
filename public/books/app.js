'use strict';
const COLORS={'學習方法':'#5f657f','心理成長':'#417575','溝通表達':'#44715e','文學小說':'#8c5450','詩與散文':'#927045','旅行地方':'#617445','歷史社會':'#88644c','地方文史':'#9a6949','藝術影像':'#716081','理財':'#967333','商業思考':'#426179','資料科學':'#4b648d'};
const TOPIC_ACTIONS={'':'all','學習方法':'learning','心理成長':'psychology','溝通表達':'communication','文學小說':'fiction','詩與散文':'poetry','旅行地方':'travel','歷史社會':'history','地方文史':'local-history','藝術影像':'art','理財':'finance','商業思考':'business','資料科學':'data-science','其他選書':'other'};
const CATALOG_ENDPOINT='https://rinan-library.jimmy10107-tw.workers.dev/api/catalog';
const PAGE_SIZE=12;
const CATALOG_REFRESH_MS=30000;
const shelfState={phase:'loading',snapshot:null,records:new Map(),refreshing:false};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATUS_KINDS={'可借閱':'available','已出借':'borrowed','限館內閱讀':'room-only','暫停借閱':'paused'};

// Pure catalogue helpers also render the no-JavaScript cards at build time.
// Static metadata supplies descriptions and categories, never circulation rules.
function bookId(book){return book.id || 'book-'+String(book.number).padStart(3,'0');}
function canonicalBookId(value){
  const text=String(value);
  if(/^\d+$/.test(text))return 'book-'+text.padStart(3,'0');
  return /^book-\d+$/.test(text)?'book-'+text.slice(5).padStart(3,'0'):text;
}
function validateCatalog(payload){
  const invalid=()=>{throw new Error('Invalid public catalogue');};
  const integer=value=>Number.isSafeInteger(value)&&value>=0;
  if(!payload||payload.schemaVersion!==1||typeof payload.publicBorrowingEnabled!=='boolean'||
      typeof payload.generatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(payload.generatedAt)||
      !Number.isFinite(Date.parse(payload.generatedAt))||!Array.isArray(payload.books)||payload.books.length>20000)invalid();
  const summary={titles:0,copies:0,borrowedCopies:0,availableCopies:0,availableTitles:0,borrowedTitles:0,roomOnlyTitles:0,pausedTitles:0};
  const records=new Map();
  for(const row of payload.books){
    if(!row||typeof row.id!=='string'||!/^book-[A-Za-z0-9_-]{1,100}$/.test(row.id)||records.has(row.id)||
        typeof row.title!=='string'||!row.title.trim()||row.title.length>2000||
        !['author','isbn','cover'].every(key=>typeof row[key]==='string'&&row[key].length<=3000)||
        !['copies','borrowed','available'].every(key=>integer(row[key]))||!Object.hasOwn(STATUS_KINDS,row.status))invalid();
    if(row.available!==(row.status==='可借閱'?Math.max(0,row.copies-row.borrowed):0)||
        (row.status==='可借閱'&&row.available<1)||(row.status==='已出借'&&row.borrowed<row.copies))invalid();
    const record={id:row.id,title:row.title,author:row.author,isbn:row.isbn,cover:row.cover,
      copies:row.copies,borrowed:row.borrowed,available:row.available,status:row.status};
    records.set(row.id,record);
    summary.titles++;
    summary.copies+=row.copies;
    summary.borrowedCopies+=row.borrowed;
    summary.availableCopies+=row.available;
    summary[{'可借閱':'availableTitles','已出借':'borrowedTitles','限館內閱讀':'roomOnlyTitles','暫停借閱':'pausedTitles'}[row.status]]++;
  }
  if(!payload.summary||Object.keys(summary).some(key=>!integer(payload.summary[key])||payload.summary[key]!==summary[key]))invalid();
  return {schemaVersion:1,generatedAt:payload.generatedAt,publicBorrowingEnabled:payload.publicBorrowingEnabled,summary,books:[...records.values()],records};
}
function catalogBooks(){
  const metadata=new Map(BASE.map(book=>[bookId(book),book]));
  const ids=new Set([...metadata.keys(),...shelfState.records.keys()]);
  return [...ids].map(id=>{
    const source=shelfState.records.get(id);
    const extra=metadata.get(id)||{};
    return {...extra,id,number:extra.number??id.slice(5),title:source?.title??extra.title,
      author:source?.author??extra.author??'',isbn:source?.isbn??extra.isbn??'',
      cat:extra.cat||'其他選書',cover:source?.cover??'',synced:Boolean(source)};
  });
}
function circulation(book){
  if(shelfState.phase!=='ready')return {kind:'unknown',label:'狀態待更新',note:'更新完成後，就能確認是否可以借。',canBorrow:false,action:'等待庫存更新'};
  const row=shelfState.records.get(bookId(book));
  if(!row)return {kind:'unsynced',label:'未同步',note:'這本書尚未同步到借閱系統。',canBorrow:false,action:'尚未開放線上借閱'};
  const kind=STATUS_KINDS[row.status];
  const labels={available:'可借閱',borrowed:'借閱中', 'room-only':'限館內閱讀',paused:'暫停借閱'};
  const notes={available:`現在可借 ${row.available} 本・館藏共 ${row.copies} 本`,borrowed:`館藏共 ${row.copies} 本，目前全數借出`,
    'room-only':'可以在稻站閱讀，不提供外借。',paused:'這本書目前暫停借閱。'};
  const canBorrow=kind==='available'&&row.available>0&&shelfState.snapshot.publicBorrowingEnabled;
  const actions={available:'借這本書',borrowed:'等這本書回來', 'room-only':'留在稻站讀',paused:'暫停借閱'};
  return {kind,label:labels[kind],note:notes[kind],canBorrow,
    action:kind==='available'&&!shelfState.snapshot.publicBorrowingEnabled?'借閱服務尚未開放':actions[kind]};
}
function filterBooks(books,query,category,status){
  const q=String(query||'').trim().normalize('NFKC').toLocaleLowerCase();
  return books.filter(book=>(!category||book.cat===category)&&
    (!q||[book.title,book.sub,book.author,book.pub,book.cat,book.isbn,book.planter,book.planted,bookId(book)].join(' ').normalize('NFKC').toLocaleLowerCase().includes(q))&&
    (shelfState.phase!=='ready'||status==='all'||circulation(book).kind===status));
}
function borrowHref(book){return '../library/?book='+encodeURIComponent(bookId(book));}
function safeCover(book){
  const supplied=book.cover;
  if(typeof supplied==='string'&&supplied.startsWith('/books/assets/covers/')&&/^\/books\/assets\/covers\/[A-Za-z0-9_.-]+$/.test(supplied))return '.'+supplied.slice('/books'.length);
  if(typeof supplied==='string'&&/^https:\/\//.test(supplied))return supplied;
  return COVERS[String(book.number)]?'./assets/covers/'+String(book.number).padStart(3,'0')+'.webp':'';
}
let topic='',statusFilter='available',shown=PAGE_SIZE,lastFocus=null,openedBookId=null;

function coverImage(n,book,cls=''){
  const url=safeCover(book);
  const version=COVERS[n]?.version;
  const cover=version && url?.startsWith('./assets/covers/')?url+'?v='+encodeURIComponent(version):url;
  return cover?`<img class="book-cover ${cls}" src="${esc(cover)}" alt="《${esc(book.title)}》封面" width="180" height="260" loading="lazy">`:
    `<span class="cover-pending">${esc(book.title)}<small>日南選書</small></span>`;
}
function plantedLabel(book){return book.planted?(book.planter?`${book.planted}・${book.planter}種下`:`種下 ${book.planted}`):'日南選書';}
function statusBadge(book){
  const state=circulation(book);
  return `<strong class="book-status" data-status="${esc(bookId(book))}" data-status-kind="${state.kind}">${state.label}</strong>`;
}
function borrowAction(book){
  const state=circulation(book);
  return state.canBorrow?`<a class="borrow-book" data-borrow="${esc(bookId(book))}" href="${esc(borrowHref(book))}" aria-label="借《${esc(book.title)}》這本書">借這本書</a>`:
    `<button class="borrow-book" type="button" disabled>${state.action}</button>`;
}
function bookCard(book){
  const id=bookId(book),number=String(book.number).padStart(3,'0'),meta=[book.author,book.pub].filter(Boolean).map(esc).join('<br>');
  return `<article class="book" data-card="${esc(id)}" tabindex="-1" style="--accent:${COLORS[book.cat]||'#426179'}"><div class="cover-stage"><button type="button" class="cover-button" data-book="${esc(id)}" aria-label="查看《${esc(book.title)}》">${coverImage(book.number,book)}</button><span class="book-no">${esc(number)}</span></div><div class="book-top"><span class="book-category">${esc(book.cat)}</span><span class="planted">${esc(plantedLabel(book))}</span></div><h3>${esc(book.title)}</h3>${book.sub?`<p class="subtitle">${esc(book.sub)}</p>`:''}${meta?`<p class="meta">${meta}</p>`:''}${book.sum?`<p class="summary">${esc(book.sum)}</p>`:''}<div class="book-bottom"><div class="book-circulation">${statusBadge(book)}<small data-count="${esc(id)}">${esc(circulation(book).note)}</small></div><div class="book-actions"><span data-borrow-slot="${esc(id)}">${borrowAction(book)}</span><button type="button" class="open-book" data-book="${esc(id)}" aria-label="閱讀《${esc(book.title)}》簡介">翻開看看 ↗</button></div></div></article>`;
}
function topicButtons(){
  const books=catalogBooks(),categories=[...new Set(books.map(book=>book.cat))];
  const buttons=['',...categories];
  $('topics').innerHTML=buttons.map(category=>`<button type="button" class="chip" data-topic="${esc(category)}" aria-pressed="${topic===category}">${esc(category||'全部主題')}</button>`).join('');
  $('topic-select').innerHTML=buttons.map(category=>`<option value="${esc(category)}">${esc(category||'全部主題')}</option>`).join('');
  $('topic-select').value=topic;
}
function currentList(){return filterBooks(catalogBooks(),$('search').value,topic,statusFilter);}
function focusToken(){
  const active=document.activeElement;
  if(!active?.dataset)return null;
  for(const key of ['book','borrow','topic','share'])if(active.dataset[key]!==undefined)return {key,value:active.dataset[key],detail:Boolean(active.closest('#detail'))};
  return null;
}
function restoreFocus(token){
  if(!token)return;
  const scope=token.detail?$('detail'):document;
  const element=[...scope.querySelectorAll('[data-'+token.key+']')].find(node=>node.dataset[token.key]===token.value);
  if(element){element.focus({preventScroll:true});return;}
  if(token.detail&&$('detail').open)$('detail').querySelector('.close').focus({preventScroll:true});
}
function render(options={}){
  const focus=options.preserveFocus?focusToken():null,list=currentList();
  $('books').innerHTML=list.slice(0,shown).map(bookCard).join('');
  $('empty').hidden=list.length>0;
  $('result').textContent=shelfState.phase==='ready'?`${topic||'全部主題'}・找到 ${list.length} 本，已顯示 ${Math.min(shown,list.length)} 本`:
    `先看看書籍介紹・已顯示 ${Math.min(shown,list.length)} 本，借閱狀態待更新`;
  $('more-books').hidden=shown>=list.length;
  $('more-books').textContent=`再看 ${Math.min(PAGE_SIZE,Math.max(0,list.length-shown))} 本`;
  document.querySelectorAll('.random').forEach(button=>{button.disabled=list.length===0;});
  topicButtons();
  restoreFocus(focus);
}
function reset(){topic='';statusFilter='available';shown=PAGE_SIZE;$('search').value='';$('status-filter').value=statusFilter;render();}
function applyFilters(){shown=PAGE_SIZE;render();}
function updateCirculation(){
  const books=new Map(catalogBooks().map(book=>[bookId(book),book]));
  for(const element of document.querySelectorAll('[data-status]')){
    const book=books.get(element.dataset.status);if(!book)continue;
    const state=circulation(book);element.textContent=state.label;element.dataset.statusKind=state.kind;
  }
  for(const element of document.querySelectorAll('[data-count]')){
    const book=books.get(element.dataset.count);if(book)element.textContent=circulation(book).note;
  }
  for(const element of document.querySelectorAll('[data-borrow-slot]')){
    const book=books.get(element.dataset.borrowSlot);if(book)element.innerHTML=borrowAction(book);
  }
  const ready=shelfState.phase==='ready',summary=shelfState.snapshot?.summary;
  document.querySelectorAll('[data-catalog-total]').forEach(element=>{
    element.textContent=ready?String(summary[element.dataset.catalogTotal]):'—';
  });
  $('status-filter').disabled=!ready;
  $('refresh-catalog').disabled=shelfState.refreshing;
  $('refresh-catalog').textContent=shelfState.refreshing?'更新中…':'更新館藏';
  $('catalog-state').dataset.state=ready?'ready':shelfState.phase==='error'?'error':'loading';
  if(ready){
    const time=new Date(shelfState.snapshot.generatedAt).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});
    const unsynced=books.size-summary.titles;
    $('catalog-status-title').textContent=shelfState.snapshot.publicBorrowingEnabled?'和借書系統同步中':'館藏已同步・線上借閱尚未開放';
    $('catalog-status-note').textContent=`${time} 更新（台北）・館內閱讀 ${summary.roomOnlyTitles} 本・暫停借閱 ${summary.pausedTitles} 本${unsynced?'・另有 '+unsynced+' 本書目未同步':''}。借書確認前會再核對一次。`;
  }else{
    $('catalog-status-title').textContent=shelfState.phase==='error'?'館藏狀態待更新':'正在確認館藏狀態';
    $('catalog-status-note').textContent=shelfState.phase==='error'?'目前無法確認哪些書可以借，借書按鈕先暫停。你可以繼續看書籍介紹，或按「更新館藏」再試一次。':'先看看書籍介紹。更新完成後，會顯示可以借的書與正確數量。';
  }
}
function detailMarkup(book){
  const id=bookId(book),meta=[book.author&&`作者｜${esc(book.author)}`,book.pub&&`出版社｜${esc(book.pub)}`].filter(Boolean).join('<br>');
  const bookPage=COVERS[String(book.number)]?.page||'https://search.books.com.tw/search/query/key/'+encodeURIComponent(book.title)+'/cat/BKA';
  return `<div class="detail-grid"><div class="detail-cover">${coverImage(book.number,book)}<span>RINAN READING ROOM</span></div><div class="detail-text"><p class="eyebrow">NO. ${esc(String(book.number).padStart(3,'0'))} / ${esc(book.cat)} / ${esc(plantedLabel(book))}</p><h2 id="detail-title">${esc(book.title)}</h2>${book.sub?`<p class="subtitle">${esc(book.sub)}</p>`:''}${meta?`<p class="meta">${meta}</p>`:''}${book.sum?`<p class="detail-summary">${esc(book.sum)}</p>`:''}<div class="detail-circulation">${statusBadge(book)}<p data-count="${esc(id)}">${esc(circulation(book).note)}</p><span data-borrow-slot="${esc(id)}">${borrowAction(book)}</span></div><div class="detail-links"><a href="${esc(bookPage)}" target="_blank" rel="noopener noreferrer">查看書籍資料 ↗</a><button class="share" type="button" data-share="${esc(id)}">複製這本書的連結 ↗</button></div><p class="share-status" id="share-status" role="status"></p><p class="detail-note">簡介為短介紹，非出版社文案原文。封面供選書辨識，可能與現場藏書的再版設計不同。</p></div></div>`;
}
function openBook(value){
  const id=canonicalBookId(value),book=catalogBooks().find(row=>bookId(row)===id);if(!book)return;
  const changed=!$('detail').open||openedBookId!==id;
  if(!$('detail').open)lastFocus=document.activeElement;
  openedBookId=id;$('detail-body').innerHTML=detailMarkup(book);
  history.replaceState(null,'',location.pathname+location.search+'#'+encodeURIComponent(id));
  if(!$('detail').open)$('detail').showModal();
  document.body.style.overflow='hidden';
  if(changed)window.RinanAnalytics?.track('book_open',id);
}
function closeBook(){if($('detail').open)$('detail').close();}
$('detail').addEventListener('close',()=>{
  const closedId=openedBookId;
  document.body.style.overflow='';openedBookId=null;
  if(location.hash.startsWith('#book-'))history.replaceState(null,'',location.pathname+location.search);
  if(lastFocus instanceof HTMLElement&&lastFocus.isConnected)lastFocus.focus();
  else{
    const trigger=[...$('books').querySelectorAll('[data-book]')].find(element=>element.dataset.book===closedId);
    if(trigger)trigger.focus({preventScroll:true});
    else{$('result').tabIndex=-1;$('result').focus({preventScroll:true});}
  }
});
$('detail').querySelector('.close').addEventListener('click',closeBook);
$('detail').addEventListener('click',event=>{if(event.target===$('detail')){const bounds=$('detail').getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)closeBook();}});
$('books').addEventListener('click',event=>{
  const element=event.target.closest('[data-book]');
  if(element)openBook(element.dataset.book);
});
function chooseTopic(value){
  const changed=value!==topic;
  topic=value;applyFilters();
  if(changed)window.RinanAnalytics?.track('book_filter','topic-'+(Object.hasOwn(TOPIC_ACTIONS,value)?TOPIC_ACTIONS[value]:'other'));
}
function chooseStatus(value){
  if(!['all','available','borrowed','room-only','paused','unsynced'].includes(value)||value===statusFilter)return;
  statusFilter=value;applyFilters();window.RinanAnalytics?.track('book_filter','status-'+value);
}
$('topics').addEventListener('click',event=>{
  const element=event.target.closest('[data-topic]');if(!element)return;
  const selected=element.dataset.topic;chooseTopic(selected);
  [...$('topics').querySelectorAll('button')].find(button=>button.dataset.topic===selected)?.focus();
});
$('topic-select').addEventListener('change',()=>chooseTopic($('topic-select').value));
$('status-filter').addEventListener('change',()=>chooseStatus($('status-filter').value));
$('search').addEventListener('input',applyFilters);
$('search').addEventListener('change',()=>{if($('search').value.trim())window.RinanAnalytics?.track('book_search',$('empty').hidden?'results':'no_results');});
$('reset').addEventListener('click',()=>{reset();window.RinanAnalytics?.track('book_filter','reset-available');});
$('empty-reset').addEventListener('click',()=>{topic='';statusFilter='all';shown=PAGE_SIZE;$('search').value='';$('status-filter').value='all';render();window.RinanAnalytics?.track('book_filter','reset-all');});
$('more-books').addEventListener('click',()=>{
  const first=shown;shown+=PAGE_SIZE;render();
  const card=$('books').children[first];card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'});
});
document.querySelectorAll('.random').forEach(button=>button.addEventListener('click',()=>{
  const list=currentList();if(list.length)openBook(bookId(list[Math.floor(Math.random()*list.length)]));
}));
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-borrow]');if(!link)return;
  const book=catalogBooks().find(row=>bookId(row)===link.dataset.borrow);
  if(!book||!circulation(book).canBorrow){event.preventDefault();return;}
  window.RinanAnalytics?.track('book_borrow_open',bookId(book));
});
$('detail').addEventListener('click',async event=>{
  const element=event.target.closest('[data-share]');if(!element)return;
  const url=location.href;
  try{await navigator.clipboard.writeText(url);window.RinanAnalytics?.track('book_share');if($('share-status'))$('share-status').textContent='已複製連結，可以分享這本書了。';}
  catch{if($('share-status')){$('share-status').innerHTML=`請複製下方連結：<input class="share-url" readonly aria-label="書籍分享連結" value="${esc(url)}">`;$('share-status').querySelector('input').select();}}
});
function readHash(){
  const match=location.hash.match(/^#(book-[A-Za-z0-9_-]+)$/);
  if(match){if(!$('detail').open||openedBookId!==canonicalBookId(match[1]))openBook(match[1]);}
  else if($('detail').open)closeBook();
}
window.addEventListener('hashchange',readHash);

async function refreshCatalog(){
  if(shelfState.refreshing)return;
  const priorFocus=focusToken();
  shelfState.refreshing=true;shelfState.phase='loading';updateCirculation();
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch(CATALOG_ENDPOINT,{cache:'no-store',credentials:'omit',signal:controller.signal});
    if(!response.ok)throw new Error('Catalogue unavailable');
    const snapshot=validateCatalog(await response.json());
    shelfState.snapshot=snapshot;shelfState.records=snapshot.records;shelfState.phase='ready';
    render({preserveFocus:true});
    if(openedBookId){
      const book=catalogBooks().find(row=>bookId(row)===openedBookId);
      if(book){const focus=focusToken();$('detail-body').innerHTML=detailMarkup(book);restoreFocus(focus);}
    }
    readHash();
  }catch{
    shelfState.phase='error';
    // Existing metadata remains readable; stale stock never becomes "0" or available.
    render({preserveFocus:true});
  }finally{
    clearTimeout(timeout);shelfState.refreshing=false;updateCirculation();
    if(document.activeElement===document.body)restoreFocus(priorFocus);
  }
}
$('refresh-catalog').addEventListener('click',refreshCatalog);
window.addEventListener('focus',()=>{if(!document.hidden)refreshCatalog();});
window.addEventListener('online',refreshCatalog);
window.addEventListener('storage',event=>{if(event.key==='library:circulation-updated')refreshCatalog();});
window.addEventListener('library:circulation-updated',refreshCatalog);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCatalog();});
setInterval(()=>{if(!document.hidden)refreshCatalog();},CATALOG_REFRESH_MS);
render();readHash();refreshCatalog();
