import test from 'node:test';
import assert from 'node:assert/strict';
import { runLiveCanary } from './live-canary.mjs';

const ids = new Map();
const json = value => new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } });
function harness({ disabled = false, hideWritten = false, corsFailure = false } = {}) {
  const posts = [];
  async function http(raw, options = {}) {
    const url = new URL(raw);
    const path = url.pathname;
    if (url.hostname === 'www.rinancommons.com' && path === '/analytics/config.json')
      return json({ enabled: !disabled, endpoint: 'https://rinan-first-party-analytics.jimmy10107-tw.workers.dev/events' });
    if (url.hostname === 'www.rinancommons.com' && path === '/analytics/track.js')
      return new Response('function firstPartySend(){}; const control_change=true;', { status: 200 });
    if (url.hostname === 'analytics.rinancommons.com' && path === '/health/first-party')
      return json({ ok: true, service: 'first-party-analytics' });
    if (url.hostname === 'analytics.rinancommons.com' && path === '/behavior/refresh')
      return new Response('unauthorized', { status: 401 });
    if (url.hostname.includes('workers.dev') && path === '/health')
      return json({ ok: true, version: '2.0.1', release: 'a'.repeat(40) });
    if (url.hostname.includes('workers.dev') && path === '/report')
      return new Response('unauthorized', { status: 401 });
    if (url.hostname.includes('workers.dev') && path === '/events') {
      if (options.method === 'OPTIONS')
        return new Response(null, {
          status: 204,
          headers: corsFailure ? {} : {
            'Access-Control-Allow-Origin': 'https://www.rinancommons.com',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          },
        });
      const payload = JSON.parse(options.body);
      posts.push({ payload, headers: options.headers });
      if (options.headers.Origin !== 'https://www.rinancommons.com')
        return new Response('forbidden', { status: 403 });
      if (options.headers['Sec-GPC'] === '1') return new Response(null, { status: 204 });
      if (!ids.has(payload.id)) {
        ids.set(payload.id, {
          id: payload.id, site: 'www.rinancommons.com', page: payload.page,
          event: payload.event,
          properties: JSON.stringify({
            sequence: payload.properties.sequence,
            target: payload.properties.target,
            control_type: payload.properties.control_type,
            checked: payload.properties.checked,
          }),
        });
      }
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': 'https://www.rinancommons.com' } });
    }
    if (url.hostname === 'api.cloudflare.com' && path.endsWith('/d1/database')) {
      return json({ success: true, result: [{ name: 'rinan-first-party-analytics', uuid: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' }] });
    }
    if (url.hostname === 'api.cloudflare.com' && path.endsWith('/query')) {
      const { sql, params } = JSON.parse(options.body);
      let rows = [];
      if (sql.startsWith('DELETE FROM events')) {
        for (const id of params) ids.delete(id);
      } else if (sql.startsWith('SELECT id')) {
        rows = hideWritten ? [] : params.map(id => ids.get(id)).filter(Boolean);
      } else if (sql.startsWith('SELECT count(*)')) {
        rows = [{ n: params.filter(id => ids.has(id)).length }];
      } else throw Error('unexpected_sql');
      return json({ success: true, result: [{ success: true, results: rows }] });
    }
    throw Error('unexpected_url: ' + path);
  }
  const args = {
    fetcher: http, accountId: 'a'.repeat(32), apiToken: 'local-test-placeholder',
    repository: 'jimmy10107/rinan-commons', ref: 'refs/heads/main',
    now: () => new Date('2026-12-13T04:00:00.000Z'),
  };
  return { args, ids, posts };
}

test('realistic black-box flow verifies and deletes synthetic events', async () => {
  const h = harness();
  const result = await runLiveCanary(h.args);
  assert.equal(result.state, 'verified');
  assert.equal(result.synthetic_rows_remaining, 0);
  assert.equal(h.ids.size, 0);
  assert.equal(h.posts.length, 4);
  assert.equal(h.posts[0].payload.id, h.posts[1].payload.id);
  assert.equal(h.posts[2].headers['Sec-GPC'], '1');
  assert.equal(h.posts[3].headers.Origin, 'https://unapproved.invalid');
});

test('disabled website cannot pass live canary', async () => {
  const h = harness({ disabled: true });
  await assert.rejects(runLiveCanary(h.args), /public_collection_disabled_or_mismatched/);
  assert.equal(h.posts.length, 0);
});

test('unexpected live D1 read triggers cleanup even after accepted writes', async () => {
  const h = harness({ hideWritten: true });
  await assert.rejects(runLiveCanary(h.args), /write_dedup_or_privacy_check_failed/);
  assert.equal(h.ids.size, 0);
});

test('untrusted branch and missing credentials never create an event', async () => {
  const h = harness();
  await assert.rejects(runLiveCanary({ ...h.args, ref: 'refs/heads/feature' }), /untrusted_execution_context/);
  await assert.rejects(runLiveCanary({ ...h.args, apiToken: '' }), /missing_cloudflare_access/);
  assert.equal(h.posts.length, 0);
});

test('browser preflight must allow the official site and JSON POST before writing', async () => {
  const h = harness({ corsFailure: true });
  await assert.rejects(runLiveCanary(h.args), /browser_cors_preflight_failed/);
  assert.equal(h.posts.length, 0);
});
