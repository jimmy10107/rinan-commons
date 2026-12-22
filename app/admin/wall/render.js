// 日南稻站 數據牆（後台版）的畫面：由 Claude 數據牆的牆面程式搬來，資料改由 rinan-admin 後端提供。
// mountWall(root, payload) 畫出看得到的牆；payload 只含這個帳號有權限的牆（後端已過濾）。
// 牆面程式沿用原本的寫法（dash.calc／dash.draw），這裡補上一個小型 dash 執行環境與 d3 的四個工具函式。

const MARKUP = "<div class=\"dn\">\n<div class=\"wrap\">\n\n  <header class=\"hero\" id=\"top\">\n    <div class=\"brandbar\"><b>日南稻站</b><span>RINAN COMMONS</span></div>\n    <div class=\"intro\">\n      <div>\n        <p class=\"eyebrow\"><span class=\"badge\">工作表與資料庫即時連動</span>DATA WALL</p>\n        <h1>日南稻站<em>數據牆</em></h1>\n        <p class=\"lead\" id=\"lede\">累積 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"cum\" data-row=\"0\" data-fmt=\"int\">—</b> 人次，距 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"due\" data-row=\"0\" data-fmt=\"date\">—</b> 的 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"target\" data-row=\"0\" data-fmt=\"int\">—</b> 人次目標還差 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"remaining\" data-row=\"0\" data-fmt=\"int\">—</b>；剩約 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"weeks_left\" data-row=\"0\">—</b> 週，每週至少要 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"need_per_week\" data-row=\"0\">—</b> 人次，11/24 時約 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"pace\" data-row=\"0\">—</b>。</p>\n        <p class=\"fine\">各面牆讀「日南稻站 數據牆」工作表、場地預約系統、植生牆資料庫、徽章登記表與收入表，頁面開著時會自動更新。有日期的數字標的是該數字的資料日。沒有資料的地方留空，不放假數字。</p>\n      </div>\n      <ul class=\"key\" aria-label=\"資料源狀態圖例\">\n        <li><span class=\"chip ok\"><i class=\"ic\">●</i>已有</span><span>資料已接上</span></li>\n        <li><span class=\"chip part\"><i class=\"ic\">◐</i>部分已有</span><span>只有一部分</span></li>\n        <li><span class=\"chip warn\"><i class=\"ic\">▲</i>待確認</span><span>有資料，口徑未定</span></li>\n        <li><span class=\"chip none\"><i class=\"ic\">○</i>尚未建立</span><span>還沒有資料源</span></li>\n      </ul>\n    </div>\n    <nav class=\"nav\" aria-label=\"分區\">\n      <a href=\"#zone-a\">稻站今天</a>\n      <a href=\"#zone-b\">日南周邊</a>\n      <a href=\"#zone-c\">合作與營運</a>\n    </nav>\n  </header>\n\n  <section class=\"zone\" id=\"zone-a\">\n    <h2 class=\"zh\"><span>稻站今天</span><small>牆 1–4</small></h2>\n    <div class=\"wall\">\n\n      <article class=\"tile w2 h2 dark\" id=\"w-1\">\n        <p class=\"tl\"><span class=\"no\">W1</span><span class=\"tt\" title=\"累積人次＝植生牆互動（LINE 互動次數＋現場平板次數）＋來訪流水帳人數（排除工作人員與線上）；植生牆讀資料庫即時總數，流水帳讀工作表 W01，每 5 分鐘重讀 · 對象：內部＋公開彙總\">累積人次</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"1\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"t1\"></div>\n        <p class=\"src\">資料源：植生牆互動（LINE＋平板）＋來訪流水帳　對象：內部＋公開彙總</p>\n      </article>\n\n      <article class=\"tile\" id=\"w-1b\">\n        <p class=\"tl\"><span class=\"no\">W1</span><span class=\"tt\">達標進度</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"ring\"></div>\n      </article>\n\n      <article class=\"tile hot\" id=\"w-1c\">\n        <p class=\"tl\"><span class=\"no\">W1</span><span class=\"tt\">每週缺口</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"gap\"></div>\n      </article>\n\n      <article class=\"tile w2\" id=\"w-1d\">\n        <p class=\"tl\"><span class=\"no\">W1</span><span class=\"tt\">每月預估組成</span><span class=\"cs\">合計 <b data-draw=\"num\" data-source=\"visit_progress\" data-field=\"mix_total\" data-row=\"0\" data-fmt=\"int\">—</b> 人次</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"mix\"></div>\n      </article>\n\n      <article class=\"tile w2 h3\" id=\"w-2\">\n        <p class=\"tl\"><span class=\"no\">W2</span><span class=\"tt\" title=\"資料源：場地預約系統的公開行事曆（已核准與審核中的借用；活動名稱要借用者同意公開才顯示，不讀姓名與聯絡方式），加上已記錄的活動 · 對象：公開\">開放與活動日曆</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"2\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"cal\"></div>\n        <p class=\"sub live-note\" data-live=\"booking_cal\" hidden></p>\n        <p class=\"src\">資料源：場地預約系統（與 /booking 同步）＋已記錄的活動、跨年報名表（只數份數）　固定開放：週一、週三 14:00–22:00，其他時段預約</p>\n      </article>\n\n      <article class=\"tile w2\" id=\"w-2b\">\n        <p class=\"tl\"><span class=\"no\">W2</span><span class=\"tt\">固定系列</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"series\"></div>\n      </article>\n\n      <article class=\"tile w2\" id=\"w-2c\">\n        <p class=\"tl\"><span class=\"no\">W2</span><span class=\"tt\">品質指標目標</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"targets\"></div>\n      </article>\n\n      <article class=\"tile\" id=\"w-3\">\n        <p class=\"tl\"><span class=\"no\">W3</span><span class=\"tt\" title=\"資料源：領取登記表（Google 表單回覆），開著頁面時每 30 秒重讀；只取號碼牌、是否領取與登記時間，不帶姓名與聯絡方式。特別居民＝已登記的人，以登記列數計，號碼牌重複也各算一人。 · 對象：公開\">徽章領取與特別居民</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"3\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"badge\"></div>\n        <p class=\"sub live-note\" data-live=\"badge_live\" hidden></p>\n      </article>\n\n      <article class=\"tile\" id=\"w-4\">\n        <p class=\"tl\"><span class=\"no\">W4</span><span class=\"tt\" title=\"資料源：植生牆資料庫（只取株數，不讀留言與帳號）、聲音採集規劃 · 對象：公開彙總\">植生牆與聲音</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"4\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"voice\"></div>\n      </article>\n\n    </div>\n  </section>\n\n  <section class=\"zone\" id=\"zone-b\">\n    <h2 class=\"zh\"><span>日南周邊</span><small>牆 5–8</small></h2>\n    <div class=\"wall\">\n\n      <article class=\"tile w2 h2 tall top\" id=\"w-5\">\n        <p class=\"tl\"><span class=\"no\">W5</span><span class=\"tt\" title=\"資料源：工作表 W05、臺鐵與臺中公車官方查詢頁 · 對象：公開\">日南怎麼來</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"5\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"transit\"></div>\n        <p class=\"src\">資料源：工作表 W05　對象：公開　下一班時間請點官方查詢；要直接顯示在牆上，需要 TDX 帳號</p>\n      </article>\n\n      <article class=\"tile w2 h2 tall top\" id=\"w-6\">\n        <p class=\"tl\"><span class=\"no\">W6</span><span class=\"tt\" title=\"資料源：地點表（含導航連結）· 對象：公開\">日南周邊與九里</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"6\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"places\"></div>\n        <p class=\"src\">資料源：工作表 W06、官網九里地圖　對象：公開　點地點可開啟導航</p>\n      </article>\n\n      <article class=\"tile w2 h2 tall top\" id=\"w-6b\">\n        <p class=\"tl\"><span class=\"no\">W6</span><span class=\"tt\">各里地點與住宿</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"villages\"></div>\n        <p class=\"src\">資料源：工作表 W06　對象：公開　住宿彙總查核日 2026-09-02，範圍含大甲、日南、苑裡</p>\n      </article>\n\n      <article class=\"tile w2 h2 tall top\" id=\"w-7\">\n        <p class=\"tl\"><span class=\"no\">W7</span><span class=\"tt\" title=\"資料源：Open-Meteo 天氣（模型估計）、水利署大安溪橋即時水位（原始資料）、綠色環境給付計畫耕作期；經工作表 W07 整理，開著頁面時每 5 分鐘重讀 · 對象：公開\">田與溪</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"7\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"field\"></div>\n        <p class=\"sub live-note\" data-live=\"field_sheet\" hidden></p>\n        <p class=\"sub\" id=\"w7-wait\" hidden>天氣與水位暫停更新：目前由專案電腦每小時代抓，電腦沒開就會停。</p>\n        <p class=\"src\">資料源：Open-Meteo（天氣）、水利署開放資料（大安溪橋水位）、綠色環境給付計畫耕作期　對象：公開　天氣為模型估計，水位為即時原始資料</p>\n      </article>\n\n      <article class=\"tile w4 h2 tall dark top\" id=\"w-8\">\n        <p class=\"tl\"><span class=\"no\">W8</span><span class=\"tt\" title=\"資料源：走傱日南年表製作包（含出處）、大安溪河道年表 · 對象：公開\">日南的來歷</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"8\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"history\"></div>\n        <p class=\"src\">資料源：走傱日南年表製作包，工作表 W08　對象：公開</p>\n      </article>\n\n    </div>\n  </section>\n\n  <section class=\"zone\" id=\"zone-c\">\n    <h2 class=\"zh\"><span>合作與營運</span><small>牆 9–12</small></h2>\n    <div class=\"wall\">\n\n      <article class=\"tile w2 h2 tall top\" id=\"w-9\">\n        <p class=\"tl\"><span class=\"no\">W9</span><span class=\"tt\" title=\"資料源：官網走傱護照、合作資料庫（只取合作狀態的筆數）· 對象：公開彙總＋內部\">護照與合作節點</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"9\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"passport\"></div>\n        <p class=\"src\">資料源：官網走傱護照、合作資料庫（只取筆數）　對象：公開彙總＋內部</p>\n      </article>\n\n      <article class=\"tile w2 tall1\" id=\"w-10\">\n        <p class=\"tl\"><span class=\"no\">W10</span><span class=\"tt\" title=\"資料源：小聚簽到、人才資料庫 · 對象：內部（只放人數與場次，不放姓名與聯絡方式）\">青年與人才</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"10\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"youth\"></div>\n      </article>\n\n      <article class=\"tile w2 dark tall1\" id=\"w-11\">\n        <p class=\"tl\"><span class=\"no\">W11</span><span class=\"tt\" title=\"資料源：周邊購買追蹤表（逐筆購買表，開著頁面時每 30 秒重讀；只取日期、品項、數量、收入、成本，不帶姓名與編號）、贊助名錄（只取金額，不帶贊助人與流向）、收支帳、企業洽談紀錄。已知收入＝周邊銷售收入＋贊助現金（周邊表與名錄合併計算），實物贊助不計金額 · 對象：內部\">收入與經費</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"11\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"fin\"></div>\n        <p class=\"sub live-note\" data-live=\"sales_live sponsor_live\" hidden></p>\n      </article>\n\n      <article class=\"tile w2 tall1\" id=\"w-11b\">\n        <p class=\"tl\"><span class=\"no\">W11</span><span class=\"tt\" title=\"資料源：工作規劃的收支帳目，只取品項與金額，不帶廠商與代墊人；依品項名稱分類 · 對象：內部\">支出分類</span><span class=\"cs\">補助已入帳 <span data-draw=\"spend_total\" data-key=\"計畫補助已入帳\">—</span>　支出 <span data-draw=\"spend_total\" data-key=\"支出小計\">—</span></span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"spend\"></div>\n      </article>\n\n      <article class=\"tile h2\" id=\"w-12\">\n        <p class=\"tl\"><span class=\"no\">W12</span><span class=\"tt\" title=\"資料源：工作表「牆對照」· 對象：內部\">資料狀態統計</span><span class=\"cs\" data-draw=\"chip\" data-wall=\"12\">—</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"hcount\"></div>\n      </article>\n\n      <article class=\"tile h2\" id=\"w-12b\">\n        <p class=\"tl\"><span class=\"no\">W12</span><span class=\"tt\">12 面牆一覽</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"hgrid\"></div>\n      </article>\n\n      <article class=\"tile w2 h2 tall4 top\" id=\"w-12c\">\n        <p class=\"tl\"><span class=\"no\">W12</span><span class=\"tt\">要你決定的</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"decide\"></div>\n      </article>\n\n      <article class=\"tile w2 tall2 top\" id=\"w-12d\">\n        <p class=\"tl\"><span class=\"no\">W12</span><span class=\"tt\">我還缺的資料</span></p>\n        <div class=\"bd dash-skeleton\" data-draw=\"missing\"></div>\n      </article>\n\n    </div>\n  </section>\n\n  <footer class=\"foot\">\n    <p class=\"fine\">要改內容，請到「日南稻站 數據牆」工作表的 W01 至 W12 分頁，這裡會跟著變。讀不到工作表時，改用 2026-12-22 的整理檔。徽章、周邊銷售與贊助每 30 秒重讀，其他每 5 分鐘重讀。天氣為模型估計，水位為即時原始資料。姓名、電話、信箱、廠商與贊助人都不會讀進來。</p>\n  </footer>\n\n</div>\n</div>";

const d3 = {
  format: () => (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 6 }),
  utcParse: () => (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  },
  utcFormat: (spec) => (d) => {
    if (!(d instanceof Date) || isNaN(d)) return '';
    if (spec === '%-m/%-d') return (d.getUTCMonth() + 1) + '/' + d.getUTCDate();
    return d.toISOString().slice(0, 10);
  },
  max: (arr, f) => {
    let best;
    (arr || []).forEach((x, i) => { const v = f ? f(x, i) : x; if (v != null && !isNaN(+v) && (best === undefined || +v > best)) best = +v; });
    return best;
  },
};

const LIVE = ["booking_cal", "station_live", "field_sheet", "badge_live", "sales_live", "sponsor_live", "metrics_now", "events_now", "transit_now", "places_now", "history_now", "passport_now", "finance_now", "visit_mix_now", "open_items_now", "walls_now", "ledger", "stamps", "lodging"];
const clone = (x) => JSON.parse(JSON.stringify(x));

function makeDash() {
  const calcs = [];
  const draws = {};
  let state = {};
  return {
    calc(name, def) { calcs.push([name, def]); },
    draw(name, fn) { draws[name] = fn; },
    data(id) { return state[id] || { status: 'missing', data: null }; },
    set(payload) {
      const next = {};
      Object.entries(payload.datasets || {}).forEach(([id, rows]) => { next[id] = { status: 'ok', data: rows }; });
      LIVE.forEach((id) => {
        if (!payload.live || !(id in payload.live)) return;
        const rows = payload.live[id];
        next[id] = Array.isArray(rows) ? { status: 'ok', data: rows } : { status: 'error', data: null };
      });
      state = next;
      calcs.forEach(([name, def]) => {
        const ins = def.inputs.map((i) => state[i] || { status: 'missing' });
        if (ins.some((r) => r.status === 'error')) { state[name] = { status: 'error', data: null }; return; }
        if (ins.some((r) => r.status !== 'ok')) { state[name] = { status: 'missing', data: null }; return; }
        try { state[name] = { status: 'ok', data: def.fn(...ins.map((r) => clone(r.data))) }; }
        catch (e) { console.error(name, e); state[name] = { status: 'error', data: null }; }
      });
    },
    render(root) {
      root.querySelectorAll('[data-draw]').forEach((el) => {
        const fn = draws[el.dataset.draw];
        if (!fn) return;
        try { fn(el); } catch (e) {
          console.error(el.dataset.draw, e);
          el.classList.remove('dash-skeleton');
          const p = document.createElement('p'); p.className = 'fail'; p.textContent = '這一塊沒有載入成功';
          el.replaceChildren(p);
        }
      });
    },
  };
}

/** 依權限拿掉看不到的牆，空掉的分區與導覽也一起拿掉 */
function prune(root, walls) {
  const ok = new Set(walls.map(Number));
  root.querySelectorAll('article.tile[id^="w-"]').forEach((t) => {
    const m = /^w-(\d+)/.exec(t.id);
    if (m && !ok.has(+m[1])) t.remove();
  });
  root.querySelectorAll('section.zone').forEach((z) => {
    if (!z.querySelector('article.tile')) {
      root.querySelectorAll('.nav a[href="#' + z.id + '"]').forEach((a) => a.remove());
      z.remove();
    }
  });
  if (!ok.has(1)) root.querySelectorAll('#lede').forEach((p) => { p.hidden = true; });
}

function notes(root, payload) {
  root.querySelectorAll('.live-note').forEach((p) => {
    const ids = (p.dataset.live || '').split(' ');
    const bad = ids.some((id) => payload.live && id in payload.live && !Array.isArray(payload.live[id]));
    p.hidden = !bad;
    p.textContent = bad ? '即時資料讀不到：' + (payload.live_error || 'Google 試算表資料接口沒有回傳這一項。') : '';
  });
}

export function mountWall(root, payload) {
  root.innerHTML = MARKUP;
  prune(root, (payload.me && payload.me.walls) || []);
  const byId = (id) => root.querySelector('#' + id);
  const dash = makeDash();

  var fmt = d3.format(','), parseD = d3.utcParse('%Y-%m-%d'), utc = d3.utcFormat('%Y-%m-%d'), md = d3.utcFormat('%-m/%-d');
  var ST = {'已有': ['ok', '●'], '部分已有': ['part', '◐'], '待確認': ['warn', '▲'], '待考': ['warn', '▲'], '尚未建立': ['none', '○'], '已借出': ['ok', '●'], '審核中': ['warn', '▲']};
  var NS = 'http://www.w3.org/2000/svg';
  var RING = 238.76;
  var motion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: no-preference)').matches);
  var SPRING = (window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0,1)'))
    ? 'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1.004 83.8%,1)'
    : 'cubic-bezier(.34,1.56,.64,1)';
  var SMOOTH = 'cubic-bezier(.22,1,.36,1)';

  var enc = function (s) { return String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D'); };
  var h = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var tx = function (s) { return document.createTextNode(s); };
  var sv = function (tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; };
  /* 每份資料有兩個來源：工作表的即時內容（_now），以及讀不到時用的整理檔。visit_progress 再多一個：植生牆用資料庫即時總數（_db） */
  var BOTH = ['metrics', 'events', 'transit', 'places', 'history', 'passport', 'finance', 'visit_mix', 'open_items', 'walls', 'status_counts', 'place_count', 'badge_stats', 'income_stats'];
  var use = function (id) {
    var vs = id === 'visit_progress' ? ['visit_progress_db', 'visit_progress_now', id] : BOTH.indexOf(id) >= 0 ? [id + '_now', id] : [id];
    for (var i = 0; i < vs.length - 1; i++) { var st = dash.data(vs[i]).status; if (st === 'ok' || st === 'loading') return vs[i]; }
    return vs[vs.length - 1];
  };
  var mk = function (e, src, field, col, val) {
    e.dataset.source = use(src); e.dataset.field = field;
    if (col === 'row') e.dataset.row = String(val); else if (col) e.dataset.where = enc(col) + '=' + enc(val);
    return e;
  };
  var show = function (v, f) {
    if (v == null || v === '') return '—';
    if (f === 'int') return fmt(v);
    if (f === 'pct') return v + '%';
    if (f === 'date') return utc(new Date(v));
    return String(v);
  };
  var ready = function (el, ids) {
    var rs = ids.map(function (i) { return dash.data(use(i)); });
    if (rs.some(function (r) { return r.status === 'error'; })) {
      el.classList.remove('dash-skeleton');
      el.replaceChildren(h('p', 'fail', '這一塊沒有載入成功'));
      return null;
    }
    if (rs.some(function (r) { return r.status !== 'ok'; })) {
      el.classList.add('dash-skeleton');
      el.replaceChildren();
      return null;
    }
    el.classList.remove('dash-skeleton');
    return rs.map(function (r) { return r.data; });
  };

  /* 進場動態：先停在第一格，卡片捲進畫面才播放；使用者關閉動態時完全不播 */
  var fire = function (gate) {
    var as = gate._as; gate._as = null; gate._w = false;
    if (io) io.unobserve(gate);
    if (as) as.forEach(function (a) { try { a.play(); } catch (e) {} });
  };
  var io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) fire(e.target); }); }, {rootMargin: '0px 0px -6% 0px'})
    : null;
  var anim = function (gate, node, kf, opt) {
    if (!motion || !node || !node.animate) return;
    var a = node.animate(kf, Object.assign({fill: 'backwards', easing: SPRING, duration: 700}, opt || {}));
    if (!io) return;
    a.pause();
    (gate._as = gate._as || []).push(a);
    if (!gate._w) { gate._w = true; io.observe(gate); setTimeout(function () { if (gate._as) fire(gate); }, 3500); }
  };
  var rise = function (gate, nodes, d0) {
    nodes.forEach(function (n, i) {
      anim(gate, n, [{opacity: 0, transform: 'translateY(10px)'}, {opacity: 1, transform: 'none'}], {delay: (d0 || 0) + i * 45});
    });
  };
  var grow = function (gate, nodes, axis, d0) {
    nodes.forEach(function (n, i) {
      anim(gate, n, [{transform: 'scale' + axis + '(0)'}, {transform: 'scale' + axis + '(1)'}], {delay: (d0 || 0) + i * 55});
    });
  };

  var addTips = function (host, tips) {
    if (!tips.length) return;
    var t = h('div', 'tip'); t.hidden = true; host.appendChild(t);
    tips.forEach(function (p) {
      p[0].addEventListener('mousemove', function (e) {
        var r = host.getBoundingClientRect();
        t.textContent = p[1]; t.hidden = false;
        t.style.left = Math.max(0, Math.min(e.clientX - r.left + 10, r.width - t.offsetWidth)) + 'px';
        t.style.top = Math.max(0, Math.min(e.clientY - r.top + 14, r.height - t.offsetHeight)) + 'px';
      });
      p[0].addEventListener('mouseleave', function () { t.hidden = true; });
    });
  };

  var chip = function (status, src, row, field) {
    var m = ST[status] || ST['尚未建立'];
    var e = h('span', 'chip ' + m[0]);
    e.appendChild(h('i', 'ic', m[1]));
    var t = h('span', '', status);
    if (src) mk(t, src, field, 'row', row);
    e.appendChild(t);
    return e;
  };
  var metric = function (rows, key) {
    var i = rows.findIndex(function (r) { return r.metric_key === key; });
    return i < 0 ? null : {r: rows[i], i: i};
  };
  var mv = function (m, cls) { return mk(h('b', cls || '', m.r.value == null ? '—' : m.r.value % 1 ? String(m.r.value) : fmt(m.r.value)), 'metrics', 'value', 'row', m.i); };
  var mvs = function (m) { return mk(h('span', '', m.r.value == null ? '—' : fmt(m.r.value)), 'metrics', 'value', 'row', m.i); };
  var unit = function (u) { return h('i', '', u); };
  var ckSvg = function () {
    var s = sv('svg', {viewBox: '0 0 24 24', 'aria-hidden': 'true'});
    s.appendChild(sv('path', {d: 'M5 12.5l4.5 4.5L19 7.5'}));
    return s;
  };

  /* ---------- 計算 ---------- */
  /* ---------- 工作表「數據牆輸出」：12 面牆的資料一次讀進來 ---------- */
  dash.calc('expense_stats', {
    inputs: ['ledger'],
    title: '支出分類',
    description: '收支帳目的支出小計，依品項名稱分成五類，其餘歸在其他。',
    fn: (ledger) => {
      const v = (k) => { const r = ledger.find((x) => x.key === k); return r ? Number(r.value) : 0; };
      const cats = ['演出與影音', '工程設備', '場地布置', '餐飲', '印刷文宣'], total = v('支出小計');
      const rows = cats.map((c) => ({category: c, amount: v(c)}));
      rows.push({category: '其他', amount: total - rows.reduce((s, r) => s + r.amount, 0)});
      return rows;
    }
  });
  dash.calc('village_count', {
    inputs: ['places_now'],
    title: '各里的地點數',
    description: '活動頁上的地點依所屬里別統計；還沒查到里別的另計。',
    fn: (places) => {
      const n = {};
      places.filter((p) => p.included === 'true').forEach((p) => { const k = p.village || '里別待補'; n[k] = (n[k] || 0) + 1; });
      return Object.keys(n).map((k) => ({village: k, places: n[k]})).sort((a, b) => (a.village === '里別待補') - (b.village === '里別待補') || b.places - a.places);
    }
  });

  var VISIT = {
    title: '累積人次進度',
    description: '累積人次＝植生牆互動（LINE 互動次數＋平板次數）＋來訪流水帳（排除工作人員與線上）；再由目標人次與兩個日期，算出還差多少、剩幾週、每週至少要多少人次，並加總每月預估組成。',
    fn: (metrics, mix, station) => {
      const m = (k) => metrics.find((r) => r.metric_key === k) || {};
      const live = station && station[0];
      const plant = live ? live.plant_total : Number(m('visits_plant').value), log = Number(m('visits_log').value);
      const cum = plant + log, target = Number(m('visits_target').value), pace = Number(m('visits_pace').value);
      const asOf = live ? live.as_of : m('visits_cum').date, due = m('visits_target').date, start = m('visits_start').date;
      const remaining = target - cum;
      const weeks = (Date.parse(due) - Date.parse(asOf)) / (7 * 864e5);
      const need = Math.ceil(remaining / weeks);
      return [{
        cum: cum, target: target, remaining: remaining, plant: plant, log: log,
        pct: Math.round(cum / target * 1000) / 10,
        weeks_left: Math.round(weeks), need_per_week: need, pace: pace, pace_date: m('visits_pace').date, gap: need - pace,
        start: start, as_of: asOf, due: due,
        mix_total: mix.reduce((s, r) => s + Number(r.visits), 0)
      }];
    }
  };
  dash.calc('visit_progress', Object.assign({inputs: ['metrics', 'visit_mix']}, VISIT));
  dash.calc('visit_progress_now', Object.assign({inputs: ['metrics_now', 'visit_mix_now']}, VISIT));
  dash.calc('visit_progress_db', Object.assign({inputs: ['metrics_now', 'visit_mix_now', 'station_live']}, VISIT));
  var twice = function (id, def) {
    dash.calc(id, def);
    dash.calc(id + '_now', Object.assign({}, def, {inputs: def.inputs.map(function (i) { return BOTH.indexOf(i) >= 0 ? i + '_now' : i; })}));
  };

  twice('status_counts', {
    inputs: ['walls'],
    title: '資料狀態統計',
    description: '依牆清單裡每面牆的資料源狀態，算出各狀態有幾面牆。',
    fn: (walls) => ['已有', '部分已有', '待確認', '尚未建立'].map((s) => ({status: s, walls: walls.filter((w) => w.source_status === s).length}))
  });

  twice('place_count', {
    inputs: ['places'],
    title: '周邊地點數',
    description: '地點表裡納入與明確排除的地點各有幾處。',
    fn: (places) => [{included: places.filter((p) => p.included === 'true').length, excluded: places.filter((p) => p.included === 'false').length}]
  });

  twice('badge_stats', {
    inputs: ['badge_live', 'metrics'],
    title: '徽章領取與特別居民人數',
    description: '由登記表逐列資料算出登記人數、不重複號碼牌、已領取、登記未領與最新登記時間，並對照徽章額度。',
    fn: (live, metrics) => {
      const q = metrics.find((r) => r.metric_key === 'badge_quota');
      const quota = q ? Number(q.value) : null;
      const when = (s) => {
        const m = /(\d+)\/(\d+)\/(\d+)\s*(上午|下午)\s*(\d+):(\d+):(\d+)/.exec(s || '');
        if (!m) return 0;
        return Date.UTC(+m[1], +m[2] - 1, +m[3], (+m[5] % 12) + (m[4] === '下午' ? 12 : 0), +m[6], +m[7]);
      };
      let last = '', lastT = -1;
      live.forEach((r) => { const t = when(r['登記時間']); if (t > lastT) { lastT = t; last = r['登記時間']; } });
      const claimed = live.filter((r) => r['是否領取'] === '領取').length;
      return [{
        registered: live.length,
        tags: new Set(live.map((r) => r['號碼牌']).filter(Boolean)).size,
        claimed: claimed,
        unclaimed: live.length - claimed,
        quota: quota,
        pct: quota ? Math.round(claimed / quota * 1000) / 10 : null,
        last_at: last
      }];
    }
  });

  /* ---------- 收入：讀周邊購買追蹤表的最新內容 ---------- */
  twice('income_stats', {
    inputs: ['sales_live', 'sponsor_live', 'finance'],
    title: '已知收入',
    description: '加總周邊購買追蹤表的銷售收入與成本、贊助（周邊表與贊助名錄的現金，實物贊助不計金額），再加上計畫三類收入已填的金額。',
    fn: (sales, list, finance) => {
      const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] || 0), 0);
      const sold = sales.filter((r) => r['類型'] === '銷售'), spon = sales.filter((r) => r['類型'] === '贊助');
      const plan = finance.filter((r) => r.kind === '收入');
      const unset = (r) => r.amount == null || r.amount === '';
      const day = (s) => { const m = /(\d+)\/(\d+)\/(\d+)/.exec(s || ''); return m ? +m[1] * 10000 + +m[2] * 100 + +m[3] : 0; };
      let last = '', lastD = 0;
      sales.forEach((r) => { const t = day(r['日期']); if (t > lastD) { lastD = t; last = r['日期']; } });
      const planSum = plan.reduce((s, r) => s + (unset(r) ? 0 : Number(r.amount)), 0);
      const income = sum(sold, '收入'), fromSheet = sum(spon, '收入'), fromList = sum(list, '金額');
      return [{
        sales_income: income, sales_cost: sum(sold, '成本'), sales_rows: sold.length,
        sales_no_income: sold.filter((r) => r['收入'] == null).length,
        sales_no_cost: sold.filter((r) => r['收入'] != null && r['成本'] == null).length,
        sponsor_sheet: fromSheet, sponsor_list: fromList, sponsor_income: fromSheet + fromList,
        sponsor_inkind: spon.filter((r) => r['收入'] == null).length + list.filter((r) => r['金額'] == null).length,
        plan_income: planSum, plan_rows: plan.length, plan_unset: plan.filter(unset).length,
        known_total: income + fromSheet + fromList + planSum, last_date: last
      }];
    }
  });

  /* ---------- 頁首的數字與標籤 ---------- */
  var pick = function (el) {
    if (!el._src) el._src = el.dataset.source;
    el.dataset.source = use(el._src);
    var g = dash.data(el.dataset.source);
    if (g.status !== 'ok') return undefined;
    var rows = g.data, w = el.dataset.where, row;
    if (el.dataset.row != null) row = rows[+el.dataset.row];
    else if (w) {
      var k = w.indexOf('=');
      var col = decodeURIComponent(w.slice(0, k)), val = decodeURIComponent(w.slice(k + 1));
      row = rows.find(function (r) { return String(r[col]) === val; });
    }
    return row ? row[el.dataset.field] : null;
  };

  dash.draw('num', function (el) {
    var v = pick(el);
    el.textContent = v === undefined ? '—' : show(v, el.dataset.fmt);
  });

  dash.draw('chip', function (el) {
    var g = dash.data(use('walls'));
    if (g.status !== 'ok') { el.textContent = '—'; return; }
    var i = g.data.findIndex(function (r) { return String(r.wall) === el.dataset.wall; });
    if (i < 0) { el.textContent = '—'; return; }
    el.replaceChildren(chip(g.data[i].source_status, 'walls', i, 'source_status'));
  });

  /* ---------- 牆 1：累積人次 ---------- */
  dash.draw('t1', function (el) {
    var d = ready(el, ['visit_progress', 'metrics']);
    if (!d) return;
    var p = d[0][0], metrics = d[1], tips = [];
    var alt = metric(metrics, 'visits_alt_target');
    var V = function (tag, cls, text, field) { return mk(h(tag, cls, text), 'visit_progress', field, 'row', 0); };

    var big = h('div', 'k-big');
    var num = V('span', 'k-num', fmt(p.cum), 'cum');
    var of = h('div', 'k-of');
    of.appendChild(tx('／ ')); of.appendChild(V('b', '', fmt(p.target), 'target')); of.appendChild(tx(' 人次目標'));
    big.appendChild(num); big.appendChild(of);
    big.appendChild(V('span', 'delta', '達成 ' + p.pct + '%', 'pct'));

    var tr = h('div', 'k-track'), fill = h('div', 'k-fill');
    fill.style.width = Math.max(p.pct, 1) + '%'; tr.appendChild(fill);
    tips.push([tr, '累積 ' + fmt(p.cum) + ' 人次，約達目標的 ' + p.pct + '%']);

    var span = h('p', 'sub');
    span.appendChild(tx('統計自 ')); span.appendChild(V('span', '', p.start, 'start'));
    span.appendChild(tx('，資料到 ')); span.appendChild(V('span', '', p.as_of, 'as_of'));
    span.appendChild(tx('，目標日 ')); span.appendChild(V('span', '', p.due, 'due'));

    var parts = h('p', 'sub');
    parts.appendChild(tx('植生牆互動 ')); parts.appendChild(V('b', '', fmt(p.plant), 'plant'));
    parts.appendChild(tx(' ＋ 流水帳 ')); parts.appendChild(V('b', '', fmt(p.log), 'log'));
    parts.appendChild(tx(' 人次'));
    var facts = h('div', 'facts');
    var fact = function (label, value, field, u) {
      var f = h('div', 'fact'); f.appendChild(h('small', '', label));
      var v = h('span', 'fv'); v.appendChild(V('span', '', value, field)); v.appendChild(unit(u)); f.appendChild(v);
      return f;
    };
    facts.appendChild(fact('還差', fmt(p.remaining), 'remaining', '人次'));
    facts.appendChild(fact('剩約', String(p.weeks_left), 'weeks_left', '週'));
    facts.appendChild(fact('每週至少', String(p.need_per_week), 'need_per_week', '人次'));

    parts.appendChild(tx('；'));
    while (span.firstChild) parts.appendChild(span.firstChild);
    var nodes = [big, tr, parts, facts];
    if (alt) {
      var note = h('p', 'alt');
      note.appendChild(h('i', '', '▲'));
      var sp = h('span');
      sp.appendChild(tx('另有一版目標：')); sp.appendChild(mv(alt)); sp.appendChild(tx(' 人次（104 日），與上面的目標擇一，待你確認。'));
      note.appendChild(sp); nodes.push(note);
    }
    el.replaceChildren.apply(el, nodes);
    addTips(el, tips);
    anim(el, num, [{opacity: 0, transform: 'translateY(30%)'}, {opacity: 1, transform: 'none'}], {duration: 900});
    anim(el, fill, [{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {duration: 1100, easing: SMOOTH, delay: 150});
    rise(el, [].slice.call(facts.children), 250);
  });

  dash.draw('ring', function (el) {
    var d = ready(el, ['visit_progress']);
    if (!d) return;
    var p = d[0][0], off = RING * (1 - Math.min(100, Math.max(0, p.pct)) / 100);
    var ring = h('div', 'ring'), s = sv('svg', {viewBox: '0 0 92 92', role: 'img', 'aria-label': '達標進度 ' + p.pct + '%'});
    s.appendChild(sv('circle', {cx: 46, cy: 46, r: 38}));
    var arc = sv('circle', {'class': 'p', cx: 46, cy: 46, r: 38, 'stroke-dasharray': RING, 'stroke-dashoffset': off});
    s.appendChild(arc); ring.appendChild(s);
    ring.appendChild(mk(h('b', '', p.pct + '%'), 'visit_progress', 'pct', 'row', 0));
    var cap = h('p', 'cap');
    cap.appendChild(mk(h('b', '', fmt(p.cum)), 'visit_progress', 'cum', 'row', 0)); cap.appendChild(tx(' ／ '));
    cap.appendChild(mk(h('b', '', fmt(p.target)), 'visit_progress', 'target', 'row', 0)); cap.appendChild(tx(' 人次'));
    el.replaceChildren(ring, cap);
    anim(el, arc, [{strokeDashoffset: RING}, {strokeDashoffset: off}], {duration: 1300, easing: SMOOTH});
  });

  dash.draw('gap', function (el) {
    var d = ready(el, ['visit_progress']);
    if (!d) return;
    var p = d[0][0];
    var V = function (tag, cls, text, field) { return mk(h(tag, cls, text), 'visit_progress', field, 'row', 0); };
    var num, unitTx, sub = h('p', 'g-sub');
    if (p.gap > 0) {
      num = V('span', 'g-num', String(p.gap), 'gap'); unitTx = h('p', 'g-unit', '人次／週的缺口');
    } else {
      num = V('span', 'g-num', '0', 'gap'); unitTx = h('p', 'g-unit', '目前速度已達標');
    }
    sub.appendChild(tx(p.pace_date ? p.pace_date.slice(5).replace('-', '/') + ' 時每週 ' : '目前每週 ')); sub.appendChild(V('b', '', String(p.pace), 'pace'));
    sub.title = p.pace_date ? '每週人次是 ' + p.pace_date + ' 的數字' : '';
    sub.appendChild(tx('，達標每週至少 ')); sub.appendChild(V('b', '', String(p.need_per_week), 'need_per_week'));
    el.replaceChildren(num, unitTx, sub);
    anim(el, num, [{opacity: 0, transform: 'translateY(30%)'}, {opacity: 1, transform: 'none'}], {duration: 900, delay: 100});
  });

  dash.draw('mix', function (el) {
    var d = ready(el, ['visit_mix']);
    if (!d) return;
    var rows = d[0], mx = d3.max(rows, function (r) { return +r.visits; });
    var plot = h('div', 'plot'), xs = h('div', 'plot-x'), bars = [], tips = [];
    rows.forEach(function (r, i) {
      var b = h('div', 'bar' + (+r.visits === mx ? ' max' : ''));
      b.style.height = (r.visits / mx * 100) + '%';
      b.appendChild(mk(h('em', '', String(r.visits)), 'visit_mix', 'visits', 'row', i));
      plot.appendChild(b); bars.push(b);
      xs.appendChild(mk(h('span', '', r.category), 'visit_mix', 'category', 'row', i));
      tips.push([b, r.category + ' ' + r.visits + ' 人次']);
    });
    el.replaceChildren(plot, xs);
    addTips(el, tips);
    grow(el, bars, 'Y', 100);
  });

  /* ---------- 牆 2：日曆、系列、品質目標 ---------- */
  /* 日曆＝已記錄的活動＋場地預約系統的公開行事曆（只有日期、時段、空間、狀態；名稱要借用者同意公開才有） */
  dash.draw('cal', function (el) {
    var d = ready(el, ['events']);
    if (!d) return;
    var bk = dash.data('booking_cal'), evs = [];
    d[0].forEach(function (r, i) {
      if (r.kind !== 'event' || !r.date) return;
      var dt = parseD(r.date);
      if (dt) evs.push({dt: dt, title: r.title, sub: [r.time, r.place].filter(Boolean).join(' · '), status: r.status, src: 'events', i: i, tf: 'title', sf: 'place', ff: 'status'});
    });
    var nBk = 0;
    if (bk.status === 'ok') {
      var grp = {};
      bk.data.forEach(function (r, i) {
        var key = [r.date, r.start_time, r.end_time, r.state, r.title].join('|'), g = grp[key];
        if (!g) {
          var dt = parseD(r.date);
          if (!dt) return;
          g = grp[key] = {dt: dt, sp: [], time: r.start_time + '–' + r.end_time, status: r.state, src: 'booking_cal', i: i, tf: r.title ? 'title' : 'state', sf: 'space', ff: 'state', bk: true,
            title: r.title || (r.state === '審核中' ? '場地申請審核中' : '場地已借出（未公開名稱）')};
          evs.push(g); nBk++;
        }
        if (g.sp.indexOf(r.space) < 0) g.sp.push(r.space);
      });
      evs.forEach(function (e) { if (e.bk) e.sub = e.time + ' · ' + e.sp.join('＋'); });
    }
    evs.sort(function (a, b) { return a.dt - b.dt || (a.sub < b.sub ? -1 : 1); });
    var now = new Date();
    if (!el._ym) el._ym = [now.getFullYear(), now.getMonth()];
    var first = !el._seen; el._seen = true;

    var paint = function (play) {
      var Y = el._ym[0], M = el._ym[1];
      var inMonth = evs.filter(function (e) { return e.dt.getUTCFullYear() === Y && e.dt.getUTCMonth() === M; });
      var lead = new Date(Date.UTC(Y, M, 1)).getUTCDay(), nd = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
      var by = {};
      inMonth.forEach(function (e) { var k = e.dt.getUTCDate(); (by[k] = by[k] || []).push(e); });
      var today = (now.getFullYear() === Y && now.getMonth() === M) ? now.getDate() : 0;

      var head = h('div', 'cal-h'), title = h('b');
      var btn = function (label, aria, dm) {
        var b = h('button', 'cal-btn', label);
        b.type = 'button'; b.setAttribute('aria-label', aria);
        b.style.cssText = 'font:500 14px/1 system-ui,sans-serif;color:inherit;background:none;border:1px solid currentColor;border-radius:999px;width:26px;height:26px;min-width:26px;min-height:26px;max-height:26px;box-sizing:border-box;cursor:pointer;opacity:.55;padding:0;flex:none';
        b.addEventListener('click', function () { var m = M + dm; el._ym = [Y + Math.floor(m / 12), ((m % 12) + 12) % 12]; el._pick = 0; paint(true); });
        return b;
      };
      title.style.cssText = 'display:inline-flex;align-items:center;gap:.4em;white-space:nowrap';
      title.appendChild(btn('‹', '上個月', -1)); title.appendChild(tx(Y + ' 年 ' + (M + 1) + ' 月')); title.appendChild(btn('›', '下個月', 1));
      head.appendChild(title);
      head.appendChild(h('span', '', inMonth.length ? '點選有圓點的日期看活動與借用' : '這個月還沒有活動或借用'));
      var wk = h('div', 'cal-w');
      ['日', '一', '二', '三', '四', '五', '六'].forEach(function (w) { wk.appendChild(h('span', '', w)); });
      var grid = h('div', 'cal-g'), pill = h('div', 'cal-pill'), panel = h('div', 'cal-e'), cells = {};
      grid.appendChild(pill);
      for (var k = 0; k < lead; k++) grid.appendChild(h('span', 'd'));

      var select = function (day, anim2) {
        el._pick = day;
        var idx = lead + day - 1;
        pill.style.setProperty('--c', String(idx % 7));
        pill.style.setProperty('--r', String(Math.floor(idx / 7)));
        Object.keys(cells).forEach(function (n) { cells[n].classList.toggle('sel', +n === day); });
        var rows = (by[day] || []).map(function (e) {
          var row = h('div', 'cal-ev'), ct = h('div', 'ct');
          row.appendChild(h('i'));
          ct.appendChild(mk(h('b', '', e.title), e.src, e.tf, 'row', e.i));
          if (e.sub) ct.appendChild(mk(h('span', 'sub', e.bk ? '場地預約 · ' + e.sub : e.sub), e.src, e.sf, 'row', e.i));
          row.appendChild(ct); row.appendChild(chip(e.status, e.src, e.i, e.ff));
          return row;
        });
        panel.replaceChildren.apply(panel, rows);
        if (anim2 && motion) rows.forEach(function (n, i) {
          n.animate([{opacity: 0, transform: 'translateY(10px)'}, {opacity: 1, transform: 'none'}], {duration: 600, delay: i * 60, easing: SPRING, fill: 'backwards'});
        });
      };

      for (var day = 1; day <= nd; day++) {
        (function (day) {
          var has = by[day];
          var c = h(has ? 'button' : 'span', 'd' + (has ? ' ev' : '') + (day === today ? ' today' : ''), String(day));
          if (has) {
            c.type = 'button';
            c.setAttribute('aria-label', (M + 1) + ' 月 ' + day + ' 日，' + has.length + ' 筆活動或借用');
            c.addEventListener('click', function () { select(day, true); });
          }
          cells[day] = c; grid.appendChild(c);
        })(day);
      }
      var nodes = [head, wk, grid, panel];
      var ny = dash.data('newyear_count');
      if (Y === 2026 && M === 11 && ny.status === 'ok') {
        var np = h('p', 'cal-n'); np.appendChild(tx('跨年相聚已收到 ')); np.appendChild(mk(h('b', '', String(ny.data[0].forms)), 'newyear_count', 'forms', 'row', 0)); np.appendChild(tx(' 份報名（一份可能含同行者）'));
        nodes.push(np);
      }
      if (bk.status === 'connect' || bk.status === 'declined') nodes.push(h('p', 'cal-n', '場地預約暫時讀不到。'));
      else if (bk.status === 'error') nodes.push(h('p', 'cal-n', '場地預約這次沒有讀到，稍後會自動再試。'));
      el.replaceChildren.apply(el, nodes);

      var pick = el._pick && by[el._pick] ? el._pick : 0;
      if (!pick) {
        var days = Object.keys(by).map(Number).sort(function (a, b) { return a - b; });
        pick = days.filter(function (x) { return x >= today; })[0] || days[0] || today || 1;
      }
      select(pick, play);
      if (play || first) {
        anim(el, pill, [{opacity: 0, transform: 'scale(.4)'}, {opacity: 1, transform: 'none'}], {delay: play ? 0 : 200});
        if (!play) rise(el, [].slice.call(panel.children), 300);
      }
    };
    paint(false);
  });

  dash.draw('series', function (el) {
    var d = ready(el, ['events']);
    if (!d) return;
    var tags = h('div', 'tags'), items = [];
    d[0].forEach(function (r, i) {
      if (r.kind !== 'series') return;
      var m = ST[r.status] || ST['尚未建立'];
      var t = h('span', 'tag');
      t.title = '資料狀態：' + r.status;
      t.appendChild(h('i', '', m[1]));
      t.appendChild(mk(h('span', '', r.title), 'events', 'title', 'row', i));
      tags.appendChild(t); items.push(t);
    });
    if (!items.length) { el.replaceChildren(h('p', 'empty', '還沒有登記固定系列。')); return; }
    el.replaceChildren(tags, h('p', 'sub', '這幾個系列還沒有排定日期；排定後會出現在日曆上。'));
    rise(el, items);
  });

  dash.draw('targets', function (el) {
    var d = ready(el, ['metrics']);
    if (!d) return;
    var box = h('div', 'tgs'), items = [];
    d[0].forEach(function (r, i) {
      if (r.wall !== 2) return;
      var c = h('div', 'tgi');
      c.appendChild(mk(h('small', '', r.label), 'metrics', 'label', 'row', i));
      var v = h('div', 'tv');
      if (r.cmp) v.appendChild(h('u', '', r.cmp));
      v.appendChild(mv({r: r, i: i}));
      if (r.unit) v.appendChild(unit(r.unit));
      c.appendChild(v);
      if (r.actual == null) c.appendChild(h('small', '', '實際值尚未建立'));
      box.appendChild(c); items.push(c);
    });
    el.replaceChildren(box);
    rise(el, items);
  });

  /* ---------- 牆 3、4 ---------- */
  dash.draw('badge', function (el) {
    var g = dash.data('badge_live'), need = byId('w3-need'), cut = byId('w3-cut');
    if (need) need.hidden = !(g.status === 'connect' || g.status === 'declined');
    if (cut) cut.hidden = !(g.status === 'ok' && g.truncated);
    var d = ready(el, ['badge_stats']);
    if (!d) return;
    var st = d[0][0];
    var V = function (tag, cls, text, field) { return mk(h(tag, cls, text), 'badge_stats', field, 'row', 0); };
    var pct = st.pct == null ? 0 : Math.min(100, Math.max(0, st.pct)), off = RING * (1 - pct / 100);
    var box = h('div', 'w3'), ring = h('div', 'ring'), s = sv('svg', {viewBox: '0 0 92 92', role: 'img', 'aria-label': '已領取 ' + st.claimed + ' 個，額度 ' + (st.quota == null ? '未定' : st.quota) + ' 個'});
    s.appendChild(sv('circle', {'class': 'dot', cx: 46, cy: 46, r: 38}));
    var arc = sv('circle', {'class': 'p', cx: 46, cy: 46, r: 38, 'stroke-dasharray': RING, 'stroke-dashoffset': off});
    s.appendChild(arc); ring.appendChild(s);
    ring.appendChild(st.pct == null ? h('b', 'mono', '—') : V('b', 'mono', st.pct + '%', 'pct'));
    var kv = h('div', 'kv');
    var row = function (a, parts) { var r = h('div'); r.appendChild(h('span', '', a)); var w = h('b'); parts.forEach(function (p) { w.appendChild(typeof p === 'string' ? tx(p) : p); }); r.appendChild(w); return r; };
    kv.appendChild(row('已領取', [V('span', '', String(st.claimed), 'claimed'), st.quota == null ? '' : ' ／ ', st.quota == null ? '' : V('span', '', String(st.quota), 'quota'), ' 個']));
    kv.appendChild(row('特別居民', [V('span', '', String(st.registered), 'registered'), ' 人']));
    kv.appendChild(row('登記未領', [V('span', '', String(st.unclaimed), 'unclaimed'), ' 個']));
    box.appendChild(ring); box.appendChild(kv);
    var nodes = [box], sl = dash.data('station_live');
    if (st.last_at) { var lp = h('p', 'sub'); lp.appendChild(tx('最新登記 ')); lp.appendChild(V('span', '', st.last_at, 'last_at'));
      lp.className = 'sub one';
      if (sl.status === 'ok' && sl.data[0].ticket_no != null) {
        lp.insertBefore(tx('　'), lp.firstChild); lp.insertBefore(mk(h('b', 'mono', String(sl.data[0].ticket_no)), 'station_live', 'ticket_no', 'row', 0), lp.firstChild); lp.insertBefore(tx('看板號碼 '), lp.firstChild);
      }
      nodes.push(lp); }
    var first = !el._seen; el._seen = true;
    el.replaceChildren.apply(el, nodes);
    if (first) {
      anim(el, arc, [{strokeDashoffset: RING}, {strokeDashoffset: off}], {duration: 1300, easing: SMOOTH});
      rise(el, [].slice.call(kv.children), 150);
    }
  });

  dash.draw('voice', function (el) {
    var d = ready(el, ['metrics']);
    if (!d) return;
    var vq = metric(d[0], 'voice_questions'), cm = metric(d[0], 'content_monthly'), g = dash.data('station_live');
    var box = h('div', 'st2'), rows = [];
    var line = function (label, node, u) {
      var r = h('div'), b = h('b');
      r.appendChild(h('span', '', label)); b.appendChild(node); b.appendChild(unit(u)); r.appendChild(b); box.appendChild(r); rows.push(r);
    };
    if (g.status === 'ok') {
      line('線上種下的植栽', mk(h('span', 'v', fmt(g.data[0].plantings)), 'station_live', 'plantings', 'row', 0), '株');
      line('本月新增', mk(h('span', 'v', fmt(g.data[0].plantings_month)), 'station_live', 'plantings_month', 'row', 0), '株');
    }
    if (cm) line('地方內容月目標 ≥', mvs(cm), cm.r.unit);
    if (vq) line('聲音採集規劃', mvs(vq), vq.r.unit);
    var nodes = [box];
    if (g.status === 'connect' || g.status === 'declined') nodes.push(h('p', 'sub', '植栽數暫時讀不到。'));
    el.replaceChildren.apply(el, nodes);
    rise(el, rows);
  });

  /* ---------- 牆 7：田與溪（天氣、大安溪水位、稻作季節），讀工作表 W07_田與溪 ---------- */
  dash.draw('field', function (el) {
    var g = dash.data('field_sheet'), need = byId('w7-need'), wait = byId('w7-wait');
    if (need) need.hidden = !(g.status === 'connect' || g.status === 'declined');
    if (wait) wait.hidden = true;
    var d = ready(el, ['field_sheet']);
    if (!d) return;
    var rows = d[0], id = 'field_sheet';
    var okv = function (s) { return s != null && s !== '' && String(s).charAt(0) !== '#'; };
    var at = function (label) { var i = rows.findIndex(function (r) { return r.a === label; }); return i < 0 ? null : {r: rows[i], i: i}; };
    var S = function (tag, m, field, cls) {
      var f = field || 'c', e = h(tag, cls || '', m && okv(m.r[f]) ? m.r[f] : '—');
      return m ? mk(e, id, f, 'row', m.i) : e;
    };
    var has = function (m) { return !!m && okv(m.r.c); };
    var wx = at('天氣'), tp = at('氣溫'), fl = at('體感溫度'), hu = at('相對濕度'), ws = at('風速');
    var hi = at('今日最高氣溫'), lo = at('今日最低氣溫'), pp = at('今日降雨機率'), pr = at('今日預估雨量'), wt = at('天氣資料時間');
    var lv = at('大安溪橋水位'), lt = at('水位資料時間'), a1 = at('一級警戒水位'), a2 = at('二級警戒水位'), mg = at('距二級警戒'), ls = at('水位狀態');
    var se = at('今日季節'), ns = at('下一期作開始日'), nd = at('距下一期作開始');
    if (!has(tp) && !has(lv) && wait) wait.hidden = false;

    var fact = function (label, big, small, tight) {
      var f = h('div', 'fact'); f.appendChild(h('small', '', label));
      var v = h('span', 'fv' + (tight ? ' tx' : '')); big.forEach(function (n) { v.appendChild(typeof n === 'string' ? tx(n) : n); });
      f.appendChild(v);
      var s = h('span', 'fs'); small.forEach(function (n) { s.appendChild(typeof n === 'string' ? tx(n) : n); });
      f.appendChild(s);
      return f;
    };
    var facts = h('div', 'facts');
    facts.appendChild(fact('今日天氣', [S('span', wx)], [S('span', tp), '°C · 體感 ', S('span', fl), '°C'], true));
    var lvSmall = [S('span', ls)];
    if (has(mg)) lvSmall.push(' · 距二級 ', S('span', mg), ' m');
    facts.appendChild(fact('大安溪水位', [S('span', lv), unit('m')], lvSmall));
    var ssSmall = has(ns) ? ['下一期作 ', S('span', ns), '（', S('span', nd), ' 天後）'] : [];
    facts.appendChild(fact('稻作季節', [S('span', se)], ssSmall, true));

    var mrs = h('div', 'mrs'), mr = [];
    var row = function (label, nodes) {
      var r = h('div', 'mr'); r.appendChild(h('span', '', label));
      var b = h('b'); nodes.forEach(function (n) { b.appendChild(typeof n === 'string' ? tx(n) : n); });
      r.appendChild(b); mrs.appendChild(r); mr.push(r);
    };
    row('今日高／低溫', [S('span', hi), ' ／ ', S('span', lo), ' °C']);
    row('降雨機率／雨量', [S('span', pp), ' % ／ ', S('span', pr), ' mm']);
    row('二級／一級警戒', [S('span', a2), ' ／ ', S('span', a1), ' m']);
    row('濕度／風速', [S('span', hu), ' % ／ ', S('span', ws), ' km/h']);

    var grid = h('div', 'w7g'), right = h('div', 'w7r');
    grid.appendChild(mrs); grid.appendChild(right);
    var nodes = [facts, grid];
    var anims = [], tips = [];
    var hd = rows.findIndex(function (r) { return r.a === '日期'; }), days = [];
    if (hd >= 0) for (var k = hd + 1; k < rows.length && days.length < 5; k++) { if (!rows[k].a) break; days.push({r: rows[k], i: k}); }
    if (days.length) {
      var rain = days.map(function (o) { var n = parseFloat(o.r.f); return isFinite(n) ? n : 0; });
      var den = Math.max(5, d3.max(rain));
      var plot = h('div', 'plot'), xs = h('div', 'plot-x');
      days.forEach(function (o, i) {
        var b = h('div', 'bar' + (i === 2 && days.length === 5 ? ' max' : ''));
        b.style.height = Math.max(3, rain[i] / den * 100) + '%';
        b.appendChild(mk(h('em', '', okv(o.r.f) ? o.r.f : '—'), id, 'f', 'row', o.i));
        plot.appendChild(b); anims.push(b);
        var m = /(\d+)\/(\d+)\s*$/.exec(o.r.a), cell = h('div');
        cell.appendChild(mk(h('span', '', m ? m[1] + '/' + m[2] : o.r.a), id, 'a', 'row', o.i));
        cell.appendChild(h('br'));
        cell.appendChild(mk(h('span', 'wx', okv(o.r.b) ? o.r.b : '—'), id, 'b', 'row', o.i));
        xs.appendChild(cell);
        tips.push([b, o.r.a + ' ' + o.r.b + '，最高 ' + o.r.c + '、最低 ' + o.r.d + ' °C，降雨機率 ' + o.r.e + '%，預估雨量 ' + o.r.f + ' mm']);
      });
      right.appendChild(h('p', 'sec-l', '近五日雨量（mm）　亮色是今天')); right.appendChild(plot); right.appendChild(xs);
    }
    var note = h('p', 'sub');
    note.appendChild(tx('資料時間　天氣 ')); note.appendChild(S('span', wt));
    note.appendChild(tx('　水位 ')); note.appendChild(S('span', lt));
    nodes.push(note);

    var first = !el._seen; el._seen = true;
    el.replaceChildren.apply(el, nodes);
    addTips(el, tips);
    if (first) {
      rise(el, [].slice.call(facts.children).concat(mr), 0);
      grow(el, anims, 'Y', 300);
    }
  });

  /* ---------- 牆 5：交通 ---------- */
  dash.draw('transit', function (el) {
    var d = ready(el, ['transit']);
    if (!d) return;
    var id = 'transit', bus = [], rail = [], park = [];
    d[0].forEach(function (r, i) { var o = {r: r, i: i}; (r.type === '公車' ? bus : r.type === '台鐵' ? rail : park).push(o); });
    var nodes = [], anims = [];
    var go = function (o, node, label) {
      if (!/^https:\/\//.test(o.r.link || '')) return node;
      var a = h('a', 'go', label || ''); a.href = o.r.link; a.target = '_blank'; a.rel = 'noopener';
      if (node) a.appendChild(node);
      return a;
    };
    if (bus.length) {
      nodes.push(h('p', 'sec-l', '公車 · ' + bus[0].r.detail));
      var tags = h('div', 'tags');
      bus.forEach(function (o) { var t = mk(h('span', 'bus', o.r.name), id, 'name', 'row', o.i); tags.appendChild(t); anims.push(t); });
      var bl = go(bus[0], null, '公車即時動態 ↗'); if (bl) tags.appendChild(bl);
      nodes.push(tags);
    }
    if (rail.length) {
      nodes.push(h('p', 'sec-l', '台鐵'));
      rail.forEach(function (o) {
        var row = h('div', 'rail');
        row.appendChild(mk(h('span', 'pill', o.r.name), id, 'name', 'row', o.i));
        row.appendChild(mk(h('span', 'sub', o.r.detail), id, 'detail', 'row', o.i));
        var rl = go(o, null, '列車時刻 ↗'); if (rl) row.appendChild(rl);
        nodes.push(row); anims.push(row);
      });
    }
    if (park.length) {
      nodes.push(h('p', 'sec-l', '汽車停放候選'));
      var pkg = h('div', 'pkg');
      park.forEach(function (o) {
        var c = h('div', 'pk'); c.appendChild(h('i'));
        var sp = h('span'); sp.appendChild(go(o, mk(h('em', '', o.r.name), id, 'name', 'row', o.i)));
        sp.appendChild(mk(h('small', '', o.r.detail), id, 'detail', 'row', o.i));
        c.appendChild(sp); pkg.appendChild(c); anims.push(c);
      });
      nodes.push(pkg);
    }
    el.replaceChildren.apply(el, nodes);
    rise(el, anims);
  });

  /* ---------- 牆 6：地點 ---------- */
  dash.draw('places', function (el) {
    var d = ready(el, ['places', 'place_count']);
    if (!d) return;
    var rows = d[0], inc = [], exc = [];
    rows.forEach(function (r, i) { (r.included === 'true' ? inc : exc).push({r: r, i: i}); });
    var head = h('div', 'p-head');
    head.appendChild(mk(h('span', 'k-num', String(d[1][0].included)), 'place_count', 'included', 'row', 0));
    head.appendChild(h('span', '', '處在活動頁上的地點'));
    var anims = [], plc = h('div', 'plc');
    inc.forEach(function (o) {
      var ok = /^https:\/\//.test(o.r.link || ''), c = h(ok ? 'a' : 'span', 'pl'); c.appendChild(ckSvg());
      if (ok) { c.href = o.r.link; c.target = '_blank'; c.rel = 'noopener'; c.title = '開啟地圖導航'; }
      if (o.r.no != null) c.appendChild(mk(h('span', 'pn', String(o.r.no)), 'places', 'no', 'row', o.i));
      c.appendChild(mk(h('span', '', o.r.name), 'places', 'name', 'row', o.i));
      if (o.r.village) c.appendChild(mk(h('em', '', o.r.village), 'places', 'village', 'row', o.i));
      plc.appendChild(c); anims.push(c);
    });
    var nodes = [head, plc];
    if (exc.length) {
      nodes.push(h('p', 'sec-l', '明確排除'));
      var pe = h('div', 'plc');
      exc.forEach(function (o) {
        var c = h('span', 'pl off'); c.appendChild(mk(h('s', '', o.r.name), 'places', 'name', 'row', o.i));
        pe.appendChild(c); anims.push(c);
      });
      nodes.push(pe);
    }
    el.replaceChildren.apply(el, nodes);
    anim(el, head.firstChild, [{opacity: 0, transform: 'translateY(30%)'}, {opacity: 1, transform: 'none'}], {duration: 900});
    rise(el, anims, 100);
  });

  var needSheet = function (el, id) {
    var st = dash.data(id).status;
    if (st === 'ok') { el.classList.remove('dash-skeleton'); return false; }
    if (st === 'loading') { el.classList.add('dash-skeleton'); el.replaceChildren(); return true; }
    el.classList.remove('dash-skeleton');
    el.replaceChildren(h('p', 'empty', st === 'error' ? '這一塊沒有載入成功，稍後會再試。' : '試算表資料接口接上後，這一塊才會顯示。'));
    return true;
  };
  var hbars = function (el, src, rows, name, field, text, tip) {
    var mx = d3.max(rows, function (r) { return +r[field]; }) || 1, box = h('div', 'hb'), fills = [], tips = [];
    rows.forEach(function (r, i) {
      var row = h('div', 'hb-r'), t = h('div', 'hb-t'), f = h('i', i === 0 ? 'max' : '');
      row.appendChild(mk(h('span', '', r[name]), src, name, 'row', i));
      f.style.width = Math.max(1, r[field] / mx * 100) + '%'; t.appendChild(f); row.appendChild(t);
      row.appendChild(mk(h('b', '', text(r[field])), src, field, 'row', i));
      box.appendChild(row); fills.push(f); tips.push([row, tip(r)]);
    });
    return {box: box, fills: fills, tips: tips};
  };
  dash.draw('villages', function (el) {
    if (needSheet(el, 'village_count')) return;
    var b = hbars(el, 'village_count', dash.data('village_count').data, 'village', 'places', function (v) { return v + ' 處'; }, function (r) { return r.village + '：' + r.places + ' 處地點'; });
    var lg = dash.data('lodging'), nodes = [b.box];
    if (lg.status === 'ok') {
      var f = h('div', 'facts');
      ['合法旅宿', '已確認房數', '待開發房源'].forEach(function (k) {
        var i = lg.data.findIndex(function (r) { return r.name === k; });
        if (i < 0) return;
        var c = h('div', 'fact'), v = h('span', 'fv');
        c.appendChild(mk(h('small', '', k), 'lodging', 'name', 'row', i));
        v.appendChild(mk(h('span', '', fmt(lg.data[i].value)), 'lodging', 'value', 'row', i)); v.appendChild(unit(lg.data[i].unit)); c.appendChild(v); f.appendChild(c);
      });
      nodes.push(f);
    }
    el.replaceChildren.apply(el, nodes);
    addTips(el, b.tips);
    grow(el, b.fills, 'X', 100);
  });

  /* ---------- 牆 8：來歷 ---------- */
  dash.draw('history', function (el) {
    var d = ready(el, ['history']);
    if (!d) return;
    var ol = h('ol', 'hist'), items = [], todo = h('p', 'sub'), n = 0;
    d[0].forEach(function (r, i) {
      if (r.status === '待考') {
        todo.appendChild(tx(n++ ? '；' : '年份待考：')); todo.appendChild(mk(h('span', '', r.event), 'history', 'event', 'row', i));
        return;
      }
      var li = h('li');
      li.appendChild(mk(h('b', '', r.year || '年份待考'), 'history', 'year', 'row', i));
      li.appendChild(mk(h('span', 'ev', r.event), 'history', 'event', 'row', i));
      li.appendChild(mk(h('small', '', r.source), 'history', 'source', 'row', i));
      ol.appendChild(li); items.push(li);
    });
    var nodes = [ol];
    if (n) nodes.push(todo);
    el.replaceChildren.apply(el, nodes);
    rise(el, items);
  });

  /* ---------- 牆 9：護照與節點 ---------- */
  dash.draw('passport', function (el) {
    var d = ready(el, ['metrics', 'passport']);
    if (!d) return;
    var na = metric(d[0], 'nodes_a'), nb = metric(d[0], 'nodes_b'), ps = metric(d[0], 'passport_slots');
    var nodes = [], anims = [], tips = [], fills = [];
    var stp = dash.data('stamps'), led = dash.data('ledger');
    if (stp.status === 'ok') {
      var cap = h('p', 'sec-l'); cap.appendChild(tx('走傱護照 '));
      if (ps) { cap.appendChild(mvs(ps)); cap.appendChild(tx(' 格，集滿換徽章')); }
      nodes.push(cap);
      var tiers = h('div', 'tiers');
      stp.data.forEach(function (r, i) {
        var t = h('div', 'tier'), big = h('b', 'mono'), sm = h('span', 'sub');
        t.appendChild(mk(h('span', 'pn', r.name + '章'), 'stamps', 'name', 'row', i));
        big.appendChild(mk(h('span', '', String(r.partners)), 'stamps', 'partners', 'row', i)); big.appendChild(tx(r.name === '活動' ? ' 場' : ' 處')); t.appendChild(big);
        sm.appendChild(mk(h('span', '', String(r.slots)), 'stamps', 'slots', 'row', i)); sm.appendChild(tx(' 格')); t.appendChild(sm);
        tiers.appendChild(t); anims.push(t);
      });
      nodes.push(tiers);
    }
    if (led.status === 'ok') {
      var ix = function (k) { return led.data.findIndex(function (r) { return r.key === k; }); }, ti = ix('合作資料庫筆數');
      var lp = h('p', 'sec-l'); lp.appendChild(tx('合作資料庫 ')); lp.appendChild(mk(h('span', '', String(led.data[ti].value)), 'ledger', 'value', 'row', ti)); lp.appendChild(tx(' 筆'));
      nodes.push(lp);
      var seg = h('div', 'seg'), lgd = h('div', 'seg-k');
      ['已有合作', '邀約中', '接觸過', '候選與規劃'].forEach(function (k, n) {
        var i = ix(k), v = led.data[i].value, f = h('i', 's' + n), q = h('span');
        f.style.flexGrow = String(v); seg.appendChild(f); tips.push([f, k + '：' + v + ' 筆']); fills.push(f);
        q.appendChild(h('i', 's' + n)); q.appendChild(tx(k + ' ')); q.appendChild(mk(h('b', 'mono', String(v)), 'ledger', 'value', 'row', i)); lgd.appendChild(q);
      });
      nodes.push(seg, lgd);
    }
    if (na && nb) {
      var np = h('p', 'alt'), sp = h('span'); np.appendChild(h('i', '', '▲'));
      sp.appendChild(tx('合作節點要算 ')); sp.appendChild(mv(na)); sp.appendChild(tx(' 個還是 ')); sp.appendChild(mv(nb)); sp.appendChild(tx(' 個，待你決定。'));
      np.appendChild(sp); nodes.push(np);
    }
    var filled = d[1].filter(function (r) { return r.count != null; });
    nodes.push(h('p', 'sub', filled.length ? '店家四層：' + d[1].map(function (r) { return r.tier_name + ' ' + (r.count == null ? '—' : r.count); }).join('、') : '店家四層（' + d[1].map(function (r) { return r.tier_name; }).join('、') + '）的家數還沒填。'));
    el.replaceChildren.apply(el, nodes);
    addTips(el, tips);
    rise(el, anims);
  });

  /* ---------- 牆 10、11 ---------- */
  dash.draw('youth', function (el) {
    var d = ready(el, ['metrics']);
    if (!d) return;
    var ms = d[0], se = metric(ms, 'youth_sessions'), pl = metric(ms, 'youth_sessions_plan'), pt = metric(ms, 'youth_person_times'), ta = metric(ms, 'talent_target'), du = metric(ms, 'duty_min');
    var box = h('div', 'yh'), ring = h('div', 'ring'), arc = null, off = RING;
    var s = sv('svg', {viewBox: '0 0 92 92', role: 'img', 'aria-label': '小聚已辦場次'});
    s.appendChild(sv('circle', {cx: 46, cy: 46, r: 38}));
    if (se && pl && pl.r.value) {
      off = RING * (1 - Math.min(1, se.r.value / pl.r.value));
      arc = sv('circle', {'class': 'p', cx: 46, cy: 46, r: 38, 'stroke-dasharray': RING, 'stroke-dashoffset': off});
      s.appendChild(arc);
    }
    ring.appendChild(s);
    var c = h('b', 'mono'), cin = h('span');
    if (se) cin.appendChild(mvs(se));
    if (pl) { cin.appendChild(tx('／')); cin.appendChild(mvs(pl)); }
    c.appendChild(cin); ring.appendChild(c);
    var rs = h('div', 'mrs'), rows = [];
    var row = function (label, nodes) {
      var r = h('div', 'mr'); r.appendChild(h('span', '', label));
      var b = h('b'); nodes.forEach(function (n) { b.appendChild(typeof n === 'string' ? tx(n) : n); });
      r.appendChild(b); rs.appendChild(r); rows.push(r);
    };
    if (pt) row('小聚人次' + (pt.r.date ? '（' + md(parseD(pt.r.date)) + '）' : ''), [mv(pt), unit(pt.r.unit)]);
    var fs = metric(ms, 'youth_score'), fn2 = metric(ms, 'youth_feedback'), tc = metric(ms, 'talent_count');
    if (fs && fn2) row('回饋平均', [mv(fs), unit('／5，' ), mv(fn2), unit(fn2.r.unit)]);
    if (ta) row('人才資料庫', ['建檔 ', tc ? mvs(tc) : '—', ' ／ 目標 ≥ ', mv(ta), unit(ta.r.unit)]);
    if (du) row('輪值人數', ['目前 — ／ 下限 ≥ ', mv(du), unit(du.r.unit)]);
    box.appendChild(ring); box.appendChild(rs);
    el.replaceChildren(box);
    if (arc) anim(el, arc, [{strokeDashoffset: RING}, {strokeDashoffset: off}], {duration: 1200, easing: SMOOTH});
    rise(el, rows, 200);
  });

  dash.draw('fin', function (el) {
    var gs = [dash.data('sales_live'), dash.data('sponsor_live')], need = byId('w11-need'), cut = byId('w11-cut');
    if (need) need.hidden = !gs.some(function (x) { return x.status === 'connect' || x.status === 'declined'; });
    if (cut) cut.hidden = !gs.some(function (x) { return x.status === 'ok' && x.truncated; });
    var d = ready(el, ['finance', 'income_stats']);
    if (!d) return;
    var rows = d[0], inc = d[1][0], id = 'finance';
    var qi = rows.findIndex(function (r) { return r.category === '獎勵金額度'; });
    var ui = rows.findIndex(function (r) { return r.category === '獎勵金已用'; });
    var box = h('div', 'fin'), left = h('div', 'fin-l'), right = h('div', 'mrs'), items = [];
    if (qi >= 0) {
      left.appendChild(mk(h('small', '', rows[qi].category), id, 'category', 'row', qi));
      var n = h('div', 'fin-n'); n.appendChild(h('i', '', 'NT$'));
      n.appendChild(mk(h('span', '', rows[qi].amount == null ? '—' : fmt(rows[qi].amount)), id, 'amount', 'row', qi));
      left.appendChild(n);
      left.appendChild(h('div', 'hatch'));
      var used = ui >= 0 && rows[ui].amount != null ? 'NT$ ' + fmt(rows[ui].amount) : '尚未建立';
      left.appendChild(ui >= 0 ? mk(h('small', '', '已用：' + used), id, 'amount', 'row', ui) : h('small', '', '已用：尚未建立'));
      items.push(n);
    }
    var line = function (label, node) {
      var row = h('div', 'mr'), b = h('b');
      row.appendChild(h('span', '', label));
      b.appendChild(node); row.appendChild(b); right.appendChild(row); items.push(row);
    };
    var money = function (field) { return mk(h('span', '', 'NT$ ' + fmt(inc[field])), 'income_stats', field, 'row', 0); };
    line('周邊銷售收入', money('sales_income'));
    line('贊助（周邊表與名錄）', money('sponsor_income'));
    line('米食、旅行、企業', inc.plan_unset === inc.plan_rows ? chip('尚未建立') : money('plan_income'));
    line('已知收入合計', money('known_total'));
    box.appendChild(left); box.appendChild(right);
    var first = !el._seen; el._seen = true;
    el.replaceChildren(box);
    if (first) rise(el, items);
  });

  dash.draw('spend_total', function (el) {
    var g = dash.data('ledger');
    if (g.status !== 'ok') { el.textContent = '—'; return; }
    var i = g.data.findIndex(function (r) { return r.key === el.dataset.key; });
    el.replaceChildren(mk(h('b', '', 'NT$ ' + fmt(g.data[i].value)), 'ledger', 'value', 'row', i));
  });
  dash.draw('spend', function (el) {
    if (needSheet(el, 'expense_stats')) return;
    var b = hbars(el, 'expense_stats', dash.data('expense_stats').data, 'category', 'amount', function (v) { return fmt(v); }, function (r) { return r.category + '：NT$ ' + fmt(r.amount); });
    b.box.classList.add('two');
    el.replaceChildren(b.box);
    addTips(el, b.tips);
    grow(el, b.fills, 'X', 100);
  });

  /* ---------- 牆 12：資料健康 ---------- */
  dash.draw('hcount', function (el) {
    var d = ready(el, ['status_counts']);
    if (!d) return;
    var rows = d[0], total = rows.reduce(function (s, r) { return s + r.walls; }, 0), nodes = [], fills = [], tips = [];
    rows.forEach(function (r, i) {
      var m = ST[r.status], row = h('div', 'hr'), hl = h('span', 'hl');
      hl.appendChild(h('i', '', m[1])); hl.appendChild(tx(r.status));
      row.appendChild(hl);
      row.appendChild(mk(h('b', '', String(r.walls)), 'status_counts', 'walls', 'row', i));
      var trk = h('div', 'trk');
      if (r.walls > 0) {
        var f = h('i', m[0]); f.style.width = (r.walls / Math.max(total, 1) * 100) + '%'; trk.appendChild(f); fills.push(f);
      }
      tips.push([trk, r.status + '：' + r.walls + ' 面牆，共 ' + total + ' 面']);
      row.appendChild(trk); nodes.push(row);
    });
    var cap = h('p', 'cap'); cap.appendChild(tx('共 ')); cap.appendChild(h('b', '', String(total))); cap.appendChild(tx(' 面牆，依資料源狀態分'));
    nodes.push(cap);
    el.replaceChildren.apply(el, nodes);
    addTips(el, tips);
    grow(el, fills, 'X', 150);
  });

  dash.draw('hgrid', function (el) {
    var d = ready(el, ['walls']);
    if (!d) return;
    var grid = h('div', 'hg'), cells = [], tips = [];
    d[0].forEach(function (r, i) {
      var m = ST[r.source_status] || ST['尚未建立'];
      var a = h('a', 'hc ' + m[0]);
      a.href = '#w-' + r.wall;
      a.setAttribute('aria-label', '牆 ' + r.wall + ' ' + r.title + '：' + r.source_status);
      a.appendChild(mk(h('span', '', String(r.wall)), 'walls', 'wall', 'row', i));
      a.appendChild(h('small', '', m[1]));
      grid.appendChild(a); cells.push(a);
      tips.push([a, '牆 ' + r.wall + ' ' + r.title + '｜' + r.source_status + '｜' + r.note]);
    });
    var key = h('div', 'hk');
    ['已有', '部分已有', '待確認', '尚未建立'].forEach(function (s) {
      var k = h('span'); k.appendChild(h('i', '', ST[s][1])); k.appendChild(tx(s)); key.appendChild(k);
    });
    el.replaceChildren(grid, key);
    addTips(el, tips);
    rise(el, cells);
  });

  dash.draw('decide', function (el) {
    var d = ready(el, ['open_items']);
    if (!d) return;
    var dl = h('div', 'dl'), items = [];
    d[0].forEach(function (r, i) {
      if (r.kind !== 'decision') return;
      var c = h('div', 'dc'); c.appendChild(h('i'));
      c.appendChild(mk(h('span', 'pn', String(r.no)), 'open_items', 'no', 'row', i));
      c.appendChild(mk(h('span', 'ct', r.title), 'open_items', 'title', 'row', i));
      c.appendChild(mk(h('small', '', r.affects), 'open_items', 'affects', 'row', i));
      dl.appendChild(c); items.push(c);
    });
    el.replaceChildren(dl);
    rise(el, items);
  });

  dash.draw('missing', function (el) {
    var d = ready(el, ['open_items']);
    if (!d) return;
    var ms = h('div', 'ms'), items = [];
    d[0].forEach(function (r, i) {
      if (r.kind !== 'missing') return;
      var c = h('div');
      c.appendChild(mk(h('span', 'pn', String(r.no)), 'open_items', 'no', 'row', i));
      c.appendChild(mk(h('span', '', r.title), 'open_items', 'title', 'row', i));
      c.appendChild(mk(h('small', '', r.affects), 'open_items', 'affects', 'row', i));
      ms.appendChild(c); items.push(c);
    });
    el.replaceChildren(ms);
    rise(el, items);
  });

  const paint = (p) => { dash.set(p); notes(root, p); dash.render(root); };
  paint(payload);
  return { update: paint };
}
