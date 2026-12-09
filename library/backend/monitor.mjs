import { lineOfficialAccountId, lineRemindersEnabled } from './reminders.mjs';

const hour = 3600000;
const recentLimit = 100;
const encoder = new TextEncoder();

export function reportKeyConfigured(env) {
  const key = env.LIBRARY_REPORT_KEY;
  return typeof key === 'string' && key.length >= 32 && key.length <= 4096 && !/\s/.test(key);
}

export async function matchesLibraryReportKey(request, env) {
  if (!reportKeyConfigured(env)) return false;
  const provided = request.headers.get('Authorization')?.match(/^Bearer (\S{1,4096})$/i)?.[1];
  if (!provided) return false;
  // Fixed-size digests avoid length-dependent comparisons of the secret.
  // timingSafeEqual is provided by the actual Workers/workerd runtime.
  const [actual, expected] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(env.LIBRARY_REPORT_KEY)),
  ]);
  return crypto.subtle.timingSafeEqual(actual, expected);
}

function encodeCursor(borrowedAt, id) {
  const bytes = encoder.encode(JSON.stringify([borrowedAt, id]));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function parseReportPage(searchParams) {
  const invalid = { error: '請使用有效的 limit 與 cursor。' };
  if ([...searchParams.keys()].some(key => !['limit', 'cursor'].includes(key)) ||
      searchParams.getAll('limit').length > 1 || searchParams.getAll('cursor').length > 1) return invalid;
  const rawLimit = searchParams.get('limit');
  const limit = rawLimit === null ? 200 : Number(rawLimit);
  if ((rawLimit !== null && !/^[1-9]\d{0,2}$/.test(rawLimit)) || !Number.isInteger(limit) || limit < 1 || limit > 500) return invalid;
  const cursor = searchParams.get('cursor');
  if (cursor === null) return { limit, cursor: null };
  if (!/^[A-Za-z0-9_-]{1,1024}$/.test(cursor)) return invalid;
  try {
    const binary = atob(cursor.replaceAll('-', '+').replaceAll('_', '/'));
    const decoded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, char => char.charCodeAt(0))));
    if (!Array.isArray(decoded) || decoded.length !== 2 ||
        typeof decoded[0] !== 'string' || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z?$/.test(decoded[0]) ||
        !Number.isFinite(Date.parse(decoded[0].replace(' ', 'T').replace(/Z?$/, 'Z'))) ||
        typeof decoded[1] !== 'string' || !decoded[1].length || decoded[1].length > 128 || /[\x00-\x1f\x7f]/.test(decoded[1])) return invalid;
    return { limit, cursor: decoded };
  } catch {
    return invalid;
  }
}

// This is a read-only projection of the same tables and eligibility rules used
// by reminders.mjs. It never claims, retries or sends a reminder.
const projection = `WITH loan_state AS (
  SELECT l.id AS loan_id, l.book_id, b.title, l.borrowed_at AS borrowed_sort,
    strftime('%Y-%m-%dT%H:%M:%fZ',l.borrowed_at) AS borrowed_at,
    strftime('%Y-%m-%dT%H:%M:%fZ',l.due_at) AS due_at,
    strftime('%Y-%m-%dT%H:%M:%fZ',l.returned_at) AS returned_at,
    strftime('%Y-%m-%dT%H:%M:%fZ',l.due_at,CASE WHEN f.renewed=0 THEN '+18 days' ELSE '+0 days' END) AS effective_due_at,
    CASE WHEN f.loan_id IS NULL THEN 'none' WHEN f.renewed=0 THEN 'pending' ELSE 'completed' END AS renewal,
    EXISTS(SELECT 1 FROM library_chat_links chat WHERE chat.member_id=l.member_id) AS linked,
    COALESCE(c.line_reminder,0) AS opted_in,
    CASE WHEN due.loan_id IS NULL THEN 'none'
      WHEN due.status='pending' AND due.first_attempt_at<=?3 THEN 'expired'
      WHEN due.status IN ('pending','accepted','failed') THEN due.status ELSE 'unknown' END AS due_status,
    CASE WHEN late.loan_id IS NULL THEN 'none'
      WHEN late.status='pending' AND late.first_attempt_at<=?3 THEN 'expired'
      WHEN late.status IN ('pending','accepted','failed') THEN late.status ELSE 'unknown' END AS overdue_status
  FROM loans l JOIN books b ON b.id=l.book_id
    LEFT JOIN library_friend_loans f ON f.loan_id=l.id
    LEFT JOIN member_contacts c ON c.member_id=l.member_id
    LEFT JOIN loan_reminders due ON due.loan_id=l.id
    LEFT JOIN library_late_notices late ON late.loan_id=l.id
), operational AS (
  SELECT *, (returned_at IS NULL AND date(effective_due_at,'+8 hours')<date(?1,'+8 hours')) AS overdue,
    (returned_at IS NULL AND linked=1 AND opted_in=1 AND renewal!='pending'
      AND julianday(due_at)>julianday(?1) AND julianday(due_at)<julianday(?2)) AS due_eligible,
    (returned_at IS NULL AND linked=1 AND opted_in=1 AND renewal!='pending'
      AND date(due_at,'+8 hours')<date(?1,'+8 hours')) AS overdue_eligible
  FROM loan_state
), attempts AS (
  SELECT r.loan_id, 'due' AS kind, r.first_attempt_at, r.next_attempt_at,
    CASE WHEN r.status='pending' AND r.first_attempt_at<=?3 THEN 'expired'
      WHEN r.status IN ('pending','accepted','failed') THEN r.status ELSE 'unknown' END AS status
  FROM loan_reminders r
  UNION ALL
  SELECT r.loan_id, 'overdue' AS kind, r.first_attempt_at, r.next_attempt_at,
    CASE WHEN r.status='pending' AND r.first_attempt_at<=?3 THEN 'expired'
      WHEN r.status IN ('pending','accepted','failed') THEN r.status ELSE 'unknown' END AS status
  FROM library_late_notices r
)`;

const summaryQuery = `${projection}
  SELECT COUNT(*) AS totalLoans,
    COALESCE(SUM(returned_at IS NULL),0) AS openLoans,
    COALESCE(SUM(returned_at IS NOT NULL),0) AS returnedLoans,
    COALESCE(SUM(overdue),0) AS overdueLoans,
    COALESCE(SUM(returned_at IS NULL AND date(effective_due_at,'+8 hours')
      BETWEEN date(?1,'+8 hours') AND date(?1,'+8 hours','+1 day')),0) AS dueSoonLoans,
    COALESCE(SUM(returned_at IS NULL AND linked=0),0) AS unlinkedOpenLoans,
    COALESCE(SUM(returned_at IS NULL AND opted_in!=1),0) AS optedOutOpenLoans,
    (SELECT COUNT(*) FROM events WHERE action='borrow') AS borrowEvents,
    (SELECT COUNT(*) FROM events WHERE action='return') AS returnEvents,
    (SELECT COUNT(*) FROM events WHERE action='renew') AS renewEvents
  FROM operational`;

const notificationsQuery = `${projection}
  SELECT (SELECT COALESCE(SUM((due_eligible AND due_status='none') + (overdue_eligible AND overdue_status='none')),0)
      FROM operational) AS queued,
    COALESCE(SUM(status='pending'),0) AS pending,
    COALESCE(SUM(status='accepted'),0) AS accepted,
    COALESCE(SUM(status='failed'),0) AS failed,
    COALESCE(SUM(status='expired'),0) AS expired,
    COALESCE(SUM(status='unknown'),0) AS unknown,
    COALESCE(SUM(status IN ('failed','expired','unknown')),0) AS needsAttention,
    MAX(first_attempt_at) AS latest_attempt_at
  FROM attempts`;

function queryBindings(now) {
  const local = new Date(now + 8 * hour);
  const through = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 2) - 8 * hour).toISOString();
  return [new Date(now).toISOString(), through, now - 23 * hour];
}

function notificationService(env, latestAttemptAt, includeAccount) {
  return {
    enabled: env.LINE_REMINDERS_ENABLED === 'true',
    messagingConfigured: Boolean(env.LINE_MESSAGING_ACCESS_TOKEN?.trim()),
    accountConfigured: Boolean(lineOfficialAccountId(env)),
    ready: lineRemindersEnabled(env),
    ...(includeAccount ? { officialAccountId: lineOfficialAccountId(env) || null } : {}),
    reportConfigured: reportKeyConfigured(env),
    // first_attempt_at exists; receipt/delivery and cron-heartbeat timestamps do not.
    latestAttemptAt: latestAttemptAt ?? null,
    cronLastRunAt: null,
  };
}

function overview(env, now, results, includeAccount) {
  const { latest_attempt_at, ...notifications } = results[1].results[0];
  return {
    schemaVersion: 1,
    generatedAt: new Date(now).toISOString(),
    summary: results[0].results[0],
    notificationService: notificationService(env, latest_attempt_at, includeAccount),
    notifications,
  };
}

export async function libraryMonitor(env, now = Date.now()) {
  const bindings = queryBindings(now);
  const results = await env.DB.batch([
    env.DB.prepare(summaryQuery).bind(...bindings),
    env.DB.prepare(notificationsQuery).bind(...bindings),
    env.DB.prepare(`${projection}
      SELECT a.loan_id AS loanId, upper(substr(a.loan_id,1,8)) AS contactCode,
        b.title, strftime('%Y-%m-%dT%H:%M:%fZ',l.due_at) AS dueAt,
        a.kind, a.status, a.first_attempt_at AS firstAttemptAt, a.next_attempt_at AS nextAttemptAt
      FROM attempts a JOIN loans l ON l.id=a.loan_id JOIN books b ON b.id=l.book_id
      ORDER BY a.first_attempt_at DESC, a.loan_id DESC, a.kind LIMIT ?4
    `).bind(...bindings, recentLimit + 1),
  ]);
  return {
    ...overview(env, now, results, true),
    recentAttempts: results[2].results.slice(0, recentLimit),
    recentAttemptsLimit: recentLimit,
    recentAttemptsTruncated: results[2].results.length > recentLimit,
  };
}

export async function libraryReport(env, page, now = Date.now()) {
  const bindings = queryBindings(now);
  const { cursor, limit } = page;
  const results = await env.DB.batch([
    env.DB.prepare(summaryQuery).bind(...bindings),
    env.DB.prepare(notificationsQuery).bind(...bindings),
    env.DB.prepare(`${projection}
      SELECT loan_id, book_id, title, borrowed_sort, borrowed_at, due_at, effective_due_at,
        returned_at, overdue, renewal, due_status, overdue_status
      FROM operational
      ${cursor ? 'WHERE borrowed_sort < ?4 OR (borrowed_sort = ?4 AND loan_id < ?5)' : ''}
      ORDER BY borrowed_sort DESC, loan_id DESC LIMIT ${cursor ? '?6' : '?4'}
    `).bind(...bindings, ...(cursor || []), limit + 1),
  ]);
  const found = results[2].results;
  const rows = found.slice(0, limit);
  const last = rows.at(-1);
  const hasMore = found.length > limit;
  return {
    ...overview(env, now, results, false),
    // Explicit allowlist: no member identity, contact details, LINE recipients,
    // retry keys, follow-up notes or arbitrary fields from SELECT * reach Sheets.
    loans: rows.map(row => ({
      loanId: row.loan_id, contactCode: row.loan_id.slice(0, 8).toUpperCase(),
      bookId: row.book_id, title: row.title, borrowedAt: row.borrowed_at,
      dueAt: row.due_at, effectiveDueAt: row.effective_due_at,
      returnedAt: row.returned_at, overdue: Boolean(row.overdue), renewal: row.renewal,
      dueReminderStatus: row.due_status, overdueReminderStatus: row.overdue_status,
    })),
    pagination: { limit, nextCursor: hasMore ? encodeCursor(last.borrowed_sort, last.loan_id) : null, hasMore },
  };
}
