const roomOnly = new Set(['book-117','book-118','book-119','book-120','book-121','book-122','book-123','book-124','book-125','book-132']);

export const policyColumn = '(SELECT room_only FROM library_policy_log WHERE book_id=b.id ORDER BY id DESC LIMIT 1) AS override';

export function isRoomOnly(book) {
  return book.override == null ? roomOnly.has(book.id) : Boolean(book.override);
}

export function circulation(book) {
  if (book.borrowed > 0 && book.borrowed >= book.copies) return '已出借';
  if (isRoomOnly(book)) return '限館內閱讀';
  return book.active && book.copies > book.borrowed ? '可借閱' : '暫停借閱';
}

// Public and signed-in discovery use the same rows and circulation calculation.
// Inactive titles remain visible as unavailable; only actual open loans consume copies.
export async function catalogBooks(db, search = '') {
  const query = '%' + String(search).trim().slice(0, 100).replace(/[!%_]/g, char => '!' + char) + '%';
  const { results } = await db.prepare(`
    SELECT b.id,b.title,b.author,b.isbn,b.cover,b.active,b.copies,${policyColumn},COUNT(l.id) AS borrowed
    FROM books b LEFT JOIN loans l ON l.book_id=b.id AND l.returned_at IS NULL
    WHERE b.title LIKE ? ESCAPE '!' OR b.author LIKE ? ESCAPE '!' OR b.isbn LIKE ? ESCAPE '!'
    GROUP BY b.id ORDER BY b.title,b.id
  `).bind(query, query, query).all();
  return results.map(book => {
    const status = circulation(book);
    return {
      id: book.id, title: book.title, author: book.author ?? '', isbn: book.isbn ?? '', cover: book.cover ?? '',
      copies: book.copies, borrowed: book.borrowed,
      available: status === '可借閱' ? Math.max(0, book.copies - book.borrowed) : 0,
      status,
    };
  });
}

export async function publicCatalog(env, now = Date.now()) {
  const books = await catalogBooks(env.DB);
  const summary = { titles: books.length, copies: 0, borrowedCopies: 0, availableCopies: 0,
    availableTitles: 0, borrowedTitles: 0, roomOnlyTitles: 0, pausedTitles: 0 };
  const statusKey = { 可借閱: 'availableTitles', 已出借: 'borrowedTitles', 限館內閱讀: 'roomOnlyTitles', 暫停借閱: 'pausedTitles' };
  for (const book of books) {
    summary.copies += book.copies;
    summary.borrowedCopies += book.borrowed;
    summary.availableCopies += book.available;
    summary[statusKey[book.status]]++;
  }
  return { schemaVersion: 1, generatedAt: new Date(now).toISOString(),
    publicBorrowingEnabled: env.PUBLIC_BORROWING_ENABLED === 'true', summary, books };
}
