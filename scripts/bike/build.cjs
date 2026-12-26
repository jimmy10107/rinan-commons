const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path')
const dir=path.resolve(process.cwd(),'public/bike')
const write=(name,body)=>{let f=path.join(dir,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,body)}
const core=z.gunzipSync(Buffer.concat([0,1].map(i=>fs.readFileSync(path.resolve(process.cwd(),'scripts/bike/core-0'+i+'.bin'))))).toString()
const between=(a,b)=>core.split(a)[1].split(b)[0]
const feeds=Object.fromEntries(JSON.parse(between('const feedMap=Object.fromEntries(','.map(x=>[x.id,x])')).map(x=>[x.id,x]))
const routes=JSON.parse(between('const routes=',',grid='))
const grid=JSON.parse(between(',grid=',',original='))
const accidents=JSON.parse(between('originalPoints=','\n')).flat()
const annual=JSON.parse(between('const annual=',', hrIndex='))
const refs=JSON.parse(between('const refs=',',handbook='))
write('research.json',JSON.stringify({annual,refs}))
write('terrain.json',JSON.stringify(grid))
{
 const source=core.slice(core.indexOf('function bikeRoute('),core.indexOf('const feedMap='))
 if(!source.startsWith('function bikeRoute(')||source.length>10000) throw Error('Routing engine changed')
 write('ways-1224.js',"let graph;\n"+source+"\nexport function prepare(g){ setupRoads5(g);return bikeRoute }")
 const points={}
 for(const id of ['wc','shop','local','rail','bus','bike','works','alerts','flood','aed','vd']){
   points[id]=feeds[id].items.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.label&&!/伯公|接洽|待核|候選|稻站補給/.test(p.label)
     &&(id!=='local'||/公廁|公園|車站|派出所|郵局|活動中心|分隊/.test(p.label)))
   .map(p=>[p.x,p.y,p.label,id==='shop'?p.detail.split('・')[0]:p.at||''])
 }
 write('points-1224.json',JSON.stringify(points))
}
const slugs='taibai xingfu songbo xiqi huoyan tieshan climb east west canal'.split(' ')
const notes=['從舊大安溪橋繞進太白田野，經東明國小回站。平交道前請停看聽。','經日南國小到幸福公園，轉入田間小路前留意路寬和通行標示。','沿大安溪往松柏漁港看海，回程經工業區，留意轉彎的大車。','從西岐國小出發，沿船頭埔海堤到漁港。雨後注意濕滑。','經藺草文化館到火炎山遊樂區入口，請勿騎入保留區或步道。','從日南跨橋騎向鐵砧山腳，會經台 1 線，過橋前先確認通行方式。','從成功路上坡到遊客中心，下坡彎道注意行人和來車。','沿北堤東路看河岸，經東明國小回站，交會處留意車流。','從北堤入口向西折返，先確認堤防入口能不能通行。','從龍泉社區沿水圳到西岐，過窄橋請留意農機。']
// 騎進臺中暫時下架；改成 true 並移除 next.config.ts 的對應轉址即可恢復。
const TAICHUNG=false
const summaries=[],cityTraces={}
for(const q of routes){
 const [id,name,area,start,end,meters,lines,stops]=q,i=slugs.length&&(/^R/.test(id)?Number(id.slice(1))-1:-1)
 const slug=slugs[i]||'tc-'+id
 const safe=q.slice(0,7)
 safe[1]=name.replace(/.*地區自行車道\((.+)\)/,'$1').replace(/自行車道建置工程|人行道暨自行車道新建工程/g,'自行車道').replace(/地區自行車道\((.+)\)/,'$1')
 safe[1]=safe[1].replace(/建置工程$/,'').replace('環河-新增中','環河路線（尚在整理）')
 safe[7]=(stops||[]).filter(s=>s.name&&!/伯公|接洽|待核|候選/.test(s.name)).map(({name,coordinate,at_m})=>({name:name.replace(/節點|參考點/g,''),coordinate,at_m}))
 const pts=lines.flat(),xy=k=>pts.map(p=>p[k]),minX=Math.min(...xy(0)),maxX=Math.max(...xy(0)),minY=Math.min(...xy(1)),maxY=Math.max(...xy(1))
 const alerts=accidents.filter(([x,y])=>x>=minX-.0005&&x<=maxX+.0005&&y>=minY-.0005&&y<=maxY+.0005&&lines.some(line=>line.some(([a,b],j)=>{
 if(!j)return false
 const dx=(line[j-1][0]-a)*101500,dy=(line[j-1][1]-b)*111200,u=(x-a)*101500,v=(y-b)*111200,t=Math.min(1,Math.max(0,(dx*u+dy*v)/(dx*dx+dy*dy||1)))
 return Math.hypot(u-dx*t,v-dy*t)<=30
 }))).map(a=>a.slice(0,2))
 const scale=92/Math.max((maxX-minX)*.916,maxY-minY,.00001)
 const sketch=lines.map(l=>l.filter((p,j)=>j%Math.ceil(l.length/80)===0||j===l.length-1).map(([x,y])=>[Math.round(50+(x-(minX+maxX)/2)*.916*scale),Math.round(50-(y-(minY+maxY)/2)*scale)]))
 const info={id,name:safe[1],slug,local:i>=0,start,end,meters:+meters,areas:area.split(/[,、]/).filter(Boolean).map(a=>a==='日南周邊'?'大甲區':a.replace(/區$/,'')+'區'),note:notes[i]||[start,end].filter(Boolean).join(' 到 ')||area,sketch}
 if(/伯公|接洽|待核|候選/.test(JSON.stringify([info,safe])))throw Error('Check '+id)
 if(!info.local){
   const segmentMeters=lines.map(line=>Math.round(line.slice(1).reduce((m,p,j)=>m+Math.hypot((p[0]-line[j][0])*101500,(p[1]-line[j][1])*111200),0)))
   info.parts=segmentMeters
   info.measured=segmentMeters.reduce((a,b)=>a+b,0)
   info.differs=Math.abs(info.measured-info.meters)>.2*info.meters
   cityTraces[slug]=lines.map(l=>l.filter((p,j)=>j%Math.ceil(l.length/110)===0||j===l.length-1).map(([x,y])=>[x,y]))
 }
 summaries.push(info)
 if(info.local||TAICHUNG)write('paths/'+slug+'.json',JSON.stringify({q:safe,alerts}))
}
if(Object.keys(cityTraces).length!==104||summaries.length!==114)throw Error('Unexpected route catalog, review scope before publishing')
const published=summaries.filter(r=>r.local||TAICHUNG)
if(TAICHUNG)write('city-traces.json',JSON.stringify(cityTraces))
write('catalog.json',JSON.stringify(published))
// Render share previews without requiring a browser, fonts or a remote image service.
function thumb(info){
 const w=800,h=420,stride=w*3+1,raw=Buffer.alloc(stride*h)
 function dot(x,y,r,c){for(let b=y-r;b<=y+r;b++)for(let a=x-r;a<=x+r;a++)if((a-x)**2+(b-y)**2<=r*r)raw.writeUIntBE(c,b*stride+1+3*a,3)}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.writeUIntBE((x+y)%64===0||((x-y)%64===0)?0x264b41:0x183e35,y*stride+1+x*3,3)
 for(const line of info.sketch)line.forEach(([x,y],i)=>{if(!i)return;let [a,b]=line[i-1];for(let j=0;j<=120;j++)dot(Math.round(220+3.6*(a+(x-a)*j/120)),Math.round(30+3.6*(b+(y-b)*j/120)),5,0xe3bb68)})
 const [a,b]=info.sketch[0][0];dot(Math.round(220+3.6*a),Math.round(30+3.6*b),12,0xffffff)
 const num=n=>{let b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
 const chunk=(t,b)=>{let v=Buffer.concat([Buffer.from(t),b]);return Buffer.concat([num(b.length),v,num(z.crc32(v))])}
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([num(w),num(h),Buffer.from([8,2,0,0,0])])),chunk('IDAT',z.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
let shell=fs.readFileSync(path.resolve(process.cwd(),'scripts/bike/shell.html'),'utf8')
if(!TAICHUNG)shell=shell.replace(/<div class="regions"[\s\S]*?<\/div>/,'').replace('　<a href="/bike/tools/">臺中騎乘工具</a>','')
// 火炎山模擬騎乘暫時下架，恢復時刪除下一行。
shell=shell.replace('　<a href="/bike/r05/">火炎山模擬騎乘</a>','')
function page(key,title,info){
 const city=key==='taichung'||info?.local===false
 const desc=key==='taichung'?'從地圖找臺中 104 條自行車路線，依地區、里程與可用時間挑選，查沿途設施和風雨，或自己規劃走法。':info?info.note+'　'+(info.meters/1000).toFixed(1)+' 公里。':'從日南出發，挑一條騎得完的路。看地圖、查風雨、約朋友。'
 const url='https://www.rinancommons.com/bike'+(key?'/'+key:'')
 const img=info?'/bike/thumb/'+info.slug+'.png':'/images/commons-exterior-1200.webp'
 const indexable=!['invite','mine','lab'].includes(key)&&!key.endsWith('/ready')&&!key.endsWith('/done')
 const schema={'@context':'https://schema.org','@type':'WebPage',name:title,description:desc,url,inLanguage:'zh-Hant-TW',isPartOf:{'@type':'WebSite','@id':'https://www.rinancommons.com/#website',name:'日南稻站 Rinan Commons',url:'https://www.rinancommons.com/'}}
 const meta='<title>'+esc(title)+'</title><meta name="description" content="'+esc(desc)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:image" content="https://www.rinancommons.com'+img+'"><link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'">'+(!indexable?'<meta name="robots" content="noindex, nofollow">':'<meta name="robots" content="index, follow">')+(indexable?'<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>':'')
 const fallback=!key?'<section aria-label="日南十條單車路線文字總覽"><h2>日南十條單車路線</h2><p>里程來自既有路線資料，未全面試騎；詳見 <a href="/guide/#cycling">路線型態及行前注意事項</a>。</p><ul>'+summaries.filter(r=>r.local).map(r=>'<li><a href="/bike/'+r.slug+'">'+esc(r.name)+'</a>・'+(r.meters/1000).toFixed(1)+' 公里：'+esc(r.note)+'</li>').join('')+'</ul></section>':key==='taichung'?'<p>臺中 104 條路線可於互動地圖選擇。<a href="/guide/#cycling">查看日南周邊十條路線文字總覽</a></p>':info?'<p>路線：'+esc(info.name)+'・'+(info.meters/1000).toFixed(1)+' 公里。'+esc(info.note)+'</p>':''
 write(key?key+'/index.html':'index.html',shell.replace('<!--heading-->',esc(title.split('｜')[0])).replace('<!--meta-->',meta+((!key||key==='taichung')?'<script defer src="/analytics/track.js"></script>':'')).replace('<!--summary-->',esc(desc)).replace('<!--route-fallback-->',fallback).replace('<!--area-->',city?'state-city':'state-local'))
}
page('','騎進日南｜日南稻站')
if(TAICHUNG)page('taichung','騎進臺中｜104 條自行車路線・日南稻站')
for(let [k,t] of Object.entries({invite:'約人',mine:'我的騎乘',lab:'單車研究室'}))page(k,t+'｜騎進日南')
for(const info of published){
 write('thumb/'+info.slug+'.png',thumb(info))
 for(const [suffix,t] of [['',''],['/ready','出發前・'],['/done','騎完說一句・']])page(info.slug+suffix,t+info.name+(info.local?'｜騎進日南':'｜騎進臺中'),info)
}
write('services.json',fs.readFileSync(path.resolve(process.cwd(),'scripts/bike/services.json')))
if(TAICHUNG)require('./tools/index.cjs')({core,routes,write,summaries,grid,feeds})
