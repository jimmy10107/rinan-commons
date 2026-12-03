import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Miniflare } from 'miniflare';
import { lineRemindersEnabled, sendDueReminders } from './reminders.mjs';

test('opt-in LINE reminders against local D1 and a simulated LINE service', async t => {
  const rt = new Miniflare({ modules: true, script: 'export default {fetch(){return new Response("ok")}}',
    compatibilityDate: '2026-05-01', d1Databases: ['DB'] });
  t.after(() => rt.dispose());
  const db = await rt.getD1Database('DB');
  const env = { DB: db, LINE_MESSAGING_ACCESS_TOKEN: 'simulation', LINE_OFFICIAL_ACCOUNT_ID: '@rinan',
    LINE_REMINDERS_ENABLED: 'true' };
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  const parser = new DatabaseSync(':memory:');
  for (let rest = schema.trim(); rest;) {
    const statement = parser.prepare(rest);
    statement.run();
    await db.prepare(statement.sourceSQL).run();
    rest = rest.slice(statement.sourceSQL.length).trim();
  }
  parser.close();

  const now = Date.parse('2026-12-03T02:00:00Z'); // 10:00 in Taipei
  const quarter = 15 * 60 * 1000;
  const due = '2026-12-04T08:00:00.000Z';
  async function seed(name, dueAt = due, enabled = 1) {
    await db.batch([
      db.prepare('INSERT INTO members(id) VALUES (?)').bind(name),
      db.prepare('INSERT INTO library_profiles VALUES (?,?,?,?)').bind(name,name,name,name),
      db.prepare('INSERT INTO library_chat_links VALUES (?,?,0)').bind(name,'chat-'+name),
      db.prepare('INSERT INTO books(id,title,copies) VALUES (?,?,1)').bind(name, '日南選書'),
      db.prepare('INSERT INTO loans(id,member_id,book_id,due_at) VALUES (?,?,?,?)').bind(name, name, name, dueAt),
      db.prepare('INSERT INTO member_contacts(member_id,line_reminder) VALUES (?,?)').bind(name, enabled),
    ]);
  }
  async function reset() {
    await db.batch(['library_late_notices','loan_reminders','events','loans','member_contacts','library_chat_links','library_profiles','members','books'].map(table => db.prepare('DELETE FROM ' + table)));
  }
  const authorizedBot = () => Response.json({ basicId: '@12345', premiumId: '@rinan' });
  function mock(push, info = authorizedBot) {
    return async (url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer simulation');
      if (url === 'https://api.line.me/v2/bot/info') return info();
      assert.equal(url, 'https://api.line.me/v2/bot/message/push');
      assert.equal(options.method, 'POST');
      return push(JSON.parse(options.body), options.headers['X-Line-Retry-Key']);
    };
  }

  await t.test('incomplete configuration and quiet hours remain idle', async () => {
    for (const key of ['LINE_MESSAGING_ACCESS_TOKEN','LINE_OFFICIAL_ACCOUNT_ID','LINE_REMINDERS_ENABLED']) {
      assert.equal(lineRemindersEnabled({ ...env, [key]: '' }), false);
      assert.equal((await sendDueReminders({ ...env, [key]: '', DB: null }, now, assert.fail)).accepted, 0);
    }
    assert.equal((await sendDueReminders({ ...env, DB: null }, now - 1, assert.fail)).accepted, 0);
    assert.equal((await sendDueReminders({ ...env, DB: null }, now + 10*3600000, assert.fail)).accepted, 0);
  });
  await t.test('Taipei date boundaries, eligibility and overlapping invocations', async () => {
    await seed('dueTomorrow', '2026-12-04T15:59:59.999Z'); // Dec 4 just before local midnight
    await seed('tooEarly', '2026-12-04T16:00:00.000Z');
    await seed('pastDue', new Date(now-1).toISOString());
    await seed('optedOut', due, 0);
    await seed('returned');
    await db.prepare("UPDATE loans SET returned_at=? WHERE id='returned'").bind(new Date(now-1).toISOString()).run();
    const recipients = [];
    const line = mock((body, key) => {
      assert.match(key, /^[\da-f-]{36}$/);
      assert.match(body.messages[0].text, /2026\/12\/04/);
      recipients.push(body.to);
      return Response.json({});
    });
    await Promise.all([sendDueReminders(env, now, line), sendDueReminders(env, now, line)]);
    await sendDueReminders(env, now+quarter, line);
    assert.deepEqual(recipients, ['chat-dueTomorrow']);
    assert.equal((await db.prepare('SELECT status FROM loan_reminders').first()).status, 'accepted');
  });
  await t.test('one overdue reminder after the final Taipei due date for opted-in open loans', async()=>{
    await reset();
    await seed('late','2026-12-02T15:50:00Z');
    await seed('silent','2026-12-02T15:50:00Z',0);
    await seed('today','2026-12-03T01:00:00Z');
    const recipients=[];
    const line=mock(body=>{recipients.push(body.to);assert.match(body.messages[0].text,/逾期.*實體書/);return Response.json({})});
    await sendDueReminders(env,now,line,true);
    await sendDueReminders(env,now+quarter,line,true);
    assert.deepEqual(recipients,['chat-late']);
  });
  await t.test('consent and returns are checked again immediately before sending', async () => {
    await reset();
    await seed('withdrawn'); await seed('justReturned');
    const line = mock(assert.fail, async () => {
      await db.prepare("UPDATE member_contacts SET line_reminder=0 WHERE member_id='withdrawn'").run();
      await db.prepare("UPDATE loans SET returned_at=? WHERE id='justReturned'").bind(new Date(now).toISOString()).run();
      return authorizedBot();
    });
    assert.equal((await sendDueReminders(env,now,line)).accepted, 0);
  });
  await t.test('ambiguous requests retry with the identical key, and stop on accepted 409', async () => {
    await reset(); await seed('timeout');
    const keys=[];
    const line=mock((_body,key) => {
      keys.push(key);
      if (keys.length===1) throw Error('simulated timeout');
      return new Response(null, {status:409,headers:{'x-line-accepted-request-id':'original'}});
    });
    assert.equal((await sendDueReminders(env, now, line)).deferred, 1);
    assert.equal((await sendDueReminders(env, now+quarter, line)).accepted, 1);
    await sendDueReminders(env, now+quarter*2, line);
    assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  });
  await t.test('an ambiguous request is never retried after the LINE retry window', async () => {
    await reset(); await seed('expired');
    const line=mock(() => { throw Error('timeout'); });
    assert.equal((await sendDueReminders(env, now, line)).deferred, 1);
    const nextMorning=now+24*3600000;
    assert.equal((await sendDueReminders(env, nextMorning, assert.fail)).deferred, 0);
  });
  await t.test('wrong official account cannot be used to send reminders', async () => {
    await reset(); await seed('valid');
    await assert.rejects(sendDueReminders(env,now,mock(assert.fail,()=>Response.json({basicId:'@another'}))),/mismatch/);
    assert.equal(await db.prepare('SELECT COUNT(*) FROM loan_reminders').first('COUNT(*)'),0);
  });
});
