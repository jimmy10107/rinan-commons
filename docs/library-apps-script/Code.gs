/**
 * 日南稻站借閱管理報表。只讀取 Worker，不發 LINE，也不修改借還紀錄。
 * This file is a template. Uploading it does not install a trigger.
 */
const RINAN_LIBRARY = Object.freeze({
  endpoint: 'https://rinan-library.jimmy10107-tw.workers.dev/api/integrations/library-report',
  loanSheet: '借閱紀錄',
  statusSheet: '同步狀態',
  handler: 'syncLibraryReport',
  spreadsheetProperty: 'LIBRARY_SPREADSHEET_ID',
  keyProperty: 'LIBRARY_REPORT_KEY',
  triggerProperty: 'LIBRARY_REPORT_TRIGGER_ID',
  timezone: 'Asia/Taipei',
  pageSize: 200,
  maxPages: 100,
  maxLoans: 20000,
  maxExistingRows: 50000,
  maxResponseChars: 2000000,
  maxCollectionMs: 240000,
  writeBatchRows: 500,
  headers: [
    '借閱紀錄 ID', '借閱碼', '館藏編號', '書名',
    '登記借出時間（UTC）', '登記還書時間（UTC）', '有效還書時間（UTC）',
    '點收時間（UTC）', '借閱狀態', '續借狀態', '到期提醒', '逾期提醒',
    '此列同步時間（台北）',
  ],
});

function onOpen() {
  // Standalone projects use the editor. A menu is only available when bound to a sheet.
  if (!SpreadsheetApp.getActiveSpreadsheet()) return;
  SpreadsheetApp.getUi().createMenu('稻站借閱報表')
    .addItem('建立／檢查報表並同步', 'setupLibraryReport')
    .addItem('立即同步', 'syncLibraryReport')
    .addSeparator()
    .addItem('啟用每 15 分鐘同步', 'installLibraryReportTrigger')
    .addItem('停止定時同步', 'removeLibraryReportTrigger')
    .addToUi();
}

function setupLibraryReport() {
  return runLibraryReport_({ allowCreate: true, scheduled: false });
}

function syncLibraryReport(event) {
  return runLibraryReport_({
    allowCreate: false,
    scheduled: Boolean(event && typeof event.triggerUid === 'string'),
  });
}

function installLibraryReportTrigger() {
  // A successful manual sync must precede any intentional scheduling.
  const result = syncLibraryReport();
  if (result.status !== 'synced') throw libraryReportError_('BUSY');
  return withLibraryReportLock_(function () {
    const properties = PropertiesService.getScriptProperties();
    const owned = ScriptApp.getProjectTriggers().filter(function (trigger) {
      return trigger.getHandlerFunction() === RINAN_LIBRARY.handler;
    });
    const savedId = properties.getProperty(RINAN_LIBRARY.triggerProperty);
    if (savedId && !owned.some(function (trigger) { return trigger.getUniqueId() === savedId; })) {
      throw libraryReportError_('TRIGGER_OWNER');
    }
    // Create first: a failed creation leaves the old schedule intact.
    const trigger = ScriptApp.newTrigger(RINAN_LIBRARY.handler).timeBased().everyMinutes(15).create();
    properties.setProperty(RINAN_LIBRARY.triggerProperty, trigger.getUniqueId());
    owned.forEach(function (previous) { ScriptApp.deleteTrigger(previous); });
    return { status: 'trigger-installed', intervalMinutes: 15 };
  });
}

function removeLibraryReportTrigger() {
  return withLibraryReportLock_(function () {
    const properties = PropertiesService.getScriptProperties();
    const owned = ScriptApp.getProjectTriggers().filter(function (trigger) {
      return trigger.getHandlerFunction() === RINAN_LIBRARY.handler;
    });
    const savedId = properties.getProperty(RINAN_LIBRARY.triggerProperty);
    if (savedId && !owned.some(function (trigger) { return trigger.getUniqueId() === savedId; })) {
      throw libraryReportError_('TRIGGER_OWNER');
    }
    owned.forEach(function (trigger) { ScriptApp.deleteTrigger(trigger); });
    properties.deleteProperty(RINAN_LIBRARY.triggerProperty);
    return { status: 'trigger-removed' };
  });
}

function withLibraryReportLock_(action) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return { status: 'busy' };
  try { return action(); }
  finally { lock.releaseLock(); }
}

function runLibraryReport_(options) {
  return withLibraryReportLock_(function () {
    const properties = PropertiesService.getScriptProperties();
    try {
      const config = libraryReportConfig_(properties);
      // Do not touch any spreadsheet until every page has passed validation.
      const report = collectLibraryReport_(config.key);
      const spreadsheet = SpreadsheetApp.openById(config.spreadsheetId);
      const sheets = inspectLibrarySheets_(spreadsheet, options.allowCreate);
      const at = Utilities.formatDate(new Date(), RINAN_LIBRARY.timezone, 'yyyy-MM-dd HH:mm:ss');
      const planned = planLibraryRows_(sheets.loans, report.loans, at);
      const status = libraryStatusRows_(report, at, options.scheduled, properties);
      const changes = [];

      const loanSheet = sheets.loans || spreadsheet.insertSheet(RINAN_LIBRARY.loanSheet);
      const statusSheet = sheets.status || spreadsheet.insertSheet(RINAN_LIBRARY.statusSheet);
      ensureLibraryGrid_(loanSheet, planned.lastRow, RINAN_LIBRARY.headers.length + 1);
      ensureLibraryGrid_(statusSheet, status.length, 2);
      if (sheets.initializeLoans) {
        changes.push({
          range: libraryRange_(RINAN_LIBRARY.loanSheet, 1, 1, RINAN_LIBRARY.headers.length + 1),
          values: [RINAN_LIBRARY.headers.concat(['工作備註（不回寫系統）'])],
        });
        loanSheet.setFrozenRows(1);
      }
      planned.updates.forEach(function (update) { changes.push(update); });

      // RAW keeps titles/identifiers as literal values, including a leading "=".
      // Only A:M is machine-owned after setup. Never sort, delete, or clear rows.
      writeLibraryValues_(config.spreadsheetId, changes);
      writeLibraryValues_(config.spreadsheetId, [{
        range: libraryRange_(RINAN_LIBRARY.statusSheet, 1, status.length, 2),
        values: status,
      }]);
      statusSheet.setFrozenRows(1);
      properties.setProperty('LIBRARY_REPORT_LAST_SUCCESS_AT', at);
      properties.deleteProperty('LIBRARY_REPORT_LAST_ERROR');
      if (options.scheduled) properties.setProperty('LIBRARY_REPORT_LAST_TRIGGER_SUCCESS_AT', at);
      return { status: 'synced', rows: report.loans.length, pages: report.pages };
    } catch (error) {
      // Never log a token, a raw HTTP response, URL parameters, or source records.
      const code = error && error.libraryReportCode ? error.libraryReportCode : 'GOOGLE_WRITE';
      properties.setProperty('LIBRARY_REPORT_LAST_ERROR', code);
      throw libraryReportError_(code);
    }
  });
}

function libraryReportConfig_(properties) {
  const spreadsheetId = properties.getProperty(RINAN_LIBRARY.spreadsheetProperty) || '';
  const key = properties.getProperty(RINAN_LIBRARY.keyProperty) || '';
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(spreadsheetId)) throw libraryReportError_('CONFIG_SHEET');
  if (key.length < 32 || key.length > 4096 || /[\s\x00-\x1f\x7f]/.test(key)) {
    throw libraryReportError_('CONFIG_KEY');
  }
  return { spreadsheetId: spreadsheetId, key: key };
}

function collectLibraryReport_(key) {
  const started = Date.now();
  const seenCursors = new Set();
  const seenLoans = new Set();
  const loans = [];
  let cursor = null;
  let firstGeneratedAt = '';
  for (let pageNumber = 1; pageNumber <= RINAN_LIBRARY.maxPages; pageNumber++) {
    if (Date.now() - started > RINAN_LIBRARY.maxCollectionMs) throw libraryReportError_('COLLECTION_LIMIT');
    const url = RINAN_LIBRARY.endpoint + '?limit=' + RINAN_LIBRARY.pageSize +
      (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    if (url.length > 2000) throw libraryReportError_('PAGINATION');
    let response;
    try {
      response = UrlFetchApp.fetch(url, {
        method: 'get',
        headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
        followRedirects: false,
        validateHttpsCertificates: true,
        muteHttpExceptions: true,
        timeoutSeconds: 30,
      });
    } catch (_) { throw libraryReportError_('NETWORK'); }
    if (response.getResponseCode() !== 200) {
      const status = response.getResponseCode();
      throw libraryReportError_(status === 401 ? 'HTTP_401' : status === 503 ? 'HTTP_503' : 'HTTP_ERROR');
    }
    const text = response.getContentText('UTF-8');
    if (text.length > RINAN_LIBRARY.maxResponseChars) throw libraryReportError_('COLLECTION_LIMIT');
    let page;
    try { page = JSON.parse(text); }
    catch (_) { throw libraryReportError_('INVALID_RESPONSE'); }
    validateLibraryPage_(page);
    if (!firstGeneratedAt) firstGeneratedAt = page.generatedAt;
    page.loans.forEach(function (loan) {
      if (seenLoans.has(loan.loanId)) throw libraryReportError_('DUPLICATE_SOURCE');
      seenLoans.add(loan.loanId);
      loans.push(loan);
    });
    if (loans.length > RINAN_LIBRARY.maxLoans) throw libraryReportError_('COLLECTION_LIMIT');
    if (!page.pagination.hasMore) {
      return {
        loans: loans, pages: pageNumber, firstGeneratedAt: firstGeneratedAt,
        generatedAt: page.generatedAt, summary: page.summary,
        notificationService: page.notificationService, notifications: page.notifications,
      };
    }
    cursor = page.pagination.nextCursor;
    if (seenCursors.has(cursor)) throw libraryReportError_('PAGINATION');
    seenCursors.add(cursor);
  }
  throw libraryReportError_('COLLECTION_LIMIT');
}

function libraryKeys_(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw libraryReportError_('INVALID_RESPONSE');
  const keys = Object.keys(value);
  if (keys.length !== fields.length || fields.some(function (field) {
    return !Object.prototype.hasOwnProperty.call(value, field);
  })) throw libraryReportError_('INVALID_RESPONSE');
}

function libraryCount_(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function libraryIso_(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function libraryIdentifier_(value, maximum) {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum &&
    !/[\x00-\x1f\x7f]/.test(value);
}

function validateLibraryPage_(page) {
  libraryKeys_(page, ['schemaVersion', 'generatedAt', 'summary', 'notificationService', 'notifications', 'loans', 'pagination']);
  if (page.schemaVersion !== 1 || !libraryIso_(page.generatedAt)) throw libraryReportError_('INVALID_RESPONSE');
  const summaryKeys = ['totalLoans', 'openLoans', 'overdueLoans', 'dueSoonLoans', 'returnedLoans',
    'borrowEvents', 'returnEvents', 'renewEvents', 'unlinkedOpenLoans', 'optedOutOpenLoans'];
  libraryKeys_(page.summary, summaryKeys);
  if (summaryKeys.some(function (key) { return !libraryCount_(page.summary[key]); })) {
    throw libraryReportError_('INVALID_RESPONSE');
  }
  const service = page.notificationService;
  const flags = ['enabled', 'messagingConfigured', 'accountConfigured', 'ready', 'reportConfigured'];
  libraryKeys_(service, flags.concat(['latestAttemptAt', 'cronLastRunAt']));
  if (flags.some(function (key) { return typeof service[key] !== 'boolean'; }) ||
      ![service.latestAttemptAt, service.cronLastRunAt].every(function (value) {
        return value === null || (libraryCount_(value) && value <= 8640000000000000);
      })) throw libraryReportError_('INVALID_RESPONSE');
  const noticeKeys = ['queued', 'pending', 'accepted', 'failed', 'expired', 'unknown', 'needsAttention'];
  libraryKeys_(page.notifications, noticeKeys);
  if (noticeKeys.some(function (key) { return !libraryCount_(page.notifications[key]); })) {
    throw libraryReportError_('INVALID_RESPONSE');
  }
  libraryKeys_(page.pagination, ['limit', 'nextCursor', 'hasMore']);
  const pagination = page.pagination;
  if (!Number.isInteger(pagination.limit) || pagination.limit < 1 || pagination.limit > 500 ||
      typeof pagination.hasMore !== 'boolean' ||
      (pagination.hasMore
        ? typeof pagination.nextCursor !== 'string' || !/^[A-Za-z0-9_-]{1,1024}$/.test(pagination.nextCursor)
        : pagination.nextCursor !== null) ||
      !Array.isArray(page.loans) || page.loans.length > pagination.limit ||
      (pagination.hasMore && !page.loans.length)) throw libraryReportError_('PAGINATION');
  page.loans.forEach(validateLibraryLoan_);
}

function validateLibraryLoan_(loan) {
  libraryKeys_(loan, ['loanId', 'contactCode', 'bookId', 'title', 'borrowedAt', 'dueAt', 'effectiveDueAt',
    'returnedAt', 'overdue', 'renewal', 'dueReminderStatus', 'overdueReminderStatus']);
  const reminder = ['none', 'pending', 'accepted', 'failed', 'expired', 'unknown'];
  if (!libraryIdentifier_(loan.loanId, 128) ||
      !libraryIdentifier_(loan.contactCode, 32) ||
      !libraryIdentifier_(loan.bookId, 128) ||
      typeof loan.title !== 'string' || !loan.title.trim() || loan.title.length > 2000 ||
      ![loan.borrowedAt, loan.dueAt, loan.effectiveDueAt].every(libraryIso_) ||
      (loan.returnedAt !== null && !libraryIso_(loan.returnedAt)) ||
      typeof loan.overdue !== 'boolean' || !['none', 'pending', 'completed'].includes(loan.renewal) ||
      !reminder.includes(loan.dueReminderStatus) || !reminder.includes(loan.overdueReminderStatus)) {
    throw libraryReportError_('INVALID_RESPONSE');
  }
}

function inspectLibrarySheets_(spreadsheet, allowCreate) {
  const loans = spreadsheet.getSheetByName(RINAN_LIBRARY.loanSheet);
  const status = spreadsheet.getSheetByName(RINAN_LIBRARY.statusSheet);
  if (!allowCreate && (!loans || !status)) throw libraryReportError_('SETUP_REQUIRED');
  [loans, status].forEach(function (sheet) {
    if (sheet && sheet.getLastRow() > RINAN_LIBRARY.maxExistingRows) throw libraryReportError_('SHEET_LIMIT');
  });
  const initializeLoans = !loans || loans.getLastRow() === 0;
  const initializeStatus = !status || status.getLastRow() === 0;
  if (!allowCreate && (initializeLoans || initializeStatus)) throw libraryReportError_('SETUP_REQUIRED');
  if (!initializeLoans) libraryHeaders_(loans, RINAN_LIBRARY.headers);
  if (!initializeStatus) libraryHeaders_(status, ['項目', '狀態']);
  return { loans: loans, status: status, initializeLoans: initializeLoans };
}

function libraryHeaders_(sheet, expected) {
  if (sheet.getMaxColumns() < expected.length) throw libraryReportError_('SHEET_HEADERS');
  const values = sheet.getRange(1, 1, 1, expected.length).getValues()[0];
  if (expected.some(function (header, index) { return values[index] !== header; })) {
    throw libraryReportError_('SHEET_HEADERS');
  }
}

function planLibraryRows_(sheet, loans, at) {
  const width = RINAN_LIBRARY.headers.length;
  const rowsById = new Map();
  let lastRow = sheet ? Math.max(1, sheet.getLastRow()) : 1;
  if (sheet && lastRow > 1) {
    const existing = sheet.getRange(2, 1, lastRow - 1, width).getValues();
    existing.forEach(function (row, index) {
      const id = row[0];
      if (id === '') {
        if (row.some(function (value) { return value !== ''; })) throw libraryReportError_('SHEET_IDS');
        return; // An operator note in N or beyond does not become a new loan.
      }
      if (!libraryIdentifier_(id, 128) || rowsById.has(id)) {
        throw libraryReportError_('SHEET_IDS');
      }
      rowsById.set(id, index + 2);
    });
  }
  const updates = loans.map(function (loan) {
    const row = rowsById.get(loan.loanId) || ++lastRow;
    return { row: row, values: libraryLoanValues_(loan, at) };
  }).sort(function (a, b) { return a.row - b.row; });
  const groups = [];
  updates.forEach(function (item) {
    const group = groups[groups.length - 1];
    if (group && group.start + group.values.length === item.row &&
        group.values.length < RINAN_LIBRARY.writeBatchRows) group.values.push(item.values);
    else groups.push({ start: item.row, values: [item.values] });
  });
  return {
    lastRow: lastRow,
    updates: groups.map(function (group) {
      return { range: libraryRange_(RINAN_LIBRARY.loanSheet, group.start, group.values.length, width), values: group.values };
    }),
  };
}

function libraryLoanValues_(loan, at) {
  const renewal = { none: '一般借期', pending: '待自動續借', completed: '已自動續借' };
  const reminder = {
    none: '尚無紀錄', pending: '待處理／重試', accepted: 'LINE 已受理',
    failed: '發送失敗', expired: '重試期限已過', unknown: '結果待確認',
  };
  return [
    loan.loanId, loan.contactCode, loan.bookId, loan.title, loan.borrowedAt, loan.dueAt,
    loan.effectiveDueAt, loan.returnedAt || '',
    loan.returnedAt ? '已歸還' : loan.overdue ? '逾期未還' : '借閱中',
    renewal[loan.renewal], reminder[loan.dueReminderStatus], reminder[loan.overdueReminderStatus], at,
  ];
}

function libraryStatusRows_(report, at, scheduled, properties) {
  const summary = report.summary;
  const service = report.notificationService;
  const notices = report.notifications;
  const timestamp = function (value) {
    return value === null ? '未提供' : Utilities.formatDate(new Date(value), RINAN_LIBRARY.timezone, 'yyyy-MM-dd HH:mm:ss');
  };
  return [
    ['項目', '狀態'],
    ['報表狀態', '本次完整分頁已同步'],
    ['最後成功同步（台北）', at],
    ['本次執行方式', scheduled ? 'Apps Script 排程' : '手動'],
    ['來源讀取起點（UTC）', report.firstGeneratedAt],
    ['來源讀取終點（UTC）', report.generatedAt],
    ['本次頁數', report.pages],
    ['本次讀取借閱筆數', report.loans.length],
    ['後端總借閱筆數', summary.totalLoans],
    ['借閱中', summary.openLoans],
    ['逾期未還', summary.overdueLoans],
    ['即將到期', summary.dueSoonLoans],
    ['已歸還', summary.returnedLoans],
    ['借閱／歸還／續借異動數', summary.borrowEvents + '／' + summary.returnEvents + '／' + summary.renewEvents],
    ['借閱中但未連結聊天室', summary.unlinkedOpenLoans],
    ['借閱中但未同意提醒', summary.optedOutOpenLoans],
    ['Worker 提醒開關', service.enabled ? '已啟用設定' : '未啟用'],
    ['Messaging 憑證設定', service.messagingConfigured ? '已設定' : '未設定'],
    ['官方帳號設定', service.accountConfigured ? '已設定' : '未設定'],
    ['提醒服務設定是否齊備', service.ready ? '設定齊備（不代表已送達）' : '尚未齊備'],
    ['唯讀報表設定', service.reportConfigured ? '已設定' : '未設定'],
    ['待排程／待重試通知', notices.queued + '／' + notices.pending],
    ['LINE 已受理通知', notices.accepted],
    ['失敗／過期／未知通知', notices.failed + '／' + notices.expired + '／' + notices.unknown],
    ['需留意的通知', notices.needsAttention],
    ['最近嘗試紀錄（台北）', timestamp(service.latestAttemptAt)],
    ['Worker 排程最近執行', service.cronLastRunAt === null ? '後端未提供執行證據' : timestamp(service.cronLastRunAt)],
    ['Apps Script 排程設定', properties.getProperty(RINAN_LIBRARY.triggerProperty) ? '已有安裝紀錄；請核對執行記錄' : '尚無安裝紀錄'],
    ['資料範圍', '只讀管理資料；不含會員姓名、聯絡方式或 LINE 識別碼'],
    ['通知口徑', 'LINE 已受理不等於已送達；最近嘗試不等於排程成功'],
    ['資料時點', '各頁不是同一瞬間快照；新異動會在下次同步更新'],
    ['前次失敗代碼', properties.getProperty('LIBRARY_REPORT_LAST_ERROR') || '無'],
  ];
}

function ensureLibraryGrid_(sheet, rows, columns) {
  if (rows > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows());
  if (columns > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), columns - sheet.getMaxColumns());
}

function libraryRange_(sheet, start, count, width) {
  let column = '';
  for (let number = width; number > 0; number = Math.floor((number - 1) / 26)) {
    column = String.fromCharCode(65 + (number - 1) % 26) + column;
  }
  return "'" + sheet.replace(/'/g, "''") + "'!A" + start + ':' + column + (start + count - 1);
}

function writeLibraryValues_(spreadsheetId, updates) {
  let batch = [];
  let count = 0;
  const flush = function () {
    if (!batch.length) return;
    Sheets.Spreadsheets.Values.batchUpdate({
      valueInputOption: 'RAW', includeValuesInResponse: false, data: batch,
    }, spreadsheetId);
    batch = [];
    count = 0;
  };
  updates.forEach(function (update) {
    if (count && count + update.values.length > RINAN_LIBRARY.writeBatchRows) flush();
    batch.push(update);
    count += update.values.length;
  });
  flush();
}

function libraryReportError_(code) {
  const messages = {
    CONFIG_SHEET: '請在指令碼屬性設定 LIBRARY_SPREADSHEET_ID。',
    CONFIG_KEY: '請在指令碼屬性設定有效的 LIBRARY_REPORT_KEY，不要把金鑰放在儲存格。',
    SETUP_REQUIRED: '請先執行 setupLibraryReport 建立專屬報表分頁。',
    SHEET_HEADERS: '同名分頁的欄位不同，已停止；請使用獨立試算表或還原受管理的欄位名稱。',
    SHEET_IDS: '借閱 ID 欄有重複或不完整資料，已停止；請先檢查 A:M 受管理欄位。',
    SHEET_LIMIT: '既有分頁超過安全讀取上限；已保留資料，請先規劃分表。',
    HTTP_401: '報表未通過授權；請確認 Worker 已部署專用金鑰，且與指令碼屬性一致。',
    HTTP_503: '後端暫時不可用；請稍後重試。',
    HTTP_ERROR: '後端未回傳成功狀態；已停止同步，未跟隨重新導向。',
    NETWORK: '無法連線至後端；請稍後重試。',
    INVALID_RESPONSE: '後端回應不符合既定報表格式；請核對 API 與範本版本。',
    PAGINATION: '分頁資訊不完整或重複；已停止，尚未更新試算表。',
    DUPLICATE_SOURCE: '後端分頁出現重複借閱 ID；已停止，尚未更新試算表。',
    COLLECTION_LIMIT: '資料量或讀取時間超過安全上限；已停止，尚未更新試算表。',
    GOOGLE_WRITE: 'Google 試算表操作未完成；請查看授權與服務狀態，再重新同步。既有列不會被刪除。',
    BUSY: '另一個同步正在執行，請稍後再試。',
    TRIGGER_OWNER: '已記錄其他觸發器，但目前帳號無法管理；請由原安裝帳號停止排程後再設定。',
  };
  const safeCode = Object.prototype.hasOwnProperty.call(messages, code) ? code : 'GOOGLE_WRITE';
  const error = new Error('[RINAN_REPORT:' + safeCode + '] ' + messages[safeCode]);
  error.libraryReportCode = safeCode;
  return error;
}
