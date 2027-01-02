import { gunzipSync } from 'node:zlib';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
const root = fileURLToPath(new URL('../out/', import.meta.url));
function walk(dir) { return readdirSync(dir).flatMap(name => { const f=path.join(dir,name); return statSync(f).isDirectory()?walk(f):[f]; }); }
// 騎進日南暫時下架（scripts/bike/pages.cjs 的 PUBLISHED）；恢復後這些檢查會自動重新執行。
const cyclingPublished = existsSync(path.join(root, 'bike'));
const cyclingTest = cyclingPublished ? test : test.skip;
const gameRoot = path.join(root, 'rinan-game');
const htmlFiles = walk(root).filter(f=>f.endsWith('.html') && f !== path.join(gameRoot, 'index.html') && !f.endsWith('404.html') && !f.includes('_not-found') && !f.includes(`${path.sep}maps${path.sep}`) && !f.includes(`${path.sep}books${path.sep}`) && !f.includes(`${path.sep}library${path.sep}`) && !f.includes(`${path.sep}reading${path.sep}`) && !f.includes(`${path.sep}passport-preview${path.sep}`) && !f.includes(`${path.sep}404${path.sep}`) && !f.includes(`${path.sep}rinan-talk${path.sep}`) && f !== path.join(root, 'motion2026/theme-song/index.html') && f !== path.join(root, 'song/index.html') && f !== path.join(root,'song/sing/index.html') && f !== path.join(root, 'cycling/index.html') && !['legacy.html','classic.html','r05/index.html','tools/index.html','field/index.html'].some(name=>f===path.join(root,'bike',name)));
test('the standalone Rinan game exports with its textures', () => {
  const html = readFileSync(path.join(gameRoot, 'index.html'), 'utf8');
  assert.match(html, /<title>從日南新手村出發<\/title>/);
  for (const name of ['bamboo', 'bow', 'fern', 'weave']) {
    const texture = readFileSync(path.join(gameRoot, 'img', name + '.webp'));
    assert.equal(texture.subarray(8, 12).toString(), 'WEBP', name);
  }
});
test('the Rinan career talk exports as an unlisted standalone page', () => {
  const talk = path.join(root, 'rinan-talk');
  const html = readFileSync(path.join(talk, 'index.html'), 'utf8');
  assert.match(html, /<title>從日南新手村出發<\/title>/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.match(html, /<template id="gameTpl">/);
  // /rinan-talk without a trailing slash must still find vendor/ and media/
  assert.match(html, /<base href="\/rinan-talk\/">/);
  assert.ok(!existsSync(path.join(talk, 'game')));
  assert.ok(existsSync(path.join(talk, 'media', 'collage.mp4')));
});

test('song practice exports the current editor and routes older bookmarks to it', () => {
  const read = file=>readFileSync(new URL('../skills/rinancommons-song/'+file,import.meta.url));
  const oldEntry = readFileSync(path.join(root,'song/sing/index.html'),'utf8');
  assert.ok(oldEntry.includes('location.replace(') && oldEntry.includes('#practice') && oldEntry.includes('noindex'));
  assert.ok(!oldEntry.includes('id="player"'));
  const html = read('sing.html').toString();
  assert.ok(html.includes(read('scripts/dict.gz').toString('base64')));
  for (const file of ['song.js','provider.js','ui.js']) assert.ok(html.includes(read('scripts/'+file).toString()));
  for (const tag of ['RinanCommons song','KTV · ASS','臺羅','CC BY-SA 4.0','id="player"','id="file"']) assert.ok(html.includes(tag));
  const desk = [1,2].map(n=>readFileSync(path.join(root,'song/practice-'+n+'.txt'),'utf8')).join('');
  const lexicon = gunzipSync(read('scripts/dict.gz')).toString().replaceAll('<','\\u003c');
  assert.equal(desk,read('room/page').toString().replace('/*APP*/',()=>read('room/app.js').toString().replace('DICT',()=>lexicon).replace('START','0')));
  for(const control of ['listenWord','chords','geo','plan','query','undoChange']) assert.ok(desk.includes(control),control);
  assert.ok(desk.includes('互動示範，非原曲編曲'));
  for(const control of ['versions','tracks','rack','globals','styles','spec']) assert.ok(desk.includes('id="'+control+'"'),control);
  assert.ok(read('room/RinanCommons-studio.zip').subarray(0,4).equals(Buffer.from([80,75,3,4])));
  for (const page of ['README.md','room/README.md']) assert.doesNotMatch(read(page).toString(),/song-v3[.]zip|[/]song[/]sing[/]/);
});

test('the theme song production story exports with its authorized artwork, both recordings and page controls', () => {
  const song = path.join(root, 'motion2026/theme-song');
  const html = readFileSync(path.join(root, 'song/index.html'), 'utf8');
  const legacy = readFileSync(path.join(song, 'index.html'), 'utf8');
  assert.ok(legacy.includes('location.replace("https://www.rinancommons.com/song" + location.search + location.hash)'));
  assert.ok(legacy.includes('href="https://www.rinancommons.com/song"'));
  assert.ok(html.includes('<link rel="canonical" href="https://www.rinancommons.com/song">'));
  assert.match(legacy, /name="robots" content="noindex, nofollow"/);
  assert.ok(html.includes('<title>〈走傱日南〉與〈有閒來坐〉｜邱大澤的台語歌詞與字幕工作臺</title>'));
  assert.ok(html.includes('name="robots" content="index, follow"'));
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  for (const id of ['train','tea','lab','studio','seek','kit'])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(html.includes('https://www.rinancommons.com/motion2026/theme-song/theme.mp3'));
  assert.ok(html.includes('src="https://www.rinancommons.com/motion2026/theme-song/artwork.png"'));
  assert.ok(html.includes('RinanCommons song'));
  assert.ok(html.includes('https://github.com/jimmy10107/rinan-commons/tree/main/skills/rinancommons-song'));
  assert.ok(html.includes('https://raw.githubusercontent.com/jimmy10107/rinan-commons/main/skills/rinancommons-song/room/RinanCommons-studio.zip'));
  assert.doesNotMatch(html,/song-v3[.]zip|[/]song[/]sing[/]|舊版.*試唱包/);
  assert.ok(!existsSync(new URL('../skills/rinancommons-song-v3.zip',import.meta.url)));
  for (const label of ['id="making"','WHO','WHAT','WHEN','WHERE','WHY','HOW','Suno','Python','JavaScript']) assert.ok(html.includes(label),label);
  assert.equal((html.match(/<section id=/g)||[]).length, 3);
  const audioFile = path.join(root, 'song/tea-full.mp3');
  assert.equal(createHash('sha256').update(readFileSync(audioFile)).digest('hex'), 'db76b1ad09e8d43791b7bc4e9576667ab273503957d5009578d7b95eda433104');
  assert.ok(html.includes('https://www.rinancommons.com/song/tea-full.mp3'));
  const books = JSON.parse(html.match(/const books=(.+);/)[1]);
  const beats = JSON.parse(html.match(/const beats=(.+);/)[1]);
  for (const [id, count, duration] of [['train',48,223008],['sit',22,171192]]) {
    assert.ok(html.includes('data-full="' + id + '"'));
    assert.equal(books[id].length,count);
    let last=0;
    assert.equal(beats[id].length,count);
    for(const [i,[start,end,han,lo]] of books[id].entries()){
      const times=beats[id][i];
      assert.equal(times[0],start);
      assert.equal(times.length,Array.from(han.replaceAll('　','')).length);
      assert.equal(times.length,lo.split(/[-　 ]+/).length);
      assert.ok(times.every((v,j)=>Number.isInteger(v)&&v<end&&(!j||v>times[j-1])));
      assert.ok(start>=last && end>start && end<=duration && han.trim() && lo.trim());
      last=end;
    }
  }
  assert.ok(books.sit[12][2].startsWith('這杯茶'));
  assert.equal(books.sit.filter(r=>r[2].includes('咱慢慢坐')).length,2);
  assert.doesNotMatch(html,/data-take=|suno[.]com\/embed\//);
  assert.ok(html.includes('id="takes"') && html.includes('台語歌詞與字幕工作臺'));
  const studio = Buffer.from(html.match(/atob\('([^']+)'\)/)[1], 'base64');
  assert.deepEqual(studio, readFileSync(new URL('../skills/rinancommons-song/studio.html', import.meta.url)));
  const notes = html.split('<div id="takes">')[1].split('</div>')[0];
  assert.doesNotMatch(notes, /<audio|<iframe|<button|href=|suno[.]com/i);
  assert.ok(html.includes('日南稻站的共同發起人'));
  assert.ok(html.includes('id="github"') && html.includes('id="quickStudio"'));
  const samples = {
    'tea2.mp3': 'cc29803b2ac2f327040ae2f922a76e1ac766f92b680a4adce8f9e324a1900f07',
    'tea1.mp3': 'b0d9eb0d9a20f6e0b081dabc33765a230aeeebbd672eb908b621c2f23c986f47',
    't.mp3': '68db1bdc3024c9db121caa8518e567abd98addd134bf72cdd245791ef4aba3ca',
    'r.mp3': 'e9f44ab7ebfaecd9f87e6f3448364e243e98ab849561e18a1a71d4199d53728d',
    'tea.mp3': '8f08cf76f465c844bfce07f147436f5415988fa73701dcb35c883bd6e1ca0153',

  };
  for (const [file, hash] of Object.entries(samples)) {
    assert.ok(html.includes('https://www.rinancommons.com/song/' + file));
    if (file.endsWith('.mp3')) assert.ok(html.includes('data-k="' + file.slice(0, -4) + '"'));
    assert.equal(createHash('sha256').update(readFileSync(path.join(root, 'song', file))).digest('hex'), hash, file);
  }
  assert.match(html, /href="https:\/\/www\.rinancommons\.com\/motion2026">走傱日南活動專區<\/a>/);
  assert.match(html, /href="https:\/\/www\.rinancommons\.com\/copyright\/">版權聲明<\/a>/);
  assert.doesNotMatch(html, /data:audio|libfile_[a-z0-9]+|BEGIN PRIVATE KEY/);
  const expected = {
    'theme.mp3': 'bfcd97ff710ee8f95ad1b75bb53c60cd98a3b1b8cda0b35058ac51a21f2bafb5',
    'rock.mp3': '3386bee7dfb3e1f309360556b38c78bbcec99ec3d5df0bed7a66d432dd39be8a',
    'artwork.png': 'b2f55f0b65c389a3d739d73307dc2519e21f1c7d0cf23ea840603d349111e73f',
    'rinan.woff': 'dba787440849ac636a4619589ed11e05323cd0ad9b9936e6dd3dd1e008916263',
  };
  for (const [name, sha] of Object.entries(expected))
    assert.equal(createHash('sha256').update(readFileSync(path.join(song, name))).digest('hex'), sha, name);
});

test('passport preview stays private while the production passport is indexable and verified', () => {
  const preview = readFileSync(path.join(root, 'passport-preview/index.html'), 'utf8');
  const passport = readFileSync(path.join(root, 'passport/index.html'), 'utf8');
  const styles = readFileSync(path.join(root, 'passport-preview/styles.css'), 'utf8');
  const home = readFileSync(path.join(root, 'index.html'), 'utf8');
  const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(preview, /name="robots" content="noindex, nofollow"/);
  assert.match(passport, /name="robots" content="index, follow"/);
  assert.match(passport, /rel="canonical" href="https:\/\/www\.rinancommons\.com\/passport"/);
  for (const html of [preview, passport]) {
    assert.match(html, /facebook\.com\/huaningdessert\//);
    assert.match(html, /instagram\.com\/hua_ning_studio\//);
    assert.match(html, /facebook\.com\/p\/.*61566287243170/);
    assert.match(html, /無固定據點，流動出攤，地點與時間依粉專公告/);
    assert.match(html, /437臺中市大甲區孟春里121縣道198號/);
    assert.match(html, /隆安米（東興香品行）/);
    assert.match(html, /御豆坊（美華數位影像中心）/);
    assert.match(html, /facebook\.com\/yusoy88\//);
    assert.match(html, /maps\.app\.goo\.gl\/qYGsVgte1gPwcu3L9/);
    if(html === passport) assert.match(html, /活動與徽章兌換已截止/); else assert.match(html, /實際集章認定仍需要以紙本為主/);
    assert.match(html, /善群有機農莊｜Yüanli/);
    assert.match(html, /苗栗縣苑裡鎮上舘里10鄰上館198號/);
    assert.match(html, /100063544105817/);
    assert.match(html, /預約制｜到訪前務必預約/);
    assert.match(html, /避免撲空；請關注粉絲專頁公布的活動/);
    assert.match(html, /SELECT STAMPS · 6 PARTNERS/);
    assert.match(html, /選物章合作索引 6 處/);
    assert.match(html, /<dt>合作索引<\/dt><dd>27 筆<\/dd>/);
    assert.match(html, /<h3>《走傱的日南人》紀錄片交流會<\/h3>/);
    assert.doesNotMatch(html, /<h3>走傱的日南人<\/h3>/);
    assert.match(html, /partner-overview\.webp/);
    assert.match(html, /rinan-exchange-series-2026-11\.jpg/);
    assert.doesNotMatch(html, /(?:partner-overview|november-events)-updated\.svg/);
  }
  assert.match(styles, /\.overview-frame img \{ aspect-ratio: 4 \/ 5; \}/);
  // Public image assets may be reused; navigation must never lead into the private preview.
  assert.doesNotMatch(home, /href="[^"]*passport-preview(?:\/|")/);
  assert.doesNotMatch(home, />走傱護照<\/a>/);
  assert.match(home, /href="\/rinan-commons\/activities\/"/);
  assert.match(sitemap, /https:\/\/www\.rinancommons\.com\/passport<\/loc>/);
});

test('all public and preview routes export headings, main content and indexable metadata', () => {
  const lessons = JSON.parse(readFileSync(new URL('../app/brand-guide/films.json', import.meta.url), 'utf8'));
  // 日南小旅行 1 頁、騎進日南 5 + 10 × 3 頁暫時下架
  assert.equal(htmlFiles.length, 34 + lessons.length + (cyclingPublished ? 5 + 10 * 3 : 0));
  for (const { id } of lessons) assert.ok(htmlFiles.includes(path.join(root, 'brand-guide/lesson', id, 'index.html')));
  for (const file of htmlFiles) {
    const html=readFileSync(file,'utf8');
    assert.equal((html.match(/<h1[\s>]/g)||[]).length, 1, file);
    assert.match(html, /id="content"/);
    // 預覽頁不被搜尋引擎收錄，其餘公開頁維持可收錄
    if (['lab','team','invite','mine'].some(name => file === path.join(root,'bike',name,'index.html')) || /\/bike\/[^/]+\/(?:ready|done)\/index\.html$/.test(file.split(path.sep).join('/')) || file.includes(`${path.sep}market-preview${path.sep}`) || file.endsWith('/quiz/souvenir.html') || /\/booking\/(?:admin|review)\//.test(file.split(path.sep).join('/'))) assert.match(html, /name="robots" content="noindex, nofollow"/);
    else assert.match(html, /name="robots" content="index, follow"/);
    assert.doesNotMatch(html, /從一粒米出發/);
    assert.doesNotMatch(html, /中山路二段\s*1\s*號對面/, file);
  }
});
test('copyright notice and working footer links appear on all published pages', () => {
  const notice = readFileSync(path.join(root, 'copyright/index.html'), 'utf8');
  const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  for (const file of htmlFiles) {
    const html = readFileSync(file, 'utf8');
    if (file.endsWith(`${path.sep}passport${path.sep}index.html`) || file.endsWith('/quiz/souvenir.html')) {
      assert.match(html, /href="\.\.\/copyright\/"[^>]*>版權聲明<\/a>/, file);
      assert.match(html, /href="\.\.\/"[^>]*>日南稻站 Rinan Commons<\/a>/, file);
    } else {
      assert.match(html, /href="\/rinan-commons\/copyright\/"[^>]*>版權聲明<\/a>/, file);
      assert.match(html, /href="\/rinan-commons\/"[^>]*>日南稻站 Rinan Commons<\/a>/, file);
    }
    assert.match(html, /保留所有權利/, file);
  }
  const map = readFileSync(path.join(root, 'maps/index.html'), 'utf8');
  assert.match(map, /https:\/\/www\.rinancommons\.com\/copyright\//);
  assert.match(sitemap, /https:\/\/www\.rinancommons\.com\/copyright<\/loc>/);
  for (const phrase of ['本網站所刊載之文字、照片、影像、插圖、地圖、版面設計與標誌', '權利歸原權利人所有', '未經書面同意', '新聞報導、教學、評論', '活動資訊以官方公告為準', '最後更新：2026 年 12 月 13 日']) assert.ok(notice.includes(phrase), phrase);
  assert.match(notice, /href="mailto:rinancommons@gmail\.com"/);
});
test('internal links and images resolve inside the GitHub Pages base path', () => {
  for (const file of htmlFiles) {
    const html=readFileSync(file,'utf8');
    for (const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const url = match[1];
      assert.ok(url.startsWith('/rinan-commons/'), `${file}: missing basePath: ${url}`);
      const relative = decodeURIComponent(url.slice('/rinan-commons/'.length));
      const target=path.join(root,relative);
      assert.ok(existsSync(target) || existsSync(path.join(target,'index.html')), `${file}: missing asset or route: ${url}`);
    }
    for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${match[1]}"`), `${file}: broken anchor: ${match[1]}`);
  }
});
test('unpublished vendor names do not leak through static HTML or browser bundles', () => {
  for (const file of walk(root).filter(f=>/\.(html|js|txt|json)$/.test(f))) {
    const text=readFileSync(file,'utf8');
    assert.doesNotMatch(text, /3Ｑ米食|東明國小家長會長推薦攤位/, file);
  }
});

test('approved homepage and about review stays linked and keeps planned services distinct', () => {
  const home = readFileSync(path.join(root, 'index.html'), 'utf8');
  const about = readFileSync(path.join(root, 'about/index.html'), 'utf8');
  const visit = readFileSync(path.join(root, 'visit/index.html'), 'utf8');
  assert.match(home, /臺中大甲日南車站旁的地方文化據點/);
  assert.match(home, /href="\/rinan-commons\/about\/#practical"/);
  assert.match(home, /href="\/rinan-commons\/about\/#place"/);
  assert.match(home, /href="\/rinan-commons\/explore\/"/);
  assert.match(home, /class="btn primary map-explore-cta"[^>]*href="\/rinan-commons\/explore\/"[^>]*><span>開啟完整九里地圖<\/span>/);
  // The revised homepage keeps the official recap destination and adds progressive disclosure.
  assert.match(home, /id="map-viewport"/);
  assert.doesNotMatch(home, /redemption-banner|id="passport-open"|id="passport-cover-button"/);
  assert.match(home, /冬季週三活動/);
  assert.doesNotMatch(home, /id="(?:passport-interaction|stamp-reset|home-motion-toggle|story-grid)"|試蓋章格/);
  assert.match(home, /href="\/rinan-commons\/stories\/"[^>]*>前往地方筆記<\/a>/);
  const homeEffects = readFileSync(new URL('../app/home-v2-effects.js', import.meta.url), 'utf8');
  assert.match(homeEffects, /video:'underpass-silent\.mp4'/);
  assert.match(homeEffects, /video\.play\(\)/);
  assert.match(homeEffects, /prefers-reduced-motion: reduce/);
  assert.ok(existsSync(path.join(root, 'exhibit/underpass-silent.mp4')));
  assert.match(home, /437 臺中市大甲區孟春里中山路二段 6 號/);
  assert.match(home, /commons-exterior-1200\.webp/);
  assert.match(home, /日南稻站外側/);
  assert.doesNotMatch(home, /日南車站｜日常往返的地方/);
  assert.match(about, /id="place"/);
  assert.match(about, /commons-interior-1200\.webp/);
  assert.match(about, /日南稻站｜地方文化空間/);
  assert.match(about, /開啟前｜封閉已久的舊空間/);
  assert.doesNotMatch(about, /影像來源：臺中市文化資產處/);
  assert.match(about, /活動限定／預約合作/);
  assert.match(about, /href="\/rinan-commons\/visit\/#services">稻站服務與開放狀態<\/a>/);
  assert.match(visit, /id="services"/);
  for (const status of ['已開放', '須預約', '開放狀態待確認']) assert.ok(visit.includes(`<dt>${status}</dt>`), status);
  assert.match(visit, /437 臺中市大甲區孟春里中山路二段 6 號/);
});

test('both event addresses render one shared page and exhibition has no PDF button', () => {
  const motion = readFileSync(path.join(root, 'motion2026/index.html'), 'utf8');
  const legacy = readFileSync(path.join(root, 'walk/2026/index.html'), 'utf8');
  const exhibit = readFileSync(path.join(root, 'exhibition/to-and-from/index.html'), 'utf8');
  const content = html => html.slice(html.indexOf('<main class="event-page"'), html.indexOf('</main>') + 7);
  assert.equal(content(motion), content(legacy));
  for (const html of [motion, legacy]) {
    assert.match(html, /返回日南稻站首頁/);
    assert.match(html, /437 臺中市大甲區孟春里中山路二段 6 號/);
    assert.match(html, /開幕系列活動/);
    assert.match(html, /音樂演出・走傱市集/);
    assert.match(html, /10\.31/);
    assert.doesNotMatch(html, /報名連結準備中|1 號對面/);
  }
  assert.match(exhibit, /植物落回土地/);
  assert.match(exhibit, /稻作與植物/);
  assert.match(exhibit, /id="motion-2026"/);
  assert.match(exhibit, /走傱日南/);
  assert.match(exhibit, /10\.25（日）/);
  assert.match(exhibit, /10\.31（六）/);
  assert.doesNotMatch(exhibit, /開啟 PDF|rinancommons\.s\.gy\/pdf/);
});

test('curatorial route follows the physical exhibition, with credited banners linking to the documentary', () => {
  const html = readFileSync(path.join(root, 'exhibition/to-and-from/index.html'), 'utf8').split('</main>')[0];
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  const anchors = ['online-gallery','underpass','outdoor-maps','people','history-panels','living-wall','chapter-to','chapter-motion','chapter-return','chapter-ground','motion-2026','credits'];
  assert.equal((html.match(/id="online-gallery"/g)||[]).length,1);
  assert.match(html,/最後，換你在植生牆種下一株植物。<\/p><\/section><section aria-label="展覽參觀資訊"[\s\S]*?<h2>《往・返》參觀與導覽<\/h2>[\s\S]*?<\/section><section id="online-gallery"/);
  const offsets = anchors.map(id => html.indexOf('id="' + id + '"'));
  assert.ok(offsets.every((n,i) => n >= 0 && (!i || n > offsets[i-1])));
  for (const id of ['underpass','outdoor-maps','people','history-panels','living-wall']) assert.ok(html.includes('href="#'+id+'"'));
  assert.equal((html.match(/href="https:\/\/youtu\.be\/L3TBSGZnrys"/g)||[]).length,4);
  assert.ok(html.includes('輸出製作｜大作創意、鈺采文化'));
  assert.equal((html.match(/<summary>閱讀掛幅文字<\/summary>/g) || []).length, 3);
  for (const slug of ['people-chen-long-an','people-cheng-hsiao-hsuan','people-narin']) {
    assert.ok(html.includes('/stories/'+slug+'/'));
  }
  assert.match(html, /href="https:\/\/datzuo\.com\/work\/rinan\/exhibition\/\?enter=1"[^>]*><img/);
  assert.ok(html.includes('href="https://liff.line.me/2011673526-qXbEyZzn"'));
  assert.ok(html.includes('href="https://my-app-eight-kappa-72.vercel.app/#/wall"'));
  assert.doesNotMatch(html, /<iframe|#\/play|youtube-nocookie|開啟 PDF/);
});

test('expired quiz promotion is retired; historical LINE collectible files and worker are preserved', () => {
  const bundles = walk(path.join(root, '_next/static')).filter(f => f.endsWith('.js')).map(f => readFileSync(f, 'utf8')).join('\n');
  const workerApi = readFileSync(path.join(process.cwd(), 'stamp-service/api.mjs'), 'utf8');
  const quizSource = readFileSync(path.join(process.cwd(), 'app/exhibition/to-and-from/quiz.tsx'), 'utf8');
  const launcher=readFileSync(path.join(process.cwd(),'app/entry-media.tsx'),'utf8');
  assert.match(launcher,/return null/);
  for(const page of ['index.html','activities/index.html','faq/index.html','stories/index.html']) assert.doesNotMatch(readFileSync(path.join(root,page),'utf8'),/entry-quiz-card-main|開始挑戰日南 8 題/);
  const renderer=readFileSync(path.join(root,'quiz/souvenir.js'),'utf8');
  assert.doesNotMatch(renderer,/Math\.random|Date\.now|RC-XXXXXX/);
  assert.match(renderer,/Asia\/Taipei/);
  assert.match(readFileSync(path.join(root,'quiz/souvenir.html'),'utf8'), /開啟 LINE，查看我的電子活動章/);
  assert.match(readFileSync(path.join(root,'quiz/souvenir.js'),'utf8'), /紀念用｜非實體章兌換憑證/);
  assert.match(quizSource, /沒有紙本護照也能玩/);
  assert.match(quizSource, /rinan-quiz-stamp\.jimmy10107-tw\.workers\.dev/);
  assert.match(quizSource, /https:\/\/liff\.line\.me\/2011673526-BOtR0nd7/);
  assert.match(quizSource, /#proof=/);
  assert.doesNotMatch(bundles, /預覽互動電子活動章/);
  assert.ok(!quizSource.includes('/quiz/souvenir.html'));
  assert.doesNotMatch(readFileSync(path.join(root,'quiz/souvenir.html'),'utf8'), /<script|interactive-stamp|showPreview/);
  assert.doesNotMatch(quizSource, /\?a=|answers\.join/);
  assert.match(workerApi, /https:\/\/www\.tchac\.taichung\.gov\.tw\/building\?pid=22&uid=33/);
  assert.match(workerApi, /https:\/\/www\.cna\.com\.tw\/news\/ahel\/202311010163\.aspx/);
  assert.doesNotMatch(bundles, /railway\.gov\.tw\/tra-tip-web\/adr\/about-timeline\?selectIndex=3/);
  assert.doesNotMatch(bundles, /eycc\.ey\.gov\.tw\/Page\/9FAC64F67005E355/);
});

test('published market is discoverable and retains the corrected vendor information', () => {
  const market = readFileSync(path.join(root, 'motion2026/market/index.html'), 'utf8');
  const preview = readFileSync(path.join(root, 'motion2026/market-preview/index.html'), 'utf8');
  const event = readFileSync(path.join(root, 'motion2026/index.html'), 'utf8');
  const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  for (const html of [market, preview]) {
    const renderedMain = html.slice(html.indexOf('<main class="market-page"'), html.indexOf("</main>"));
    assert.equal((renderedMain.match(/data-vendor-number=/g) || []).length, 20);
    for (const text of ['御鼎饌廚房', '原豆粹食 GOOD SOYFOOD', '采點雞蛋糕', '睿阿嬤-純米手作']) assert.ok(html.includes(text), text);
    assert.doesNotMatch(html, /現場品項|更多品項|豆奶烏龍飲 60 元|爆米花 150 元|待補|攤商確認中|烤花椒香腸|御頂饌廚房|原味豆腐|慈德路口雞蛋糕|范媽媽客家美食傳統|\[品項待補\]|\[內容待補\]/);
    const pairs = [...renderedMain.matchAll(/data-vendor-number="(\d{2})"[\s\S]*?<h3>([^<]+)<\/h3>/g)].map(m => [m[1], m[2]]);
    assert.deepEqual(pairs.map(p => p[0]), Array.from({length:20}, (_, i) => String(i + 1).padStart(2, '0')));
    for (const pair of [['01','華山基金會大甲站'], ['02','Snowfat 肥雪工作室'], ['04','善群農莊'], ['07','小島青鳥'], ['09','原豆粹食 GOOD SOYFOOD'], ['14','日南來心肉共生廚房 × 崩八食堂'], ['18','旺定巷1號'], ['19','水蛙刺青甘草芭樂'], ['20','台灣宮崎縣人會 いっちゃが会']]) assert.ok(pairs.some(p => p[0] === pair[0] && p[1] === pair[1]), pair.join(':'));
    assert.doesNotMatch(renderedMain, /motion2026-market-map|入口服務區|主動線南側|東側直列/);
    for (const text of ['https://www.facebook.com/SugrMan', 'https://www.facebook.com/profile.php?id=100063936458121', '台農2號土鳳梨', '騷莎雞肉酪梨鹹派', '肉桂酪梨奶油檸檬派', 'id="vendor-story-07"', 'id="vendor-story-18"']) assert.ok(renderedMain.includes(text), text);
    for (const highlight of ['限定似顏繪', '粉漿蛋餅', '九種口味雪花冰', '姊妹站宮崎日南推廣']) assert.ok(renderedMain.includes(highlight), highlight);
    assert.doesNotMatch(renderedMain, /越南攤位|幸福里謝家米食|宮崎縣人會｜遊戲|東room藝術工作室|LOPIA X 乾杯集団|日南レモン|茶御品|米佐狀元糕|謝家米食/);
    assert.doesNotMatch(renderedMain, /09\d{2}(?:[- ]?\d{3}){2}|現場負責人行動電話|現場主要負責人姓名|押金匯款後五碼|進場卸貨車輛登記/);
  }
  assert.match(event, /href="#market"/);
  assert.match(sitemap, /https:\/\/www.rinancommons.com\/motion2026\/market<\/loc>/);
  assert.doesNotMatch(sitemap, /market-preview/);
  assert.match(market, /name="robots" content="index, follow"/);
  assert.match(preview, /name="robots" content="noindex, nofollow"/);
});

test('activities lead both navigation systems and the annual event lives under the exhibition route', () => {
  const home = readFileSync(path.join(root, 'index.html'), 'utf8');
  const desktop = home.match(/<nav class="site-navigation"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  const mobile = home.match(/<nav aria-label="手機網站導覽">([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(desktop && mobile);
  const links = nav => [...nav.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  const discoveryRoutes = ['/rinan-commons/about/', '/rinan-commons/stories/', '/rinan-commons/visit/', '/rinan-commons/faq/'];
  const expectedLinks = [
    '/rinan-commons/activities/', ...discoveryRoutes,
    '/rinan-commons/exhibition/to-and-from/', '/rinan-commons/explore/', '/rinan-commons/plants/',
    '/rinan-commons/rental/', '/rinan-commons/books/index.html', '/rinan-commons/booking/', '/rinan-commons/',
  ];
  assert.deepEqual(links(desktop), expectedLinks);
  assert.deepEqual(links(mobile), expectedLinks);
  const desktopDiscovery = desktop.match(/<div class="nav-group nav-disclosure">([\s\S]*?)<\/div><\/div>/)?.[1];
  const mobileDiscovery = mobile.match(/<details class="mobile-nav-group" name="mobile-navigation-group"><summary[^>]*><span>關於稻站<\/span>([\s\S]*?)<\/details>/)?.[1];
  assert.ok(desktopDiscovery && mobileDiscovery);
  assert.match(desktopDiscovery, /aria-expanded="false" aria-controls="[^"]+">關於稻站/);
  assert.match(desktopDiscovery, /class="nav-sub" hidden=""/);
  assert.deepEqual(links(desktopDiscovery), discoveryRoutes);
  assert.deepEqual(links(mobileDiscovery), discoveryRoutes);
  for (const route of ['about', 'stories', 'visit']) {
    const html = readFileSync(path.join(root, route, 'index.html'), 'utf8');
    assert.match(html, /class="nav-group nav-disclosure"><button[^>]*class="active"/, route);
    const current = `aria-current="page" href="/rinan-commons/${route}/"`;
    assert.equal(html.split(current).length - 1, 2, route);
  }
  assert.match(desktop, /href="\/rinan-commons\/">首頁<\/a>\s*$/);
  assert.match(mobile, /href="\/rinan-commons\/"><span class="mobile-link-label">首頁<\/span><span[^>]*>→<\/span><\/a>\s*$/);
  const mobileGroups = [...mobile.matchAll(/<details([^>]*)>/g)];
  assert.equal(mobileGroups.length, 2);
  for (const [, attributes] of mobileGroups) {
    assert.match(attributes, /name="mobile-navigation-group"/);
    assert.doesNotMatch(attributes, /\bopen(?:=|\s|$)/);
  }
  assert.doesNotMatch(desktop, /href="\/rinan-commons\/motion2026\/"/);
  assert.match(home, /href="\/rinan-commons\/activities\/"/);
});

test('people stories lead the home journal and the full journal, with covers', () => {
  const home = readFileSync(path.join(root, 'index.html'), 'utf8');
  const journal = readFileSync(path.join(root, 'stories/index.html'), 'utf8');
  const homeStories = home.slice(home.indexOf('class="home-journal-grid"'), home.indexOf('aria-labelledby="plan-title"'));
  const journalStories = journal.slice(journal.indexOf('class="journal-results"'), journal.indexOf('class="empty-results"'));
  assert.equal((homeStories.match(/class="home-journal-card"/g)||[]).length, 3);
  for (const title of ['走傱的日南人 1','走傱的日南人 2','走傱的日南人 3']) {
    assert.ok(homeStories.includes(title));
    assert.ok(journalStories.indexOf(title) < journalStories.indexOf('日南稻站：打開車站旁的舊營房'));
  }
  assert.ok(homeStories.indexOf('走傱的日南人 1') > homeStories.indexOf('<picture>'));
  assert.doesNotMatch(homeStories, /class="story-copy"|data-story-category/);
  assert.equal((homeStories.match(/href="\/rinan-commons\/stories\/[^"]+\/"/g)||[]).length, 3);
  const categoryButtons = [...journal.matchAll(/<button[^>]*aria-pressed[^>]*>(.*?)<\/button>/g)].map(match => match[1].replace(/<[^>]+>/g, ''));
  assert.ok(categoryButtons.findIndex(label => label.startsWith('人物故事')) >= 0);
  assert.ok(categoryButtons.findIndex(label => label.startsWith('人物故事')) < categoryButtons.findIndex(label => label.startsWith('鐵道文史')));
});


test('market starts at 16:30 and concert starts at 17:00 across official pages', () => {
  for (const route of ['motion2026/market', 'motion2026/market-preview']) {
    const html = readFileSync(path.join(root, route, 'index.html'), 'utf8');
    assert.match(html, /10\/31（六）16:30–21:00/);
    assert.doesNotMatch(html, /10\/31（六）17:00–21:00/);
    assert.doesNotMatch(html, /21:30|尚待確認|新的日期及活動安排將另行公告/);
  }
  for (const route of ['motion2026', 'walk/2026']) {
    const html = readFileSync(path.join(root, route, 'index.html'), 'utf8');
    const panel = html.slice(html.indexOf('id="event-program"'), html.indexOf('id="registration"'));
    assert.match(panel, /aria-label="10月31日節目"/);
    assert.match(panel, /market-plan/);
    assert.doesNotMatch(panel, /10\/24・17:00|21:30/);
  }
  const source = readFileSync(new URL('../app/motion2026/event-site.tsx', import.meta.url), 'utf8');
  const dayTwo = source.slice(source.indexOf('function DayTwo()'), source.indexOf('function LocalInfo()'));
  assert.match(dayTwo, /10\/31・16:30–21:00/);
  assert.match(dayTwo, /音樂演出 17:00–21:00/);
  assert.match(dayTwo, /vendor-details/);
  assert.match(source, /10月31日節目/);
  assert.doesNotMatch(source, /10月24日節目|21:30/);
  for (const route of ['motion2026/index.html', 'walk/2026/index.html']) {
    const html = readFileSync(path.join(root, route), 'utf8');
    assert.match(html, /走傱市集(?:｜10\/31（六）| )16:30–21:00/);
    assert.doesNotMatch(html, /10\/31（六）17:00–21:00|17:00–21:00｜五組演出・走傱市集/);
  }
  const visit = readFileSync(path.join(root, 'visit/index.html'), 'utf8');
  assert.match(visit, /冬季週三系列活動免費參加/);
  assert.match(visit, /活動行事曆與場次/);
  assert.doesNotMatch(visit, /走傱日南 2026・歷年活動資訊/); // historical schedule remains on the event pages tested above
  assert.doesNotMatch(visit, /10\/31 晚間建議/);
  assert.doesNotMatch(visit, /10\/24 晚間|10\.24（六）/);
});

test('standalone reading room ships all 197 books and appears immediately before home in the main navigation', () => {
  const shelf = readFileSync(path.join(root, 'books/index.html'), 'utf8');
  assert.equal((shelf.match(/class="book"/g) || []).length, 197);
  assert.equal((shelf.match(/class="pending"/g) || []).length, 0);
  assert.doesNotMatch(shelf, /資料待確認|作者待補|出版社待補|待補作者與簡介/);
  for (const text of ['楊智凱、溫佑君', '胡毓豪', '齊藤勇', '蒼璧出版', '三悅文化', '奇幻深遠']) assert.ok(shelf.includes(text), text);
  assert.match(shelf, /<title>稻站書架｜/);
  assert.match(shelf, /name="robots" content="index, follow"/);
  assert.equal((shelf.match(/class="book-cover /g) || []).length, 197);
  assert.doesNotMatch(shelf, /第一面|第二面|第三面|第四面|書架面向|全部層位/);
  assert.match(shelf, /11\/10・大澤種下/);
  assert.match(shelf, /11\/12・大澤種下/);
  assert.equal((shelf.match(/11\/16・孫珮琦種下/g) || []).length, 9);
  assert.equal((shelf.match(/11\/19・大澤種下/g) || []).length, 6);
  for (const title of ['受傷的孩子和壞掉的大人', '廢墟少年', '被討厭的勇氣 二部曲完結篇', '判決的艱難', '心的強大，才是真正的強大', '都是溫柔的孩子', '暗夜倖存者', '你不伸手，他會在這裡躺多久？', '遍體鱗傷長大的孩子，會自己恢復正常嗎？']) assert.ok(shelf.includes(title), title);
  for (const title of ['男孩、鼴鼠、狐狸與馬', '大數據預測行銷', '文案是…我不知道．你不知道的東西', '如何在LINE、FB寫出爆款文案', '行銷4.0', '破解行銷原點']) assert.ok(shelf.includes(title), title);
  assert.equal((shelf.match(/12\/16・老王種下/g) || []).length, 29);
  assert.equal((shelf.match(/12\/30・老王種下/g) || []).length, 35);
  assert.match(shelf, /11\/30・金子種下/);
  assert.ok(shelf.includes('攀向沒有頂點的山'));
  assert.ok(shelf.includes('12/2・大澤種下</span></div><h3>流浪者之歌</h3>'));
  for (let n = 1; n <= 197; n++) assert.ok(existsSync(path.join(root, 'books/assets/covers', String(n).padStart(3, '0') + '.webp')));
  const home = readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(home, /<div class="nav-group"><a[^>]*href="\/rinan-commons\/rental\/">租借服務[\s\S]*?href="\/rinan-commons\/books\/index\.html"><strong>借書<\/strong><small>稻站書架/);
  assert.match(readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), /https:\/\/www\.rinancommons\.com\/books\/index\.html/);
  for (const asset of ['app.js', 'data.js', 'styles.css', 'planted.css', 'covers.js', 'covers-20261112.js', 'assets/covers/001.webp', 'assets/covers/132.webp']) {
    assert.ok(existsSync(path.join(root, 'books', asset)), asset);
  }
});

test('booking system is launched at /booking/ and grouped with the bookshelf under 租借服務', () => {
  // 場地預約正式上架：借場地首頁與說明頁可被收錄，管理後台與審核頁維持不收錄
  for (const page of ['booking', 'booking/sop']) {
    const html = readFileSync(path.join(root, page, 'index.html'), 'utf8');
    assert.match(html, /name="robots" content="index, follow"/, page);
    assert.match(html, new RegExp(`rel="canonical" href="https://www\\.rinancommons\\.com/${page}/?"`), page);
  }
  for (const page of ['booking/admin', 'booking/review']) {
    const html = readFileSync(path.join(root, page, 'index.html'), 'utf8');
    assert.match(html, /name="robots" content="noindex, nofollow"/, page);
    assert.doesNotMatch(html, /rel="canonical"/, page);
  }
  assert.ok(!existsSync(path.join(root, 'booking/test')), 'the /booking/test/ preview path is retired');
  const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  for (const page of ['/rental', '/booking', '/booking/sop']) assert.ok(sitemap.includes(`<loc>https://www.rinancommons.com${page}</loc>`), page);
  assert.doesNotMatch(sitemap, /\/booking\/(?:admin|review|test)/);
  const rental = readFileSync(path.join(root, 'rental/index.html'), 'utf8');
  assert.match(rental, /name="robots" content="index, follow"/);
  for (const href of ['/rinan-commons/books/index.html', '/rinan-commons/library/', '/rinan-commons/booking/', '/rinan-commons/booking/sop/']) assert.ok(rental.includes(`href="${href}"`), href);
  const home = readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(home, /<nav aria-label="頁尾導覽">[\s\S]*?href="\/rinan-commons\/rental\/">租借服務<\/a>/);
  for (const file of walk(root).filter(f => f.endsWith('.html'))) assert.doesNotMatch(readFileSync(file, 'utf8'), /\/booking\/test/, file);
});

test('personal library routes stay private while the bookshelf links into the shared catalog and reader journey', () => {
  for (const route of ['library', 'library/admin']) {
    const html = readFileSync(path.join(root, route, 'index.html'), 'utf8');
    assert.match(html, /name="robots" content="noindex, nofollow"/);
    assert.match(html, /<main[^>]*id="content"/);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
    assert.match(html, /href="\/rinan-commons\/books\/index\.html"/);
  }
  const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.doesNotMatch(sitemap, /\/library\//);
  const shelf = readFileSync(path.join(root, 'books', 'index.html'), 'utf8');
  const shelfApp = readFileSync(path.join(root, 'books', 'app.js'), 'utf8');
  assert.match(shelf, /href="[^"]*\/library\//);
  assert.match(shelf, /view=loans/);
  assert.match(shelf, /view=passport/);
  assert.match(shelfApp, /\/api\/catalog/);
  assert.doesNotMatch(shelfApp, /\/api\/me\/(?:loans|passport)/);
  const release = JSON.parse(readFileSync(new URL('../library/public-release.json', import.meta.url), 'utf8'));
  if (!release.borrowingEnabled) {
    const notice = readFileSync(path.join(root, 'library', 'index.html'), 'utf8');
    assert.match(notice, /借閱服務(?:<br[^>]*\/?>)?尚未開放/);
    assert.match(notice, /繼續逛書架/);
    assert.doesNotMatch(notice, /<form|<input|static\.line-scdn\.net|確認借閱|首次借書・加入會員/);
  }
});


test('homepage exhibit retains one card and unlisted map categories remain open for exploration', () => {
  const homeCSS = readFileSync(new URL('../app/home-v2.css', import.meta.url), 'utf8');
  const homeEffects = readFileSync(new URL('../app/home-v2-effects.js', import.meta.url), 'utf8');
  assert.match(homeCSS, /\.stage-frame::before\{content:none\}/);
  assert.match(homeCSS, /\.stage-select button:nth-child\(n\+4\)\{grid-column:span 3\}/);
  assert.match(homeEffects, /探勘中/);
  assert.doesNotMatch(homeEffects, /尚無對應據點|沒有符合條件的據點/);
  const fullMap = readFileSync(path.join(root, 'maps', 'map.js'), 'utf8');
  assert.match(fullMap, /探勘中/);
});

test('booking carousel offers full-size photo viewing without selecting a venue', () => {
  const carousel = readFileSync(new URL('../app/booking/carousel.tsx', import.meta.url), 'utf8');
  assert.match(carousel, /className="bk-car-zoom"[^\n]*onClick=\{e => showPhoto\(k, e\.currentTarget\)\}/);
  assert.match(carousel, /dialog\.current\.showModal\(\)/);
  assert.match(carousel, /className="bk-photo-dialog"/);
  assert.match(carousel, /關閉放大照片/);
  assert.match(carousel, /放大檢視上一張/);
  assert.match(carousel, /放大檢視下一張/);
  assert.match(carousel, /src=\{sitePath\(photos\[largeIndex\]\?\.src/);
});


test('the travel guide and Rinan cycling stay unpublished, unlinked and unmentioned', () => {
  if (cyclingPublished) return;
  for (const name of ['guide', 'bike', 'cycling']) assert.ok(!existsSync(path.join(root, name)), name);
  for (const file of htmlFiles) assert.doesNotMatch(readFileSync(file, 'utf8'), /(?:rinan-commons|rinancommons\.com)\/(?:guide|bike|cycling)(?:[/"#?]|$)|騎進日南|日南小旅行|地方小旅行|單車路線|自行車路線/, file);
  assert.doesNotMatch(readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), /\/(?:guide|bike|cycling)</);
});

cyclingTest('cycling standalone explorer exports ten candidate GIS routes and offline terrain', () => {
  const dir = path.join(root, 'cycling');
  const html = readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.match(html, /尚未完成實地試騎/);
  assert.match(html, /href="\.\.\/copyright\/"[^>]*>版權聲明<\/a>/);
  for (const f of ['style.css','app.js','data.json','routes.geojson']) assert.ok(existsSync(path.join(dir,f)), f);
  const data=JSON.parse(readFileSync(path.join(dir,'data.json'),'utf8'));
  const geo=JSON.parse(readFileSync(path.join(dir,'routes.geojson'),'utf8'));
  assert.equal(data.routes.length,10);
  assert.deepEqual(data.routes.map(r=>r.id),Array.from({length:10},(_,i)=>String(i+1).padStart(2,'0')));
  for (const r of data.routes) {
    assert.ok(r.geometry.length>1, r.id);
    assert.ok(r.elevation.length>1, r.id);
    assert.ok(Number.isFinite(r.elevation_gain_m), r.id);
    assert.ok(r.stops.length>1,r.id);
  }
  assert.equal(geo.features.length,10);
  assert.ok(data.dem);
  assert.ok(data.facility_points.length>0);
});

cyclingTest('bike keeps classic and the ten-route legacy explorer reachable', () => {
  const read = name => readFileSync(path.join(root, 'bike', name), 'utf8');
  const legacy = read('legacy.html');
  assert.equal(legacy, readFileSync(path.join(root, 'cycling/index.html'), 'utf8'));
  assert.ok(legacy.includes('<base href="/rinan-commons/cycling/">'));
  assert.ok(legacy.includes('rel="canonical" href="https://www.rinancommons.com/bike"'));
  const home = read('index.html');
  assert.ok(read('classic.html').includes('content="0; url=/rinan-commons/bike/"'));
  for (const link of ['legacy.html']) {
    assert.ok(home.includes('href="/rinan-commons/bike/'+link+'"'), link);
  }
  for (const name of ['city.js', 'city-map.js', 'ready.js', 'rider.js']) {
    assert.doesNotMatch(read(name), /["'`]\/bike\//, name);
  }
});

cyclingTest('Rinan cycling exports every route and stage while Taichung stays unpublished', () => {
  const dir = path.join(root,'bike');
  const read = name => readFileSync(path.join(dir,name),'utf8');
  const routes = JSON.parse(read('catalog.json'));
  assert.equal(routes.filter(r=>r.local).length,10);
  assert.equal(routes.filter(r=>!r.local).length,0);
  assert.doesNotMatch(read('index.html'),/taichung|騎進臺中|臺中騎乘工具/);
  assert.equal(new Set(routes.map(r=>r.slug)).size,10);
  const expected = ['index.html','lab/index.html','mine/index.html','invite/index.html','team/index.html'];
  for (const {slug,id,name,local} of routes) {
    const {q} = JSON.parse(read('paths/'+slug+'.json'));
    assert.deepEqual(q.slice(0,2), [id,name]);
    assert.ok(q[6].flat().length > 1,slug);
    assert.ok(statSync(path.join(dir,'thumb',slug+'.png')).size>0);
    for (const stage of ['', '/ready', '/done']) {
      const file = slug+stage+'/index.html';
      expected.push(file);
      const html = read(file);
      assert.ok(html.includes('href="https://www.rinancommons.com/bike/'+slug+stage+'"'),file);
      assert.ok(html.includes(local?'class="state-local"':'class="state-city"'),file);
      assert.match(html, /src="\/rinan-commons\/bike\/rider\.js(?:\?v=[\w.-]+)?"/,file);
    }
  }
  const actual = htmlFiles.filter(f=>f.startsWith(dir+path.sep)).map(f=>path.relative(dir,f).split(path.sep).join('/'));
  assert.deepEqual(actual.sort(),expected.sort());
});

cyclingTest('unfinished village tour stays off the map and old links return to Explore', () => {
  const explore = readFileSync(path.join(root,'explore/index.html'),'utf8');
  const ride = readFileSync(path.join(root,'bike/r05/index.html'),'utf8');
  assert.doesNotMatch(explore + ride, /九里地景漫遊|九里漫遊|nine=1|id="nine"/);
  assert.ok(explore.includes('/rinan-commons/visit/'));
  assert.ok(ride.includes("has('nine'))location.replace('/rinan-commons/explore/')"));
  assert.ok(!readFileSync(path.join(root,'bike/r05/ride.js'),'utf8').includes('nine.js'));
});

cyclingTest('team room loads catalog and route data within the Pages deployment', () => {
  const room = readFileSync(path.join(root,'bike/team/ride.js'),'utf8');
  for (const file of ['catalog.json','paths/']) assert.ok(room.includes('/rinan-commons/bike/'+file));
  for (const name of ['index.html']) {
    assert.ok(readFileSync(path.join(root,'bike',name),'utf8').includes('href="/rinan-commons/bike/team"'));
  }
});

cyclingTest('Mt. Huoyan simulation is unlinked from the cycling pages while its source is kept', () => {
  const read = name => readFileSync(path.join(root, 'bike', name), 'utf8');
  assert.match(read('rider.js'), /const HUOYAN_RIDE=false/);
  for (const name of ['index.html','huoyan/index.html']) assert.doesNotMatch(read(name), /bike\/r05|模擬騎乘/);
  assert.ok(read('huoyan.svg').includes('<svg'));
  assert.ok(read('r05/index.html').includes("id==='exit'?'/rinan-commons/bike/'"));
});

cyclingTest('R05 exports the GPU scene, route corridor and self-hosted map assets', () => {
  const read = name => readFileSync(path.join(root, 'bike', name), 'utf8');
  const ride=read('r05/index.html');
  for(const tag of ['<base href="/rinan-commons/bike/r05/">','src="ride.js"','id="map"','id="exit"','id="passport"','非導航']) assert.ok(ride.includes(tag),tag);
  for(const asset of ['r05/three.webgpu.min.js','r05/three.core.min.js','r05/team.js','r05/LICENSE.txt','map.js','map.css',...Array.from({length:9},(_,i)=>'v41/roads-0'+i+'.bin')]) assert.ok(statSync(path.join(root,'bike',asset)).size>0,asset);
  assert.match(read('r05/ride.js'), /WebGPURenderer/);
  const {points,names,stops}=JSON.parse(read('r05/route.json'));
  assert.equal(points.length,names.length);
  assert.equal(stops[0][0],'日南車站');
  assert.equal(stops.at(-1)[0],'火炎山遊樂區入口');
  let total=0;
  points.forEach(([x,y,h],i)=>{
    assert.ok([x,y,h].every(Number.isFinite));
    if(i)total+=Math.hypot((x-points[i-1][0])*101500,(y-points[i-1][1])*111200);
  });
  assert.ok(total>9900 && total<10100 && Math.abs(stops.at(-1)[1]-total)<1);
  assert.equal(gunzipSync(readFileSync(path.join(root,'bike/r05/field.bin'))).length,401*401*3);
});

cyclingTest('mobile cycling ride cockpit shares map, narration and controls without duplicate IDs', () => {
  const dir = path.join(root, 'cycling');
  const html = readFileSync(path.join(dir,'index.html'),'utf8');
  for (const id of ['map','ridePlayer','story','mobileRideDock','rideFocus','rideExit','rideTrack'])
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(html, /style\.css\?v=ride2/);
  assert.match(html, /app\.js\?v=ride2/);
  const css = readFileSync(path.join(dir,'style.css'),'utf8');
  const js = readFileSync(path.join(dir,'app.js'),'utf8');
  assert.match(css, /height:100dvh/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(js, /dock\.append\(story,player\)/);
  assert.match(js, /Math\.exp\(-dt\/\.18\)/);
});

cyclingTest('nine-village terrain and independent building footprint layer retain GIS coverage',()=>{
  const read=n=>readFileSync(path.join(root,'bike/r05',n));
  const db=JSON.parse(gunzipSync(read('villages.bin')));
  assert.equal(db.vill.length,9);
  assert.equal(db.roads.length,3293);
  assert.equal(db.rail.length,13);
  assert.equal(db.river.length,85);
  assert.equal(gunzipSync(read('relief.bin')).length,385*385*2+1024*1024);
  const houses=JSON.parse(read('buildings.json'));
  assert.equal(houses.length,449);
  for(const v of db.vill){
    assert.ok(houses.some(r=>r[0]===v.name),v.name);
    assert.ok(v.route.length>=2 && v.ring.length>3);
    for(const [x,y,name] of v.route){
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
      assert.doesNotMatch(name || '', /高速|快速|匝道|交流道/);
    }
  }
  assert.ok(Math.abs(db.vill.reduce((s,v)=>s+v.area,0)-37.873252)<.00001);
  for(const js of ['nine.js','lens.js'])assert.ok(read(js).length>1000);
});
cyclingTest('NLSC local frame keeps a synthetic station landmark and its 12 m roof aligned',async()=>{
  const base=path.join(root,'bike/r05');
  for(const f of ['district-worker.js','tiles.js','nlsc.js'])assert.ok(statSync(path.join(base,f)).size>0);
  const T=await import(path.join(base,'three.webgpu.min.js'));
  const {align}=await import(path.join(base,'nlsc.js'));
  const scene=new T.Group();
  const p=new T.Vector3(-2963665.44,2616503.92,-5000600.32);
  const up=p.clone().normalize().multiplyScalar(12);
  const g=new T.BufferGeometry().setFromPoints([new T.Vector3(),up]);
  const mesh=new T.Mesh(g);mesh.position.copy(p);scene.add(mesh);
  assert.ok(align(scene,()=>71,false));
  const foot=mesh.localToWorld(new T.Vector3()),roof=mesh.localToWorld(up);
  assert.ok(Math.abs(foot.x+47.69)<.1&&Math.abs(foot.z-11.11)<.1);
  assert.ok(Math.abs(foot.y-70.75)<.1&&Math.abs(roof.y-foot.y-12)<.01);
});
test('song practice has a working route to every tool and playable examples for both songs', () => {
  const page = readFileSync(path.join(root,'song/index.html'),'utf8');
  const section = page.split('<div id="making" role="region"')[1].split('<div class="tracks"')[0];
  assert.doesNotMatch(section, /<details|id="bioBtn"|看逐字節拍/);
  const [intro,steps] = section.split('<div class="stepRow"');
  assert.ok(intro.includes('<div id="bio">'));
  assert.match(intro,/創作背景[\s\S]*逐字節拍/);
  const books=JSON.parse(page.match(/const books=(.+);/)[1]);
  assert.equal((section.match(/data-step="/g)||[]).length,6);
  for (const [key,id,duration] of [['train','casetrain',223008],['sit','casesit',171192]]) {
    const hidden=key==='train'?'':' hidden';
    const bio=intro.split('<div data-intro="'+key+'"'+hidden+'>')[1].split('data-intro=')[0];
    assert.deepEqual([...bio.matchAll(/<(?:dt|small)>([A-Z]+)/g)].map(m=>m[1]),['WHY','HOW','WHAT','WHO','WHERE','WHEN']);
    const chorus=intro.split('<div class="ends" data-intro="'+key+'"'+hidden+'>')[1].split('data-intro=')[0];
    assert.ok(chorus.includes('逐字節拍') && chorus.includes('class="playAll"'));
    const offset=key==='train'?8:6;
    const rows=books[key].slice(offset,offset+4);
    assert.deepEqual([...chorus.matchAll(/class="beatLine"[^>]*>([^<]+)/g)].map(m=>m[1]),rows.map(r=>r[2]));
    assert.deepEqual([...chorus.matchAll(/data-begin="(\d+)" data-stop="(\d+)"/g)].map(m=>[+m[1],+m[2]]),rows.map(r=>r.slice(0,2)));
    const cases=steps.split('data-songcase="'+key+'"').slice(1).map(x=>x.split('data-songcase=')[0]);
    assert.equal(cases.length,6);
    for (const [i,tab] of [0,4,1,1,3,1].entries()) {
      const view=cases[i];
      assert.ok(view.includes('data-index="'+i+'"'));
      assert.ok(view.includes('data-open="'+id+'" data-i="'+tab+'"'));
      if (i===1) assert.ok(view.includes('data-i="2"'));
      // Each song's four rhyme clips now stay available above all six steps.
      const clips=[...(i===0?chorus:view).matchAll(/data-sound="(\w+)" data-begin="(\d+)" data-stop="(\d+)"/g)];
      assert.equal(clips.length,[4,2,2,2,2,4][i]);
      for(const [,source,from,to] of clips){
        assert.ok(source===key||key==='train'&&['t','r'].includes(source));
        assert.ok(+to>+from&&+to<=duration);
      }
      if (i===5) assert.ok(view.includes('data-listen="'+key+'"'));
    }
  }
  const app=readFileSync(new URL('../skills/rinancommons-song/room/app.js',import.meta.url),'utf8');
  for (const control of ['pointLesson','writeVariant','showRhyme','compareNote']) assert.ok(app.includes(control));
  assert.ok(section.includes('data-word="沓沓仔"')&&section.includes('data-word="tn̂g"'));
});
test('song practice shares the MOE Rinan recording and tracks both four-line choruses', () => {
  const app=readFileSync(new URL('../skills/rinancommons-song/room/app.js',import.meta.url),'utf8');
  const story=readFileSync(path.join(root,'song/index.html'),'utf8');
  assert.ok(app.includes("id:20716,han:'日南',roman:'Ji̍t-lâm',path:'3A/ZH/207161.mp3'"));
  assert.ok(app.includes('voiceURL(id,kind)')&&app.includes('voiceURL(id)'));
  assert.ok(app.includes('cues.text!==lyricText()'));
  assert.ok(app.includes("setAttribute('aria-current','true')"));
  assert.equal((story.match(/class="playAll"/g)||[]).length,2);
  const books=JSON.parse(story.match(/const books=(.+);/)[1]);
  const beats=JSON.parse(story.match(/const beats=(.+);/)[1]);
  for(const [song,offset,total] of [['train',8,41],['sit',6,33]]){
    const lines=books[song].slice(offset,offset+4);
    const timings=beats[song].slice(offset,offset+4);
    assert.equal(timings.flat().length,total);
    const words=lines.map(x=>x[2].replaceAll('　','')).join('');
    assert.equal(Array.from(words).length,total);
    if(song==='train'){
      const indices=Array.from(words.matchAll(/日南/g),m=>m.index);
      assert.deepEqual(indices,[2,23]);
      assert.deepEqual(indices.map(i=>timings.flat().slice(i,i+2)),[[42130,42350],[48430,48750]]);
    }
  }
});

test('song MV menu presents the eight chapters with all 41 timed frames and linked examples',()=>{
  const page=readFileSync(path.join(root,'song/index.html'),'utf8');
  for(const marker of ['href="#mv"','href="#mv-process"','id="mvNotes"','id="mvBoard"','id="mvStory"','id="mvSeek"','id="mvSteps"','id="mvChapter"','audio.src=src.sit']){
    assert.ok(page.includes(marker),marker);
  }
  const {shots,chapters}=JSON.parse(page.match(/<script id="mvData" type="application\/json">(.+?)<\/script>/)[1]);
  assert.equal(chapters.length,8);
  assert.deepEqual(chapters.map((_,i)=>shots.filter(s=>s.chapter===i+1).length),[5,7,4,6,8,5,3,3]);
  assert.equal(shots.length,41);
  assert.equal(shots[0].cs,0);
  const frames=new Set();
  for(const [i,s] of shots.entries()){
    assert.equal(s.n,String(i+1).padStart(2,'0'));
    assert.ok(s.caption && s.kind && s.transition);
    const [m,t]=s.time.split(':').map(Number);
    assert.equal(s.cs,Math.round((60*m+t)*100));
    const end=shots[i+1]?.cs??17116;
    assert.ok(end>s.cs&&Math.abs(end-s.cs-Math.round(100*s.duration))<=1,s.n);
    const data=readFileSync(path.join(root,'song/mv5',s.n+'.jpg'));
    assert.equal(data.readUInt16BE(0),0xffd8);
    frames.add(createHash('sha256').update(data).digest('hex'));
  }
  assert.equal(frames.size,41);
  const examples=[...page.matchAll(/data-examples="([0-9 ]+)"/g)].map(m=>m[1].split(' ').map(Number));
  assert.ok(examples.some(g=>g.includes(13)&&g.includes(33)));
  assert.ok(examples.flat().every(n=>shots[n-1]));
});

test('song notes preserve the complete Suno fields and the original repeated lyrics of both masters',()=>{
  const html=readFileSync(path.join(root,'song/index.html'),'utf8');
  const prompts=JSON.parse(html.match(/<script id="sunoData" type="application\/json">(.+?)<\/script>/)[1]);
  const nav=html.split('<div class="songNav">')[1].split('</div>')[0];
  for(const key of ['#making','#suno','#mv'])assert.ok(nav.includes('href="'+key+'"'));
  assert.ok(html.includes('href="#suno-sit"'));
  for(const field of ['title','styles','exclude','lyrics','all'])assert.ok(html.includes('data-copy-prompt="'+field+'"'));
  const masterHashes={
    train:'b40ff99892f02060b2cfae61df57dd145365333dd7df352644b62803d6258bf2',
    sit:'1599f16cc175d74a42695b39899003e6e3a7450a96043cdbdc7d2fa3d0a8c2da'
  };
  for(const [key,count] of [['train',48],['sit',22]]){
    const {title,styles,exclude,lyrics}=prompts[key];
    assert.equal(createHash('sha256').update([title,styles,exclude,lyrics].join('\n')).digest('hex'),masterHashes[key]);
    assert.equal(lyrics.split('\n').filter(s=>s&&!s.startsWith('[')).length,count);
    assert.doesNotMatch(JSON.stringify(prompts[key]),/https?:|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i);
  }
  assert.deepEqual(prompts.train.controls,{style_influence:.85,weirdness:.25});
  assert.deepEqual(prompts.sit.controls,{audio_influence:.88,style_influence:.83,variety:0,weirdness:.12});
  assert.ok(prompts.sit.cover.includes('第一版 A'));
  assert.equal(prompts.sit.lyrics.split('咱慢慢坐').length-1,2);
  assert.equal(prompts.sit.lyrics.split('有閒閣來坐').length-1,2);
});
