import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const shelf = new URL('../../public/books/', import.meta.url);
const readShelf = name => readFileSync(new URL(name, shelf), 'utf8');
const sqlString = value => "'" + String(value ?? '').replaceAll("'", "''") + "'";

export function readShelfCatalog() {
  const source = ['data.js', 'covers.js', 'covers-20261112.js'].map(readShelf).join('\n');
  return runInNewContext(source + `
    BASE.map(book => {
      if (!Number.isSafeInteger(book.number) || book.number < 1) throw Error('Missing book number');
      const code = String(book.number).padStart(3, '0');
      return {
        id: 'book-' + code,
        title: book.title,
        author: book.author,
        isbn: book.isbn,
        cover: COVERS[book.number] ? '/books/assets/covers/' + code + '.webp' : '',
        copies: 1,
      };
    });
  `, {}, { timeout: 1000 });
}

export function catalogSql(catalog, { preserveStock = false } = {}) {
  if (!Array.isArray(catalog) || !catalog.length) throw Error('Empty or invalid catalog');
  const seen = new Set();
  const stock = preserveStock ? '' : ', copies = excluded.copies, active = 1';

  return catalog.map(book => {
    if (typeof book.id !== 'string' || !book.id.trim() || seen.has(book.id) ||
        typeof book.title !== 'string' || !book.title.trim() ||
        !Number.isInteger(book.copies) || book.copies < 0) {
      throw Error('Invalid or duplicate book identifier: ' + book.id);
    }
    seen.add(book.id);
    const values = [book.id, book.title, book.author, book.isbn, book.cover].map(sqlString);
    return `INSERT INTO books(id,title,author,isbn,cover,copies,active) VALUES(${values.join(',')},${book.copies},1)
ON CONFLICT(id) DO UPDATE SET title = excluded.title, author = excluded.author,
isbn = COALESCE(NULLIF(excluded.isbn, ''), books.isbn), cover = excluded.cover${stock};`;
  }).join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = process.argv[2];
  const catalog = source ? JSON.parse(readFileSync(source, 'utf8')) : readShelfCatalog();
  console.log(catalogSql(catalog, { preserveStock: !source }));
}
