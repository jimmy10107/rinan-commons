import { catalogSql, roomPolicySql, readShelfCatalog } from './sync-books.mjs';

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
if (!/^[0-9a-f]{32}$/i.test(account ?? '') || !token) throw Error('Cloudflare credentials unavailable');

const databaseId = '7e1794a9-a5da-47ff-84a1-5466463b5cbd';
const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + account;
const queryPath = '/d1/database/' + databaseId + '/query';

async function cloudflare(path, body) {
  const response = await fetch(endpoint + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw Error('Cloudflare request failed with HTTP ' + response.status);
  return data.result;
}

async function query(sql) {
  const [statement] = await cloudflare(queryPath, { sql });
  if (!statement?.success) throw Error('D1 catalogue query failed');
  return statement.results;
}

async function storedBooks() {
  const rows = await query('SELECT id, title, author, isbn, cover, copies, active FROM books');
  return new Map(rows.map(row => [row.id, row]));
}

function matches(book, row) {
  return row && row.title === book.title && row.author === (book.author ?? '') &&
    (!book.isbn || row.isbn === book.isbn) && row.cover === book.cover;
}

const worker = await cloudflare('/workers/scripts/rinan-library/settings');
if (!worker.bindings?.some(b => b.type === 'd1' && b.name === 'DB' && b.id === databaseId)) {
  throw Error('Production Worker is bound to a different database');
}

const shelf = readShelfCatalog();
// Validate IDs and metadata before the first write.
catalogSql(shelf, { preserveStock: true });
const before = await storedBooks();
const changed = shelf.filter(book => !matches(book, before.get(book.id)));
for (const book of changed) {
  // Stage new reference titles inactive until D1's loan guard sees their policy.
  const policy = roomPolicySql(book);
  const staged = policy && !before.has(book.id);
  await query(catalogSql([book], { preserveStock: true, separatePolicy: true, inactive: !!staged }));
  if (policy) await query(policy);
  if (staged) {
    await query(`UPDATE books SET active=1 WHERE id='${book.id}' AND
      (SELECT room_only FROM library_policy_log WHERE book_id=books.id ORDER BY id DESC LIMIT 1)=1`);
  }
}
const after = await storedBooks();
for (const book of shelf) {
  if (!matches(book, after.get(book.id))) throw Error('Missing or mismatched book: ' + book.id);
}
for (const book of changed) {
  const { copies, active } = after.get(book.id);
  console.log(`${book.id} ${book.title}: ${copies} copies; active=${active}`);
}
console.log(`Verified ${shelf.length} shelf records in the production catalogue. Synced ${changed.length}.`);
