import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCatalog, readerDestination, readerBook, destinationView } from '../library/circulation.ts';
import { createReviewLibrary, reviewSdk } from '../library/review-memory.ts';

const catalog = [
  { id: 'book-001', title: '日南的一本書', author: '測試作者', cover: '/books/assets/covers/001.webp', available: 1 },
  { id: 'book-002', title: '下一段故事', author: '測試作者', cover: '/books/assets/covers/002.webp', available: 1 },
];

test('shared stock remains consistent through a complete borrow, stamp and staff return', async () => {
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
  await assert.rejects(read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice' } }), { status: 409 });
  await assert.rejects(read('/api/me/stamps', { body: { loanId: 'another-member-loan', kind: 'borrow', design: 'rice' } }), { status: 404 });
  now += 60_000;
  const collected = await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'river' } });
  assert.equal(collected.alreadyStamped, false);
  assert.notEqual(collected.stamp.eventAt, collected.stamp.stampedAt);
  const repeated = await read('/api/me/stamps', { body: { loanId, kind: 'borrow', design: 'rail' } });
  assert.equal(repeated.alreadyStamped, true);
  assert.equal(repeated.stamp.design, 'river');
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
  await read('/api/me/stamps', { body: { loanId, kind: 'return', design: 'rice' } });
  const final = await read('/api/me/passport');
  assert.equal(final.summary.stampCount, 2);
  assert.equal(final.summary.claimableStamps, 0);
  assert.equal(final.summary.borrowedBooks, 1);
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
