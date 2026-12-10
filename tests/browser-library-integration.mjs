// Exercise the isolated review adapter. No production membership or circulation writes.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const serverless = process.env.SPARTICUZ_MODULE ? (await import(process.env.SPARTICUZ_MODULE)).default : null;
const origin = process.env.LIBRARY_REVIEW_ORIGIN || 'http://127.0.0.1:3000';
const qa = process.env.RINAN_LIBRARY_QA_DIR || path.join(os.tmpdir(), 'rinan-library-integration-qa');
mkdirSync(qa, { recursive: true });
const server = process.env.LIBRARY_REVIEW_START === '1' ? spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', new URL(origin).port || '3000'], {
  env: { ...process.env, LIBRARY_UX_PREVIEW: 'true', NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
}) : null;
if (server) await new Promise((resolve, reject) => {
  const timer = setTimeout(() => { server.kill(); reject(new Error('Local review server did not become ready')); }, 45000);
  server.stdout.on('data', chunk => { if (chunk.toString().includes('Ready in')) { clearTimeout(timer); resolve(); } });
  server.on('exit', code => { clearTimeout(timer); reject(new Error('Local review server exited: ' + code)); });
  server.on('error', error => { clearTimeout(timer); reject(error); });
});
const browser = await chromium.launch({ executablePath: serverless ? await serverless.executablePath() : process.env.CHROMIUM_PATH || undefined, args: serverless?.args || ['--no-sandbox'] });
const result = { checks: [], errors: [], outboundRequests: [], screenshots: [] };
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const recipeCode = recipe => [recipe.plant, recipe.palette, recipe.layout, recipe.pattern].map(value => value + 1).join('');
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin + '/')) return route.continue();
    result.outboundRequests.push(url); return route.fulfill({ status: 200, body: '' });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => result.errors.push(error.message));
  async function captureAction(name, action) {
    for (const [width, height] of [[1440, 1000], [390, 844], [402, 874], [320, 667]]) {
      await page.setViewportSize({ width, height });
      await action.focus(); await action.scrollIntoViewIfNeeded();
      const geometry = await action.evaluate(node => {
        const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const target = document.elementFromPoint(x, y);
        return { width: r.width, height: r.height, x, y, inViewport: x >= 0 && x < innerWidth && y >= 0 && y < innerHeight,
          hit: target === node || node.contains(target), scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth };
      });
      assert.ok(geometry.width >= 44 && geometry.height >= 44 && geometry.inViewport && geometry.hit, `${name}-${width}: primary action remains unobstructed ${JSON.stringify(geometry)}`);
      assert.equal(geometry.scrollWidth, geometry.viewport, `${name}-${width}: no horizontal overflow`);
      const filename = `${name}-${width}.png`;
      await page.screenshot({ path: path.join(qa, filename), fullPage: false }); result.screenshots.push(filename);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  async function completedArtwork(title,stage) {
    await page.getByRole('dialog').waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.includes('閱讀作品'));
    const card=page.getByTestId('reading-artwork-card').filter({has:page.getByRole('heading',{name:title,exact:true})});
    const preview=card.getByRole('button',{name:'放大《'+title+'》的閱讀作品',exact:true});
    await preview.waitFor();
    await page.waitForFunction(expected=>document.activeElement?.getAttribute('aria-label')==='放大《'+expected+'》的閱讀作品',title);
    const position=await preview.evaluate(node=>{
      const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
      return {inViewport:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,unobstructed:hit===node||node.contains(hit)};
    });
    assert.ok(position.inViewport&&position.unobstructed,stage+': exact completed artwork is visible without another tab click or scroll');
    assert.equal(await page.getByRole('heading',{name:'我的閱讀護照',exact:true}).evaluate(node=>node===document.activeElement||node.matches(':focus-visible')),false,'Completion does not create a false clickable heading outline');
    const filename='completion-'+stage+'.png';await page.screenshot({path:path.join(qa,filename)});result.screenshots.push(filename);
    return card;
  }
  await page.goto(origin + '/library/review/', { waitUntil: 'networkidle' });
  const summary = page.getByRole('region', { name: '館藏同步數量' });
  const first = page.locator('article[data-book-id]').first();
  await first.getByRole('button', { name: /^我想借《/ }).waitFor();
  const title = await first.getByRole('heading').textContent();
  const stock = (await summary.locator(':scope > div > strong').allTextContents()).map(text => Number.parseInt(text));
  await first.getByRole('button', { name: /^我想借《/ }).click();
  await page.getByRole('button', { name: /下一步/ }).click();
  const expectedDueDate = await page.getByRole('region', { name: '確認借書' }).locator('time').getAttribute('datetime');
  await captureAction('confirmation', page.getByRole('button', { name: /借這 1 本/ }));
  await page.getByRole('button', { name: /借這 1 本/ }).click();
  await page.getByRole('heading', { name: '借好了，開心閱讀！' }).waitFor();
  await captureAction('borrow-success', page.getByRole('button', { name: /選紙，蓋書名章/ }));
  await page.getByRole('button', { name: /選紙，蓋書名章/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  assert.match(await dialog.textContent(), new RegExp(escape(title)));
  assert.equal(await dialog.locator('canvas').count(), 0, 'layered printmaking works without WebGL');
  async function printBotanical(recipe) {
    assert.equal(await dialog.getAttribute('data-step'), 'plant');
    assert.equal(await dialog.getByTestId('print-next').count(), 0, 'printing stays hidden while choosing a plant');
    await dialog.getByTestId(`plant-${recipe.plant}`).click();
    await dialog.getByTestId('botanical-next').click();
    assert.equal(await dialog.getAttribute('data-step'), 'palette');
    assert.equal(await dialog.getByTestId(`layout-${recipe.layout}`).isVisible(), false, 'extra composition controls start collapsed');
    await dialog.getByTestId(`palette-${recipe.palette}`).click();
    await dialog.locator('summary').filter({ hasText: '再調整一下' }).click();
    await dialog.getByTestId(`layout-${recipe.layout}`).click();
    await dialog.getByTestId(`pattern-${recipe.pattern}`).click();
    await dialog.getByTestId('botanical-next').click();
    assert.equal(await dialog.getAttribute('data-step'), 'print');
    assert.equal(await dialog.getByTestId('botanical-paper').getAttribute('data-recipe'), recipeCode(recipe));
    for (let count = 1; count <= 4; count++) {
      await dialog.getByTestId('print-next').click();
      await page.waitForFunction(expected => document.querySelector('[data-testid=print-ritual]')?.getAttribute('data-printed-count') === String(expected), count);
      if (count < 4) assert.notEqual(await dialog.getAttribute('data-phase'), 'success', 'the first three passes do not collect a stamp');
    }
    await page.waitForFunction(() => document.querySelector('[data-testid=print-ritual]')?.getAttribute('data-phase') === 'success');
    assert.equal(await dialog.getByTestId('botanical-paper').getAttribute('data-recipe'), recipeCode(recipe), 'saved print preserves all four selected recipe choices');
    await dialog.getByRole('button', { name: '查看我的作品', exact: true }).click();
  }
  const paper = 3;
  await page.getByTestId('paper-title-ritual').waitFor();
  assert.equal(await dialog.getByTestId('botanical-next').count(), 0, 'borrowing only offers paper and the book-title stamp');
  await dialog.getByTestId(`paper-${paper}`).click();
  await dialog.getByTestId('paper-stamp').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=paper-title-ritual]')?.getAttribute('data-phase') === 'success');
  assert.ok(await dialog.locator(`[data-paper="${paper}"], [data-paper-stock="${paper}"]`).count() > 0, 'borrowed print saves the selected paper');
  assert.equal(await dialog.locator('[data-botanical-recipe]').count(), 0, 'the first title stamp does not contain a plant recipe');
  assert.match(await dialog.textContent(), new RegExp(escape(title)));
  const titleImprint = await dialog.locator('[data-book-title]').first().textContent();
  assert.equal(titleImprint, title, 'borrowed paper carries the real book title');
  await dialog.getByRole('button', { name: '查看我的作品', exact: true }).click();
  result.checks.push('borrow receipt opens its exact loan; paper and the book-title stamp save the first state of one reading artwork');
  const readingCard = await completedArtwork(title,'borrow');
  assert.equal(await page.getByRole('tabpanel').getByRole('heading', { name: title, exact: true }).count(), 1);
  assert.equal(await readingCard.count(), 1);
  assert.ok(await readingCard.locator(`[data-paper="${paper}"], [data-paper-stock="${paper}"]`).count() > 0);
  assert.equal(await readingCard.locator('[data-botanical-recipe]').count(), 0);
  await page.getByRole('button', { name: '更新閱讀護照', exact: true }).click();
  await page.getByRole('button', { name: '放大《' + title + '》的閱讀作品', exact: true }).click();
  assert.equal(await dialog.getAttribute('data-phase'), 'success');
  assert.ok(await dialog.locator(`[data-paper="${paper}"], [data-paper-stock="${paper}"]`).count() > 0);
  assert.equal(await dialog.getByTestId('print-next').count(), 0, 'reopening a saved stamp cannot claim it again');
  assert.equal(await dialog.getByTestId('paper-stamp').count(), 0, 'saved paper and title cannot be claimed again');
  await dialog.getByRole('button', { name: '回到閱讀作品', exact: true }).click();
  await page.getByRole('tab', { name: /可以蓋章/ }).click();
  assert.equal(await page.getByRole('button', { name: title + '，蓋歸還紀念章', exact: true }).count(), 0, 'return stamp remains unavailable before staff receives the book');
  result.checks.push('refresh and saved-view reopen preserve the paper and title; plant printing is locked before physical staff receipt');
  await page.getByRole('button', { name: '找書借書', exact: true }).click();
  await page.waitForFunction(expected => [...document.querySelectorAll('section[aria-label="館藏同步數量"] > div > strong')].map(e => Number.parseInt(e.textContent))[1] === expected, stock[1] - 1);
  result.checks.push('reader catalog immediately reflects the new borrowed copy');
  await page.getByRole('button', { name: '我的借閱', exact: true }).click();
  await page.getByRole('heading', { name: '我借的書', exact: true }).waitFor();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  const actualDue = await page.getByRole('region', { name: '目前借閱的書' }).locator('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) }).locator('time').first().getAttribute('datetime');
  const taipeiDay = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
  assert.equal(taipeiDay(actualDue), expectedDueDate, 'the saved loan retains the confirmed due date');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(qa, 'borrowed-cards-390.png'), fullPage: true });
  result.screenshots.push('borrowed-cards-390.png');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.getByRole('button', { name: /預覽工具/ }).click();
  await page.getByRole('button', { name: '工作人員點收', exact: true }).click();
  await page.getByRole('checkbox', { name: new RegExp('^' + escape(title)) }).check();
  await page.getByRole('button', { name: /核對點收/ }).click();
  await page.getByRole('checkbox', { name: /我已收到上述實體書/ }).check();
  await page.getByRole('button', { name: /確認點收 1 本/ }).click();
  await page.getByRole('heading', { name: '點收已完成' }).waitFor();
  await page.getByRole('button', { name: /預覽工具/ }).click();
  await page.getByRole('button', { name: '讀者借書', exact: true }).click();
  await page.waitForFunction(expected => [...document.querySelectorAll('section[aria-label="館藏同步數量"] > div > strong')].map(e => Number.parseInt(e.textContent))[1] === expected, stock[1]);
  await page.getByRole('button', { name: '閱讀護照', exact: true }).click();
  await page.getByRole('button', { name: title + '，蓋歸還紀念章', exact: true }).click();
  assert.ok(await dialog.locator(`[data-paper="${paper}"], [data-paper-stock="${paper}"]`).count() > 0, 'return printing inherits the original paper');
  const returnRecipe = { plant: 5, palette: 1, layout: 4, pattern: 2 };
  await printBotanical(returnRecipe);
  await completedArtwork(title,'return');
  assert.equal(await page.getByRole('tabpanel').getByRole('heading', { name: title, exact: true }).count(), 1);
  assert.equal(await readingCard.count(), 1, 'borrow and return remain one artwork for the same loan');
  assert.equal(await readingCard.locator(`svg[data-botanical-recipe="${recipeCode(returnRecipe)}"]`).count(), 1);
  assert.ok(await readingCard.locator(`[data-paper="${paper}"], [data-paper-stock="${paper}"]`).count() > 0, 'completed artwork still has its original paper');
  assert.equal(await readingCard.locator('[data-book-title]').textContent(), titleImprint, 'plant layers preserve the original book-title imprint');
  const stampSummary = page.getByRole('region', { name: '我的閱讀護照', exact: true }).locator('dl > div').filter({ has: page.getByText('留下印記', { exact: true }) });
  assert.match(await stampSummary.locator('dd').textContent(), /^2枚$/, 'one artwork contains two separately recorded events');
  result.checks.push('staff receipt restores inventory and unlocks plant/scenery overprinting on the same paper and title artwork');
  const passport = page.getByRole('region', { name: '我的閱讀護照', exact: true });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no horizontal overflow at ${width}px`);
    await passport.screenshot({ path: path.join(qa, `passport-collection-${width}.png`) });
    result.screenshots.push(`passport-collection-${width}.png`);
  }
  await page.getByRole('tab', { name: /閱讀旅程/ }).click();
  const timeline = page.getByRole('tabpanel');
  assert.equal(await timeline.getByRole('heading', { name: title, exact: true }).count(), 2);
  assert.match(await timeline.textContent(), /借出一本書/);
  assert.match(await timeline.textContent(), /完成歸還點收/);
  assert.doesNotMatch(await timeline.textContent(), /你看過的書|已讀完|閱讀完成|排行榜/);
  await passport.screenshot({ path: path.join(qa, 'passport-journey-320.png') });
  result.screenshots.push('passport-journey-320.png');
  result.checks.push('private collection and timeline remain usable at 1440, 390 and 320px without inventing reading completion');
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.outboundRequests, [], 'review never calls production services');
  console.log(JSON.stringify(result, null, 2));
} finally {
  writeFileSync(path.join(qa, 'results.json'), JSON.stringify(result, null, 2));
  await browser.close();
  server?.kill();
}
