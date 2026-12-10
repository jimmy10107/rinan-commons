import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Miniflare, Response } from 'miniflare';
import { parseStampInput, parseStampRecipe } from './passport.mjs';

const origin = 'https://www.rinancommons.com';
const base = 'https://passport.test';
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
const reportKey = 'report-only-test-0123456789-abcdef';

test('all 1,296 botanical recipes are bounded, canonical and versioned', () => {
  const values = new Set();
  for (let plant=0;plant<6;plant++) for (let palette=0;palette<6;palette++)
    for (let layout=0;layout<6;layout++) for (let pattern=0;pattern<6;pattern++) {
      const recipe={version:1,plant,palette,layout,pattern};
      const input=parseStampInput({loanId:'owned-loan',kind:'borrow',design:'rice',recipe});
      assert.deepEqual(input.recipe,recipe);
      values.add(JSON.stringify(input.recipe));
    }
  assert.equal(values.size,1296);
  const valid={version:1,plant:0,palette:1,layout:2,pattern:3};
  for (const recipe of [null,undefined,[],{},'{}',{...valid,version:2},{...valid,version:'1'},
    {...valid,plant:-1},{...valid,plant:6},{...valid,palette:1.5},{...valid,layout:'2'},
    {...valid,pattern:true},{...valid,pattern:NaN},{...valid,plant:Infinity},
    {...valid,memberId:'someone-else'},{...valid,svg:'<svg/>'},
    JSON.parse('{"version":1,"plant":0,"palette":1,"layout":2,"pattern":3,"__proto__":{}}')]) {
    assert.equal(parseStampRecipe(recipe),null);
    assert.ok(parseStampInput({loanId:'owned-loan',kind:'borrow',design:'rice',recipe}).error);
  }
  assert.ok(parseStampInput({loanId:'owned-loan',kind:'borrow',design:'river',recipe:valid}).error);
  assert.deepEqual(parseStampInput({loanId:'owned-loan',kind:'borrow',design:'rail'}),
    {loanId:'owned-loan',kind:'borrow',design:'rail'},'legacy API clients retain their exact contract');
});

test('paper choices are borrow-only and cannot submit titles or override return paper', () => {
  const base={loanId:'owned-loan',kind:'borrow',design:'rice'};
  for(let paper=0;paper<6;paper++) assert.deepEqual(parseStampInput({...base,paper}),{...base,paper});
  const recipe={version:1,plant:0,palette:1,layout:2,pattern:3};
  for(const body of [
    ...[-1,6,1.5,'2',null,undefined,true,{},NaN].map(paper=>({...base,paper})),
    {...base,paper:2,recipe},{...base,paper:2,design:'rail'},
    {...base,paper:2,title:'Forged title'},{...base,paper:2,bookTitle:'<svg/onload=alert(1)>'},
    {...base,kind:'return',paper:2},{...base,kind:'return',paper:2,recipe},
    {...base,kind:'return',recipe:{...recipe,paper:2}},
  ]) assert.ok(parseStampInput(body).error);
  assert.deepEqual(parseStampInput({...base,kind:'return',recipe}),{...base,kind:'return',recipe});
});

test('the shared catalog and personal passport against actual workerd and D1', async t => {
  const runtime = new Miniflare({
    modules: true, scriptPath: fileURLToPath(new URL('./worker.js', import.meta.url)),
    compatibilityDate: '2026-05-01', d1Databases: ['DB'],
    bindings: { APP_ORIGIN: origin, LINE_CHANNEL_ID: '2012936362', ADMIN_IDS: 'staff',
      PUBLIC_BORROWING_ENABLED: 'true', LIBRARY_REPORT_KEY: reportKey },
    outboundService: async request => {
      assert.equal(request.url, 'https://api.line.me/oauth2/v2.1/verify');
      const params = new URLSearchParams(await request.text());
      assert.equal(params.get('client_id'), '2012936362');
      const token = params.get('id_token');
      assert.notEqual(token, reportKey);
      if (token === 'wrong-channel') return Response.json({ sub: 'staff', aud: 'other-channel' });
      return ['reader-a','reader-b','staff'].includes(token)
        ? Response.json({ sub: token, aud: '2012936362' }) : Response.json({}, { status: 400 });
    },
  });
  t.after(() => runtime.dispose());
  const db = await runtime.getD1Database('DB');
  const parser = new DatabaseSync(':memory:');
  const statements = [];
  for (let rest = schema.trim(); rest;) {
    const statement = parser.prepare(rest);
    statement.run(); statements.push(statement.sourceSQL);
    rest = rest.slice(statement.sourceSQL.length).trim();
  }
  parser.close();
  await db.batch(statements.map(sql => db.prepare(sql)));
  for (const member of ['reader-a','reader-b','phone-reader']) await db.batch([
    db.prepare('INSERT INTO members(id) VALUES (?)').bind(member),
    db.prepare('INSERT INTO library_profiles VALUES (?,?,?,?)').bind(member,'PRIVATE-PHONE-'+member,'PRIVATE-EMAIL-'+member,'PRIVATE-NAME-'+member),
    db.prepare('INSERT INTO member_contacts VALUES (?,1,?,?)').bind(member,'PRIVATE-CONTACT-'+member,'PRIVATE-CONTACT-EMAIL-'+member),
    db.prepare('INSERT INTO library_chat_links VALUES (?,?,0)').bind(member,'PRIVATE-RECIPIENT-'+member),
  ]);
  const phoneToken = 'lib.' + 'b'.repeat(64);
  await db.prepare('INSERT INTO library_sessions VALUES (?,?,?)').bind(
    createHash('sha256').update(phoneToken).digest('hex'), 'phone-reader', Date.now() + 3600000).run();
  const books = [
    ['book-001','兩冊可借的書',2,1], ['book-002','最後一本',1,1], ['book-003','暫停借閱的書',3,0],
    ['book-117','館內閱讀',1,1], ['book-004','尚無冊數',0,1], ['book-005','歷史閱讀書',1,1],
  ];
  await db.batch(books.map(([id,title,copies,active]) => db.prepare(
    'INSERT INTO books(id,title,author,isbn,cover,copies,active) VALUES (?,?,?, ?,?,?,?)'
  ).bind(id,title,'作者 '+id,'9780000000000','/books/assets/covers/'+id.slice(5)+'.webp',copies,active)));

  function api(path, token, { body, method, headers = {} } = {}) {
    return runtime.dispatchFetch(base + path, { method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: { Origin: origin, ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
  }
  async function json(response, expected = 200) {
    assert.equal(response.status, expected);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
  }
  async function ledger() {
    return Object.fromEntries(await Promise.all(['books','loans','events','library_desk_receipts','members',
      'library_profiles','member_contacts','library_chat_links'].map(async table => [table,
      (await db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()).results])));
  }
  async function identicalCatalog() {
    const catalog = await json(await api('/api/catalog'));
    const memberBooks = await json(await api('/api/books','reader-a'));
    const legacy = await json(await api('/api/shelf-status'));
    assert.deepEqual(catalog.books, memberBooks);
    assert.deepEqual(legacy, catalog.books.map(({id,status}) => ({id,status})));
    assert.equal(catalog.summary.titles, catalog.books.length);
    assert.equal(catalog.summary.borrowedCopies, (await db.prepare('SELECT count(*) AS count FROM loans WHERE returned_at IS NULL').first()).count);
    return catalog;
  }
  let loanId, winner, other;

  await t.test('public inventory is one complete non-private projection, including unavailable titles', async () => {
    const result = await identicalCatalog();
    assert.equal(result.schemaVersion, 1);
    assert.equal(result.publicBorrowingEnabled, true);
    assert.match(result.generatedAt, /Z$/);
    assert.deepEqual(result.summary, { titles: 6, copies: 8, borrowedCopies: 0, availableCopies: 4,
      availableTitles: 3, borrowedTitles: 0, roomOnlyTitles: 1, pausedTitles: 2 });
    assert.equal(result.books.find(book => book.id === 'book-003').status, '暫停借閱');
    assert.equal(result.books.find(book => book.id === 'book-117').available, 0);
    assert.ok(!result.books.some(book => book.id === 'book-133'), 'static-only titles do not become inventory');
    for (const row of result.books) assert.deepEqual(Object.keys(row).sort(),
      ['id','title','author','isbn','cover','copies','borrowed','available','status'].sort());
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE-|member|recipient|staff|loan_id|phone|email/);
    assert.deepEqual(await json(await api('/api/books?q=%25_','reader-a')), []);
    assert.equal((await api('/api/catalog',null,{headers:{Origin:'https://unrelated.test'}})).status,403);
    assert.equal((await api('/api/catalog',null,{method:'POST'})).status,405);
  });

  await t.test('passport and stamp routes require a real reader credential; report access cannot claim stamps', async () => {
    for (const token of [undefined, 'invalid', 'wrong-channel', reportKey]) {
      assert.equal((await api('/api/me/passport', token)).status, 401);
      assert.equal((await api('/api/me/stamps', token, {body:{loanId:'missing',kind:'borrow',design:'rice'}})).status, 401);
    }
    assert.equal((await api('/api/me/stamps','reader-a',{method:'GET'})).status,405);
    const empty = await json(await api('/api/me/passport', phoneToken));
    assert.deepEqual(empty.loans, []);
    assert.deepEqual(empty.stamps, []);
    assert.deepEqual(empty.summary, { borrowedBooks:0,borrowCount:0,openLoans:0,returnedLoans:0,receivedReturns:0,
      stampCount:0,borrowStamps:0,returnStamps:0,claimableStamps:0 });
  });

  await t.test('competing real loans change the public and authenticated stock together', async () => {
    const contenders = ['reader-a','reader-b'];
    const results = await Promise.all(contenders.map(async token => {
      const response = await api('/api/borrow',token,{body:{ids:['book-002']}});
      return {token,status:response.status,body:await response.json()};
    }));
    assert.deepEqual(results.map(row=>row.status).sort(),[200,409]);
    const accepted = results.find(row=>row.status===200);
    winner = accepted.token; other = contenders.find(token=>token!==winner);
    loanId = accepted.body.loans[0].id;
    assert.match(loanId,/^[0-9a-f-]{36}$/);
    assert.equal(accepted.body.loans[0].contact_code,loanId.slice(0,8).toUpperCase());
    const catalog = await identicalCatalog();
    const book = catalog.books.find(row=>row.id==='book-002');
    assert.deepEqual([book.copies,book.borrowed,book.available,book.status],[1,1,0,'已出借']);
    assert.equal(catalog.summary.borrowedTitles,1);
    const passport = await json(await api('/api/me/passport',winner));
    assert.equal(passport.loans[0].id,loanId);
    assert.deepEqual(passport.loans[0].eligibleKinds,['borrow']);
    assert.equal(passport.summary.borrowedBooks,1);
    assert.equal(passport.summary.borrowCount,1);
    const legacy = await json(await api('/api/me/loans',winner));
    assert.equal(legacy[0].author,'作者 book-002');
    assert.equal(legacy[0].cover,'/books/assets/covers/002.webp');
    assert.equal(legacy[0].received_at,null);
  });

  await t.test('a reader manually claims one persistent borrow stamp, safely under concurrent presses', async () => {
    const before = await ledger();
    const responses = await Promise.all(Array.from({length:8},(_,i)=>api('/api/me/stamps',winner,
      {body:{loanId,kind:'borrow',design:['rice','river','rail'][i%3]}}).then(response=>json(response))));
    assert.equal(responses.filter(row=>!row.alreadyStamped).length,1);
    assert.equal(responses.filter(row=>row.alreadyStamped).length,7);
    const first = responses[0].stamp;
    for (const response of responses) assert.deepEqual(response.stamp,first);
    const actual = await db.prepare('SELECT * FROM library_passport_stamps WHERE loan_id=?').bind(loanId).all();
    assert.equal(actual.results.length,1);
    const loan = await db.prepare('SELECT borrowed_at FROM loans WHERE id=?').bind(loanId).first();
    assert.equal(first.eventAt,loan.borrowed_at);
    assert.ok(Date.parse(first.stampedAt)>=Date.parse(first.eventAt));
    assert.equal(first.id,loanId+':borrow');
    const again = await json(await api('/api/me/stamps',winner,{body:{loanId,kind:'borrow',design:'rail'}}));
    assert.equal(again.alreadyStamped,true);
    assert.deepEqual(again.stamp,first);
    const saved = await json(await api('/api/me/passport',winner));
    assert.deepEqual(saved.stamps,[first]);
    assert.deepEqual(saved.loans[0].eligibleKinds,[]);
    assert.equal(saved.summary.stampCount,1);
    assert.equal(saved.summary.returnedLoans,0);
    assert.deepEqual(await ledger(),before,'a stamp cannot borrow, return, renew or edit contacts');
  });

  await t.test('ownership and receipt eligibility cannot be bypassed with client fields or staff privilege', async () => {
    const before = await ledger();
    for (const token of [other,'staff',phoneToken]) {
      assert.equal((await api('/api/me/stamps',token,{body:{loanId,kind:'borrow',design:'rice'}})).status,404);
      const passport = await json(await api('/api/me/passport',token));
      assert.ok(!passport.loans.some(loan=>loan.id===loanId));
      assert.ok(!passport.stamps.some(stamp=>stamp.loanId===loanId));
    }
    const missing = await json(await api('/api/me/stamps',winner,{body:{loanId:'missing',kind:'borrow',design:'rice'}}),404);
    const foreign = await json(await api('/api/me/stamps',other,{body:{loanId,kind:'borrow',design:'rice'}}),404);
    assert.deepEqual(missing,foreign);
    for (const body of [null,[],{},'{', {loanId,kind:'complete',design:'rice'}, {loanId,kind:'borrow',design:'custom'},
      {loanId,kind:'borrow',design:'rice',memberId:winner}, {loanId,kind:'borrow',design:'rice',eventAt:'2000-01-01'},
      {loanId:'x'.repeat(129),kind:'borrow',design:'rice'}]) {
      assert.equal((await api('/api/me/stamps',winner,{body})).status,400);
    }
    assert.equal((await api('/api/me/stamps',winner,{body:{loanId,kind:'return',design:'river'}})).status,409);
    assert.equal((await api('/api/admin/return',winner,{body:{ids:[loanId]}})).status,403);
    assert.equal((await api('/api/return',winner,{body:{ids:[loanId]}})).status,403);
    assert.deepEqual(await ledger(),before);
  });

  await t.test('only an actual staff receipt permits a return stamp and inventory becomes available first', async () => {
    assert.equal((await json(await api('/api/admin/return','staff',{body:{ids:[loanId]}}))).changed,1);
    const catalog = await identicalCatalog();
    assert.deepEqual(catalog.books.filter(book=>book.id==='book-002').map(book=>[book.borrowed,book.available,book.status]),[[0,1,'可借閱']]);
    const passport = await json(await api('/api/me/passport',winner));
    assert.deepEqual(passport.loans[0].eligibleKinds,['return']);
    assert.equal(passport.summary.receivedReturns,1);
    assert.equal(passport.summary.returnedLoans,1);
    assert.equal(passport.summary.stampCount,1,'staff returns do not automatically stamp on behalf of the reader');
    const receipt = await db.prepare('SELECT received_at FROM library_desk_receipts WHERE loan_id=?').bind(loanId).first();
    const before = await ledger();
    const results = await Promise.all(['rice','river','rail'].map(design=>api('/api/me/stamps',winner,
      {body:{loanId,kind:'return',design}}).then(response=>json(response))));
    assert.equal(results.filter(row=>!row.alreadyStamped).length,1);
    assert.equal(results[0].stamp.eventAt,receipt.received_at);
    assert.deepEqual(await ledger(),before);
    const after = await json(await api('/api/me/passport',winner));
    assert.equal(after.summary.stampCount,2);
    assert.equal(after.summary.returnStamps,1);
    assert.deepEqual(after.loans[0].eligibleKinds,[]);
    const next = await json(await api('/api/borrow',winner,{body:{ids:['book-002']}}));
    assert.notEqual(next.loans[0].id,loanId);
    const repeatedBook = await json(await api('/api/me/passport',winner));
    assert.equal(repeatedBook.summary.borrowedBooks,1);
    assert.equal(repeatedBook.summary.borrowCount,2);
    assert.equal(repeatedBook.summary.claimableStamps,1);
  });

  await t.test('historical stamps retain event dates, and a legacy returned flag is not a staff receipt', async () => {
    const historic = 'historical-loan';
    await db.prepare('INSERT INTO loans(id,member_id,book_id,borrowed_at,due_at,returned_at) VALUES (?,?,?,?,?,?)')
      .bind(historic,other,'book-005','2020-01-01 03:00:00','2020-01-15T03:00:00Z','2020-01-14 04:00:00').run();
    const before = await json(await api('/api/me/passport',other));
    const loan = before.loans.find(row=>row.id===historic);
    assert.equal(loan.receivedAt,null);
    assert.equal(loan.borrowedAt,'2020-01-01T03:00:00.000Z');
    assert.deepEqual(loan.eligibleKinds,['borrow']);
    assert.equal(before.summary.returnedLoans,1);
    assert.equal(before.summary.receivedReturns,0);
    assert.equal((await api('/api/me/stamps',other,{body:{loanId:historic,kind:'return',design:'river'}})).status,409);
    const borrow = await json(await api('/api/me/stamps',other,{body:{loanId:historic,kind:'borrow',design:'rice'}}));
    assert.equal(borrow.stamp.eventAt,'2020-01-01T03:00:00.000Z');
    assert.ok(Date.parse(borrow.stamp.stampedAt)>Date.parse(borrow.stamp.eventAt));
    // A preserved historical staff receipt is valid evidence even when collected much later.
    await db.prepare('INSERT INTO library_desk_receipts VALUES (?,?,?)').bind(historic,'staff','2020-01-14 04:00:00').run();
    const returned = await json(await api('/api/me/stamps',other,{body:{loanId:historic,kind:'return',design:'rail'}}));
    assert.equal(returned.stamp.eventAt,'2020-01-14T04:00:00.000Z');
    assert.ok(Date.parse(returned.stamp.stampedAt)>Date.parse(returned.stamp.eventAt));
    const result = await json(await api('/api/me/passport',other));
    assert.equal(result.summary.receivedReturns,1);
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE-|"(?:member_id|memberId|staff_id|recipient|email|phone|finishedBooks|readCount)":/);
    assert.deepEqual(Object.keys(result.stamps[0]).sort(),['id','loanId','kind','design','eventAt','stampedAt'].sort());
  });

  await t.test('custom recipes persist atomically, remain immutable and unlock only after real events', async () => {
    const passport=await json(await api('/api/me/passport',winner));
    const own=passport.loans.find(loan=>loan.id!==loanId && !loan.returnedAt);
    assert.ok(own);
    const before=await ledger();
    const request={loanId:own.id,kind:'borrow',design:'rice'};
    const variants=Array.from({length:8},(_,i)=>({version:1,plant:i%6,palette:(i+1)%6,layout:(i+2)%6,pattern:(i+3)%6}));
    const results=await Promise.all(variants.map(recipe=>api('/api/me/stamps',winner,{body:{...request,recipe}}).then(response=>json(response))));
    assert.equal(results.filter(result=>!result.alreadyStamped).length,1);
    const saved=results.find(result=>!result.alreadyStamped).stamp;
    assert.ok(variants.some(recipe=>JSON.stringify(recipe)===JSON.stringify(saved.recipe)));
    for(const result of results) assert.deepEqual(result.stamp,saved);
    const row=await db.prepare('SELECT recipe_json FROM library_passport_stamps WHERE loan_id=? AND kind=?').bind(own.id,'borrow').first();
    assert.deepEqual(JSON.parse(row.recipe_json),saved.recipe);
    const refreshed=await json(await api('/api/me/passport',winner));
    assert.deepEqual(refreshed.stamps.find(stamp=>stamp.id===saved.id),saved);
    assert.deepEqual(refreshed.loans.find(loan=>loan.id===own.id).stamps.borrow,saved);
    const legacyRepeat=await json(await api('/api/me/stamps',winner,{body:{...request,design:'rail'}}));
    assert.equal(legacyRepeat.alreadyStamped,true);
    assert.deepEqual(legacyRepeat.stamp,saved,'a legacy client cannot replace an existing custom print');
    const invalid={...variants[0],plant:6};
    assert.equal((await api('/api/me/stamps',winner,{body:{...request,recipe:invalid}})).status,400);
    for(const token of [other,'staff',phoneToken]) {
      assert.equal((await api('/api/me/stamps',token,{body:{...request,recipe:variants[0]}})).status,404);
    }
    assert.equal((await api('/api/me/stamps',winner,{body:{...request,kind:'return',recipe:variants[0]}})).status,409);
    assert.deepEqual(await ledger(),before,'recipe creation is isolated from loans, stock and contacts');
    await json(await api('/api/admin/return','staff',{body:{ids:[own.id]}}));
    const afterReceipt=await ledger();
    const returnRecipe={version:1,plant:5,palette:5,layout:5,pattern:5};
    const returned=await json(await api('/api/me/stamps',winner,{body:{...request,kind:'return',recipe:returnRecipe}}));
    assert.deepEqual(returned.stamp.recipe,returnRecipe);
    assert.equal(returned.stamp.paper,0,'legacy borrowing artwork receives the default paper without rewriting its original record');
    assert.equal(returned.stamp.kind,'return');
    assert.equal(returned.stamp.eventAt,(await db.prepare('SELECT received_at FROM library_desk_receipts WHERE loan_id=?').bind(own.id).first()).received_at);
    assert.deepEqual(await ledger(),afterReceipt);
    const restored=await json(await api('/api/me/passport',winner));
    assert.deepEqual(restored.stamps.find(stamp=>stamp.id===returned.stamp.id),returned.stamp);
    assert.equal(restored.stamps.filter(stamp=>stamp.loanId===own.id).length,2);
  });

  await t.test('borrow title paper is immutable and the return print inherits that same sheet atomically', async () => {
    const borrowed=await json(await api('/api/borrow',winner,{body:{ids:['book-005']}}));
    const id=borrowed.loans[0].id;
    const before=await ledger();
    const base={loanId:id,kind:'borrow',design:'rice'};
    const results=await Promise.all([2,3,4,5,2,3,4,5].map(paper=>api('/api/me/stamps',winner,{body:{...base,paper}}).then(response=>json(response))));
    assert.equal(results.filter(result=>!result.alreadyStamped).length,1);
    const saved=results.find(result=>!result.alreadyStamped).stamp;
    assert.ok(saved.paper>=2 && saved.paper<=5);
    assert.equal('recipe' in saved,false,'borrowing stores the paper/book-title event, not plant artwork');
    for(const result of results) assert.deepEqual(result.stamp,saved);
    const stored=await db.prepare('SELECT recipe_json FROM library_passport_stamps WHERE loan_id=? AND kind=?').bind(id,'borrow').first();
    assert.deepEqual(JSON.parse(stored.recipe_json),{version:2,paper:saved.paper});
    const read=(await json(await api('/api/me/passport',winner))).loans.find(loan=>loan.id===id);
    assert.deepEqual(read.stamps.borrow,saved);
    assert.equal(read.title,'歷史閱讀書','the title comes from the actual library record');
    assert.deepEqual(read.eligibleKinds,[]);
    const repeated=await json(await api('/api/me/stamps',winner,{body:{...base,paper:0}}));
    assert.equal(repeated.alreadyStamped,true);assert.deepEqual(repeated.stamp,saved);
    for(const token of [other,'staff',phoneToken]) assert.equal((await api('/api/me/stamps',token,{body:{...base,paper:1}})).status,404);
    for(const extra of [{title:'Another book'},{bookTitle:'<script>forged</script>'},{recipe:{version:1,plant:0,palette:0,layout:0,pattern:0}}])
      assert.equal((await api('/api/me/stamps',winner,{body:{...base,paper:1,...extra}})).status,400);
    const returnRecipe={version:1,plant:3,palette:2,layout:1,pattern:5};
    const returning={loanId:id,kind:'return',design:'rice',recipe:returnRecipe};
    assert.equal((await api('/api/me/stamps',winner,{body:returning})).status,409,'a title stamp never substitutes for a staff receipt');
    assert.deepEqual(await ledger(),before);
    await json(await api('/api/admin/return','staff',{body:{ids:[id]}}));
    const afterReceipt=await ledger();
    const ready=(await json(await api('/api/me/passport',winner))).loans.find(loan=>loan.id===id);
    assert.deepEqual(ready.eligibleKinds,['return']);
    assert.equal((await api('/api/me/stamps',winner,{body:{...returning,paper:0}})).status,400,'return paper cannot be chosen or spoofed by the client');
    const returned=await json(await api('/api/me/stamps',winner,{body:returning}));
    assert.equal(returned.stamp.paper,saved.paper);
    assert.deepEqual(returned.stamp.recipe,returnRecipe);
    const actual=await db.prepare('SELECT recipe_json FROM library_passport_stamps WHERE loan_id=? AND kind=?').bind(id,'return').first();
    assert.deepEqual(JSON.parse(actual.recipe_json),{version:2,paper:saved.paper,plant:3,palette:2,layout:1,pattern:5});
    assert.ok(actual.recipe_json.length<=128);
    const again=await json(await api('/api/me/stamps',winner,{body:{...returning,recipe:{version:1,plant:0,palette:0,layout:0,pattern:0}}}));
    assert.equal(again.alreadyStamped,true);assert.deepEqual(again.stamp,returned.stamp);
    const restored=(await json(await api('/api/me/passport',winner))).loans.find(loan=>loan.id===id);
    assert.deepEqual(restored.stamps,{borrow:saved,return:returned.stamp});
    assert.deepEqual(await ledger(),afterReceipt,'adding scenery cannot change borrowing/return/inventory/contact data');
  });

  await t.test('staff receipt alone cannot skip the title impression, while legacy saved records retain their exact shape', async () => {
    const borrowed=await json(await api('/api/borrow',winner,{body:{ids:['book-005']}}));
    const id=borrowed.loans[0].id;
    await json(await api('/api/admin/return','staff',{body:{ids:[id]}}));
    const request={loanId:id,kind:'return',design:'rice',recipe:{version:1,plant:0,palette:0,layout:0,pattern:0}};
    const before=await ledger();
    const blocked=await json(await api('/api/me/stamps',winner,{body:request}),409);
    assert.match(blocked.error,/先.*書名章/);
    assert.deepEqual((await json(await api('/api/me/passport',winner))).loans.find(loan=>loan.id===id).eligibleKinds,['borrow']);
    assert.equal((await db.prepare('SELECT count(*) AS count FROM library_passport_stamps WHERE loan_id=?').bind(id).first()).count,0);
    assert.deepEqual(await ledger(),before);
    const title=await json(await api('/api/me/stamps',winner,{body:{loanId:id,kind:'borrow',design:'rice',paper:0}}));
    assert.equal(title.stamp.paper,0,'zero is a stored paper choice, never treated as absent');
    const returned=await json(await api('/api/me/stamps',winner,{body:request}));
    assert.equal(returned.stamp.paper,0);

    const legacyId='legacy-return-without-title';
    await db.prepare('INSERT INTO loans(id,member_id,book_id,borrowed_at,due_at,returned_at) VALUES (?,?,?,?,?,?)')
      .bind(legacyId,winner,'book-005','2020-01-01T00:00:00Z','2020-01-15T00:00:00Z','2020-01-14T00:00:00Z').run();
    await db.prepare('INSERT INTO library_desk_receipts VALUES (?,?,?)').bind(legacyId,'staff','2020-01-14T00:00:00Z').run();
    const legacy=await json(await api('/api/me/stamps',winner,{body:{loanId:legacyId,kind:'return',design:'rail'}}));
    assert.equal('paper' in legacy.stamp,false);assert.equal('recipe' in legacy.stamp,false);
    const legacyRepeat=await json(await api('/api/me/stamps',winner,{body:{...request,loanId:legacyId}}));
    assert.equal(legacyRepeat.alreadyStamped,true);assert.deepEqual(legacyRepeat.stamp,legacy.stamp);

    const v1Id='saved-v1-return-without-title';
    await db.prepare('INSERT INTO loans(id,member_id,book_id,borrowed_at,due_at,returned_at) VALUES (?,?,?,?,?,?)')
      .bind(v1Id,winner,'book-005','2020-01-01T00:00:00Z','2020-01-15T00:00:00Z','2020-01-14T00:00:00Z').run();
    await db.prepare('INSERT INTO library_desk_receipts VALUES (?,?,?)').bind(v1Id,'staff','2020-01-14T00:00:00Z').run();
    const v1={version:1,plant:4,palette:3,layout:2,pattern:1};
    await db.prepare('INSERT INTO library_passport_stamps(loan_id,kind,design,event_at,stamped_at,recipe_json) VALUES (?,?,?,?,?,?)')
      .bind(v1Id,'return','rice','2020-01-14T00:00:00.000Z','2026-12-10T00:00:00.000Z',JSON.stringify(v1)).run();
    const raw=await db.prepare('SELECT * FROM library_passport_stamps WHERE loan_id=?').bind(v1Id).first();
    const restored=(await json(await api('/api/me/passport',winner))).stamps.find(stamp=>stamp.loanId===v1Id);
    assert.deepEqual(restored.recipe,v1);assert.equal('paper' in restored,false);
    const preserved=await json(await api('/api/me/stamps',winner,{body:{...request,loanId:v1Id}}));
    assert.equal(preserved.alreadyStamped,true);assert.deepEqual(preserved.stamp,restored);
    assert.deepEqual(await db.prepare('SELECT * FROM library_passport_stamps WHERE loan_id=?').bind(v1Id).first(),raw);
  });

  await t.test('verified account linking retains existing loan stamps under the canonical owner', async () => {
    const before = await json(await api('/api/me/passport',winner));
    await json(await api('/api/me/line',phoneToken,{body:{},headers:{'X-Library-Line':winner}}));
    const phone = await json(await api('/api/me/passport',phoneToken));
    const line = await json(await api('/api/me/passport',winner));
    assert.deepEqual(phone.loans,before.loans);
    assert.deepEqual(phone.stamps,before.stamps);
    assert.deepEqual(line.stamps,before.stamps);
    assert.equal((await db.prepare('SELECT count(*) AS count FROM loans WHERE member_id=?').bind(winner).first()).count,0);
    assert.ok(!(await json(await api('/api/me/passport',other))).stamps.some(stamp=>stamp.loanId===loanId));
  });

  await t.test('friend-loan dates distinguish the original due date from the effective final date', async () => {
    const originalDue = new Date(Date.now()-86400000).toISOString();
    const historicBorrow = new Date(Date.now()-19*86400000).toISOString();
    await db.batch([
      db.prepare('INSERT INTO loans(id,member_id,book_id,borrowed_at,due_at) VALUES (?,?,?,?,?)')
        .bind('friend-loan','phone-reader','book-005',historicBorrow,originalDue),
      db.prepare('INSERT INTO library_friend_loans(loan_id,original_due) VALUES (?,?)').bind('friend-loan',originalDue),
    ]);
    const before = await json(await api('/api/me/passport',phoneToken));
    const loan = before.loans.find(row=>row.id==='friend-loan');
    assert.equal(loan.renewal,'pending');
    assert.equal(loan.overdue,false);
    assert.equal(Date.parse(loan.effectiveDueAt)-Date.parse(loan.dueAt),18*86400000);
    assert.deepEqual(loan.eligibleKinds,['borrow']);
    const ledgerBeforeStamp = await ledger();
    await json(await api('/api/me/stamps',phoneToken,{body:{loanId:'friend-loan',kind:'borrow',design:'river'}}));
    assert.deepEqual(await ledger(),ledgerBeforeStamp);
    assert.equal((await db.prepare("SELECT renewed FROM library_friend_loans WHERE loan_id='friend-loan'").first()).renewed,0);
    await json(await api('/api/admin/return','staff',{body:{ids:['friend-loan']}}));
    const after = (await json(await api('/api/me/passport',phoneToken))).loans.find(row=>row.id==='friend-loan');
    assert.equal(after.renewal,'completed');
    assert.equal(after.effectiveDueAt,loan.effectiveDueAt);
    assert.deepEqual(after.eligibleKinds,['return']);
  });

  await t.test('partial-copy stock and policy changes stay identical across every discovery endpoint without a 200-title cap', async () => {
    await json(await api('/api/borrow','reader-a',{body:{ids:['book-001']}}));
    let catalog = await identicalCatalog();
    let partial = catalog.books.find(book=>book.id==='book-001');
    assert.deepEqual([partial.copies,partial.borrowed,partial.available,partial.status],[2,1,1,'可借閱']);
    await json(await api('/api/admin/catalog','staff',{body:{ids:['book-001'],roomOnly:true}}));
    catalog = await identicalCatalog(); partial = catalog.books.find(book=>book.id==='book-001');
    assert.deepEqual([partial.copies,partial.borrowed,partial.available,partial.status],[2,1,0,'限館內閱讀']);
    await db.batch(Array.from({length:201},(_,i)=>db.prepare('INSERT INTO books(id,title,copies) VALUES (?,?,1)')
      .bind('additional-'+i,'新增書目 '+i)));
    catalog = await identicalCatalog();
    assert.equal(catalog.books.length,207);
    assert.equal(catalog.summary.titles,207);
    assert.equal(catalog.summary.copies,209);
  });
});
