import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Miniflare } from 'miniflare';
import { applyPassportMigration, assertPassportSchema, passportMigrationSql } from './passport-migration.mjs';

test('passport-v1 is additive, repeatable and preserves all existing local D1 data', async t => {
  const runtime = new Miniflare({modules:true,script:'export default { fetch(){return new Response("ok")} }',
    compatibilityDate:'2026-05-01',d1Databases:['DB','WRONG']});
  t.after(()=>runtime.dispose());
  const db = await runtime.getD1Database('DB');
  const schema = readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
  assert.ok(schema.endsWith(passportMigrationSql),'new installs and the one-off migration must use identical definitions');
  const original = schema.slice(0,-passportMigrationSql.length);
  const parser = new DatabaseSync(':memory:');
  for (let rest=original.trim();rest;) {
    const statement=parser.prepare(rest); statement.run();
    await db.prepare(statement.sourceSQL).run();
    rest=rest.slice(statement.sourceSQL.length).trim();
  }
  parser.close();
  await db.batch([
    db.prepare("INSERT INTO members(id) VALUES ('existing-reader')"),
    db.prepare("INSERT INTO library_profiles VALUES ('existing-reader','existing-phone','existing-email','existing-name')"),
    db.prepare("INSERT INTO books(id,title,copies) VALUES ('book-001','原館藏',1)"),
    db.prepare("INSERT INTO loans(id,member_id,book_id,due_at) VALUES ('existing-loan','existing-reader','book-001','2099-01-01T00:00:00Z')"),
    db.prepare("INSERT INTO member_contacts VALUES ('existing-reader',1,'kept-phone','kept-email')"),
    db.prepare("INSERT INTO library_chat_links VALUES ('existing-reader','kept-recipient',1)"),
    db.prepare("INSERT INTO loan_reminders VALUES ('existing-loan','kept-retry-key',1,2,'accepted')"),
  ]);
  const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all()).results.map(row=>row.name);
  async function snapshot(){return Object.fromEntries(await Promise.all(tables.map(async name=>[name,(await db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()).results])));}
  const before=await snapshot();
  const sqlCalls=[];
  const query=async sql=>{sqlCalls.push(sql);return (await db.prepare(sql).all()).results;};
  await assert.rejects(assertPassportSchema(query),/missing.*before upload/);
  assert.deepEqual(await applyPassportMigration(query),{created:true});
  assert.deepEqual(await snapshot(),before);
  await db.prepare('INSERT INTO library_passport_stamps VALUES (?,?,?,?,?)')
    .bind('existing-loan','borrow','rice','2020-01-01T00:00:00.000Z','2026-12-10T00:00:00.000Z').run();
  assert.deepEqual(await applyPassportMigration(query),{created:false});
  assert.deepEqual(await snapshot(),before);
  assert.equal((await db.prepare('SELECT count(*) AS count FROM library_passport_stamps').first()).count,1);
  assert.equal(sqlCalls.filter(sql=>sql===passportMigrationSql).length,1);
  assert.ok(sqlCalls.every(sql=>sql===passportMigrationSql || sql.startsWith('SELECT sql FROM sqlite_master')));
  await assert.rejects(db.prepare('INSERT INTO library_passport_stamps VALUES (?,?,?,?,?)')
    .bind('existing-loan','borrow','rail','2020-01-01T00:00:00.000Z','2026-12-11T00:00:00.000Z').run(),/UNIQUE constraint/);
  await assert.rejects(db.prepare('INSERT INTO library_passport_stamps VALUES (?,?,?,?,?)')
    .bind('missing-loan','borrow','rice','2020-01-01T00:00:00.000Z','2026-12-10T00:00:00.000Z').run(),/FOREIGN KEY/);
  await assert.rejects(db.prepare('INSERT INTO library_passport_stamps VALUES (?,?,?,?,?)')
    .bind('existing-loan','complete','rice','2020-01-01T00:00:00.000Z','2026-12-10T00:00:00.000Z').run(),/CHECK constraint/);
  await assert.rejects(db.prepare('INSERT INTO library_passport_stamps VALUES (?,?,?,?,?)')
    .bind('existing-loan','return','unreviewed-design','2020-01-01T00:00:00.000Z','2026-12-10T00:00:00.000Z').run(),/CHECK constraint/);

  const wrong=await runtime.getD1Database('WRONG');
  await wrong.prepare('CREATE TABLE library_passport_stamps(loan_id TEXT)').run();
  await wrong.prepare("INSERT INTO library_passport_stamps VALUES ('keep-this-row')").run();
  const wrongQuery=async sql=>{
    assert.ok(sql.startsWith('SELECT sql FROM sqlite_master'),'incompatible tables are never altered');
    return (await wrong.prepare(sql).all()).results;
  };
  await assert.rejects(applyPassportMigration(wrongQuery),/does not match/);
  assert.deepEqual((await wrong.prepare('SELECT * FROM library_passport_stamps').all()).results,[{loan_id:'keep-this-row'}]);
});
