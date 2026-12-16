import { readShelfCatalog } from './sync-books.mjs';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const books = readShelfCatalog().filter(b => b.id >= 'book-134' && b.id <= 'book-158');
assert.equal(books.length,25);
for (const [i,b] of books.entries()) {
  assert.equal(b.id,'book-'+(134+i));
  assert.ok(b.title && b.author && b.cover && existsSync(new URL('../../public'+b.cover, import.meta.url)));
}
const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
assert.ok(/^[0-9a-f]{32}$/i.test(account) && token);
const endpoint = 'https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/7e1794a9-a5da-47ff-84a1-5466463b5cbd/query';
const params = books.flatMap(b=>[b.id,b.title,b.author,b.cover]);
const sql = 'INSERT INTO books(id,title,author,cover,copies,active) VALUES '+books.map(()=>'(?,?,?,?,1,1)').join(',')+' ON CONFLICT(id) DO NOTHING';
const response = await fetch(endpoint, {method:'POST', redirect:'error', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
const result=await response.json();
assert.ok(response.ok && result.success && result.result[0].success,'D1 import failed');
console.log('New copies inserted:', result.result[0].meta.changes);
for(let attempt=0;attempt<5;attempt++){
  const catalog=await (await fetch('https://rinan-library.jimmy10107-tw.workers.dev/api/catalog')).json();
  const added=books.map(b=>catalog.books.find(row=>row.id===b.id && row.title===b.title && row.author===b.author && row.cover===b.cover));
  if(added.every(Boolean)){
    assert.equal(catalog.publicBorrowingEnabled,true);
    assert.ok(added.every(b=>b.copies===1 && (b.status==='可借閱' && b.available===1 || b.status==='已出借' && b.borrowed===1)));
    console.log('Verified public catalog:',catalog.summary.titles,'titles, batch available:',added.filter(b=>b.available===1).length);
    break;
  }
  if(attempt===4) throw Error('Public catalog mismatch');
  await new Promise(resolve=>setTimeout(resolve,3000));
}
