import assert from 'node:assert/strict';
import { test } from 'node:test';
import { integrationFailureInfo, integrationSource, metricColumns, statusColumns } from './integration.js';

const env = { VERCEL_ENV: 'production', INTEGRATION_SHEET_ID: 'fixture_private_sheet_1234567890' };
const client = () => ({ getAccessToken: async () => ({ token: 'fixture-private-token' }) });
const errorInfo = reason => ({ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason });
const failure = async (error, status = 403) => {
  const source = integrationSource(env, async () => ({ ok: false, status, json: async () => ({ error }) }), client);
  try { await source(); } catch (caught) { return caught; }
  throw new Error('fixture_should_fail');
};

test('structured Google reasons map only to safe categories and retain the HTTP status', async () => {
  const cases = [
    [{ details: [errorInfo('SERVICE_DISABLED')], errors: [{ reason: 'forbidden' }] }, 403, 'service_disabled'],
    [{ errors: [{ reason: 'accessNotConfigured' }] }, 403, 'service_disabled'],
    [{ details: [errorInfo('ACCESS_TOKEN_SCOPE_INSUFFICIENT')], errors: [{ reason: 'insufficientPermissions' }] }, 403, 'scope_insufficient'],
    [{ errors: [{ reason: 'insufficientPermissions' }] }, 403, 'permission_denied'],
    [{ reason: 'forbidden' }, 403, 'permission_denied'],
    [{ reason: 'notFound' }, 404, 'not_found'],
    [{ details: [errorInfo('RATE_LIMIT_EXCEEDED')] }, 429, 'quota'],
  ];
  for (const [body, status, category] of cases) {
    body.message = 'DO_NOT_DISCLOSE_BODY_OR_PRIVATE_RESOURCE';
    body.details = [...(body.details || []), { '@type': 'type.googleapis.com/google.rpc.Help', links: [{ url: 'https://example.com/DO_NOT_DISCLOSE_ID' }] }];
    const error = await failure(body, status);
    const info = integrationFailureInfo(error);
    assert.equal(error.code, 'integration_' + category);
    assert.equal(info.code, error.code);
    assert.equal(info.httpStatus, status);
    assert.equal(typeof info.description, 'string');
    assert.doesNotMatch(JSON.stringify({ error, info, message: error.message }), /DO_NOT_DISCLOSE|fixture-private-token|fixture_private_sheet/);
    assert.equal(error.cause, undefined);
    assert.equal(error.response, undefined);
  }
});

test('unknown, untyped, and message-only reasons do not become a guessed diagnosis', async () => {
  const cases = [
    { message: 'SERVICE_DISABLED; enable the API' },
    { reason: 'SERVICE_DISABLED_PRIVATE_SUFFIX' },
    { details: [{ '@type': 'untrusted/ErrorInfo', reason: 'SERVICE_DISABLED' }] },
    { details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] },
    { status: 'PERMISSION_DENIED', message: 'DO_NOT_DISCLOSE' },
  ];
  for (const body of cases) {
    const info = integrationFailureInfo(await failure(body));
    assert.equal(info.code, 'integration_http_403');
    assert.equal(info.httpStatus, 403);
    assert.match(info.description, /尚未取得可分類的原因/);
    assert.doesNotMatch(JSON.stringify(info), /DO_NOT_DISCLOSE/);
  }
});

test('malformed Google error JSON preserves HTTP fallback and never caches the failure', async () => {
  let calls = 0;
  const source = integrationSource(env, async () => ++calls === 1 ? {
    ok: false, status: 403, json: async () => { throw new Error('DO_NOT_DISCLOSE_RAW_BODY'); },
  } : { ok: true, status: 200, json: async () => ({ valueRanges: [{ values: [metricColumns] }, { values: [statusColumns] }] }) }, client);
  await assert.rejects(source(), error => {
    assert.deepEqual(integrationFailureInfo(error), {
      code: 'integration_http_403', httpStatus: 403,
      description: 'Google Sheets 拒絕這次讀取（HTTP 403），但尚未取得可分類的原因；目前不能判定是服務啟用、授權範圍或工作簿權限問題。',
    });
    assert.doesNotMatch(String(error), /DO_NOT_DISCLOSE/);
    return true;
  });
  assert.deepEqual(await source(), { rows: [], state: [] });
  await source();
  assert.equal(calls, 2);
});

test('the complete deadline includes reading a failed API response body', async () => {
  const source = integrationSource(env, async () => ({
    ok: false, status: 403, json: () => new Promise(() => {}),
  }), client, { timeoutMs: 20 });
  await assert.rejects(source(), error => {
    assert.equal(integrationFailureInfo(error).code, 'integration_timeout');
    return true;
  });
});

test('diagnostic output never reflects unrecognized Error properties', () => {
  const info = integrationFailureInfo(Object.assign(new Error('DO_NOT_DISCLOSE'), {
    code: 'unknown_secret_code_DO_NOT_DISCLOSE', token: 'DO_NOT_DISCLOSE',
    headers: { Authorization: 'Bearer DO_NOT_DISCLOSE' },
  }));
  assert.equal(info.code, 'unavailable');
  assert.doesNotMatch(JSON.stringify(info), /DO_NOT_DISCLOSE/);
});
