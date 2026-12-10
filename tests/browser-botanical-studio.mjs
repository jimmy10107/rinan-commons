// Actual ReadingPassport / BotanicalRitual components with an isolated in-memory
// transport. No production API, email, LINE message, loan or stamp is created.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Usage: node tests/browser-botanical-studio.mjs [--filter=case-name] [--build-only]
Environment: PLAYWRIGHT_MODULE, ESBUILD_MODULE, SPARTICUZ_MODULE or CHROMIUM_PATH,
  BOTANICAL_QA_OUTPUT (optional screenshots/results directory).
Validates 1,296 plant recipes / 7,776 paper-and-art variants; borrowing paper and
title impression; staff-confirmed return overlays on the identical sheet;
four real colour passes; persistence/reconciliation/idempotency; one completed
artwork per loan; legacy read-only history; mobile, focus, text zoom and motion.
All data and mutations are synthetic, confined to the local browser process.`);
  process.exit(0);
}
const filter = args.find(arg => arg.startsWith('--filter='))?.slice(9) ?? '';
const specifier = value => isAbsolute(value) || value.startsWith('.') ? pathToFileURL(resolve(value)).href : value;
const importConfigured = (key, fallback) => import(specifier(process.env[key] || fallback));
const mime = { '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg' };
const html = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Botanical studio QA</title><link rel="stylesheet" href="/dist/site.css"><link rel="stylesheet" href="/dist/harness.css"></head><body><div id="root"></div><script type="module" src="/dist/harness.js"></script></body></html>';

async function startServer(bundle) {
  const server = createServer(async (request, response) => {
    try {
      if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405).end();
      const pathname = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
      let body, contentType;
      if (pathname === '/') { body=html; contentType='text/html; charset=utf-8'; }
      else {
        const root=pathname.startsWith('/dist/') ? bundle : join(repo,'public');
        const relative=root===bundle ? pathname.slice(6) : pathname.slice(1);
        const target=resolve(root,relative);
        if (!target.startsWith(root+sep)) return response.writeHead(403).end();
        body=await readFile(target); contentType=mime[extname(target)] || 'application/octet-stream';
      }
      response.writeHead(200,{'Content-Type':contentType,'Cache-Control':'no-store'});
      response.end(request.method==='HEAD' ? undefined : body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((ready,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',ready);});
  return {server,origin:`http://127.0.0.1:${server.address().port}`};
}
async function until(predicate,message,timeout=10000) {
  const end=Date.now()+timeout;
  do { if(await predicate()) return; await new Promise(done=>setTimeout(done,40)); } while(Date.now()<end);
  assert.fail(message);
}
const visible = locator=>locator.waitFor({state:'visible'});
const ritual=page=>page.getByTestId('print-ritual');
const workbench=page=>page.getByTestId('botanical-workbench');
const paper=page=>page.getByTestId('botanical-paper');
const next=page=>page.getByTestId('botanical-next');
const print=page=>page.getByTestId('print-next');
const firstClaim=page=>page.getByRole('button',{name:/沿著鐵道.*蓋歸還紀念章/});
const borrowClaim=page=>page.getByRole('button',{name:'綠色生活的第一步，蓋借閱紀念章'});
const titleRitual=page=>page.getByTestId('paper-title-ritual');
const titlePress=page=>page.getByTestId('paper-stamp');
const titleFinished=page=>until(async()=>await titleRitual(page).getAttribute('data-phase')==='success','Persisted title impression did not appear');
const cardFor=(page,id)=>page.locator(`[data-testid="reading-artwork-card"][data-loan-id="${id}"]`);
const titleText=locator=>locator.locator('text[data-book-title]').textContent();
const postCount=page=>page.evaluate(()=>window.__botanicalQa.calls.filter(call=>call.method==='POST').length);
const printed=page=>page.evaluate(()=> (document.querySelector('[data-testid="botanical-workbench"]') ?? document.querySelector('[data-testid="print-ritual"]'))?.getAttribute('data-printed-count'));
const finished=page=>until(async()=>await ritual(page).getAttribute('data-phase')==='success','Persisted success did not appear');
const noDialog=page=>until(async()=>await page.getByRole('dialog').count()===0,'Dialog did not close');
const hasFocus=locator=>until(()=>locator.evaluate(node=>node===document.activeElement),'Expected focus restoration');
async function completedArtwork(page,loanId) {
  await noDialog(page);
  await until(async()=>await page.getByRole('tab',{name:/閱讀作品/}).getAttribute('aria-selected')==='true','Completion must reveal the saved-artwork collection without another tab click');
  const card=cardFor(page,loanId),preview=card.getByRole('button',{name:/放大/});
  await visible(preview);await hasFocus(preview);
  const location=await preview.evaluate(node=>{
    const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,target=document.elementFromPoint(x,y);
    return {width:r.width,height:r.height,inViewport:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,hit:target===node||node.contains(target)};
  });
  assert.ok(location.inViewport&&location.hit,`Saved artwork must be revealed without a manual scroll: ${JSON.stringify(location)}`);
  const title=page.getByRole('heading',{name:'我的閱讀護照',exact:true});
  assert.equal(await title.evaluate(node=>node===document.activeElement||node.matches(':focus-visible')),false,'A noninteractive passport heading must not look like the next action');
  return card;
}
async function cancelledArtwork(page,trigger) {
  await noDialog(page);await hasFocus(trigger);
  assert.equal(await page.getByRole('tab',{name:/可以蓋章/}).getAttribute('aria-selected'),'true','An unfinished cancellation must preserve the ready list');
}
const visibleInks=page=>page.locator('dialog [data-testid="botanical-paper"] svg[data-botanical-recipe] g[data-ink], dialog svg[data-design] g[data-ink]').evaluateAll(groups=>groups
  .filter(node=>getComputedStyle(node).display!=='none' && getComputedStyle(node).visibility!=='hidden' && Number(getComputedStyle(node).opacity)>0)
  .map(node=>node.getAttribute('data-ink')));

async function openFirst(page) { await firstClaim(page).click(); await visible(page.getByRole('dialog')); }
async function printStep(page, choices={plant:4,palette:2,layout:3,pattern:5}, expectedPosts=0) {
  await visible(page.getByTestId('plant-'+choices.plant));
  assert.equal(await ritual(page).getAttribute('data-step'),'plant');
  await page.getByTestId('plant-'+choices.plant).click();
  await next(page).click();
  assert.equal(await ritual(page).getAttribute('data-step'),'palette');
  await page.getByTestId('palette-'+choices.palette).click();
  if (choices.layout!==undefined || choices.pattern!==undefined) {
    await page.locator('summary').filter({hasText:'再調整一下'}).click();
    if(choices.layout!==undefined) await page.getByTestId('layout-'+choices.layout).click();
    if(choices.pattern!==undefined) await page.getByTestId('pattern-'+choices.pattern).click();
  }
  await next(page).click();
  assert.equal(await ritual(page).getAttribute('data-step'),'print');
  await visible(workbench(page));
  assert.equal(await printed(page),'0');
  assert.equal(await postCount(page),expectedPosts,'Design choices alone never award a stamp');
}
async function pass(page,n,expectedPosts=0) {
  assert.equal(await printed(page),String(n-1));
  await print(page).click();
  await until(async()=>await printed(page)===String(n),'The next colour did not reach the paper');
  await until(async()=>(await visibleInks(page)).length===n,`Expected exactly ${n} printed SVG layers`);
  if(n<4) {
    await until(()=>print(page).isEnabled(),'Next colour action did not settle');
    assert.equal(await postCount(page),expectedPosts,`Pass ${n} must not write a stamp`);
  }
}
async function allPasses(page,expectedPosts=0) { for(let n=1;n<=4;n++) await pass(page,n,expectedPosts); }
async function exposed(locator,label) {
  await locator.scrollIntoViewIfNeeded();
  const hit=await locator.evaluate(node=>{
    const box=node.getBoundingClientRect();const x=box.left+box.width/2,y=box.top+box.height/2;
    const target=document.elementFromPoint(x,y);
    return {width:box.width,height:box.height,inViewport:x>=0&&x<innerWidth&&y>=0&&y<innerHeight,hit:node===target||node.contains(target)};
  });
  assert.ok(hit.width>=44&&hit.height>=44&&hit.inViewport&&hit.hit,`${label}: ${JSON.stringify(hit)}`);
  return hit;
}
async function geometry(page,width) {
  const data=await page.evaluate(()=>({viewport:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,
    dialogs:[...document.querySelectorAll('dialog')].map(node=>({client:node.clientWidth,scroll:node.scrollWidth}))}));
  assert.equal(data.doc,width,JSON.stringify(data));assert.equal(data.body,width,JSON.stringify(data));
  assert.ok(data.dialogs.every(item=>item.scroll<=item.client+1),JSON.stringify(data));return data;
}
function instrument() {
  window.__activeRafs=new Set();
  const raf=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>{const id=raf(time=>{window.__activeRafs.delete(id);callback(time);});window.__activeRafs.add(id);return id;};
  window.cancelAnimationFrame=id=>{window.__activeRafs.delete(id);cancel(id);};
}

const bundle=await mkdtemp(join(tmpdir(),'rinan-botanical-ui-build-'));
const output=process.env.BOTANICAL_QA_OUTPUT ? resolve(process.env.BOTANICAL_QA_OUTPUT) : await mkdtemp(join(tmpdir(),'rinan-botanical-ui-qa-'));
let browser,server;
const results=[],jsErrors=[],externalRequests=[];
try {
  await mkdir(output,{recursive:true});
  const {build}=await importConfigured('ESBUILD_MODULE','esbuild');
  await build({absWorkingDir:repo,entryPoints:[join(repo,'tests/botanical-ui/harness.tsx')],outdir:bundle,
    bundle:true,format:'esm',jsx:'automatic',loader:{'.module.css':'local-css'},
    define:{'process.env.NEXT_PUBLIC_BASE_PATH':'""','process.env.NODE_ENV':'"development"'}});
  const css=await Promise.all(['globals.css','commons.css','refinement.css','entry-media.css'].map(file=>readFile(join(repo,'app',file),'utf8')));
  await writeFile(join(bundle,'site.css'),css.map(text=>text.replace(/^@import\s+"tailwindcss";\s*/m,'')).join('\n'));
  await build({absWorkingDir:repo,stdin:{resolveDir:repo,loader:'tsx',contents:`
    import {createElement} from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {BotanicalArtwork} from './library/botanical-art';
    import {botanicalCombinationCount,continuousBotanicalCombinationCount,isBotanicalRecipe} from './library/botanical-config';
    export {botanicalCombinationCount,continuousBotanicalCombinationCount,isBotanicalRecipe};
    export const render = (recipe,paper) => renderToStaticMarkup(createElement(BotanicalArtwork,{recipe,texture:false,...(paper===undefined?{}:{paper,title:'綠色生活的第一步',borrowedAt:'2026-12-10T02:00:00.000Z'})}));
  `},outfile:join(bundle,'variants.cjs'),bundle:true,platform:'node',format:'cjs',jsx:'automatic',
    define:{'process.env.NODE_ENV':'"production"'}});
  if(args.includes('--build-only')) console.log('Botanical studio fixtures: bundle PASS');
  else {
    const {chromium}=await importConfigured('PLAYWRIGHT_MODULE','playwright');
    const serverless=process.env.SPARTICUZ_MODULE ? (await importConfigured('SPARTICUZ_MODULE')).default : null;
    const started=await startServer(bundle);server=started.server;const {origin}=started;
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || (serverless ? await serverless.executablePath() : undefined),
      args:[...new Set([...(serverless?.args??[]),'--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])],headless:true});
    async function withPage(options,run) {
      const {width=390,height=844,reduce=true,query='',blockGl=false}=options;
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:reduce?'reduce':'no-preference'});
      context.setDefaultTimeout(10000);
      try {
        await context.addInitScript(instrument);
        if(blockGl) await context.addInitScript(()=>{const native=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.includes('webgl')?null:native.call(this,type,...args);};});
        await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===origin)return route.continue();externalRequests.push(url.origin+url.pathname);return route.abort();});
        const page=await context.newPage();page.on('pageerror',error=>jsErrors.push(error.message));
        await page.goto(origin+'/'+query,{waitUntil:'domcontentloaded'});
        await visible(page.getByRole('tab',{name:/可以蓋章/}));return await run(page);
      } finally {await context.close();}
    }
    const screenshot=(page,name,fullPage=false)=>page.screenshot({path:join(output,name+'.png'),fullPage});
    async function variants() {
      const module=await import(pathToFileURL(join(bundle,'variants.cjs')).href);
      const {render,botanicalCombinationCount,continuousBotanicalCombinationCount,isBotanicalRecipe}=module.default ?? module;
      const hashes=new Set(),continuous=new Set();let total=0;
      const visiblePaint=svg=>svg.replace(/\s(?:data-[\w-]+|aria-[\w-]+)="[^"]*"/g,'')
        .replace(/<text\b[^>]*>[\s\S]*?<\/text>/g,'').replace(/plant-(clip|grain|edge)-[^"\s)]+/g,'plant-$1-STABLE');
      for(let plant=0;plant<6;plant++)for(let palette=0;palette<6;palette++)for(let layout=0;layout<6;layout++)for(let pattern=0;pattern<6;pattern++) {
        const recipe={version:1,plant,palette,layout,pattern};assert.ok(isBotanicalRecipe(recipe));
        const svg=render(recipe),paint=visiblePaint(svg);
        assert.equal(visiblePaint(render(recipe)),paint,'The same stored recipe must reproduce the same visible art');
        assert.equal((svg.match(/data-ink=/g)??[]).length,4);
        hashes.add(createHash('sha256').update(paint).digest('hex'));total++;
        for(let paper=0;paper<6;paper++) {
          const sheet=visiblePaint(render(recipe,paper));
          assert.equal(visiblePaint(render(recipe,paper)),sheet,'Paper plus plant recipe must reproduce exactly');
          continuous.add(createHash('sha256').update(sheet).digest('hex'));
        }
      }
      assert.equal(total,1296);assert.equal(botanicalCombinationCount,1296);
      assert.equal(hashes.size,1296,'Variants must differ in visible shape/colour, not only recipe labels or data attributes');
      assert.equal(continuousBotanicalCombinationCount,7776);assert.equal(continuous.size,7776);
      return {recipes:total,distinctVisibleArtwork:hashes.size,continuousPaperArtworks:continuous.size,deterministic:true};
    }
    async function layout(width) {
      return withPage({width},async page=>{
        const initial=await geometry(page,width);await openFirst(page);
        assert.equal(await ritual(page).getAttribute('data-step'),'plant');
        assert.equal(await page.locator('[data-testid^="palette-"]:visible').count(),0,'Palette is revealed after choosing a plant');
        await exposed(next(page),'Plant next');await screenshot(page,`choose-plant-${width}`);
        await page.getByTestId('plant-4').click();await next(page).click();
        assert.equal(await ritual(page).getAttribute('data-step'),'palette');
        assert.equal(await page.locator('[data-testid^="layout-"]:visible').count(),0,'Advanced composition starts collapsed');
        assert.equal(await page.locator('[data-testid^="pattern-"]:visible').count(),0,'Pattern detail starts collapsed');
        await page.getByTestId('palette-2').click();await exposed(next(page),'Palette next');await screenshot(page,`choose-palette-${width}`);
        await next(page).click();assert.equal(await ritual(page).getAttribute('data-step'),'print');
        await geometry(page,width);await exposed(print(page),'Print action');await screenshot(page,`botanical-print-${width}`);
        await pass(page,1);await pass(page,2);assert.equal(await postCount(page),0);
        await geometry(page,width);await screenshot(page,`botanical-two-layers-${width}`);
        await page.keyboard.press('Escape');await cancelledArtwork(page,firstClaim(page));
        return {initial,progressiveDisclosure:true,unobstructedActions:true,firstTwoPassesNoWrite:true};
      });
    }
    async function success() {
      return withPage({},async page=>{
        await page.evaluate(()=>{window.__botanicalQa.mode='slow';});await openFirst(page);await printStep(page);
        const recipe={version:1,plant:4,palette:2,layout:3,pattern:5};
        const code='5346';assert.equal(await paper(page).locator('svg[data-botanical-recipe]').getAttribute('data-botanical-recipe'),code);
        for(let n=1;n<=3;n++)await pass(page,n);
        await page.evaluate(()=>window.__botanicalQa.bump());
        await until(async()=>await printed(page)==='3','Background refresh lost partial print');
        assert.equal(await paper(page).locator('svg[data-botanical-recipe]').getAttribute('data-botanical-recipe'),code);
        await pass(page,4);await until(async()=>await postCount(page)===1,'Final pass did not save');
        assert.notEqual(await ritual(page).getAttribute('data-phase'),'success','Do not claim success before server confirmation');
        assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.length),3);
        await print(page).evaluate(node=>{node.click();node.click();});assert.equal(await postCount(page),1,'Repeated taps while saving must not duplicate POST');
        await page.evaluate(()=>window.__botanicalQa.release());await finished(page);
        assert.deepEqual(await page.evaluate(()=>window.__botanicalQa.data.stamps.find(s=>s.loanId==='loan-2'&&s.kind==='return').recipe),recipe);
        assert.deepEqual(await page.evaluate(()=>window.__botanicalQa.calls.filter(c=>c.method==='POST').map(c=>({loanId:c.loanId,kind:c.kind,design:c.design,recipe:c.recipe}))),[{loanId:'loan-2',kind:'return',design:'rice',recipe}]);
        await screenshot(page,'botanical-saved');await page.keyboard.press('Escape');
        const card=await completedArtwork(page,'loan-2');
        assert.equal(await card.locator('svg[data-botanical-recipe]').getAttribute('data-botanical-recipe'),code);
        await card.getByRole('button',{name:/放大/}).click();await visible(page.getByRole('dialog'));
        assert.equal(await print(page).count(),0,'Saved custom detail is read-only');
        assert.equal(await postCount(page),1);await screenshot(page,'botanical-saved-detail');
        return {fourLayers:true,exactRecipeSaved:true,onlyLastPassPosts:true,repeatTapGuard:true,noOptimisticCollection:true,restoredReadOnly:true};
      });
    }
    async function recovery(commit) {
      return withPage({blockGl:true},async page=>{
        await page.evaluate(mode=>{window.__botanicalQa.mode=mode;},commit?'commit-fail':'fail');
        await openFirst(page);await printStep(page);await allPasses(page);
        const check=page.getByRole('button',{name:'確認是否已收好'});await visible(check);
        assert.equal(await printed(page),'4');assert.equal((await visibleInks(page)).length,4);
        assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.length),commit?4:3);
        await check.click();
        if(commit){await finished(page);assert.equal(await postCount(page),1);}
        else {
          await until(()=>check.isEnabled(),'Read-only verification did not settle');assert.equal(await postCount(page),1);
          await page.evaluate(()=>{window.__botanicalQa.mode='ok';});await print(page).click();await finished(page);
          assert.equal(await postCount(page),2);
        }
        await screenshot(page,commit?'botanical-response-reconciled':'botanical-retried');
        await page.getByRole('dialog').getByRole('button',{name:'查看我的作品',exact:true}).click();await completedArtwork(page,'loan-2');
        return {allLayersPreserved:true,noGraphicsDependency:true,reconciledWithoutSecondPost:commit,retryNoReprint:!commit};
      });
    }
    async function serverWinner(legacy) {
      return withPage({},async page=>{
        await page.evaluate(mode=>{window.__botanicalQa.mode=mode;},legacy?'race-existing-legacy':'race-existing-recipe');
        await openFirst(page);await printStep(page);await allPasses(page);await finished(page);
        assert.equal(await postCount(page),1);
        if(legacy) {
          assert.equal(await page.getByRole('dialog').locator('svg[data-design="rail"]').count(),1,'Earlier saved legacy design wins');
          assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.find(s=>s.loanId==='loan-2'&&s.kind==='return').recipe),undefined);
        } else {
          assert.equal(await page.getByRole('dialog').locator('svg[data-botanical-recipe="2635"]').count(),1,'Earlier saved custom recipe wins');
        }
        return {serverOriginalPreserved:true,legacy};
      });
    }
    async function cancel() {
      return withPage({reduce:false},async page=>{
        await openFirst(page);await printStep(page);for(let n=1;n<=3;n++)await pass(page,n);
        await print(page).click();await page.getByRole('button',{name:'關閉蓋章視窗'}).click();await cancelledArtwork(page,firstClaim(page));
        await new Promise(done=>setTimeout(done,1500));assert.equal(await postCount(page),0,'Closing the final animation before save must not write later');
        await until(()=>page.evaluate(()=>window.__activeRafs.size===0),'Animation continued after dismissal');
        assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.length),3);return {cancelBeforeSave:true,noLatePost:true,noAnimationLeak:true};
      });
    }
    async function resumeDraft() {
      return withPage({},async page=>{
        await openFirst(page);await page.getByTestId('plant-4').click();await next(page).click();
        await page.getByTestId('palette-2').click();await page.locator('summary').filter({hasText:'再調整一下'}).click();
        await page.getByTestId('layout-3').click();await page.getByTestId('pattern-5').click();
        await page.getByTestId('layout-3').scrollIntoViewIfNeeded();await screenshot(page,'botanical-advanced-390');
        await next(page).click();await pass(page,1);await pass(page,2);
        await page.getByRole('button',{name:'關閉蓋章視窗',exact:true}).click();await noDialog(page);
        assert.equal(await postCount(page),0);await cancelledArtwork(page,firstClaim(page));await openFirst(page);
        assert.equal(await ritual(page).getAttribute('data-step'),'print');assert.equal(await printed(page),'2');
        assert.equal(await paper(page).locator('svg[data-botanical-recipe]').getAttribute('data-botanical-recipe'),'5346');
        await screenshot(page,'botanical-resumed-two-layers');
        await pass(page,3);await pass(page,4);await finished(page);assert.equal(await postCount(page),1);
        return {samePageDraftPreserved:true,recipePreserved:true,remainingPassesOnly:true,noPrematureAward:true};
      });
    }
    async function keyboard() {
      return withPage({height:667},async page=>{
        await openFirst(page);assert.ok(await page.locator('dialog').evaluate(node=>node.matches(':modal')));
        for(const key of ['Tab','Shift+Tab'])for(let i=0;i<18;i++){await page.keyboard.press(key);assert.ok(await page.evaluate(()=>!!document.activeElement.closest('dialog')),'Focus escaped modal');}
        await page.getByTestId('plant-2').focus();await page.keyboard.press('Enter');await next(page).focus();await page.keyboard.press('Enter');
        await page.getByTestId('palette-3').focus();await page.keyboard.press('Enter');await next(page).focus();await page.keyboard.press('Enter');
        await exposed(print(page),'Short screen keyboard action');await print(page).focus();
        const focus=await print(page).evaluate(node=>({outline:getComputedStyle(node).outlineStyle,shadow:getComputedStyle(node).boxShadow}));
        assert.ok(focus.outline!=='none'||focus.shadow!=='none','Keyboard focus needs a visible indicator');
        await page.keyboard.press('Enter');await until(async()=>await printed(page)==='1','Enter must print one colour');assert.equal(await postCount(page),0);
        assert.equal(await workbench(page).getAttribute('data-reduced-motion'),'true');
        await until(async()=>await workbench(page).getAttribute('data-animation')==='idle','Reduced motion must settle');
        await screenshot(page,'botanical-keyboard-short-screen');await page.keyboard.press('Escape');await cancelledArtwork(page,firstClaim(page));
        assert.equal(await page.evaluate(()=>window.__botanicalQa.outside),0);return {nativeModal:true,keyboardChoices:true,keyboardPrinting:true,focusVisible:true,reducedMotion:true};
      });
    }
    async function textReflow(width) {
      return withPage({width,height:667},async page=>{
        await openFirst(page);await page.getByTestId('plant-2').click();await next(page).click();
        await page.locator('summary').filter({hasText:'再調整一下'}).click();
        const enlarge=()=>page.evaluate(()=>{
          // Two passes avoid multiplying inherited styles twice. This models a
          // reader's 200% text preference while keeping viewport/artwork fixed.
          const values=[...document.querySelectorAll('dialog *')].filter(node=>node instanceof HTMLElement)
            .map(node=>({node,size:parseFloat(getComputedStyle(node).fontSize),line:parseFloat(getComputedStyle(node).lineHeight)}));
          for(const {node,size,line} of values){node.style.fontSize=size*2+'px';if(Number.isFinite(line))node.style.lineHeight=line*2+'px';}
        });
        await enlarge();await geometry(page,width);
        const summary=page.locator('summary').filter({hasText:'再調整一下'});
        await exposed(summary,'200% text advanced summary');await summary.focus();
        assert.ok(await summary.evaluate(node=>node===document.activeElement));
        await exposed(page.getByTestId('layout-3'),'200% text layout option');
        await exposed(page.getByTestId('pattern-5'),'200% text pattern option');
        await exposed(next(page),'200% text next action');await screenshot(page,`botanical-text200-palette-${width}x667`);
        await next(page).click();
        // The print step mounts new controls, so capture a fresh page for an
        // independent text-only zoom rather than re-enlarging existing nodes.
        return {paletteReflow:true,expandedDetailsReachable:true,width,height:667};
      }).then(async palette=>{
        const printing=await withPage({width,height:667},async page=>{
          await openFirst(page);await printStep(page,{plant:2,palette:3});
          await page.evaluate(()=>{
            const values=[...document.querySelectorAll('dialog *')].filter(node=>node instanceof HTMLElement)
              .map(node=>({node,size:parseFloat(getComputedStyle(node).fontSize),line:parseFloat(getComputedStyle(node).lineHeight)}));
            for(const {node,size,line} of values){node.style.fontSize=size*2+'px';if(Number.isFinite(line))node.style.lineHeight=line*2+'px';}
          });
          await geometry(page,width);await exposed(print(page),'200% text print action');await print(page).focus();
          assert.ok(await print(page).evaluate(node=>node===document.activeElement));
          await screenshot(page,`botanical-text200-print-${width}x667`);
          await page.keyboard.press('Enter');await until(async()=>await printed(page)==='1','Enlarged text action did not print');
          assert.equal(await postCount(page),0);return {printReflow:true,focusedTargetUnobscured:true,keyboardOperable:true};
        });return {...palette,...printing,textPercent:200};
      });
    }
    async function saved() {
      return withPage({width:320},async page=>{
        await page.getByRole('tab',{name:/閱讀作品/}).click();
        for(const [title,selector] of [['海風裡的閱讀','svg[data-botanical-recipe="6253"]'],['尚未完成點收的舊紀錄','svg[data-design="river"]'],['沿著鐵道，找回日常風景：一本名稱很長很長的書，看看小螢幕是否依然容易閱讀','svg[data-paper-title-art][data-paper="4"]']]) {
          const card=page.getByRole('article').filter({has:page.getByRole('heading',{name:title,exact:true})});
          const trigger=card.getByRole('button',{name:/放大/});await trigger.click();await visible(page.getByRole('dialog'));
          assert.equal(await page.getByRole('dialog').locator(selector).count(),1);assert.equal(await print(page).count(),0);
          assert.equal(await next(page).count(),0,'Saved artwork does not re-enter the selection flow');
          assert.equal(await page.getByRole('dialog').locator('button[data-testid^="plant-"]:visible,button[data-testid^="palette-"]:visible,button[data-testid^="paper-"]:visible').count(),0,'Saved artwork has no editable plant, colour or paper options');
          const record=page.getByRole('dialog').locator('summary').filter({hasText:'作品資料'});
          if(await record.count()) {
            await page.getByRole('dialog').getByRole('button',{name:'回到閱讀作品'}).focus();await page.keyboard.press('Tab');
            assert.ok(await record.evaluate(node=>node===document.activeElement),'Saved-artwork keyboard order follows the visible main action then optional details');
            await page.keyboard.press('Enter');assert.equal(await record.evaluate(node=>node.parentElement.open),true);
          }
          await geometry(page,320);await page.keyboard.press('Escape');await noDialog(page);await hasFocus(trigger);
        }
        assert.equal(await postCount(page),0);return {legacyReadOnly:true,customReadOnly:true,titlePaperReadOnly:true,smallScreen:true};
      });
    }
    async function completionSingle(width) {
      return withPage({width,height:width===320?667:844},async page=>{
        await page.evaluate(()=>{
          const qa=window.__botanicalQa;
          qa.data.loans=qa.data.loans.filter(loan=>loan.id==='loan-2');
          qa.data.stamps=qa.data.stamps.filter(stamp=>stamp.loanId==='loan-2');
          qa.bump();
        });
        await openFirst(page);await printStep(page);await allPasses(page);await finished(page);
        await page.getByRole('dialog').getByRole('button',{name:'查看我的作品',exact:true}).click();
        const card=await completedArtwork(page,'loan-2'),preview=card.getByRole('button',{name:/放大/});
        assert.equal(await page.getByTestId('reading-artwork-card').count(),1);
        const picture=await preview.boundingBox();
        assert.ok(picture.width>=Math.min(260,width-48),'A sole completed artwork must use the available width instead of half a gallery row');
        assert.ok(Math.abs(picture.x+picture.width/2-width/2)<=2,'A sole completed artwork is centered in the mobile viewport');
        assert.equal(await card.locator('svg[data-botanical-recipe]').getAttribute('data-botanical-recipe'),'5346');
        await screenshot(page,`completion-single-artwork-${width}`);
        await page.keyboard.press('Enter');await visible(ritual(page));
        assert.equal(await paper(page).getAttribute('data-recipe'),'5346');assert.equal(await print(page).count(),0);
        await page.getByRole('dialog').getByRole('button',{name:'回到閱讀作品',exact:true}).click();await noDialog(page);await hasFocus(preview);
        assert.equal(await postCount(page),1);
        return {width,pictureWidth:picture.width,centered:true,automaticallyVisible:true,correctSavedArt:true,readOnlyReopen:true};
      });
    }
    async function completionPagination() {
      return withPage({width:390,height:667},async page=>{
        await page.evaluate(()=>{
          const qa=window.__botanicalQa,base=qa.data.loans[0];
          for(let i=0;i<8;i++) {
            const id='later-history-'+i,stamp={id:id+':borrow',loanId:id,kind:'borrow',design:'rice',paper:i%6,eventAt:'2026-12-10T04:00:00.000Z',stampedAt:'2026-12-10T04:00:00.000Z'};
            qa.data.stamps.push(stamp);
            qa.data.loans.push({...structuredClone(base),id,bookId:id,title:'較新收藏 '+(i+1),eligibleKinds:[],stamps:{borrow:stamp,return:null}});
          }
          qa.mode='race-existing-recipe';qa.bump();
        });
        await openFirst(page);await printStep(page);await allPasses(page);await finished(page);
        const saved=await page.evaluate(()=>window.__botanicalQa.data.stamps.find(item=>item.loanId==='loan-2'&&item.kind==='return'));
        assert.equal(await postCount(page),1);
        await page.getByRole('dialog').getByRole('button',{name:'查看我的作品',exact:true}).click();
        const card=await completedArtwork(page,'loan-2'),preview=card.getByRole('button',{name:/放大/});
        assert.equal(await card.getAttribute('data-complete'),'true');
        assert.equal(await card.locator('svg[data-botanical-recipe]').getAttribute('data-botanical-recipe'),'2635','The revealed art is the original server-confirmed result, not the attempted replacement');
        assert.equal(saved.paper,4);
        await screenshot(page,'completion-reveals-exact-artwork-390');
        await page.keyboard.press('Enter');await visible(page.getByRole('dialog'));
        assert.equal(await paper(page).getAttribute('data-recipe'),'2635');
        assert.equal(await paper(page).locator('[data-paper-stock]').getAttribute('data-paper-stock'),'4');
        assert.equal(await print(page).count(),0,'Reopening the completed art must stay read-only');
        assert.equal(await postCount(page),1,'Viewing the completed art must not create another stamp');
        await page.getByRole('dialog').getByRole('button',{name:'回到閱讀作品',exact:true}).click();
        await noDialog(page);await hasFocus(preview);
        assert.equal(await page.getByRole('tab',{name:/閱讀作品/}).getAttribute('aria-selected'),'true');
        assert.equal(await postCount(page),1);
        return {automaticCollection:true,exactLoanBeyondInitialPagination:true,automaticallyVisible:true,focusOnRealPreview:true,enterReopensPersistedArtwork:true,readOnlyNoAdditionalPost:true};
      });
    }
    async function returnReceipt() {
      return withPage({},async page=>{
        assert.equal(await page.getByRole('button',{name:/尚未完成點收的舊紀錄，蓋歸還/}).count(),0,'A historical returned flag is not a staff receipt');
        const returnButton=page.getByRole('button',{name:/沿著鐵道.*蓋歸還紀念章/});await returnButton.click();await printStep(page,{plant:0,palette:5});await allPasses(page);await finished(page);
        const request=await page.evaluate(()=>window.__botanicalQa.calls.find(c=>c.method==='POST'));
        assert.equal(request.loanId,'loan-2');assert.equal(request.kind,'return');
        const stamp=await page.evaluate(()=>window.__botanicalQa.data.stamps.find(s=>s.loanId==='loan-2'&&s.kind==='return'));
        assert.equal(stamp.eventAt,'2026-12-08T02:00:00.000Z');assert.equal(stamp.paper,4);assert.equal('paper' in request,false);
        return {returnOnlyForReceipt:true,actualLoanAndEventDate:true,inheritedPaper:true};
      });
    }
    async function paperLayout(width) {
      return withPage({width,height:667},async page=>{
        await borrowClaim(page).click();await visible(titleRitual(page));
        assert.equal(await ritual(page).count(),0,'Borrowing opens paper/title, never the plant selector');
        assert.equal(await page.locator('[data-testid^="plant-"]:visible').count(),0);
        assert.equal(await page.getByTestId('paper-0').getAttribute('aria-pressed'),'true');
        await page.getByTestId('paper-2').click();assert.equal(await titleRitual(page).getAttribute('data-paper'),'2');
        assert.equal(await titleText(titleRitual(page)),'綠色生活的第一步');
        await geometry(page,width);await exposed(page.getByTestId('paper-5'),'Paper option');await exposed(titlePress(page),'Title stamp action');
        await screenshot(page,`borrow-paper-choice-${width}`);
        assert.equal(await postCount(page),0);await page.keyboard.press('Escape');await noDialog(page);await hasFocus(borrowClaim(page));
        return {paperFirst:true,sixChoices:true,actualBookTitle:true,noPlantChoicesOnBorrow:true,noPrematureWrite:true};
      });
    }
    async function twoEventSheet() {
      return withPage({},async page=>{
        await borrowClaim(page).click();await page.getByTestId('paper-2').click();
        const originalImprint=await titleRitual(page).locator('[data-book-imprint]').evaluate(node=>node.outerHTML);
        await page.evaluate(()=>{window.__botanicalQa.mode='slow';});await titlePress(page).click();
        await until(async()=>await postCount(page)===1,'Title impression did not request a save');
        assert.notEqual(await titleRitual(page).getAttribute('data-phase'),'success');
        assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.length),3);
        await titlePress(page).evaluate(node=>{node.click();node.click();});assert.equal(await postCount(page),1);
        await page.evaluate(()=>{window.__botanicalQa.mode='ok';window.__botanicalQa.release();});await titleFinished(page);
        const borrowing=await page.evaluate(()=>window.__botanicalQa.data.stamps.find(s=>s.loanId==='loan-1'&&s.kind==='borrow'));
        assert.equal(borrowing.paper,2);assert.equal('recipe' in borrowing,false);
        assert.deepEqual(await page.evaluate(()=>window.__botanicalQa.calls.filter(c=>c.method==='POST').map(c=>({loanId:c.loanId,kind:c.kind,design:c.design,paper:c.paper,recipe:c.recipe}))),
          [{loanId:'loan-1',kind:'borrow',design:'rice',paper:2,recipe:undefined}]);
        await screenshot(page,'borrow-title-saved');await page.keyboard.press('Escape');
        let card=await completedArtwork(page,'loan-1');
        assert.equal(await page.getByRole('button',{name:'綠色生活的第一步，蓋歸還紀念章'}).count(),0);
        assert.equal(await card.count(),1);assert.equal(await card.getAttribute('data-complete'),'false');
        assert.equal(await card.locator('svg[data-paper-title-art]').getAttribute('data-paper'),'2');
        await card.getByRole('button',{name:/放大/}).click();await visible(titleRitual(page));assert.equal(await titlePress(page).count(),0);
        await page.keyboard.press('Escape');await noDialog(page);
        await page.evaluate(()=>window.__botanicalQa.receive('loan-1'));
        await page.getByRole('tab',{name:/可以蓋章/}).click();
        await page.getByRole('button',{name:'綠色生活的第一步，蓋歸還紀念章'}).click();
        await printStep(page,{plant:1,palette:4,layout:2,pattern:3},1);
        assert.equal(await paper(page).locator('[data-paper-stock]').getAttribute('data-paper-stock'),'2');
        assert.equal(await titleText(paper(page)),'綠色生活的第一步');
        assert.equal(await paper(page).locator('[data-book-imprint]').evaluate(node=>node.outerHTML),originalImprint,'Return starts on the identical title impression');
        assert.equal((await visibleInks(page)).length,0,'No plant colour is printed yet');
        await screenshot(page,'return-same-paper-before-colour');
        await allPasses(page,1);await finished(page);assert.equal(await postCount(page),2);
        assert.equal(await paper(page).locator('[data-book-imprint]').evaluate(node=>node.outerHTML),originalImprint,'The original title/date is retained after four overlays');
        const returned=await page.evaluate(()=>window.__botanicalQa.data.stamps.find(s=>s.loanId==='loan-1'&&s.kind==='return'));
        assert.equal(returned.paper,2);assert.deepEqual(returned.recipe,{version:1,plant:1,palette:4,layout:2,pattern:3});
        const outgoing=await page.evaluate(()=>window.__botanicalQa.calls.filter(c=>c.method==='POST').at(-1));
        assert.equal('paper' in outgoing,false);assert.equal('title' in outgoing,false);assert.equal('bookTitle' in outgoing,false);
        await screenshot(page,'completed-same-paper-artwork');await page.keyboard.press('Escape');
        card=await completedArtwork(page,'loan-1');
        assert.equal(await card.count(),1,'Both borrowing and returning make one reading artwork');assert.equal(await card.getAttribute('data-complete'),'true');
        await card.locator('summary').click();await card.getByRole('button',{name:'看借書時的章'}).click();await visible(titleRitual(page));
        assert.equal(await titleRitual(page).locator('svg[data-paper-title-art]').getAttribute('data-paper'),'2');
        assert.equal(await titleRitual(page).locator('[data-book-imprint]').evaluate(node=>node.outerHTML),originalImprint);
        assert.equal(await titlePress(page).count(),0);assert.equal(await postCount(page),2);
        assert.equal(await page.getByRole('heading',{name:'等書回來，再添一層風景。'}).count(),0,'Completed-history detail must not pretend the book is still waiting to return');
        return {oneBorrowWrite:true,paperAndActualTitle:true,serverConfirmationRequired:true,staffReceiptGate:true,identicalOriginalImprint:true,returnInheritsPaper:true,oneCompletedCard:true,originalRetainedReadOnly:true};
      });
    }
    async function paperRecovery(commit) {
      return withPage({},async page=>{
        await borrowClaim(page).click();await page.getByTestId('paper-3').click();
        await page.evaluate(mode=>{window.__botanicalQa.mode=mode;},commit?'commit-fail':'fail');await titlePress(page).click();
        const check=page.getByRole('button',{name:'確認是否已收好'});await visible(check);
        assert.equal(await titleRitual(page).getAttribute('data-paper'),'3');assert.equal(await titleText(titleRitual(page)),'綠色生活的第一步');
        assert.ok(await page.getByTestId('paper-0').isDisabled(),'An already-imprinted failed save must retain its paper');
        assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.length),commit?4:3);
        await check.click();
        if(commit){await titleFinished(page);assert.equal(await postCount(page),1);}
        else{await until(()=>check.isEnabled(),'Title verification did not settle');assert.equal(await postCount(page),1);await page.evaluate(()=>{window.__botanicalQa.mode='ok';});await titlePress(page).click();await titleFinished(page);assert.equal(await postCount(page),2);}
        assert.equal(await titleRitual(page).getAttribute('data-paper'),'3');
        await page.getByRole('dialog').getByRole('button',{name:'查看我的作品',exact:true}).click();await completedArtwork(page,'loan-1');
        return {paperAndTitleRetained:true,commitReconciledWithoutWrite:commit,retryDoesNotReprint:!commit};
      });
    }
    async function paperRace() {
      for(const legacy of [false,true])await withPage({},async page=>{
        await borrowClaim(page).click();await page.getByTestId('paper-2').click();
        await page.evaluate(mode=>{window.__botanicalQa.mode=mode;},legacy?'race-existing-legacy':'race-existing-paper');
        await titlePress(page).click();await titleFinished(page);assert.equal(await postCount(page),1);
        if(legacy)assert.equal(await titleRitual(page).locator('svg[data-design="rail"]').count(),1);
        else assert.equal(await titleRitual(page).locator('svg[data-paper-title-art]').getAttribute('data-paper'),'5');
      });return {serverPaperWins:true,serverLegacyWins:true};
    }
    async function paperCancel() {
      return withPage({reduce:false},async page=>{
        await borrowClaim(page).click();await page.getByTestId('paper-4').click();await titlePress(page).click();
        await page.getByRole('button',{name:'關閉蓋章視窗'}).click();await noDialog(page);await hasFocus(borrowClaim(page));
        await new Promise(done=>setTimeout(done,1100));assert.equal(await postCount(page),0);assert.equal(await page.evaluate(()=>window.__botanicalQa.data.stamps.length),3);
        return {cancelledTitleAnimationNoWrite:true};
      });
    }
    async function lateTitle() {
      return withPage({},async page=>{
        assert.equal(await page.getByRole('button',{name:'已還書，慢慢補上紀念，蓋歸還紀念章'}).count(),0);
        await page.getByRole('button',{name:'已還書，慢慢補上紀念，蓋借閱紀念章'}).click();
        await page.getByTestId('paper-0').click();await titlePress(page).click();await titleFinished(page);
        await page.getByRole('button',{name:'繼續，套印植物與風景'}).click();await visible(ritual(page));
        await printStep(page,{plant:5,palette:0},1);assert.equal(await paper(page).locator('[data-paper-stock]').getAttribute('data-paper-stock'),'0');
        assert.ok(await page.getByRole('dialog').evaluate(node=>node.contains(document.activeElement)),'Borrow-to-return handoff keeps focus inside the next dialog');
        assert.equal(await titleText(paper(page)),'已還書，慢慢補上紀念');await allPasses(page,1);await finished(page);
        assert.equal(await postCount(page),2);const stamps=await page.evaluate(()=>window.__botanicalQa.data.stamps.filter(s=>s.loanId==='loan-5'));
        assert.equal(stamps.length,2);assert.ok(stamps.every(stamp=>stamp.paper===0));
        return {lateBorrowFirst:true,directContinue:true,zeroPaperPreserved:true};
      });
    }
    async function paperText200(width) {
      return withPage({width,height:667},async page=>{
        await borrowClaim(page).click();await page.evaluate(()=>{
          const values=[...document.querySelectorAll('dialog *')].filter(node=>node instanceof HTMLElement).map(node=>({node,size:parseFloat(getComputedStyle(node).fontSize),line:parseFloat(getComputedStyle(node).lineHeight)}));
          for(const {node,size,line} of values){node.style.fontSize=size*2+'px';if(Number.isFinite(line))node.style.lineHeight=line*2+'px';}
        });
        await geometry(page,width);await exposed(page.getByTestId('paper-4'),'Enlarged text paper option');await page.getByTestId('paper-4').focus();await page.keyboard.press('Enter');
        await exposed(titlePress(page),'Enlarged text title action');await titlePress(page).focus();await screenshot(page,`borrow-paper-text200-${width}x667`);
        await page.keyboard.press('Enter');await titleFinished(page);assert.equal(await postCount(page),1);
        return {width,textPercent:200,keyboardPaperChoice:true,titleActionUnobscured:true};
      });
    }
    async function initial() {
      return withPage({query:'?initial=loan-2'},async page=>{
        await visible(page.getByRole('dialog'));assert.equal(await ritual(page).getAttribute('data-step'),'plant');assert.equal(await postCount(page),0);
        await page.keyboard.press('Escape');await noDialog(page);await page.evaluate(()=>window.__botanicalQa.bump());
        await new Promise(done=>setTimeout(done,200));await noDialog(page);assert.ok(await page.evaluate(()=>window.__botanicalQa.handled));
        return {deepLinkNoPost:true,oneAutomaticOpen:true};
      });
    }
    const cases=[['1296-and-7776-visible-reproducible-variants',variants],...[320,390,1440].map(width=>[`progressive-mobile-layout-${width}`,()=>layout(width)]),
      ['four-pass-recipe-save-and-read-only-restore',success],['save-failure-preserves-recipe-and-layers',()=>recovery(false)],['lost-response-read-only-reconciliation',()=>recovery(true)],
      ['server-winning-custom-recipe',()=>serverWinner(false)],['server-winning-legacy-design',()=>serverWinner(true)],['cancel-final-animation-before-post',cancel],['same-page-draft-resume',resumeDraft],
      ['keyboard-focus-reduced-motion-short-screen',keyboard],['legacy-and-custom-gallery-read-only',saved],['completion-reveals-saved-artwork-beyond-pagination',completionPagination],['return-receipt-gating',returnReceipt],['direct-open-once-without-write',initial]]
      .concat([320,390].map(width=>[`completion-single-artwork-${width}`,()=>completionSingle(width)]))
      .concat([320,390].map(width=>[`text200-reflow-${width}x667`,()=>textReflow(width)]))
      .concat([320,390,1440].map(width=>[`borrow-paper-layout-${width}`,()=>paperLayout(width)]))
      .concat([['borrow-return-same-paper-one-artwork',twoEventSheet],['borrow-paper-error-retry',()=>paperRecovery(false)],['borrow-paper-timeout-reconcile',()=>paperRecovery(true)],
        ['borrow-paper-first-server-choice-wins',paperRace],['borrow-title-cancel-before-write',paperCancel],['late-title-then-direct-return',lateTitle]])
      .concat([320,390].map(width=>[`borrow-paper-text200-${width}x667`,()=>paperText200(width)]))
      .filter(([name])=>name.includes(filter));
    assert.ok(cases.length,`No case matched ${filter}`);
    for(const [name,run] of cases)try {const detail=await run();results.push({case:name,passed:true,...detail});console.log(name+' PASS');}
      catch(error){results.push({case:name,passed:false,error:error.stack||String(error)});console.error(name+' FAIL: '+error.message);}
    const report={passed:results.filter(row=>row.passed).length,total:results.length,results,jsErrors,externalRequests};
    await writeFile(join(output,'results.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({passed:report.passed,total:report.total,jsErrors,externalRequests,output},null,2));
    if(report.passed!==report.total||jsErrors.length||externalRequests.length)process.exitCode=1;
  }
} finally {
  if(browser)await browser.close();
  if(server){const closed=new Promise(done=>server.close(done));server.closeAllConnections();await closed;}
  await rm(bundle,{recursive:true,force:true});
}
