import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/analytics/track.js', import.meta.url), 'utf8')
  .replace("const pixelId = '';", "const pixelId = '100000000000001';");

function setup({ analytics, marketing, path = '/', embedded = false, navigator = {}, search = '' }) {
  const ga = [];
  const meta = [];
  const listeners = new Map();
  const forwarded = [];
  const origin = 'https://www.rinancommons.com';
  const window = {
    gtag: (...args) => ga.push(args),
    fbq: (...args) => meta.push(args),
  };
  const parent = embedded ? {
    location: { origin },
    RinanAnalytics: { recordControl: (...args) => forwarded.push(args) },
  } : window;
  window.parent = parent;
  class Element {
    constructor(localName, dataset = {}, parentElement = null, previousElementSibling = null) {
      Object.assign(this, { localName, dataset, parentElement, previousElementSibling });
      this.classList = { toggle() {} };
    }
    append() {}
    setAttribute() {}
    closest(selector) {
      if (selector.startsWith('.rinan-analytics-notice') && this.dataset.private) return this;
      if (selector.startsWith('a[href],button') && ['button','summary'].includes(this.localName)) return this;
      return null;
    }
  }
  const body = new Element('body');
  runInNewContext(source, {
    window, parent, Element, URL, URLSearchParams, performance,
    location: { origin, hostname: 'www.rinancommons.com', pathname: path, search, hash: '' },
    navigator, localStorage: { getItem: () => JSON.stringify({ analytics, marketing }) },
    addEventListener() {}, setInterval() {},
    document: {
      body, head: new Element('head'), referrer: '', hidden: false,
      createElement: tag => new Element(tag), hasFocus: () => true,
      addEventListener: (type, listener) => listeners.set(type, [...(listeners.get(type) || []), listener]),
    },
  });
  return {
    ga, meta, forwarded, body, Element, track: (action,id)=>window.RinanAnalytics.track(action,id),
    click: target => { for (const listener of listeners.get('click') || []) listener({ target }); },
  };
}

test('different public buttons receive independent click IDs and preserve explicit IDs', () => {
  const { ga, meta, body, Element, click } = setup({ analytics: true, marketing: true });
  const first = new Element('button', {}, body);
  const second = new Element('button', {}, body, first);
  click(first);
  click(second);
  click(new Element('button', { rinanControl: 'home-plan-visit' }, body, second));
  click(new Element('button', { private: true }, body));
  const clicks = ga.filter(([, name]) => name === 'rinan_control_click');
  assert.equal(clicks.length, 3);
  assert.notEqual(clicks[0][2].rinan_item, clicks[1][2].rinan_item);
  assert.equal(clicks[2][2].rinan_item, 'home-plan-visit');
  assert.equal(meta.filter(([, , name]) => name === 'RinanControlClick').length, 3);
});

test('analytics and marketing consent remain independent', () => {
  const denied = setup({ analytics: false, marketing: false });
  denied.click(new denied.Element('button', {}, denied.body));
  assert.equal(denied.ga.length + denied.meta.length, 0);

  const library = setup({ analytics: true, marketing: true, path: '/library/' });
  library.click(new library.Element('button', {}, library.body));
  assert.equal(library.ga.filter(([, name]) => name === 'rinan_control_click').length, 1);
  assert.equal(library.meta.length, 0);
});

test('the same-origin embedded map forwards the click and its original surface', () => {
  const map = setup({ analytics: false, marketing: false, path: '/maps/', embedded: true });
  map.click(new map.Element('button', { rinanControl: 'map-zoom-in' }, map.body));
  assert.deepEqual(map.forwarded, [['map-zoom-in', '/maps/']]);
  assert.equal(map.ga.length + map.meta.length, 0);
});

test('plant readiness, downloads and composite action IDs reach GA4 safely',()=>{
 const {ga,track}=setup({analytics:true,marketing:false,path:'/plants/'});
 track('plant_model_ready','taro:whole');
 track('plant_download','glb:taro');
 track('plant_mode','replay:taro');
 track('plant_controls','drag:taro');
 track('plant_mode','private input with spaces');
 const events=ga.filter(([,name])=>typeof name==='string'&&name.startsWith('rinan_plant_'));
 assert.deepEqual(events.map(([,name,params])=>[name,params.rinan_item]),[
  ['rinan_plant_model_ready','taro-whole'],
  ['rinan_plant_download','glb-taro'],
  ['rinan_plant_mode','replay-taro'],
  ['rinan_plant_controls','drag-taro'],
  ['rinan_plant_mode',undefined],
 ]);
});

 test('only published classroom lesson paths are measured',()=>{
  const publicLesson=setup({analytics:true,marketing:false,path:'/brand-guide/lesson/24/'});
  assert.equal(publicLesson.ga.filter(([,name])=>name==='page_view').length,1);
  const excluded=setup({analytics:true,marketing:false,path:'/brand-guide/lesson/25/'});
  assert.equal(excluded.ga.filter(([,name])=>name==='page_view').length,0);
 });

test('public visitor and winter routes support GA only after consent and stay outside marketing', () => {
  for (const path of ['/activities','/activities/ai-talk/','/activities/hotpot','/faq/','/research','/guide','/booking/sop','/rental']) {
    const enabled = setup({ path, analytics: true, marketing: true });
    assert.equal(enabled.ga.filter(([, name]) => name === 'page_view').length, 1, path);
    assert.equal(enabled.meta.length, 0);
    for (const navigator of [{globalPrivacyControl: true}, {doNotTrack:'1'}]) {
      assert.equal(setup({ path, analytics: true, marketing: true, navigator }).ga.length, 0);
    }
    assert.equal(setup({ path, analytics:false, marketing:true }).ga.length, 0);
  }
  for (const path of ['/activities/draft','/activities/ai-talk/admin','/booking','/booking/review','/bike/team','/bike/mine','/song/sing','/admin']) {
    assert.equal(setup({ path, analytics:true, marketing:true }).ga.length, 0, path);
  }
});

test('public static landings only send a clean page view, never control events or deep links', () => {
  for (const path of ['/song', '/bike', '/bike/taichung']) {
    const app = setup({ path, analytics: true, marketing: false });
    app.click(new app.Element('button', {rinanControl:'winter-next'}, app.body));
    assert.deepEqual(app.ga.filter(x => x[0] === 'event').map(x=>x[1]), ['page_view']);
    assert.equal(setup({path,analytics:true,marketing:false,search:'?room=invite'}).ga.length, 0);
  }
});

test('intent metrics use fixed identifiers, count opening not closing, and honor private controls', () => {
  const app = setup({path:'/activities/', analytics:true, marketing:false});
  const row = new app.Element('details',{},app.body);
  const summary = new app.Element('summary',{rinanControl:'winter-row-ai-talk'},row);
  app.click(summary);
  row.open=true;
  app.click(summary);
  for(const id of ['winter-next','winter-detail-ai-talk','winter-ics','winter-date-hotpot','winter-row-unknown']) {
    app.click(new app.Element('button',{rinanControl:id},app.body));
  }
  app.click(new app.Element('button',{private:true,rinanControl:'winter-ics'},app.body));
  const events = app.ga.filter(([,name])=>String(name).startsWith('rinan_winter_'));
  assert.deepEqual(events.map(x=>x[1]), ['rinan_winter_open','rinan_winter_next','rinan_winter_detail','rinan_winter_ics','rinan_winter_date']);
  const home=setup({analytics:true,marketing:false});
  for (const id of ['home-hero-visit','home-explore-visit','home-hero-exhibition']) {
    home.click(new home.Element('button',{rinanControl:id},home.body));
  }
  assert.deepEqual(home.ga.filter(([,n])=>String(n).startsWith('rinan_home_')).map(x=>x[1]),
    ['rinan_home_hero_visit','rinan_home_card_visit','rinan_home_exhibit']);
});

test('GA defaults prevent an automatic query-bearing view before bootstrap and before config', () => {
  const {ga} = setup({analytics:true, marketing:false, path:'/activities/', search:'?qa=omit'});
  const start = ga.findIndex(([op]) => op === 'js');
  const defaults = ga.findIndex(([op, data]) => op === 'set' && data.send_page_view === false);
  const config = ga.findIndex(([op]) => op === 'config');
  assert.ok(defaults >= 0 && defaults < start && start < config);
  for (const settings of [ga[defaults][1], ga[config][2]]) {
    assert.equal(settings.send_page_view, false);
    assert.equal(settings.page_location, 'https://www.rinancommons.com/activities/');
    assert.equal(settings.allow_google_signals, false);
    assert.equal(settings.allow_ad_personalization_signals, false);
  }
  assert.equal(ga.filter(([op, name]) => op === 'event' && name === 'page_view').length, 1);
});
