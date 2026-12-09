import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const SHEET_ID = 'local_test_spreadsheet_0123456789';
const TOKEN = 'local-test-only-read-key-0123456789abcdef';
const NOW = Date.parse('2026-12-09T08:30:00.000Z');

function loan(id, changes = {}) {
  return {
    loanId: id, contactCode: id.toUpperCase(), bookId: 'book-001', title: '測試書名',
    borrowedAt: '2026-12-01T00:00:00.000Z', dueAt: '2026-12-15T00:00:00.000Z',
    effectiveDueAt: '2026-12-15T00:00:00.000Z', returnedAt: null, overdue: false,
    renewal: 'none', dueReminderStatus: 'none', overdueReminderStatus: 'none',
    ...changes,
  };
}

function page(loans = [], nextCursor = null, changes = {}) {
  return {
    schemaVersion: 1, generatedAt: '2026-12-09T08:00:00.000Z',
    summary: {
      totalLoans: 7, openLoans: 4, overdueLoans: 1, dueSoonLoans: 2, returnedLoans: 3,
      borrowEvents: 7, returnEvents: 3, renewEvents: 1, unlinkedOpenLoans: 2, optedOutOpenLoans: 1,
    },
    notificationService: {
      enabled: false, messagingConfigured: false, accountConfigured: true, ready: false,
      reportConfigured: true, latestAttemptAt: null, cronLastRunAt: null,
    },
    notifications: { queued: 2, pending: 1, accepted: 1, failed: 0, expired: 0, unknown: 0, needsAttention: 0 },
    loans,
    pagination: { limit: 200, nextCursor, hasMore: nextCursor !== null },
    ...changes,
  };
}

class Sheet {
  constructor(name, rows = []) {
    this.name = name;
    this.rows = clone(rows);
    this.maxRows = 1000;
    this.maxColumns = 26;
    this.frozenRows = 0;
  }
  getLastRow() {
    let index = this.rows.length;
    while (index && !this.rows[index - 1]?.some(value => value !== '' && value !== undefined)) index--;
    return index;
  }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxColumns; }
  insertRowsAfter(_after, count) { this.maxRows += count; }
  insertColumnsAfter(_after, count) { this.maxColumns += count; }
  setFrozenRows(count) { this.frozenRows = count; }
  getRange(row, column, height, width) {
    return { getValues: () => Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => this.rows[row - 1 + y]?.[column - 1 + x] ?? '')) };
  }
}

function harness(responses = []) {
  const properties = new Map([['LIBRARY_SPREADSHEET_ID', SHEET_ID], ['LIBRARY_REPORT_KEY', TOKEN]]);
  const sheets = new Map();
  const requests = [];
  const writes = [];
  const createdSheets = [];
  const triggers = [];
  let fetcher = () => responses.shift();
  let locked = false;
  let releases = 0;
  let triggerSequence = 0;
  let writeAttempts = 0;
  let failWriteAt = 0;
  let failTriggerCreation = false;

  const store = {
    getProperty: key => properties.get(key) ?? null,
    setProperty: (key, value) => { properties.set(key, value); return store; },
    deleteProperty: key => { properties.delete(key); return store; },
  };
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [NOW])); }
    static now() { return NOW; }
  }
  const spreadsheet = {
    getSheetByName: name => sheets.get(name) ?? null,
    insertSheet: name => {
      assert.ok(!sheets.has(name));
      const sheet = new Sheet(name); sheets.set(name, sheet); createdSheets.push(name); return sheet;
    },
  };
  const context = vm.createContext({
    Date: FixedDate,
    console: { log: () => assert.fail('No raw logging'), error: () => assert.fail('No raw logging') },
    PropertiesService: { getScriptProperties: () => store },
    LockService: {
      getScriptLock: () => ({
        tryLock: ms => { assert.equal(ms, 1000); return !locked; },
        releaseLock: () => { releases++; },
      }),
    },
    Utilities: {
      formatDate: (date, timezone) => {
        assert.equal(timezone, 'Asia/Taipei');
        return new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
      },
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => null,
      openById: id => { assert.equal(id, SHEET_ID); return spreadsheet; },
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        requests.push({ url, options: clone(options) });
        const result = fetcher(url, options);
        if (result instanceof Error) throw result;
        if (!result) assert.fail('Unexpected extra fetch');
        return {
          getResponseCode: () => result.httpStatus ?? 200,
          getContentText: () => result.rawText ?? JSON.stringify(result),
        };
      },
    },
    Sheets: {
      Spreadsheets: { Values: { batchUpdate: (body, id) => {
        assert.equal(id, SHEET_ID);
        assert.equal(body.valueInputOption, 'RAW');
        assert.equal(body.includeValuesInResponse, false);
        writeAttempts++;
        if (writeAttempts === failWriteAt) throw new Error('Google adapter failure ' + TOKEN);
        writes.push(clone(body));
        for (const change of body.data) {
          const match = /^'([^']+)'!A(\d+):([A-Z]+)(\d+)$/.exec(change.range);
          assert.ok(match, change.range);
          const [, name, from, column, through] = match;
          const width = [...column].reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0);
          assert.equal(change.values.length, Number(through) - Number(from) + 1);
          const sheet = sheets.get(name); assert.ok(sheet, name);
          change.values.forEach((row, index) => {
            assert.equal(row.length, width);
            const dest = Number(from) - 1 + index;
            sheet.rows[dest] ||= [];
            row.forEach((value, x) => { sheet.rows[dest][x] = value; });
          });
        }
      } } },
    },
    ScriptApp: {
      getProjectTriggers: () => [...triggers],
      deleteTrigger: trigger => triggers.splice(triggers.indexOf(trigger), 1),
      newTrigger: handler => ({
        timeBased: () => ({
          everyMinutes: interval => ({
            create: () => {
              assert.equal(interval, 15);
              if (failTriggerCreation) throw new Error('Trigger service failed');
              const id = 'trigger-' + ++triggerSequence;
              const trigger = { getHandlerFunction: () => handler, getUniqueId: () => id };
              triggers.push(trigger); return trigger;
            },
          }),
        }),
      }),
    },
  });
  vm.runInContext(source, context, { filename: 'Code.gs' });
  return {
    context, properties, sheets, requests, writes, createdSheets, triggers,
    call: (name, ...args) => context[name](...args),
    seed: (name, rows) => sheets.set(name, new Sheet(name, rows)),
    headers: () => clone(vm.runInContext('RINAN_LIBRARY.headers', context)),
    feed: values => { responses = values; fetcher = () => responses.shift(); },
    setFetcher: value => { fetcher = value; },
    setLocked: value => { locked = value; },
    failWrite: number => { failWriteAt = number; },
    failTrigger: value => { failTriggerCreation = value; },
    get releases() { return releases; },
    get writeAttempts() { return writeAttempts; },
  };
}

test('standalone project does not try to create a spreadsheet UI or start syncing', () => {
  const h = harness();
  h.call('onOpen');
  assert.equal(h.requests.length, 0); assert.equal(h.writes.length, 0);
  assert.equal(h.triggers.length, 0);
});

test('configuration accepts the backend key length contract, without logging the key', () => {
  const h = harness([page([])]);
  h.properties.set('LIBRARY_REPORT_KEY', 'k'.repeat(4096));
  h.call('setupLibraryReport');
  assert.equal(h.requests[0].options.headers.Authorization, 'Bearer ' + 'k'.repeat(4096));
  h.properties.set('LIBRARY_REPORT_KEY', 'k'.repeat(4097));
  assert.throws(() => h.call('syncLibraryReport'), /CONFIG_KEY/);
  assert.equal(h.requests.length, 1);
});

test('collects every page before RAW writes, accepting changing summary times', () => {
  const h = harness();
  let call = 0;
  h.setFetcher((url, options) => {
    assert.equal(h.writes.length, 0);
    assert.equal(h.createdSheets.length, 0);
    assert.equal(options.headers.Authorization, 'Bearer ' + TOKEN);
    assert.equal(options.method, 'get');
    assert.equal(options.followRedirects, false);
    assert.equal(options.validateHttpsCertificates, true);
    assert.equal(new URL(url).origin, 'https://rinan-library.jimmy10107-tw.workers.dev');
    assert.equal(new URL(url).pathname, '/api/integrations/library-report');
    assert.ok(!url.includes(TOKEN));
    call++;
    if (call === 1) return page([loan('loan-a', { title: '=IMPORTDATA("https://example.invalid/")' })], 'cursor_2');
    assert.equal(new URL(url).searchParams.get('cursor'), 'cursor_2');
    return page([loan('loan-b')], null, { generatedAt: '2026-12-09T08:00:01.000Z' });
  });
  assert.deepEqual(clone(h.call('setupLibraryReport')), { status: 'synced', rows: 2, pages: 2 });
  const values = h.sheets.get('借閱紀錄').rows;
  assert.equal(values[1][3], '=IMPORTDATA("https://example.invalid/")');
  assert.equal(values[1][0], 'loan-a');
  assert.equal(values[2][0], 'loan-b');
  assert.ok(h.writes.every(write => write.valueInputOption === 'RAW'));
  assert.equal(h.properties.get('LIBRARY_REPORT_LAST_SUCCESS_AT'), '2026-12-09 16:30:00');
  assert.equal(h.triggers.length, 0, 'Setup never installs a timed trigger');
  assert.equal(h.releases, 1);
});

test('idempotent upserts preserve operator columns, orphan notes and other tabs', () => {
  const h = harness([page([loan('loan-a'), loan('loan-b')])]);
  h.call('setupLibraryReport');
  const sheet = h.sheets.get('借閱紀錄');
  sheet.rows[1][13] = '人工備註甲'; sheet.rows[1][14] = '=A2';
  sheet.rows[2][13] = '人工備註乙';
  sheet.rows[4] = Array(13).fill('').concat(['獨立備註，不應配到新借閱']);
  h.seed('操作員工作表', [['保留'], ['不要更動']]);
  h.sheets.get('同步狀態').rows[2][2] = '狀態頁人工註記';
  const returned = loan('loan-a', { returnedAt: '2026-12-09T08:00:00.000Z' });
  for (let i = 0; i < 2; i++) {
    h.feed([page([returned, loan('loan-c', { title: '+以文字保存' })])]);
    h.call('syncLibraryReport');
  }
  assert.equal(sheet.rows[1][8], '已歸還');
  assert.equal(sheet.rows[1][13], '人工備註甲'); assert.equal(sheet.rows[1][14], '=A2');
  assert.equal(sheet.rows[2][0], 'loan-b', 'Missing records are not deleted');
  assert.equal(sheet.rows[2][13], '人工備註乙');
  assert.equal(sheet.rows[4][13], '獨立備註，不應配到新借閱');
  assert.equal(sheet.rows[5][0], 'loan-c');
  assert.equal(sheet.rows.filter(row => row?.[0] === 'loan-c').length, 1);
  assert.deepEqual(h.sheets.get('操作員工作表').rows, [['保留'], ['不要更動']]);
  assert.equal(h.sheets.get('同步狀態').rows[2][2], '狀態頁人工註記');
});

test('second-page errors preserve all sheet data and last successful sync', () => {
  const h = harness([page([loan('old-loan')])]);
  h.call('setupLibraryReport');
  const before = clone([...h.sheets].map(([name, sheet]) => [name, sheet.rows]));
  const count = h.writes.length;
  h.feed([page([loan('new-loan')], 'second_page'), { httpStatus: 503, rawText: 'private ' + TOKEN }]);
  assert.throws(() => h.call('syncLibraryReport'), /\[RINAN_REPORT:HTTP_503\]/);
  assert.equal(h.writes.length, count);
  assert.deepEqual([...h.sheets].map(([name, sheet]) => [name, sheet.rows]), before);
  assert.equal(h.properties.get('LIBRARY_REPORT_LAST_SUCCESS_AT'), '2026-12-09 16:30:00');
  assert.equal(h.properties.get('LIBRARY_REPORT_LAST_ERROR'), 'HTTP_503');
  assert.equal(h.releases, 2);
});

test('rejects cursor loops, inconsistent pagination, repeated loan IDs and unexpected PII', async t => {
  const cases = [
    ['cursor cycle', [page([loan('a')], 'same'), page([loan('b')], 'same')], 'PAGINATION'],
    ['incomplete final page', [page([], 'cursor', { pagination: { limit: 200, nextCursor: 'cursor', hasMore: false } })], 'PAGINATION'],
    ['repeated loan', [page([loan('a')], 'next'), page([loan('a')])], 'DUPLICATE_SOURCE'],
    ['extra personal field', [page([loan('a', { memberId: 'must-not-export' })])], 'INVALID_RESPONSE'],
    ['wrong count type', [page([], null, { notifications: { queued: -1, pending: 0, accepted: 0, failed: 0, expired: 0, unknown: 0, needsAttention: 0 } })], 'INVALID_RESPONSE'],
  ];
  for (const [name, pages, code] of cases) await t.test(name, () => {
    const h = harness(pages);
    assert.throws(() => h.call('setupLibraryReport'), new RegExp('RINAN_REPORT:' + code));
    assert.equal(h.writes.length, 0); assert.equal(h.createdSheets.length, 0);
  });
});

test('HTTP redirects are never followed; errors do not expose responses or credentials', async t => {
  for (const status of [302, 401, 503]) await t.test(String(status), () => {
    const h = harness([{ httpStatus: status, rawText: 'redirect body with secret ' + TOKEN }]);
    let error; try { h.call('setupLibraryReport'); } catch (reason) { error = reason; }
    assert.ok(error);
    assert.ok(!error.message.includes(TOKEN)); assert.ok(!error.message.includes('redirect body'));
    assert.equal(h.requests.length, 1); assert.equal(h.requests[0].options.followRedirects, false);
    assert.equal(h.writes.length, 0);
  });
  const h = harness([new Error('Network request included ' + TOKEN)]);
  assert.throws(() => h.call('setupLibraryReport'), error => error.message.includes('NETWORK') && !error.message.includes(TOKEN));
});

test('missing configuration or busy lock makes no request and no spreadsheet update', () => {
  const h = harness();
  h.properties.set('LIBRARY_REPORT_KEY', 'short');
  assert.throws(() => h.call('setupLibraryReport'), /CONFIG_KEY/);
  assert.equal(h.requests.length, 0); assert.equal(h.writes.length, 0);
  h.setLocked(true);
  assert.deepEqual(clone(h.call('syncLibraryReport')), { status: 'busy' });
  assert.equal(h.requests.length, 0); assert.equal(h.releases, 1);
});

test('unrelated or damaged same-name sheets fail without replacing their contents', () => {
  const h = harness([page([loan('a')])]);
  h.seed('借閱紀錄', [['其他工作表，不能覆蓋'], ['保留']]);
  h.seed('同步狀態', [['項目', '狀態']]);
  assert.throws(() => h.call('setupLibraryReport'), /SHEET_HEADERS/);
  assert.equal(h.writes.length, 0); assert.equal(h.createdSheets.length, 0);
  const d = harness([page([loan('a')])]);
  d.seed('借閱紀錄', [d.headers(), ['dup'], ['dup']]);
  d.seed('同步狀態', [['項目', '狀態']]);
  assert.throws(() => d.call('syncLibraryReport'), /SHEET_IDS/);
  assert.equal(d.writes.length, 0);
});

test('pending template with headers and 未同步 initializes without fake counts', () => {
  const h = harness([page([])]);
  h.seed('借閱紀錄', [h.headers().concat(['工作備註（不回寫系統）'])]);
  h.seed('同步狀態', [['項目', '狀態'], ['報表狀態', '未同步']]);
  assert.equal(h.sheets.get('借閱紀錄').rows.length, 1);
  h.call('syncLibraryReport');
  assert.equal(h.sheets.get('借閱紀錄').rows.length, 1);
  assert.equal(h.sheets.get('同步狀態').rows[1][1], '本次完整分頁已同步');
});

test('only explicit install manages one 15-minute trigger; unrelated triggers survive', () => {
  const h = harness([page([])]); h.call('setupLibraryReport');
  const unrelated = { getHandlerFunction: () => 'anotherJob', getUniqueId: () => 'unrelated' };
  h.triggers.push(unrelated);
  for (let i = 0; i < 2; i++) {
    h.feed([page([])]); h.call('installLibraryReportTrigger');
    assert.equal(h.triggers.filter(trigger => trigger.getHandlerFunction() === 'syncLibraryReport').length, 1);
    assert.ok(h.triggers.includes(unrelated));
  }
  h.call('removeLibraryReportTrigger');
  assert.deepEqual(h.triggers, [unrelated]);
  assert.equal(h.properties.has('LIBRARY_REPORT_TRIGGER_ID'), false);
});

test('foreign trigger ownership and creation failures do not remove the old schedule', () => {
  const h = harness([page([])]); h.call('setupLibraryReport');
  h.properties.set('LIBRARY_REPORT_TRIGGER_ID', 'other-account-trigger');
  h.feed([page([])]);
  assert.throws(() => h.call('installLibraryReportTrigger'), /TRIGGER_OWNER/);
  assert.equal(h.triggers.length, 0);
  assert.throws(() => h.call('removeLibraryReportTrigger'), /TRIGGER_OWNER/);
  h.properties.delete('LIBRARY_REPORT_TRIGGER_ID');
  h.feed([page([])]); h.call('installLibraryReportTrigger');
  const installed = [...h.triggers];
  h.failTrigger(true); h.feed([page([])]);
  assert.throws(() => h.call('installLibraryReportTrigger'), /Trigger service failed/);
  assert.deepEqual(h.triggers, installed);
});

test('partial Google write failures leave notes intact and rerun converges without duplicate loans', () => {
  const h = harness([page([loan('a')])]); h.call('setupLibraryReport');
  h.sheets.get('借閱紀錄').rows[1][13] = '保留備註';
  const success = h.properties.get('LIBRARY_REPORT_LAST_SUCCESS_AT');
  h.failWrite(h.writeAttempts + 2);
  h.feed([page([loan('a'), loan('b')])]);
  assert.throws(() => h.call('syncLibraryReport'), error => error.message.includes('GOOGLE_WRITE') && !error.message.includes(TOKEN));
  assert.equal(h.properties.get('LIBRARY_REPORT_LAST_SUCCESS_AT'), success);
  assert.equal(h.sheets.get('借閱紀錄').rows[1][13], '保留備註');
  h.failWrite(0); h.feed([page([loan('a'), loan('b')])]); h.call('syncLibraryReport', { triggerUid: 'owned-trigger' });
  const rows = h.sheets.get('借閱紀錄').rows;
  assert.equal(rows.filter(row => row?.[0] === 'a').length, 1);
  assert.equal(rows.filter(row => row?.[0] === 'b').length, 1);
  assert.equal(h.properties.has('LIBRARY_REPORT_LAST_ERROR'), false);
  assert.equal(h.properties.get('LIBRARY_REPORT_LAST_TRIGGER_SUCCESS_AT'), '2026-12-09 16:30:00');
});

test('notification labels distinguish accepted, configuration and actual scheduler evidence', () => {
  const h = harness([page([loan('a', { dueReminderStatus: 'accepted', overdueReminderStatus: 'expired' })])]);
  h.call('setupLibraryReport');
  assert.equal(h.sheets.get('借閱紀錄').rows[1][10], 'LINE 已受理');
  const rows = new Map(h.sheets.get('同步狀態').rows);
  assert.equal(rows.get('Worker 排程最近執行'), '後端未提供執行證據');
  assert.equal(rows.get('提醒服務設定是否齊備'), '尚未齊備');
  assert.equal(rows.get('最近嘗試紀錄（台北）'), '未提供');
  assert.ok(h.requests.every(request => request.options.method === 'get'));
});
