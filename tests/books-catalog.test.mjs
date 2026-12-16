import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shelfHarness, catalogFixture, report } from './books-catalog-fixture.mjs';

test('the D1 snapshot owns titles, counts and circulation; local data only enriches metadata', () => {
  const h = shelfHarness(), payload = catalogFixture();
  assert.equal(h.metadata.length, 158);
  assert.equal(h.context.filterBooks(h.metadata, "老王", "", "all").length, 25);
  h.load(payload);
  const books = h.context.catalogBooks(), first = books.find(book => book.id === 'book-001');
  assert.equal(first.title, '刻意練習・後端同步');
  assert.equal(first.author, '後端作者');
  assert.equal(first.cat, '學習方法');
  assert.ok(first.sum);
  assert.equal(h.context.circulation(first).note, '現在可借 2 本・館藏共 3 本');
  assert.equal(h.state.snapshot.summary.titles, payload.books.length);
  assert.equal(h.state.snapshot.summary.borrowedCopies, 2);
  assert.equal(books.find(book => book.id === 'book-999').title, '新同步的書');
  assert.equal(books.find(book => book.id === 'book-999').cat, '其他選書');
});

test('missing static records are unsynced and planter names never decide availability', () => {
  const h = shelfHarness(); h.load(catalogFixture());
  const books = h.context.catalogBooks();
  assert.equal(h.context.circulation(books.find(book => book.id === 'book-133')).kind, 'unsynced');
  assert.equal(h.context.circulation(books.find(book => book.id === 'book-133')).canBorrow, false);
  const donated = books.find(book => book.id === 'book-117');
  assert.equal(donated.planter, '孫珮琦');
  assert.equal(h.context.circulation(donated).canBorrow, true, 'D1 policy overrides historical planter metadata');
  assert.equal(h.context.circulation(books.find(book => book.id === 'book-003')).kind, 'room-only');
});

test('filters use actual availability and preserve category, author and ISBN search', () => {
  const h = shelfHarness(); h.load(catalogFixture());
  const books = h.context.catalogBooks();
  const available = h.context.filterBooks(books, '', '', 'available');
  assert.equal(available.length, h.state.snapshot.summary.availableTitles);
  assert.ok(available.every(book => h.context.circulation(book).canBorrow));
  assert.equal(h.context.filterBooks(books, '9780000000001', '學習方法', 'available')[0].id, 'book-001');
  assert.equal(h.context.filterBooks(books, '後端作者', '', 'available').length, 1);
  assert.equal(h.context.filterBooks(books, '', '', 'borrowed')[0].id, 'book-002');
  assert.equal(h.context.filterBooks(books, '', '', 'paused')[0].id, 'book-004');
  assert.equal(h.context.filterBooks(books, '', '', 'unsynced')[0].id, 'book-133');
});

test('a closed public launch keeps true stock but removes every borrow action', () => {
  const h = shelfHarness(), payload = catalogFixture(); payload.publicBorrowingEnabled = false;
  h.load(payload);
  const first = h.context.catalogBooks()[0], state = h.context.circulation(first);
  assert.equal(state.kind, 'available');
  assert.equal(state.canBorrow, false);
  assert.equal(state.action, '借閱服務尚未開放');
  assert.doesNotMatch(h.context.bookCard(first), /href="\.\.\/library\//);
  assert.equal(h.state.snapshot.summary.availableCopies, payload.summary.availableCopies);
});

test('failed or pending refresh never presents stale stock as borrowable or zero', () => {
  const h = shelfHarness(); h.load(catalogFixture());
  const first = h.context.catalogBooks()[0];
  for (const phase of ['loading', 'error']) {
    h.state.phase = phase;
    const state = h.context.circulation(first);
    assert.equal(state.kind, 'unknown');
    assert.equal(state.label, '狀態待更新');
    assert.equal(state.canBorrow, false);
    assert.doesNotMatch(state.note, /(?:可借|剩餘)\s*\d/);
    assert.doesNotMatch(h.context.borrowAction(first), /href=/);
  }
});

test('incomplete or inconsistent snapshots fail instead of silently mixing counts', async t => {
  const cases = [
    ['wrong summary', p => p.summary.titles++],
    ['duplicate ID', p => { p.books[1].id = p.books[0].id; }],
    ['negative stock', p => { p.books[0].copies = -1; }],
    ['invented remaining count', p => { p.books[0].available = 15; }],
    ['unknown status', p => { p.books[0].status = 'probably available'; }],
    ['partial response', p => { delete p.books; }],
  ];
  for (const [name, mutate] of cases) await t.test(name, () => {
    const h = shelfHarness(), good = catalogFixture(); h.load(good);
    const broken = structuredClone(good); mutate(broken);
    assert.throws(() => h.context.validateCatalog(broken), /Invalid public catalogue/);
    assert.equal(h.state.snapshot.summary.titles, good.summary.titles);
  });
});

test('an honestly empty catalogue leaves static entries unsynced, not falsely available', () => {
  const h = shelfHarness(); h.load(report([]));
  assert.equal(h.state.snapshot.summary.titles, 0);
  const books = h.context.catalogBooks();
  assert.equal(h.context.filterBooks(books, '', '', 'available').length, 0);
  assert.ok(books.every(book => h.context.circulation(book).kind === 'unsynced'));
});

test('borrow links retain the deployment base path and leave hash sharing separate', () => {
  const h = shelfHarness(); h.load(catalogFixture());
  const first = h.context.catalogBooks()[0], href = h.context.borrowHref(first);
  assert.equal(new URL(href, 'https://www.rinancommons.com/books/index.html#book-001').pathname, '/library/');
  const pages = new URL(href, 'https://example.invalid/rinan-commons/books/index.html#book-001');
  assert.equal(pages.pathname, '/rinan-commons/library/');
  assert.equal(pages.searchParams.get('book'), 'book-001');
  assert.equal(pages.hash, '');
  assert.equal(h.context.canonicalBookId('book-1'), 'book-001');
});

test('book source text stays escaped and executable cover URLs are rejected', () => {
  const h = shelfHarness(), payload = catalogFixture();
  payload.books[0].title = '<img src=x onerror=alert(1)>';
  payload.books[0].cover = 'javascript:alert(1)';
  h.load(payload);
  const card = h.context.bookCard(h.context.catalogBooks()[0]);
  assert.ok(card.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.doesNotMatch(card, /src="javascript:|<img src=x/);
});

test('pre-rendered cards never promise static circulation and expose the integrated navigation', () => {
  const html = readFileSync(new URL('../public/books/index.html', import.meta.url), 'utf8');
  assert.equal((html.match(/class="book" /g) || []).length, 158);
  assert.equal((html.match(/data-status-kind="unknown"/g) || []).length, 158);
  assert.doesNotMatch(html, /data-status-kind="(?:available|room-only)"/);
  assert.match(html, /rinan-commons-circle-logo\.png/);
  assert.match(html, /href="\.\.\/library\/\?view=loans"/);
  assert.match(html, /href="\.\.\/library\/\?view=passport"/);
  assert.match(html, /data-catalog-total="availableCopies"/);
  assert.doesNotMatch(html, /data-catalog-total="availableTitles"/);
  for (const label of ['館藏書目（種）', '現在可借（冊）', '借閱中（冊）']) assert.ok(html.includes(label));
  assert.match(html, /id="more-books"/);
});
