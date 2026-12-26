import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const base = 'https://www.rinancommons.com';
const out = new URL('../out/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, out), 'utf8');
function schema(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(match => JSON.parse(match[1]));
}
const routes = [
  ['','index.html'], ['/about','about/index.html'], ['/visit','visit/index.html'],
  ['/explore','explore/index.html'], ['/rental','rental/index.html'],
  ['/booking','booking/index.html'], ['/booking/sop','booking/sop/index.html'],
  ['/stories','stories/index.html'], ['/plants','plants/index.html'],
  ['/exhibition/to-and-from','exhibition/to-and-from/index.html'],
  ['/motion2026','motion2026/index.html'], ['/motion2026/market','motion2026/market/index.html'],
  ['/brand-guide','brand-guide/index.html'], ['/passport','passport/index.html'],
  ['/books/index.html','books/index.html'], ['/song','song/index.html'],
  ['/activities','activities/index.html'], ['/faq','faq/index.html'], ['/guide','guide/index.html'],
  ...['christmas','career-sharing','ai-talk','human-library','career-cards','hotpot','human-library-2'].map(slug=>['/activities/'+slug,'activities/'+slug+'/index.html']),
  ['/bike','bike/index.html'],
];
test('public pages have one canonical URL, a description, and parseable JSON-LD; indexed canonical routes appear in sitemap', () => {
  const sitemap = read('sitemap.xml');
  for (const [route,file] of routes) {
    const html = read(file);
    const links=[...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)];
    assert.equal(links.length,1,file);
    assert.equal(links[0][1].replace(/\/$/,''), base+route,file);
    assert.match(html, /<meta name="description" content="[^"]+"/,file);
    assert.ok(schema(html).length,file);
    assert.ok(sitemap.includes('<loc>'+base+(route||'/')+'</loc>'),file);
  }
  assert.doesNotMatch(sitemap, /\/walk\/2026|\/library\/|\/booking\/(?:admin|review)|\/bike\/(?:team|mine|invite)/);
});
test('public answers are readable without JavaScript and agree with entity schema', () => {
  for (const file of ['index.html','about/index.html','visit/index.html']) {
    const html=read(file);
    const graph=schema(html).flatMap(s=>s['@graph']||[s]);
    const venue=graph.find(n=>n['@id']===base+'/#place');
    const organization=graph.find(n=>n['@id']===base+'/#organization');
    assert.equal(venue.address.streetAddress,'孟春里中山路二段 6 號');
    assert.equal(organization.email,'rinancommons@gmail.com');
    assert.match(html,/mailto:rinancommons@gmail\.com/);
    assert.match(html,/14:00–22:00/);
    assert.match(html,/中山路二段 6 號/);
  }
  const about=read('about/index.html');
  for(const fact of ['14 天','日南九里','60520613','場地使用費依活動內容個別確認','親子與學生']) assert.ok(about.includes(fact),fact);
});
test('private and transient pages stay noindex and carry no new public schema',()=>{
  for(const file of ['booking/admin/index.html','booking/review/index.html','library/index.html','library/admin/index.html','library/review/index.html','motion2026/market-preview/index.html','bike/mine/index.html','bike/invite/index.html','bike/team/index.html']){
    const html=read(file);
    if(file==='library/review/index.html' && html.includes('id="__next_error__"')) {
      // This design review returns 404 when not on a Vercel preview.
      assert.match(html,/name="robots" content="noindex/,file);
    } else assert.match(html,/name="robots" content="noindex, nofollow"/,file);
    assert.equal(schema(html).length,0,file);
  }
});

test('winter series and public FAQ remain crawlable without JavaScript', () => {
  const event = read('activities/index.html');
  const home = read('index.html');
  for (const name of ['聖誕同樂會','職涯分享','AI 講座','真人圖書館','職涯探索卡牌','火鍋聚會','真人圖書館 2','跨年籌備']) assert.ok(event.includes(name),name);
  assert.doesNotMatch(home,/redemption-banner|id="passport-open"/);
  assert.match(read('passport/index.html'),/活動與徽章兌換已截止/);
  const faq = schema(read('faq/index.html')).find(node => node['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity.length,8);
  const events=['christmas','career-sharing','ai-talk','human-library','career-cards','hotpot','human-library-2'];
  for (const slug of events) {
    const html=read('activities/'+slug+'/index.html');
    const data=schema(html).find(node=>node['@type']==='Event');
    assert.ok(data.startDate.endsWith('+08:00')); assert.equal(data.isAccessibleForFree,true);
    assert.equal(data.location.address.streetAddress,'孟春里中山路二段 6 號');
  }
  assert.match(read('guide/index.html'),/鐵砧山選手爬坡線/);
  assert.equal(read('guide/index.html').match(/<svg class="rc-route-sketch"/g).length,10);
  assert.match(read('bike/index.html'),/太白田園環線/);
  assert.ok(!fs.existsSync(new URL('research/index.html',out)));
  assert.doesNotMatch(read('sitemap.xml'),/\/research|\/bike\/taichung/);
});
