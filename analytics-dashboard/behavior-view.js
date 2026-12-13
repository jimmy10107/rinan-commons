const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:0;
const fmt=v=>new Intl.NumberFormat('zh-TW',{maximumFractionDigits:1}).format(v);
const metric={pages:'views',features:'interactions',performance:'observations',viewport:'observations',scroll:'observations',transitions:'transitions'};
const bands={fast:'快速',moderate:'一般',slow:'緩慢',small:'小型',medium:'中型',large:'大型'};
function label(section,r){switch(section){case 'pages':return r.page;case 'features':return [r.page,r.action,r.target].filter(Boolean).join(' · ');case 'performance':return r.page+' · '+(bands[r.load_band]||r.load_band);case 'viewport':return bands[r.viewport]||r.viewport;case 'scroll':return r.page+' · '+r.depth+'%';case 'transitions':return r.previous_page+' → '+r.page;default:return '';}}
export function renderBehaviorChart(section,rows,truncated=false){
 if(!rows.length)return '';
 if(section==='heat'){
  const groups=new Map();
  for(const r of rows){if(!Number.isInteger(r.grid_x)||!Number.isInteger(r.grid_y)||r.grid_x<0||r.grid_x>9||r.grid_y<0||r.grid_y>9)continue;const k=JSON.stringify([r.page,r.viewport]);if(!groups.has(k))groups.set(k,Array(100).fill(0));groups.get(k)[r.grid_y*10+r.grid_x]+=num(r.clicks);}
  const charts=[...groups.entries()].slice(0,6).map(([k,cells])=>{const [page,viewport]=JSON.parse(k),max=Math.max(1,...cells);return '<figure class="fp-heat"><figcaption>'+esc(page)+' · '+esc(bands[viewport]||viewport)+'</figcaption><svg viewBox="0 0 200 200" role="img" aria-label="點擊熱區10乘10網格">'+cells.map((n,i)=>'<rect x="'+(i%10*20)+'" y="'+(Math.floor(i/10)*20)+'" width="19" height="19" rx="2" fill="#b44d31" fill-opacity="'+(n?(.15+.85*n/max).toFixed(3):'.04')+'"><title>'+fmt(n)+' 次</title></rect>').join('')+'</svg><small>最高格 '+fmt(max===1&&!cells.some(Boolean)?0:max)+' 次；各圖獨立色階。</small></figure>';});
  return '<div class="fp-heat-grid">'+charts.join('')+'</div><p class="muted">最多顯示6組頁面／尺寸；空格僅表示此次回傳無該格資料。'+(truncated?'結果已截斷，熱區可能不完整。':'')+'</p>';
 }
 const key=metric[section];if(!key)return '';
 const top=[...rows].sort((a,b)=>num(b[key])-num(a[key])).slice(0,12),max=Math.max(1,...top.map(r=>num(r[key])));
 const bars=top.map(r=>'<div class="fp-bar"><div><span>'+esc(label(section,r))+'</span><strong>'+fmt(num(r[key]))+'</strong></div><meter min="0" max="'+max+'" value="'+num(r[key])+'">'+fmt(num(r[key]))+'</meter></div>').join('');
 const totals=section==='pages'?'<div class="funnel">'+[['瀏覽次數','views'],['控制元件點擊','clicks'],['可見停留秒數','visible_ms']].map(([name,k])=>'<div><span>'+name+'</span><strong>'+fmt(rows.reduce((s,r)=>s+num(r[k]),0)/(k==='visible_ms'?1000:1))+'</strong></div>').join('')+'</div><p class="muted">回傳頁面合計'+(truncated?'（部分結果）':'')+'；不是訪客人數。</p>':'';
 return totals+'<div class="fp-bars">'+bars+'</div><p class="muted">最多顯示12組；完整回傳明細見下方。</p>';
}
