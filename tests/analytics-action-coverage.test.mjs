import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const books=read('public/books/app.js'),maps=read('public/maps/map.js'),plants=read('app/plants/plant-explorer.tsx');
const talk=read('public/rinan-talk/index.html');
function declaration(source,name){
 const ast=ts.createSourceFile('source.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let result;
 function visit(node){
  if(ts.isFunctionDeclaration(node)&&node.name?.text===name)result=node.getText(ast);
  if(ts.isVariableDeclaration(node)&&node.name.getText(ast)===name)result='const '+node.getText(ast)+';';
  ts.forEachChild(node,visit);
 }
 visit(ast);assert.ok(result,'production declaration '+name);return result;
}
const js=source=>ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
class Events{
 constructor(){this.listeners=new Map();this.children=[];this.dataset={};this.style={};this.classList={add(){},remove(){},toggle(){}};}
 addEventListener(type,fn){this.listeners.set(type,[...(this.listeners.get(type)||[]),fn]);}
 removeEventListener(type,fn){this.listeners.set(type,(this.listeners.get(type)||[]).filter(item=>item!==fn));}
 emit(type,event={}){for(const fn of this.listeners.get(type)||[])fn({target:this,isTrusted:true,...event});}
 append(...children){this.children.push(...children);}
 setAttribute(){}
 focus(){}
 scrollIntoView(){}
 querySelectorAll(){return [];}
 showModal(){this.open=true;}
 close(){this.open=false;}
}
function clock(){
 let now=1000,id=0;const jobs=new Map();
 return {
  Date:{now:()=>now},setTimeout(fn,delay){jobs.set(++id,{at:now+delay,fn});return id;},clearTimeout(id){jobs.delete(id);},
  advance(ms){const end=now+ms;for(;;){const next=[...jobs].filter(([,job])=>job.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;jobs.delete(next[0]);now=next[1].at;next[1].fn();}now=end;},
 };
}
function bookHarness(){
 const events=[],nodes=new Map(),random=new Events(),items=[{id:'book-001'},{id:'book-002'}];
 const $=id=>{if(!nodes.has(id))nodes.set(id,new Events());return nodes.get(id);};
 const context=vm.createContext({$,window:{RinanAnalytics:{track:(...args)=>events.push(args)}},
  document:{activeElement:null,body:{style:{}},querySelectorAll:()=>[random]},history:{replaceState(){}},
  location:{pathname:'/books/',search:'',hash:''},Math:Object.assign(Object.create(Math),{random:()=>.99}),
  catalogBooks:()=>items,detailMarkup:()=>'',applyFilters(){},render(){},reset(){},currentList:()=>items});
 vm.runInContext("let topic='',statusFilter='available',shown=12,lastFocus=null,openedBookId=null;const PAGE_SIZE=12;"+
  ['TOPIC_ACTIONS','bookId','canonicalBookId','openBook','closeBook','readHash'].map(name=>declaration(books,name)).join('\n')+
  books.slice(books.indexOf("$('books').addEventListener('click'"),books.indexOf("document.addEventListener('click',event=>")),context);
 return {context,$,events,random};
}

test('book list, random selection and hash opening share one successful open event',()=>{
 const h=bookHarness();
 h.$('books').emit('click',{target:{closest:()=>({dataset:{book:'book-001'}})}});
 assert.deepEqual(h.events,[['book_open','book-001']]);
 h.$('books').emit('click',{target:{closest:()=>({dataset:{book:'book-001'}})}});
 assert.equal(h.events.length,1,'already open book does not duplicate');
 h.random.emit('click');
 h.context.location.hash='#book-001';h.context.readHash();h.context.readHash();
 h.context.openBook('book-999');
 assert.deepEqual(h.events,[['book_open','book-001'],['book_open','book-002'],['book_open','book-001']]);
 h.$('detail').close();h.context.openBook('book-001');assert.equal(h.events.length,4,'reopening is a new action');
});

test('book filters emit fixed category and status codes, never arbitrary text',()=>{
 const h=bookHarness();
 h.$('topic-select').value='學習方法';h.$('topic-select').emit('change');h.$('topic-select').emit('change');
 h.$('status-filter').value='borrowed';h.$('status-filter').emit('change');
 h.$('status-filter').value='private@example.invalid';h.$('status-filter').emit('change');
 h.context.chooseTopic('private@example.invalid');
 assert.deepEqual(h.events,[['book_filter','topic-learning'],['book_filter','status-borrowed'],['book_filter','topic-other']]);
});

function mapHarness(){
 const time=clock(),events=[],nodes=new Map();
 const $=id=>{if(!nodes.has(id))nodes.set(id,new Events());return nodes.get(id);};
 const window=new Events();window.RinanAnalytics={track:(...args)=>events.push(args)};
 class MapFixture extends Events{
  constructor(){super();this.wheelEnabled=false;this.scrollWheelZoom={enabled:()=>this.wheelEnabled,enable:()=>{this.wheelEnabled=true;},disable:()=>{this.wheelEnabled=false;}};for(const name of ['touchZoom','doubleClickZoom','keyboard'])this[name]={enabled:()=>true};}
  getContainer(){return $('map');}
  on(types,fn){for(const type of types.split(' '))this.addEventListener(type,fn);return this;}
  once(type,fn){this.addEventListener(type,fn);return this;}
  removeLayer(){}
  fitBounds(){this.emit('movestart');this.emit('zoomstart');this.emit('zoomend');this.emit('moveend');}
 }
 class Layer extends Events{
  on(type,fn){this.addEventListener(type,fn);return this;}
  addTo(){return this;}
  bindPopup(){return this;}
  getBounds(){return [];}
  openPopup(){return this;}
  setStyle(){}
 }
 const map=new MapFixture(),polygons=[];
 const L={map:()=>map,tileLayer:()=>new Layer(),featureGroup:()=>new Layer(),polygon:()=>{const layer=new Layer();polygons.push(layer);return layer;}};
 window.L=L;
 const context=vm.createContext({...time,$,window,L,document:{createElement:()=>new Events(),querySelector:()=>new Events()},
  reduced:false,ready:true,clearStatus(){},resetBounds:()=>map.fitBounds(),reportHeight(){},cancelPendingSearch(){},render(){},writeURL(){},reportState(){},
  categories:{place:'地方據點',food:'美食店家',select:'地方選物',story:'人物故事'},state:{category:'all',area:'all',page:1},
  map,outer:null,markerLayer:null,activeTiles:null,street:null,satellite:null,villages:[],boundaryLoaded:false,tileFailureShown:false});
 vm.runInContext(['el','button','installMovementTracking','initializeMap'].map(name=>declaration(maps,name)).join('\n'),context);
 context.initializeMap({li:[{name:'Village label never sent',color:'#abc',latlngs:[[24,120]]}],outer:[[24,120]]});
 const start=maps.indexOf("for(const key of ['category','area'])");
 const end=maps.indexOf("$('controls').addEventListener('toggle',reportHeight);",start);
 vm.runInContext(maps.slice(start,end),context);
 return {...time,context,$,events,map,window,polygons};
}

test('map initialization and automatic fitBounds do not count as user gestures',()=>{
 const h=mapHarness();h.map.fitBounds();h.map.emit('dragstart');h.map.emit('moveend');h.advance(1500);
 assert.deepEqual(h.events,[]);
 h.$('map').emit('wheel',{isTrusted:false});h.map.fitBounds();h.advance(1500);assert.deepEqual(h.events,[]);
});

test('map drag and repeated wheel zooms produce one event per settled gesture',()=>{
 const h=mapHarness();
 h.$('map').emit('pointerdown',{pointerId:1});h.map.emit('dragstart');h.map.emit('movestart');h.map.emit('moveend');h.window.emit('pointerup',{pointerId:1});
 h.advance(249);assert.equal(h.events.length,0);h.advance(1);assert.deepEqual(h.events,[['map_view','gesture-pan']]);
 h.$('map').emit('wheel');h.map.fitBounds();h.advance(250);assert.equal(h.events.length,1,'disabled wheel cannot authorize a zoom event');
 h.map.scrollWheelZoom.enable();
 for(let n=0;n<3;n++){h.$('map').emit('wheel');h.map.fitBounds();h.advance(100);}
 h.advance(150);assert.deepEqual(h.events,[['map_view','gesture-pan'],['map_view','gesture-zoom']]);
 h.map.fitBounds();h.advance(1500);assert.equal(h.events.length,2,'later automatic movement is not a second event');
});

test('map keyboard and pinch events require actual movement and retain no input or coordinates',()=>{
 const h=mapHarness();
 h.$('map').emit('keydown',{key:'ArrowLeft'});h.map.emit('movestart');h.map.emit('moveend');h.advance(250);
 h.$('map').emit('pointerdown',{pointerId:1});h.$('map').emit('pointerdown',{pointerId:2});h.map.fitBounds();h.advance(250);
 assert.deepEqual(h.events,[['map_view','gesture-pan'],['map_view','gesture-zoom']]);
});

test('map settings report committed safe states and village actions without labels or coordinates',()=>{
 const h=mapHarness();
 h.$('opacity').value='45';h.$('opacity').emit('input');h.$('opacity').emit('input');assert.equal(h.events.length,0);
 h.$('opacity').emit('change');h.$('wheel').checked=true;h.$('wheel').emit('change');
 h.$('category').value='food';h.$('category').emit('change');h.$('category').emit('change');
 h.$('area').value='private@example.invalid';h.$('area').emit('change');
 const [checkbox,,focus]=h.$('villages').children[0].children;
 checkbox.checked=false;checkbox.emit('change');h.polygons[0].emit('click');focus.emit('click');h.$('satellite').emit('click');h.advance(1500);
 assert.deepEqual(h.events,[['map_filter','opacity-45'],['map_toggle','wheel-on'],['map_filter','category-food'],['map_filter','village-1-off'],['map_view','village-1-select'],['map_view','village-1-focus'],['map_view','basemap-satellite']]);
});

test('plant wheel bursts and pinches need real zoom changes and summarize only once',()=>{
 const time=clock(),events=[],context=vm.createContext({...time});
 vm.runInContext(js(declaration(plants,'createZoomGestureTracker')),context);
 const tracker=context.createZoomGestureTracker(1,kind=>events.push(kind));
 tracker.change(1.5);time.advance(500);assert.deepEqual(events,[],'programmatic view changes are ignored');
 tracker.start('wheel');time.advance(300);assert.deepEqual(events,[],'wheel at a zoom limit is not a changed view');
 tracker.start('wheel');tracker.change(1.6);time.advance(100);tracker.start('wheel');tracker.change(1.7);
 time.advance(239);assert.deepEqual(events,[]);time.advance(1);assert.deepEqual(events,['wheel']);
 tracker.start('pinch');tracker.change(1.8);tracker.change(2);time.advance(500);assert.deepEqual(events,['wheel']);
 tracker.end('pinch');tracker.end('pinch');assert.deepEqual(events,['wheel','pinch']);
 tracker.start('wheel');tracker.change(2.1);tracker.cancel();time.advance(500);assert.equal(events.length,2,'unmounted model cannot report a stale gesture');
});

test('plant quality accepts only available fixed enum values',()=>{
 const events=[];const context=vm.createContext({quality:'auto',mode:'whole',setQuality(value){context.quality=value;},setZoomed(){},trackInteraction:(...args)=>events.push(args)});
 vm.runInContext(js(declaration(plants,'selectQuality')),context);
 context.selectQuality('balanced');context.selectQuality('balanced');context.selectQuality('detail');context.selectQuality('private@example.invalid');
 context.mode='macro';context.selectQuality('detail');
 assert.deepEqual(events,[['plant_controls','quality-balanced'],['plant_controls','quality-detail']]);
});

test('plant display buttons report their new on/off state',()=>{
 const ast=ts.createSourceFile('plant.tsx',plants,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),handlers=new Map();
 function visit(node){
  if(ts.isJsxOpeningElement(node)){
   const attrs=node.attributes.properties;
   const pressed=attrs.find(attr=>attr.name?.text==='aria-pressed')?.initializer?.expression;
   const click=attrs.find(attr=>attr.name?.text==='onClick')?.initializer?.expression;
   if(pressed&&click)handlers.set(pressed.getText(ast),click.getText(ast));
  }
  ts.forEachChild(node,visit);
 }
 visit(ast);
 for(const [state,setter,target] of [['dark','setDark','dark'],['wire','setWire','wire'],['backlit','setBacklit','backlight'],['rotating','setRotating','rotate']]){
  let nextState;
  const events=[],context=vm.createContext({[state]:false,[setter](value){nextState=value;},trackInteraction:(...args)=>events.push(args)});
  const handler=vm.runInContext(js('('+handlers.get(state)+')'),context);
  handler();context[state]=nextState;handler();
  assert.deepEqual(events,[['plant_controls',target+'-on'],['plant_controls',target+'-off']]);
 }
});

test('PNG analytics requires successful creation, not merely a button press',async()=>{
 for(const succeeds of [true,false]){
  const events=[];const context=vm.createContext({viewer:{current:{snapshot:async()=>succeeds?{}:null}},plant:{id:'taro'},setSnapshotting(){},setSnapshotMessage(){},
   URL:{createObjectURL:()=> 'blob:private-test',revokeObjectURL(){}},document:{createElement:()=>({click(){}})},setTimeout(){},trackInteraction:(...args)=>events.push(args)});
  vm.runInContext(js(declaration(plants,'snapshot')),context);await context.snapshot();
  assert.deepEqual(events,succeeds?[['plant_download','png:taro']]:[]);
 }
});

test('talk next/previous and same-slide navigation distinguish steps without duplicate slide events',()=>{
 const events=[],slide=()=>({classList:{toggle(){},add(){},remove(){}},style:{removeProperty(){}}});
 const context=vm.createContext({cur:0,step:0,t0:null,moving:0,slides:[slide(),slide()],steps:()=>2,id:i=>String(i),HOOK:{},render(){},setTimeout(){},window:{RinanAnalytics:{track:(...args)=>events.push(args)}}});
 vm.runInContext(talk.slice(talk.indexOf('function setStep(value)'),talk.indexOf('/* ---- clock ---- */')),context);
 context.next();context.next();context.next();context.prev();context.prev();context.go(0,1);context.go(0,0);
 assert.deepEqual(events,[['talk_navigation','slide-1-step-1'],['talk_navigation','slide-1-step-2'],['talk_navigation','slide-2'],['talk_navigation','slide-1'],['talk_navigation','slide-1-step-1'],['talk_navigation','slide-1-step-0']]);
});
