const hour = 3600000;
const batchSize = 10; // Keep D1 queries and outgoing requests within one Cron invocation.
const bookPage = 'https://www.rinancommons.com/library/';
const lineApi = 'https://api.line.me/v2/bot';

export function lineOfficialAccountId(env) {
  const id = (env.LINE_OFFICIAL_ACCOUNT_ID ?? '').trim();
  return /^@[a-zA-Z0-9._-]{1,32}$/.test(id) ? id : '';
}

export function lineRemindersEnabled(env) {
  return env.LINE_REMINDERS_ENABLED === 'true' && Boolean(lineOfficialAccountId(env)) &&
    Boolean(env.LINE_MESSAGING_ACCESS_TOKEN?.trim());
}

// These predicates are repeated at claim time because a return or an opt-out
// can arrive after the initial scan. Taipei is UTC+8 throughout the year.
const consent = `
  EXISTS(SELECT 1 FROM library_chat_links WHERE member_id=l.member_id) AND l.returned_at IS NULL AND c.line_reminder = 1 AND NOT EXISTS (SELECT 1 FROM library_friend_loans f WHERE f.loan_id=l.id AND f.renewed=0)
`;

export async function sendDueReminders(env, now = Date.now(), fetchImpl = fetch, late = false) {
  const result = { accepted: 0, failed: 0, deferred: 0 };
  const local = new Date(now + 8 * hour);
  if (!lineRemindersEnabled(env) || local.getUTCHours() < 10 || local.getUTCHours() >= 20) return result;

  const table = late ? 'library_late_notices' : 'loan_reminders';
  const eligibleLoan = consent + (late ? " AND date(l.due_at,'+8 hours') < date(?,'+8 hours') AND ? IS NOT NULL" : " AND julianday(l.due_at)>julianday(?) AND julianday(l.due_at)<julianday(?)");
  const from = new Date(now).toISOString();
  const through = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 2) - 8 * hour).toISOString();
  // LINE remembers a retry key for 24h. After an ambiguous response, never
  // submit the key beyond that horizon, even if a previous write to D1 failed.
  const oldest = now - 23 * hour;
  const { results: loans } = await env.DB.prepare(`
    SELECT l.id, (SELECT recipient FROM library_chat_links WHERE member_id=l.member_id) AS member_id, date(l.due_at, '+8 hours') AS due_date, b.title
    FROM loans l JOIN books b ON b.id = l.book_id JOIN member_contacts c ON c.member_id = l.member_id
      LEFT JOIN ${table} r ON r.loan_id = l.id
    WHERE ${eligibleLoan}
      AND (r.loan_id IS NULL OR (r.status = 'pending' AND r.next_attempt_at <= ? AND r.first_attempt_at > ?))
    ORDER BY COALESCE(r.next_attempt_at, 0), l.due_at, l.id LIMIT ?
  `).bind(from, through, now, oldest, batchSize).all();
  if (!loans.length) return result;

  const headers = { Authorization: 'Bearer ' + env.LINE_MESSAGING_ACCESS_TOKEN.trim() };
  const info = await fetchImpl(lineApi + '/info', { headers, redirect: 'manual', signal: AbortSignal.timeout(8000) });
  if (!info.ok) throw Error('LINE official account lookup failed: ' + info.status);
  const { basicId, premiumId } = await info.json();
  if (![basicId, premiumId].includes(lineOfficialAccountId(env))) throw Error('LINE official account mismatch');

  const claim = env.DB.prepare(`
    INSERT INTO ${table} (loan_id, retry_key, first_attempt_at, next_attempt_at, status)
    SELECT l.id, ?, ?, ?, 'pending' FROM loans l JOIN member_contacts c ON c.member_id = l.member_id
      WHERE ${eligibleLoan} AND l.id = ? AND EXISTS(SELECT 1 FROM library_chat_links WHERE member_id=l.member_id AND recipient=?)
    ON CONFLICT(loan_id) DO UPDATE SET next_attempt_at = excluded.next_attempt_at
      WHERE status = 'pending' AND next_attempt_at <= ? AND first_attempt_at > ?
    RETURNING retry_key`);
  const finish = env.DB.prepare(`UPDATE ${table} SET status = ? WHERE loan_id = ? AND retry_key = ?`);

  for (const loan of loans) {
    const row = await claim.bind(crypto.randomUUID(), now, now + hour / 4, from, through, loan.id, loan.member_id, now, oldest).first();
    if (!row) continue;
    let response;
    try {
      response = await fetchImpl(lineApi + '/message/push', {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
        headers: { ...headers, 'Content-Type': 'application/json', 'X-Line-Retry-Key': row.retry_key },
        body: JSON.stringify({ to: loan.member_id, messages: [{ type: 'text',
          text: `稻站書架還書提醒\n你借的《${loan.title}》的還書日為 ${loan.due_date.replaceAll('-', '/')}。${late?'這本書已逾期。':''}請在開館時把實體書交給日南稻站工作人員，點收後可在借閱紀錄查看。開館資訊：https://www.rinancommons.com/visit\n${bookPage}`,
        }] }),
      });
    } catch {
      result.deferred++;
      break; // The next trigger will reuse the recorded key after a timeout.
    }
    await response.body?.cancel();
    if (response.ok || (response.status === 409 && response.headers.has('x-line-accepted-request-id'))) {
      await finish.bind('accepted', loan.id, row.retry_key).run();
      result.accepted++;
    } else if (response.status === 400 || response.status === 413) {
      await finish.bind('failed', loan.id, row.retry_key).run();
      result.failed++;
    } else {
      result.deferred++;
      break; // Account, quota, or service-wide issue; don't exhaust the queue.
    }
  }
  return result;
}
