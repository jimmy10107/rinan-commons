import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const origin = 'https://www.rinancommons.com';
const segment = '/motion2026/theme-song';
const root = resolve('public/motion2026/theme-song');
const types = {'.html':'text/html; charset=utf-8','.mp3':'audio/mpeg','.png':'image/png','.woff':'font/woff'};
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
const sizes=[[320,568],[375,667],[390,844],[430,932],[768,1024],[844,390],[1024,768],[1440,900]];
const problems=[];
try {
 for(const [width,height] of sizes){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<500,deviceScaleFactor:1});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+segment+'**',async route=>{
    const path=new URL(route.request().url()).pathname;
    const name=path.slice(segment.length).replace(/^\//,'')||'index.html';
    if(!['index.html','theme.mp3','rock.mp3','artwork.png','rinan.woff'].includes(name)){await route.abort();return;}
    const bytes=readFileSync(resolve(root,name));
    const range=route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(bytes.length-1,Number(range[2])):bytes.length-1;
    const body=bytes.subarray(start,end+1);
    await route.fulfill({status:range?206:200,contentType:types[extname(name)],headers:{'accept-ranges':'bytes','content-length':String(body.length),...(range?{'content-range':`bytes ${start}-${end}/${bytes.length}`}:{})},body});
  });
  const issue=(label,list)=>{for(const m of list)problems.push(width+'x'+height+' '+label+': '+m)};
  await page.goto(origin+segment);
  await page.evaluate(()=>document.fonts.ready);
  const assess=async (label)=>{
    const result=await page.evaluate(()=>{
      const W=document.documentElement.clientWidth,H=innerHeight, report=[];
      if(document.documentElement.scrollWidth>W+1)report.push('document horizontal overflow '+document.documentElement.scrollWidth+' > '+W);
      const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
      const rect=e=>e.getBoundingClientRect();
      for(const e of document.querySelectorAll('.mast,.hero,.intro,.vinyl,.rail,.chapter,.prose,.deck,.bookbody,.bookhead,.booktools,.bookbar,.promptline,.copybox,pre,.tbl,.choices,.listen,.score,.meter,.chorus,.appendix,footer')){
        if(!visible(e))continue;
        const r=rect(e);if(r.left<-1||r.right>W+1)report.push((e.id||e.className||e.tagName)+' out of viewport '+Math.round(r.left)+'..'+Math.round(r.right));
      }
      const over=(a,b)=>{const x=rect(a),y=rect(b);return Math.min(x.right,y.right)-Math.max(x.left,y.left)>2&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>2};
      for(const group of ['.mast','.actions','.rail','.deck','.bookhead','.booktools','.bookbar','.playtools','.utilities','.modes','.choices']){
        const p=document.querySelector(group);if(!p||!visible(p))continue;
        const elements=[...p.children].filter(visible);
        for(let i=0;i<elements.length;i++)for(let j=i+1;j<elements.length;j++)if(over(elements[i],elements[j]))report.push(group+' direct children overlap: '+(elements[i].id||elements[i].className||elements[i].tagName)+' / '+(elements[j].id||elements[j].className||elements[j].tagName));
      }
      for(const e of document.querySelectorAll('.deck button,.bookbar button,.booktools button,.bookhead button,.rail a,.actions button,.tools button')){
        if(!visible(e))continue;const r=rect(e);
        if(r.width<43.99||r.height<43.99)report.push('small target: '+(e.id||e.getAttribute('aria-label')||e.textContent.trim())+' '+Math.round(r.width)+'x'+Math.round(r.height));
      }
      const dock=rect(document.querySelector('.transport'));
      if(dock.bottom>H+1||dock.top<0)report.push('dock outside viewport');
      return report;
    });
    issue(label,result);
  };
  await assess('cover');
  for(const id of ['words','prompt','log','hear']){
    await page.locator('#nav'+id).click();
    await page.waitForFunction(id=>!document.getElementById(id).hidden,id);
    await assess(id);
    // Expand disclosures to inspect long prompts, the syllable table and original settings.
    await page.evaluate(id=>{document.querySelectorAll('#'+id+' details').forEach(d=>d.open=true)},id);
    await assess(id+' expanded');
    await page.evaluate(id=>{document.querySelectorAll('#'+id+' details').forEach(d=>d.open=false)},id);
  }
  await page.locator('.transport .openbook').click();
  await page.waitForFunction(()=>document.querySelector('#book').open);
  await assess('book');
  await page.locator('#book [data-version="1"]').click();
  assert.equal(await page.locator('#verses button').count(),48);
  assert.equal(await page.locator('#verses button').filter({hasText:'廟堂'}).count(),1);
  await page.locator('#show').click();
  assert.ok(await page.locator('#verses').evaluate(e=>e.classList.contains('blind')));
  await page.locator('#show').click();
  await page.locator('#close').click();
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.locator('#hear .copy').first().click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'主題不是兩分鐘是走傱日南');
  await page.locator('.primary').click();
  await page.waitForFunction(()=>document.querySelector('#a').readyState>=2 && document.querySelector('#a').currentTime>33.65&&!document.querySelector('#a').paused,{},{timeout:12000});
  await page.locator('#slow').click();
  assert.equal(await page.locator('#a').evaluate(e=>e.playbackRate),.8);
  await page.locator('#navprompt').click();
  await page.locator('button[data-song="b"]').click();
  await page.waitForFunction(()=>document.querySelector('#b').readyState>=2&&document.querySelector('#b').currentTime>.05&&!document.querySelector('#b').paused,{},{timeout:12000});
  assert.ok(await page.locator('#a').evaluate(e=>e.paused));
  await page.locator('#toggle').click();
  assert.ok(await page.locator('#b').evaluate(e=>e.paused));
  issue('page errors',errors);
  console.log(`RESPONSIVE ${width}x${height}: interactions finished; ${problems.filter(x=>x.startsWith(width+'x'+height+' ')).length} layout issues`);
  await context.close();
 }
 console.log('LAYOUT REPORT',JSON.stringify(problems,null,2));
 if(problems.length)process.exitCode=1;
}finally{await browser.close();}
