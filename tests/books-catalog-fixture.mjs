import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sourceRoot = new URL('../public/books/', import.meta.url);
const read = file => readFileSync(new URL(file, sourceRoot), 'utf8');

export function shelfHarness() {
  const app = read('app.js');
  const helpers = app.slice(app.indexOf('const COLORS='), app.indexOf('let topic='));
  const cards = app.slice(app.indexOf('function coverImage'), app.indexOf('function topicButtons'));
  const context = vm.createContext({});
  vm.runInContext(read('data.js') + '\n' + read('covers.js') + '\n' + read('covers-20261112.js') + '\n' + helpers + '\n' + cards, context);
  const state = vm.runInContext('shelfState', context);
  const metadata = vm.runInContext('BASE', context);
  return {
    context, state, metadata,
    load(payload) {
      const snapshot = context.validateCatalog(payload);
      Object.assign(state, { phase: 'ready', snapshot, records: snapshot.records });
      return snapshot;
    },
  };
}

export function report(books, publicBorrowingEnabled = true) {
  const summary = { titles: books.length, copies: 0, borrowedCopies: 0, availableCopies: 0,
    availableTitles: 0, borrowedTitles: 0, roomOnlyTitles: 0, pausedTitles: 0 };
  const keys = { 可借閱: 'availableTitles', 已出借: 'borrowedTitles', 限館內閱讀: 'roomOnlyTitles', 暫停借閱: 'pausedTitles' };
  for (const book of books) {
    summary.copies += book.copies;
    summary.borrowedCopies += book.borrowed;
    summary.availableCopies += book.available;
    summary[keys[book.status]]++;
  }
  return { schemaVersion: 1, generatedAt: '2026-12-10T06:30:00.000Z', publicBorrowingEnabled, summary, books };
}

export function catalogFixture() {
  const { metadata } = shelfHarness();
  const books = Array.from(metadata).filter(book => book.number !== 133).map(book => ({
    id: 'book-' + String(book.number).padStart(3, '0'), title: book.title, author: book.author,
    isbn: book.isbn || '', cover: '/books/assets/covers/' + String(book.number).padStart(3, '0') + '.webp',
    copies: 1, borrowed: 0, available: 1, status: '可借閱',
  }));
  Object.assign(books[0], { title: '刻意練習・後端同步', author: '後端作者', isbn: '9780000000001', copies: 3, borrowed: 1, available: 2 });
  Object.assign(books[1], { status: '已出借', borrowed: 1, available: 0 });
  Object.assign(books[2], { status: '限館內閱讀', available: 0 });
  Object.assign(books[3], { status: '暫停借閱', available: 0 });
  books.push({ id: 'book-999', title: '新同步的書', author: '新增作者', isbn: '', cover: '', copies: 2, borrowed: 0, available: 2, status: '可借閱' });
  return report(books);
}
