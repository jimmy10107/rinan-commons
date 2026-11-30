'use strict';

const gate = document.querySelector('#gate');
const gateMessage = document.querySelector('#gate-message');
const reader = document.querySelector('#reader');
const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const external = (item, label = item.title) => {
  let url;
  try { url = new URL(item.url); } catch { return ''; }
  return url.protocol === 'https:' || url.protocol === 'http:'
    ? '<a href="' + safe(url.href) + '" target="_blank" rel="noopener noreferrer">' + safe(label) + ' <span aria-hidden="true">↗</span></a>' : '';
};

async function unlock() {
  const fragment = new URLSearchParams(location.hash.slice(1)).get('k');
  if (!fragment) return;
  if (!/^[A-Za-z0-9_-]{43}$/.test(fragment)) {
    gateMessage.textContent = '邀請連結少了一段，請重新複製完整網址。';
    return;
  }
  if (!globalThis.crypto?.subtle) {
    gateMessage.textContent = '請用新版瀏覽器，以 HTTPS 開啟邀請連結。';
    return;
  }
  gateMessage.textContent = '正在開啟邀請函…';
  const rawKey = Uint8Array.from(atob(fragment.replace(/-/g,'+').replace(/_/g,'/') + '='), ch => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  async function decrypt({src, parts = 1}) {
    const chunks = new Array(parts);
    let next = 0;
    async function load() {
      while (next < parts) {
        const index = next++;
        const response = await fetch('./' + src + (index ? '.' + index : ''), {referrerPolicy:'no-referrer'});
        if (!response.ok) throw new Error('fetch');
        chunks[index] = new Uint8Array(await response.arrayBuffer());
      }
    }
    await Promise.all(Array.from({length:Math.min(4,parts)}, load));
    const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let offset = 0;
    for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
    return crypto.subtle.decrypt({name:'AES-GCM', iv:all.slice(0,12)}, key, all.subarray(12));
  }
  let d;
  try {
    d = JSON.parse(new TextDecoder().decode(await decrypt({src:'data.bin'})));
  } catch (e) {
    gateMessage.textContent = e.name === 'OperationError' ? '這個連結無法開啟邀請函，請重新複製完整網址。' : '邀請函暫時無法載入，請檢查網路後重新整理。';
    return;
  }
  showReader(d, decrypt);
}

function showReader(d, decrypt) {
  const ui = d.ui;
  const urls = new Map();
  const image = (id, className = '') => {
    const m = d.media[id];
    if (!m) return '';
    return '<figure class="photo ' + className + '"><img width="' + m.width + '" height="' + m.height + '" data-image="' + safe(id) + '" alt="' + safe(m.alt) + '"><figcaption>' + safe(m.caption) + ' <span>／' + safe(m.credit) + '</span></figcaption></figure>';
  };
  async function loadImage(img) {
    if (!img.isConnected || img.hasAttribute('src')) return;
    const id = img.dataset.image;
    if (!urls.has(id)) {
      const pending = decrypt(d.media[id]).then(bytes => URL.createObjectURL(new Blob([bytes], {type:'image/webp'})));
      urls.set(id, pending);
    }
    try { img.src = await urls.get(id); } catch {
      urls.delete(id);
      img.closest('figure')?.classList.add('image-unavailable');
    }
  }
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { watcher.unobserve(entry.target); loadImage(entry.target); }
  }, {rootMargin:'420px'}) : null;
  function watchImages(root) {
    for (const img of root.querySelectorAll('[data-image]')) {
      if (img.closest('.hero-photo') || !watcher) loadImage(img);
      else watcher.observe(img);
    }
  }
  const timeline = list => '<ol class="timeline">' + list.map(x => '<li><time>' + safe(x.time) + '</time><span>' + safe(x.text) + '</span></li>').join('') + '</ol>';
  const nav = [['routes','四條路線'],['travel','往返交通'],['activities','更多活動'],['sources','資料來源']];
  const goto = (id, text, cls = '') => '<button type="button" class="' + cls + '" data-scroll="' + id + '">' + safe(text) + '</button>';
  const choices = d.routes.map((r,i) => '<button type="button" class="route-choice" data-route="' + safe(r.id) + '" aria-pressed="' + (i === 0) + '" aria-controls="route-panel" style="--accent:' + safe(r.color) + ';--tone:' + safe(r.tone) + '"><span class="choice-top"><b>' + safe(r.id) + '</b><small>' + safe(ui.routeThemes[i]) + '</small></span><strong>' + safe(r.title) + '</strong><span class="choice-summary">' + safe(r.summary) + '</span><span class="choice-action">看這條行程 <span aria-hidden="true">↓</span></span></button>').join('');
  const sourceGroup = (title, list) => '<details><summary>' + safe(title) + ' <small>' + list.length + ' 筆</small></summary><ul class="source-list">' + list.map(x=>'<li>' + external(x) + '</li>').join('') + '</ul></details>';
  const hero = d.media[d.meta.hero];
  const menuItems = d.menu.items.map(it => '<article class="menu-item" data-group="' + ui.filtersKeys[1+ui.filterGroups.findIndex(ids=>ids.includes(it.id))] + '"><h3>' + safe(it.title) + '</h3><p>' + safe(it.text) + '</p>' + external(it,'場域資料') + '</article>').join('');
  document.title = d.meta.title + '｜' + ui.brand;
  reader.innerHTML = [
    '<a href="#main" data-scroll="main" class="skip-link">跳到主要內容</a>',
    '<header class="mast"><div class="wrap mast-inner">',
    '<button type="button" class="brand" data-scroll="main" aria-label="回到頁首"><span aria-hidden="true" class="seal">日</span><span class="wordmark"><strong>' + safe(ui.brand) + '</strong><small>RINAN COMMONS</small></span></button>',
    '<button type="button" id="menu-toggle" aria-controls="site-nav" aria-expanded="false">目錄 <span aria-hidden="true">☰</span></button>',
    '<nav id="site-nav" aria-label="頁面目錄">' + nav.map(([id,s])=>goto(id,s)).join('') + '</nav></div></header>',
    '<main id="main" tabindex="-1"><section class="hero" aria-labelledby="cover-title"><div class="hero-copy"><div class="eyebrow">' + safe(ui.coverKicker) + '</div><h1 id="cover-title">' + ui.coverLines.map(s=>'<span>' + safe(s) + '</span>').join('') + '</h1><p class="hero-project">' + safe(d.meta.title) + '</p><div class="hero-actions">' + goto('routes','比較四條路線 ↓','btn primary') + '<button type="button" id="pdf" class="btn ghost">下載圖文計畫書 <span aria-hidden="true">↓</span></button></div><small id="pdf-status" role="status"></small></div>',
    '<figure class="hero-photo"><img data-image="' + safe(d.meta.hero) + '" width="' + hero.width + '" height="' + hero.height + '" alt="' + safe(hero.alt) + '"><figcaption>' + safe(ui.heroLabel) + '　／　' + safe(hero.credit) + '</figcaption></figure></section>',
    '<div class="facts wrap">' + [['建議日期',d.meta.season],['參與人數',d.meta.capacity],['交通方式','台北搭高鐵・苗栗轉遊覽車']].map(x=>'<div><small>'+safe(x[0])+'</small><strong>'+safe(x[1])+'</strong></div>').join('') + '</div>',
    '<section class="section wrap intro-grid" aria-labelledby="letter-title"><div class="letter"><div class="eyebrow">' + safe(ui.letterKicker) + '</div><h2 id="letter-title">' + safe(d.invite.title) + '</h2>' + d.invite.paragraphs.map(p=>'<p>'+safe(p)+'</p>').join('') + '<p class="signature">'+safe(d.invite.signature)+'</p></div>' + image(d.meta.station) + '</section>',
    '<section class="band"><div class="wrap section" id="routes" tabindex="-1"><div class="section-head"><div class="eyebrow">四條一日路線</div><h2>' + safe(d.comparison.title) + '</h2><p>' + safe(d.comparison.intro) + '</p></div><div class="route-choices" role="group" aria-label="選擇一條路線">' + choices + '</div><div id="route-panel" class="route-panel" tabindex="-1"></div></div></section>',
    '<section class="section wrap" id="travel" tabindex="-1"><div class="section-head"><div class="eyebrow">共同行程</div><h2>' + safe(d.transport.title) + '</h2><p>' + safe(d.transport.intro) + '</p></div><div class="travel-grid"><div class="schedule"><h3>從台北出發，到苗栗換車</h3>' + timeline(d.transport.timeline) + '</div><div class="opening">' + image('indoor') + '<details><summary>' + safe(ui.openingShort) + ' · 35 分鐘</summary><div class="detail-body">' + d.opening.steps.map(x=>'<h4>' + safe(x.title) + ' <small>'+safe(x.duration)+'</small></h4><p>' + safe(x.text) + '</p>').join('') + '<p>' + safe(d.opening.note) + '</p></div></details></div></div></section>',
    '<section class="band"><div id="activities" class="section wrap" tabindex="-1"><div class="section-head"><div class="eyebrow">替換行程</div><h2>' + safe(d.menu.title) + '</h2><p>' + safe(d.menu.intro) + '</p></div><div class="filters" role="group" aria-label="依活動主題篩選">' + ui.filtersKeys.map((key,i)=>'<button type="button" class="filter" data-filter="'+safe(key)+'" aria-pressed="'+(i === 0)+'">'+safe(ui.filterLabels[i])+'</button>').join('') + '</div><p id="filter-status" role="status" class="count">共 ' + d.menu.items.length + ' 項</p><div class="menu-grid">'+menuItems+'</div><div class="menu-notes"><p>' + safe(d.menu.cityNote) + '</p>' + d.menu.notes.map(p=>'<p>'+safe(p)+'</p>').join('') + '</div></div></section>',
    '<section class="section wrap budget-section"><div class="budget-box"><div class="eyebrow">費用估算</div><h2>' + safe(d.budget.title) + '</h2><p>' + safe(d.budget.text) + '</p></div></section>',
    '<section id="sources" tabindex="-1" class="section wrap sources"><div class="section-head"><h2>參考資料與圖片來源</h2></div>' + sourceGroup('參考資料', d.references) + sourceGroup('圖片來源與授權',d.photoCredits) + '</section></main>',
    '<footer><div class="wrap"><span>' + safe(d.meta.host) + '</span>' + goto('main','回到頁首 ↑') + '</div></footer>'
  ].join('');
  gate.hidden = true;
  reader.hidden = false;
  const panel = document.querySelector('#route-panel');
  function drawRoute(id) {
    const r = d.routes.find(item => item.id === id);
    if (!r) return;
    if (watcher) for (const img of panel.querySelectorAll('img')) watcher.unobserve(img);
    for (const b of document.querySelectorAll('[data-route]')) b.setAttribute('aria-pressed', String(b.dataset.route === id));
    panel.dataset.active = id;
    panel.setAttribute('aria-labelledby','route-title');
    panel.style.setProperty('--accent',r.color);
    panel.style.setProperty('--tone',r.tone);
    const links = (r.photoLink ? [r.photoLink].concat(r.links.filter(x=>x.url !== r.photoLink.url)) : r.links);
    const remaining = r.gallery.filter(x=>x !== r.image && x !== d.meta.hero);
    panel.innerHTML = '<div class="route-cover">' + image(r.image, r.image.startsWith('mold') ? 'contain' : '') + '<div class="route-intro"><div class="eyebrow">路線 ' + safe(r.id) + '</div><h3 id="route-title">' + safe(r.title) + '</h3><h4>' + safe(r.subtitle) + '</h4><p>' + safe(r.intro) + '</p><p>' + safe(r.audience) + '</p><div class="route-links">' + links.map(x=>external(x)).join('') + '</div></div></div><h4 class="timeline-title">當天怎麼走</h4>' + timeline(r.timeline) + '<p class="return-note">' + safe(ui.routingFoot) + '</p><div class="route-notes"><div class="note-card"><h4>一起做的地方服務</h4><p>' + safe(r.service) + '</p></div><div class="note-card"><h4>天氣與活動安排</h4><p>' + safe(r.rain) + '</p></div></div>' + (remaining.length ? '<div class="gallery">' + remaining.map(x=>image(x,x.startsWith('mold')?'contain':'')).join('') + '</div>' : '') + '<p class="back-route">' + goto('routes','↑ 回四案比較') + '</p>';
    watchImages(panel);
  }
  const menuToggle = document.querySelector('#menu-toggle');
  const siteNav = document.querySelector('#site-nav');
  function closeMenu() { menuToggle.setAttribute('aria-expanded','false'); siteNav.classList.remove('is-open'); }
  function go(target) {
    closeMenu();
    if (!target) return;
    target.focus({preventScroll:true});
    target.scrollIntoView({behavior:'instant',block:'start'});
  }
  menuToggle.addEventListener('click', () => {
    const open = menuToggle.getAttribute('aria-expanded') !== 'true';
    menuToggle.setAttribute('aria-expanded',String(open)); siteNav.classList.toggle('is-open',open);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') { closeMenu(); menuToggle.focus(); } });
  reader.addEventListener('click', e => {
    const b = e.target.closest('button,a');
    if (!b) return;
    if (b.hasAttribute('data-scroll')) { e.preventDefault(); go(document.getElementById(b.dataset.scroll)); }
    if (b.hasAttribute('data-route')) { drawRoute(b.dataset.route); go(panel); }
    if (b.hasAttribute('data-filter')) {
      const active = b.dataset.filter;
      for (const f of document.querySelectorAll('[data-filter]')) f.setAttribute('aria-pressed',String(f === b));
      let count = 0;
      for (const card of document.querySelectorAll('.menu-item')) {
        card.hidden = active !== 'all' && active !== card.dataset.group;
        if (!card.hidden) count++;
      }
      document.querySelector('#filter-status').textContent = '共 ' + count + ' 項';
    }
  });
  document.querySelector('#pdf').addEventListener('click', async e => {
    const btn = e.currentTarget;
    const status = document.querySelector('#pdf-status');
    btn.disabled = true; status.textContent = '正在準備 PDF…';
    try {
      const data = await decrypt(d.download);
      const href = URL.createObjectURL(new Blob([data],{type:'application/pdf'}));
      const link = document.createElement('a');
      link.href = href; link.download = ui.pdfFilename;
      document.body.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),60000);
      status.textContent = '計畫書已準備好。';
    } catch { status.textContent = '下載中斷，請再試一次。'; }
    btn.disabled = false;
  });
  drawRoute(d.routes[0].id);
  watchImages(reader);
}
window.addEventListener('hashchange', () => location.reload());
unlock().catch(() => { gateMessage.textContent = '邀請函暫時無法開啟，請重新整理。'; });
