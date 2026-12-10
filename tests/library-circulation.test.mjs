import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { parseCatalog, readerDestination, readerBook, destinationView } from '../library/circulation.ts';

// The browser adapter uses the application's bundler-resolved TypeScript imports.
// Bundle that actual module in memory so Node's native strip-types runner does
// not mistake an extensionless application import for a missing JavaScript file.
// There is no substitute adapter, emitted fixture or production request here.
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../library/review-memory.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm', target: 'node22',
});
const { createReviewLibrary, reviewSdk } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const catalog = [
  { id: 'book-001', title: '日南的一本書', author: '測試作者', cover: '/books/assets/covers/001.webp', available: 1 },
  { id: 'book-002', title: '下一段故事', author: '測試作者', cover: '/books/assets/covers/002.webp', available: 1 },
];

test('shared stock remains consistent through paper/title borrowing and same-paper art after staff receipt', async () => {
  let now = Date.parse('2026-12-10T00:00:00Z');
  const memory = createReviewLibrary(catalog, () => now);
  const read = (path, options) => memory.readerApi(reviewSdk, path, options);
  const initial = parseCatalog(await read('/api/catalog'));
  assert.equal(initial.summary.availableCopies, 2);
  const borrow = await read('/api/borrow', { ids: ['book-001'] });
  const loanId = borrow.loans[0].id;
  assert.ok(loanId);
  const afterBorrow = parseCatalog(await read('/api/catalog'));
  assert.equal(afterBorrow.summary.availableCopies, 1);
  assert.equal(afterBorrow.summary.borrowedCopies, 1);
  assert.deepEqual((await read('/api/books')).find(book => book.id === 'book-001'), afterBorrow.books.find(book => book.id === 'book-001'));
  const passport = await read('/api/me/passport');
  assert.equal(passport.summary.borrowCount, 1);
  assert.deepEqual(passport.loans[0].eligibleKinds, ['borrow']);
  const recipe = { version: 1, plant: 4, palette: 2, layout: 3, pattern: 5 };
  await assert.rejects(read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe } }), { status: 409 });
  await assert.rejects(read('/api/me/stamps', { body: { loanId: 'another-member-loan', kind: 'borrow', design: 'rice', paper: 4 } }), { status: 404 });
  now += 60_000;
  const collected = await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'rice', paper: 4 } });
  assert.equal(collected.alreadyStamped, false);
  assert.equal(collected.stamp.paper, 4);
  assert.equal(collected.stamp.recipe, undefined, 'borrowing stores paper/title only, without botanical colour');
  assert.notEqual(collected.stamp.eventAt, collected.stamp.stampedAt);
  const repeated = await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'rice', paper: 1 } });
  assert.equal(repeated.alreadyStamped, true);
  assert.deepEqual(repeated.stamp, collected.stamp, 'the first saved paper cannot be replaced by another tab');
  assert.equal((await read('/api/me/passport')).summary.stampCount, 1);
  assert.deepEqual(parseCatalog(await read('/api/catalog')).summary, afterBorrow.summary, 'collecting a stamp cannot change inventory');
  now += 86_400_000;
  await memory.staffApi(reviewSdk, '/api/admin/return', { ids: [loanId] });
  const afterReturn = parseCatalog(await read('/api/catalog'));
  assert.equal(afterReturn.summary.availableCopies, 2);
  assert.equal(afterReturn.summary.borrowedCopies, 0);
  const received = await read('/api/me/passport');
  assert.deepEqual(received.loans[0].eligibleKinds, ['return']);
  assert.equal(received.summary.receivedReturns, 1);
  assert.equal(received.summary.stampCount, 1, 'staff receipt does not stamp for the reader');
  await assert.rejects(read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe, paper: 2 } }), { status: 400 });
  const coloured = await read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe } });
  assert.equal(coloured.stamp.paper, 4, 'returning inherits the originally saved paper');
  assert.deepEqual(coloured.stamp.recipe, recipe);
  const repeatedReturn = await read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe: { ...recipe, plant: 0 } } });
  assert.equal(repeatedReturn.alreadyStamped, true);
  assert.deepEqual(repeatedReturn.stamp, coloured.stamp, 'the first returned artwork is immutable');
  const final = await read('/api/me/passport');
  assert.equal(final.summary.stampCount, 2);
  assert.equal(final.summary.claimableStamps, 0);
  assert.equal(final.summary.borrowedBooks, 1);
  assert.equal(final.loans.length, 1, 'the two events belong to one reading artwork');
  assert.equal(final.loans[0].title, catalog[0].title);
  assert.deepEqual(final.loans[0].stamps.borrow, collected.stamp, 'the original title impression stays intact');
  assert.deepEqual(final.loans[0].stamps.return, coloured.stamp);
  assert.deepEqual(parseCatalog(await read('/api/catalog')).summary, afterReturn.summary, 'colouring cannot change returned inventory');
});

test('a late title impression is required before returned art and paper zero survives inheritance', async () => {
  const memory = createReviewLibrary(catalog);
  const read = (path, options) => memory.readerApi(reviewSdk, path, options);
  const loanId = (await read('/api/borrow', { ids: ['book-001'] })).loans[0].id;
  await memory.staffApi(reviewSdk, '/api/admin/return', { ids: [loanId] });
  assert.deepEqual((await read('/api/me/passport')).loans[0].eligibleKinds, ['borrow']);
  const recipe = { version: 1, plant: 0, palette: 0, layout: 0, pattern: 0 };
  await assert.rejects(read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe } }), { status: 409 });
  assert.equal((await read('/api/me/passport')).summary.stampCount, 0);
  await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'rice', paper: 0 } });
  assert.deepEqual((await read('/api/me/passport')).loans[0].eligibleKinds, ['return']);
  const result = await read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe } });
  assert.equal(result.stamp.paper, 0);
  assert.deepEqual(result.stamp.recipe, recipe);
});

test('legacy stamps remain unchanged and can supply the default paper for a new returned artwork', async () => {
  const memory = createReviewLibrary(catalog);
  const read = (path, options) => memory.readerApi(reviewSdk, path, options);
  const loanId = (await read('/api/borrow', { ids: ['book-001'] })).loans[0].id;
  const original = await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'river' } });
  const repeated = await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'rice', paper: 3 } });
  assert.equal(repeated.alreadyStamped, true);
  assert.deepEqual(repeated.stamp, original.stamp);
  assert.equal(repeated.stamp.paper, undefined);
  assert.equal(repeated.stamp.recipe, undefined);
  await memory.staffApi(reviewSdk, '/api/admin/return', { ids: [loanId] });
  const recipe = { version: 1, plant: 5, palette: 1, layout: 2, pattern: 3 };
  const result = await read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice', recipe } });
  assert.equal(result.stamp.paper, 0);
  const restored = await read('/api/me/passport');
  assert.deepEqual(restored.loans[0].stamps.borrow, original.stamp);
  assert.deepEqual(restored.loans[0].stamps.return.recipe, recipe);
});

test('unavailable or mismatched catalog data does not become zero stock or an available shelf', async () => {
  const memory = createReviewLibrary(catalog);
  const valid = await memory.readerApi(reviewSdk, '/api/catalog');
  for (const invalid of [null, [], {}, { ...valid, books: [] }, { ...valid, generatedAt: 'not-a-date' },
    { ...valid, summary: { ...valid.summary, availableCopies: 99 } },
    { ...valid, books: valid.books.map(book => ({ ...book, available: -1 })) },
    { ...valid, books: [valid.books[0], valid.books[0]] },
    { ...valid, books: valid.books.map(book => ({ ...book, status: '暫停借閱', available: 1 })) },
  ]) assert.throws(() => parseCatalog(invalid));
});

test('bookshelf destinations survive LINE callbacks and phone verification without redirecting to the wrong tab', () => {
  assert.equal(readerDestination('?book=book-001&login=line&view=loans', 'current'), 'books');
  assert.equal(readerDestination('?view=passport&login=line&line_return=1', 'current'), 'history');
  assert.equal(readerDestination('?view=loans', 'books'), 'current');
  assert.equal(readerDestination('?view=current', 'books'), 'current');
  assert.equal(readerDestination('?view=history', 'books'), 'history');
  assert.equal(readerDestination('?book=invalid&view=passport'), 'history');
  assert.equal(readerDestination(''), 'books');
  assert.equal(readerDestination('', 'current'), 'current');
  for (const tab of ['books', 'current', 'history']) assert.equal(readerDestination('?view=' + destinationView(tab)), tab);
  assert.equal(readerBook('?book=book-001&login=line', ''), 'book-001', 'restored URL wins before state commits');
  assert.equal(readerBook('?view=passport', 'book-001'), '', 'personal navigation must not resurrect the prior book');
  assert.equal(readerBook('?book=invalid', ''), '');
});
