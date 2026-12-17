import {createRequire} from 'node:module';
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const require=createRequire(path.join(process.env.MOBILE_PLAYWRIGHT_ROOT||process.cwd(),'package.json'));
const {chromium,devices}=require('playwright');
const base='https://www.rinancommons.com';
const folder='mobile-audit-output';mkdirSync(folder,{recursive:true});
let chrome;
try{chrome=execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim()}catch{}
const browser=await chromium.launch({headless:true,...(chrome&&existsSync(chrome)?{executablePath:chrome}:{}),args:['--no-sandbox']});
const results=[];
for(const width of [320,390,768,1440]){
 const context=await browser.newContext({
  ...(width<=768?devices['iPhone 13']:{}),deviceScaleFactor:1,viewport:{width,height:width>768?900:844},locale:'zh-TW',reducedMotion:'reduce'
 });
 await context.route(/google-analytics\.com|googletagmanager\.com|connect\.facebook\.net|\/_vercel\/(?:insights|speed-insights)/,r=>r.abort());
 const page=await context.newPage();const result={width,errors:[]};
 page.on('pageerror',e=>result.errors.push(e.message.slice(0,150)));
 try{
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:30000});
  const cta=page.getByRole('link',{name:'開啟完整九里地圖',exact:true});
  await cta.waitFor({timeout:10000});
  await page.evaluate(()=>document.fonts.ready);
  result.layout=await cta.evaluate(e=>{
    const box=q=>q.getBoundingClientRect(),r=box(e),panel=box(e.closest('.map-action-panel')),preview=box(document.querySelector('.map-workspace'));
    return {w:Math.round(r.width),h:Math.round(r.height),left:Math.round(r.left-panel.left),inside:r.right<=panel.right&&r.left>=panel.left,beforePreview:r.bottom<preview.top,scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,background:getComputedStyle(e).backgroundColor,href:e.getAttribute('href')};
  });
  await page.locator('.map-intro').screenshot({path:path.join(folder,width+'-cta.png')});
  await cta.click();
  await page.waitForURL(url=>/^\/explore\/?$/.test(url.pathname),{waitUntil:'domcontentloaded',timeout:12000});
  result.linked=/^\/explore\/?$/.test(new URL(page.url()).pathname);
  const frame=page.frameLocator('iframe.rinan-map-frame');
  await frame.locator('.directory[aria-busy=false]').waitFor({timeout:15000});
  const station=frame.locator('#directory-results button.card-title').filter({hasText:'日南稻站 Rinan Commons'}).first();
  await station.click({timeout:9000});
  const nav=frame.locator('#selected-detail a[data-kind="visit"]').first();
  await nav.waitFor({timeout:8000});
  result.navigation={label:await nav.innerText(),href:await nav.getAttribute('href')};
  result.pass=result.layout.h>=48&&result.layout.left<=30&&result.layout.inside&&result.layout.beforePreview&&result.layout.scroll<=result.layout.client+2&&result.linked&&Boolean(result.navigation.href)&&result.errors.length===0;
 }catch(error){result.error=String(error).slice(0,250);result.pass=false;}
 results.push(result);console.log('MAP_CTA '+JSON.stringify(result));await context.close();
}
await browser.close();writeFileSync(path.join(folder,'map-cta-results.json'),JSON.stringify(results,null,2));console.log('MAP_CTA_TOTAL '+JSON.stringify({passed:results.filter(r=>r.pass).length,total:results.length}));if(results.some(r=>!r.pass))process.exitCode=1;
