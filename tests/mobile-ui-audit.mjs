/** Read-only responsive audit of public pages. Never submits forms or starts
 * a quiz, checkout, booking, checkout claim, or loan. */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const require = createRequire(path.join(process.env.MOBILE_PLAYWRIGHT_ROOT || process.cwd(), 'package.json'));
const { chromium, devices } = require('playwright');
const root = process.env.MOBILE_AUDIT_URL || 'https://www.rinancommons.com';
const folder = 'mobile-audit-output';
mkdirSync(folder, { recursive: true });
let chrome;
try { chrome = execFileSync('which', ['google-chrome'], { encoding: 'utf8' }).trim(); } catch {}
const browser = await chromium.launch({ headless: true, ...(chrome && existsSync(chrome) ? { executablePath: chrome } : {}), args:['--no-sandbox'] });
const routes = [
  ['home','/'], ['exhibition','/exhibition/to-and-from/'], ['explore','/explore/'],
  ['stories','/stories/'], ['article','/stories/people-chen-long-an/'], ['passport','/passport/'],
  ['about','/about/'], ['visit','/visit/'], ['rental','/rental/'], ['booking','/booking/'],
  ['books','/books/index.html'], ['plants','/plants/'], ['motion','/motion2026/'], ['market','/motion2026/market/'],
  ['booking-sop','/booking/sop/'], ['copyright','/copyright/'],
];
const summary = [];
for (const width of [320, 390, 430, 768]) {
  const ctx = await browser.newContext({
    ...devices['iPhone 13'], viewport: {width,height: width === 768 ? 1024 : 844},
    deviceScaleFactor: 1, locale:'zh-TW', reducedMotion:'reduce',
  });
  // Only public reads and client-side interactions; do not add analytics noise.
  await ctx.route(/google-analytics\.com|googletagmanager\.com|connect\.facebook\.net|\/_vercel\/(?:insights|speed-insights)/, route=>route.abort());
  const pages = width === 390 ? routes : routes.filter(([label])=>['home','exhibition','explore','passport','stories','booking','books'].includes(label));
  for(const [label,route] of pages){
    const page=await ctx.newPage(); const errors=[];
    page.on('pageerror', e=>errors.push(e.message.slice(0,150)));
    const output={width,label,route,errors};
    try{
      const resp=await page.goto(new URL(route,root).href,{waitUntil:'domcontentloaded',timeout:30000});
      output.http=resp?.status();
      await page.waitForLoadState('load',{timeout:10000}).catch(()=>{});
      if(label==='home')await page.locator('#map-viewport svg').waitFor({timeout:8000}).catch(()=>{});
      if(label==='booking')await page.locator('.bk-car-zoom').first().waitFor({timeout:8000}).catch(()=>{});
      await page.evaluate(async()=>{
        await document.fonts.ready;
        const h=document.documentElement;let y=0;
        while(y<h.scrollHeight&&y<22000){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,35));y+=Math.max(420,innerHeight-100)}
        window.scrollTo(0,0);
      });
      // Width + actual computed bounds. Ignore intentionally scrolling
      // containers, fixed overlays and elements not presently rendered.
      const measure=()=> {
        const doc=document.documentElement,w=doc.clientWidth;
        const rect=e=>e.getBoundingClientRect();
        const visible=e=>{const r=rect(e),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
        const name=e=>e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+(typeof e.className==='string'?e.className.trim().split(/\s+/).slice(0,2).join('.'): '');
        const clipped=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement)if(/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX))return true;return false};
        const els=[...document.querySelectorAll('main *,body > .entry-media *')].filter(visible);
        const over=els.filter(e=>{const r=rect(e);return (r.right>w+2||r.left< -2)&&!clipped(e)&&getComputedStyle(e).position!=='fixed'&&e.tagName!=='SVG'&&!e.closest('svg')}).map(e=>({el:name(e),w:Math.round(rect(e).width),left:Math.round(rect(e).left),right:Math.round(rect(e).right)})).slice(0,12);
        const buttons=els.filter(e=>e.matches('button:not([disabled]),summary,select,input[type=button],a.btn,a.solid-link,a.rental-primary')&&!e.closest('[aria-hidden=true]')&&(!e.closest('details:not([open])')||e.matches('details>summary')));
        const small=buttons.filter(e=>{const r=rect(e);return r.width<42||r.height<42}).map(e=>({el:name(e),text:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30),w:Math.round(rect(e).width),h:Math.round(rect(e).height)}));
        const imgs=[...document.images].filter(visible);const failed=imgs.filter(i=>i.complete&&!i.naturalWidth).map(i=>i.getAttribute('src')).slice(0,8);
        const section=label=>[...document.querySelectorAll('.home-experience .wrapper')].map(e=>({section:e.className,x:Math.round(rect(e).left),w:Math.round(rect(e).width),h:Math.round(rect(e).height)}));
        const header=document.querySelector('.site-header');
        return {client:w,scroll:doc.scrollWidth,body:document.body.scrollWidth,overflow:over,small:small.slice(0,16),smallCount:small.length,images:imgs.length,failed,header:header?Math.round(rect(header).height):null,sections:section()};
      };
      output.layout=await page.evaluate(measure);
      if(width===390||label==='home')await page.screenshot({path:path.join(folder,width+'-'+label+'.png'),fullPage:true,timeout:20000}).catch(()=>{});
      if(label==='home'){
        await page.locator('.mobile-menu>summary').click().catch(()=>{});
        output.menu=await page.locator('.mobile-menu').evaluate(e=>({open:e.open,navWidth:e.querySelector('nav')?.getBoundingClientRect().width,navHeight:e.querySelector('nav')?.getBoundingClientRect().height,visibleQuiz:getComputedStyle(document.querySelector('.entry-media')||document.body).display})).catch(()=>null);
        await page.locator('.mobile-menu>summary').click().catch(()=>{});
        await page.locator('[data-stage="passage"]').click().catch(()=>{});
        output.video=await page.locator('#stage-media video').evaluate(v=>({paused:v.paused,controls:v.controls,src:v.currentSrc||v.src,rect:Math.round(v.getBoundingClientRect().width)})).catch(()=>null);
        await page.locator('[data-stage="gallery"]').click().catch(()=>{});
        if(width===390)await page.locator('.stage-frame').screenshot({path:path.join(folder,'390-gallery.png')}).catch(()=>{});
        await page.locator('#village-filter').selectOption({label:'西岐里'}).catch(()=>{});
        await page.locator('.map-filters [data-category="food"]').click().catch(()=>{});
        output.empty=await page.locator('#selected-place').innerText({timeout:3000}).catch(()=>null);
      }
      if(label==='booking'&&await page.locator('.bk-car-zoom').count()){
        await page.locator('.bk-car-zoom').first().click();
        await page.locator('.bk-photo-dialog[open] img').evaluate(async i=>{try{await i.decode()}catch{}});
        output.zoom=await page.locator('.bk-photo-dialog[open]').evaluate(e=>({visible:e.open,image:e.querySelector('img').naturalWidth,w:Math.round(e.getBoundingClientRect().width),h:Math.round(e.getBoundingClientRect().height)}));
        if(width===390)await page.screenshot({path:path.join(folder,'390-booking-zoom.png')});
        await page.getByRole('button',{name:'放大檢視下一張'}).click();
        await page.getByRole('button',{name:'關閉放大照片'}).click();
        output.bookingStep=await page.locator('body').innerText().then(s=>s.includes('第 1 步／共 5 步'));
      }
    }catch(e){output.failure=e.message.slice(0,220);}
    summary.push(output);console.log('MOBILE_RESULT '+JSON.stringify(output));await page.close();
  }
  await ctx.close();
}
await browser.close();
writeFileSync(path.join(folder,'results.json'),JSON.stringify(summary,null,2));
console.log('MOBILE_TOTAL '+JSON.stringify({checks:summary.length,overflow:summary.filter(x=>x.layout?.scroll>x.layout?.client+2).map(x=>[x.width,x.label,x.layout.scroll]),failures:summary.filter(x=>x.failure||x.http!==200).map(x=>[x.width,x.label,x.failure,x.http])}));
