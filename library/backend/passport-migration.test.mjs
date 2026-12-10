import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Miniflare } from 'miniflare';
import { applyPassportMigration, assertPassportSchema, passportMigrationSql, passportRecipeMigrationSql, passportV2SchemaSql } from './passport-migration.mjs';

const canonical = sql => String(sql).replace(/\bIF NOT EXISTS\s+/i, '').replace(/\s+/g, ' ').replace(/\s*([(),;])\s*/g, '$1').replace(/;$/, '').trim();

test('passport-v2 is additive, repeatable and preserves real legacy rows and all other D1 data', async t => {
  const runtime = new Miniflare({modules:true,script:'export default { fetch(){return new Response("ok")} }',
    compatibilityDate:'2026-05-01',d1Databases:['DB','FRESH','WRONG']});
  t.after(()=>runtime.dispose());
  const db = await runtime.getD1Database('DB');
  const schema = readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
  const split = schema.lastIndexOf('CREATE TABLE IF NOT EXISTS library_passport_stamps');
  assert.ok(split > 0);
  assert.equal(canonical(schema.slice(split)),canonical(passportV2SchemaSql),'fresh installs match the upgraded schema');
  const original = schema.slice(0,split);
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
  assert.deepEqual(await applyPassportMigration(query,'passport-v1'),{created:true,upgraded:false});
  const originalStamp = {loan_id:'existing-loan',kind:'borrow',design:'river',event_at:'2020-01-01T00:00:00.000Z',stamped_at:'2026-12-10T00:00:00.000Z'};
  await db.prepare('INSERT INTO library_passport_stamps VALUES (?,?,?,?,?)').bind(...Object.values(originalStamp)).run();
  await assert.rejects(assertPassportSchema(query),/needs passport-v2.*before upload/);
  assert.deepEqual(await applyPassportMigration(query),{created:false,upgraded:true});
  assert.deepEqual(await snapshot(),before);
  assert.deepEqual(await db.prepare('SELECT * FROM library_passport_stamps').first(),{...originalStamp,recipe_json:null});
  assert.deepEqual(await applyPassportMigration(query),{created:false,upgraded:false});
  assert.deepEqual(await snapshot(),before);
  assert.deepEqual(await db.prepare('SELECT * FROM library_passport_stamps').first(),{...originalStamp,recipe_json:null});
  assert.equal(sqlCalls.filter(sql=>sql===passportMigrationSql).length,1);
  assert.equal(sqlCalls.filter(sql=>sql===passportRecipeMigrationSql).length,1);
  assert.ok(sqlCalls.every(sql=>[passportMigrationSql,passportRecipeMigrationSql].includes(sql) || sql.startsWith('SELECT sql FROM sqlite_master')));
  const insert = 'INSERT INTO library_passport_stamps(loan_id,kind,design,event_at,stamped_at) VALUES (?,?,?,?,?)';
  await assert.rejects(db.prepare(insert).bind('existing-loan','borrow','rail',originalStamp.event_at,originalStamp.stamped_at).run(),/UNIQUE constraint/);
  await assert.rejects(db.prepare(insert).bind('missing-loan','borrow','rice',originalStamp.event_at,originalStamp.stamped_at).run(),/FOREIGN KEY/);
  await assert.rejects(db.prepare(insert).bind('existing-loan','complete','rice',originalStamp.event_at,originalStamp.stamped_at).run(),/CHECK constraint/);
  await assert.rejects(db.prepare(insert).bind('existing-loan','return','unreviewed-design',originalStamp.event_at,originalStamp.stamped_at).run(),/CHECK constraint/);
  await assert.rejects(db.prepare("UPDATE library_passport_stamps SET recipe_json='not-json'").run(),/CHECK constraint/);
  assert.deepEqual(await db.prepare('SELECT loan_id,kind,design,event_at,stamped_at FROM library_passport_stamps').first(),originalStamp,'old Worker queries remain compatible for code rollback');

  const fresh=await runtime.getD1Database('FRESH');
  const freshCalls=[];
  const freshQuery=async sql=>{freshCalls.push(sql);return (await fresh.prepare(sql).all()).results;};
  assert.deepEqual(await applyPassportMigration(freshQuery),{created:true,upgraded:true});
  await assertPassportSchema(freshQuery);
  assert.equal(freshCalls.filter(sql=>sql===passportMigrationSql).length,1);
  assert.equal(freshCalls.filter(sql=>sql===passportRecipeMigrationSql).length,1);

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
