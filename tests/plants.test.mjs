import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import sharp from 'sharp';
const plants=JSON.parse(readFileSync('app/plants/assets.json','utf8'));
test('six plants expose all thirty growth states and both close-up qualities',()=>{
 assert.equal(plants.length,6);assert.equal(new Set(plants.map(p=>p.id)).size,6);
 for(const p of plants){assert.equal(p.stages.length,5);assert.ok(p.photos.length>=4);for(const photo of p.photos){assert.match(photo.source,/^https:\/\/commons.wikimedia.org\//);assert.ok(photo.author&&photo.license&&photo.licenseUrl);}}
});
test('all 42 GLBs are self-contained compressed assets within per-request budgets',()=>{
 let count=0;
 for(const p of plants)for(const [quality,a] of [['balanced',p.organ],['detail',p.detail],...p.stages.map(a=>['balanced',a])]){
  const b=readFileSync('public/plants/'+a.file);assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);assert.equal(a.bytes,b.length);
  assert.ok(b.length<(quality==='detail'?6.2:3.5)*1048576,a.file);
  const d=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));assert.ok(d.extensionsRequired.includes('EXT_meshopt_compression'));assert.ok(d.images.every(im=>typeof im.bufferView==='number'&&!im.uri));assert.ok(d.buffers.every(buf=>!buf.uri));count++;
 }
 assert.equal(count,42);
});
test('every state has a small real-model preview for non-WebGL and low-data visits',async()=>{
 for(const p of plants){
  for(const s of p.stages){const file='public/plants/'+s.preview;assert.ok(existsSync(file));const m=await sharp(file).metadata();assert.equal(m.width,720);assert.equal(m.height,720);assert.ok(statSync(file).size<250000);}
  for(const width of [480,960]){const file=`public/plants/previews/${p.id}-${width}.webp`;assert.ok(existsSync(file));const m=await sharp(file).metadata();assert.equal(m.width,width);}
 }
});
test('static page and shared navigation expose a proper standalone plants route',()=>{
 const h=readFileSync('out/plants/index.html','utf8');assert.match(h,/<h1[^>]*>日南植物形態室<\/h1>/);assert.match(h,/植物生長時間軸/);assert.match(h,/type="range"/);assert.match(h,/近看：葉背與放射葉脈/);assert.match(h,/視角與縮放/);assert.match(h,/進階顯示設定/);assert.match(h,/重置視角/);assert.match(h,/植物資料與參考照片/);assert.match(h,/下載素材/);assert.doesNotMatch(h,/<aside[^>]*class="plant-info"/);assert.match(h,/previews\/taro-3\.webp/);assert.match(h,/3D 載入中/);assert.match(h,/看生長動畫/);assert.doesNotMatch(h,/<canvas/);assert.doesNotMatch(h,/<div[^>]*class="plant-stages"/);assert.doesNotMatch(h,/<div[^>]*class="plant-film"/);
 for(const route of ['','about/','explore/','visit/','exhibition/to-and-from/','walk/2026/']){const html=readFileSync(`out/${route}index.html`,'utf8');assert.match(html,/href="\/rinan-commons\/plants\/"/);}
});

test('progressive assets and original vector downloads are complete',()=>{
 for(const p of plants){for(const a of [...p.stages,p.organ]){const b=readFileSync('public/plants/'+a.lite.file);assert.equal(b.length,a.lite.bytes);assert.equal(b.toString('ascii',0,4),'glTF');assert.ok(b.length<a.bytes);}for(let i=1;i<=5;i++){const svg=readFileSync(`public/plants/svg/${p.id}_${String(i).padStart(2,'0')}.svg`,'utf8');assert.match(svg,/<svg/);assert.doesNotMatch(svg,/<script/);}}
 const queue=JSON.parse(readFileSync('app/plants/preload.json','utf8'));assert.equal(queue.length,6);assert.ok(queue.reduce((n,p)=>n+statSync('public/plants/'+p).size,0)<1500000);
});

test('all thirty playback frames are real lightweight vectors',()=>{
 let total=0;for(const p of plants)for(let i=1;i<=5;i++){const s=readFileSync(`public/plants/frames/${p.id}_${String(i).padStart(2,'0')}.svg`,'utf8');assert.match(s,/<path/);assert.doesNotMatch(s,/<image|<script|data:image|foreignObject/);assert.ok(Buffer.byteLength(s)<180000);total+=Buffer.byteLength(s);}assert.ok(total<2200000);
});

test('plants route prioritises immediate 3D with optional independent film and accessible stage slider',()=>{
 const source=readFileSync('app/plants/plant-explorer.tsx','utf8');
 const css=readFileSync('app/plants/plants.css','utf8');
 assert.match(source,/\[active,setActive\]=useState\(false\)/);
 assert.match(source,/\[playing,setPlaying\]=useState\(false\)/);
 assert.match(source,/FILM_DURATION=12000/);
 assert.match(source,/setActive\(true\);setStatus\('loading'\)/);
 assert.match(source,/loadedKey===key/);
 assert.match(source,/plant-optional-film/);
 assert.match(source,/if\(!playing\|\|!filmOpen\)return/);
 assert.doesNotMatch(source,/setAutoFilm|autoFilm|動畫結束或暫停後即可操作 3D/);
 assert.match(source,/aria-valuetext/);
 assert.match(source,/observation\.details\[onStage\]/);
 assert.match(source,/const onStage=stage/);
 assert.match(source,/const downloadAsset=asset/);
 assert.match(source,/const ready=active&&loadedKey===key/);
 assert.match(source,/prefers-reduced-motion: reduce/);
 assert.match(source,/aria-pressed/);
 assert.match(source,/type="range"/);
 assert.match(source,/暫停生長動畫/);
 assert.match(source,/filmPreparing/);
 assert.match(source,/plant_model_ready/);
 assert.match(source,/plant-extra/);
 assert.doesNotMatch(source,/className="plant-reference-thumb"/);
 assert.match(source,/references&&/);
 assert.match(css,/plant-workbench \{ display:grid/);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(source,/plant-observation-panel/);
 assert.match(source,/plant-view-angles/);
 assert.match(source,/plant-mouse-hint/);
 assert.match(css,/plant-visual-column \{ position:sticky/);
 assert.match(css,/@media\(min-width:901px\)/);
 assert.ok(source.indexOf('className="plant-observation-panel"')<source.indexOf('className="plant-extra"'));
 assert.match(css,/min-height: 44px/);
 assert.match(css,/prefers-reduced-motion: reduce/);
});
