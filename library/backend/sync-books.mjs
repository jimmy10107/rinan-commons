// Run with Node.js 20+: node sync-books.mjs catalog.json > catalog.sql
// Input must be an array of normalized objects with stable source id, title, author, isbn, cover, copies.
// No destructive deletion: absent rows become inactive only after explicit review.
import {readFileSync} from 'node:fs';
const data=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(!Array.isArray(data)||!data.length)throw Error('Empty or invalid catalog');
const seen=new Set(),sql=[];
const q=v=>"'"+String(v??'').replaceAll("'","''")+"'";
for(const b of data){if(typeof b.id!=='string'||!b.id.trim()||seen.has(b.id)||typeof b.title!=='string'||!b.title.trim()||!Number.isInteger(b.copies)||b.copies<0)throw Error('Invalid or duplicate book: '+JSON.stringify(b));seen.add(b.id);sql.push('INSERT INTO books(id,title,author,isbn,cover,copies,active) VALUES('+[q(b.id),q(b.title),q(b.author),q(b.isbn),q(b.cover),b.copies,1].join(',')+') ON CONFLICT(id) DO UPDATE SET title=excluded.title,author=excluded.author,isbn=excluded.isbn,cover=excluded.cover,copies=excluded.copies,active=1;');}
console.log(sql.join('\n'));
