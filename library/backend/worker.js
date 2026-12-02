import { isLibraryAdmin, libraryAccount } from './account.mjs';
import { parseContactPreferences, readContactPreferences, saveContactPreferences } from './contacts.mjs';
import { lineOfficialAccountId, lineRemindersEnabled, sendDueReminders } from './reminders.mjs';

const routes = new Map([
  ['/api/health', ['GET']],
  ['/api/books', ['GET']],
  ['/api/me/loans', ['GET']],
  ['/api/me/account', ['GET']],
  ['/api/me/contact', ['GET', 'PUT']],
  ['/api/borrow', ['POST']],
  ['/api/return', ['POST']],
  ['/api/admin/loans', ['GET']],
  ['/api/admin/events', ['GET']],
]);

async function verifiedMember(request, channelId) {
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;

  const response = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    body: new URLSearchParams({ id_token: token, client_id: channelId }),
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
  if (response.status >= 500 || response.status === 429) {
    throw new Error('LINE verification unavailable');
  }
  if (!response.ok) return null;

  const { sub, aud } = await response.json();
  return typeof sub === 'string' && sub.length > 0 && String(aud) === channelId ? sub : null;
}

async function selectedIds(request) {
  const body = await request.json().catch(() => null);
  const ids = body?.ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 20 ||
      ids.some(id => typeof id !== 'string' || !id.trim() || id.length > 128)) {
    return null;
  }
  return [...new Set(ids)];
}

export default {
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(sendDueReminders(env));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
    };
    if (origin === env.APP_ORIGIN) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, OPTIONS';
    }
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });

    if (origin && origin !== env.APP_ORIGIN) return json({ error: 'origin denied' }, 403);
    const methods = routes.get(url.pathname);
    if (!methods) return json({ error: 'not found' }, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (!methods.includes(request.method)) return json({ error: 'method not allowed' }, 405);

    const db = env.DB;
    try {
      if (url.pathname === '/api/health') {
        const row = await db.prepare('SELECT EXISTS(SELECT 1 FROM books WHERE active = 1) AS ready').first();
        return json({ ok: row.ready === 1 }, row.ready === 1 ? 200 : 503);
      }

      const member = await verifiedMember(request, env.LINE_CHANNEL_ID);
      if (!member) return json({ error: '請重新登入 LINE' }, 401);
      if (url.pathname.startsWith('/api/admin/') && !(await isLibraryAdmin(member, env))) {
        return json({ error: '需要管理員權限' }, 403);
      }

      switch (url.pathname) {
        case '/api/me/account':
          return json(await libraryAccount(member, env));
        case '/api/me/contact': {
          if (request.method === 'PUT') {
            const input = parseContactPreferences(await request.json().catch(() => null));
            if (input.error) return json({ error: input.error }, 400);
            await saveContactPreferences(db, member, input);
          }
          return json({
            ...await readContactPreferences(db, member),
            officialAccountId: lineOfficialAccountId(env) || null,
            pushConfigured: lineRemindersEnabled(env),
          });
        }
        case '/api/books': {
          const escapedQuery = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
            .replace(/[!%_]/g, char => '!' + char);
          const query = '%' + escapedQuery + '%';
          const { results } = await db.prepare(`
            SELECT b.id, b.title, b.author, b.isbn, b.cover, MAX(0, b.copies -
              (SELECT COUNT(*) FROM loans l WHERE l.book_id = b.id AND l.returned_at IS NULL)
            ) AS available
            FROM books b
            WHERE active = 1 AND (title LIKE ? ESCAPE '!' OR author LIKE ? ESCAPE '!' OR isbn LIKE ? ESCAPE '!')
            ORDER BY title, b.id LIMIT 200
          `).bind(query, query, query).all();
          return json(results);
        }
        case '/api/me/loans': {
          const { results } = await db.prepare(`
            SELECT l.id, upper(substr(l.id,1,8)) AS contact_code, l.book_id, l.borrowed_at, l.due_at, l.returned_at, b.title
            FROM loans l JOIN books b ON b.id = l.book_id
            WHERE l.member_id = ? ORDER BY l.borrowed_at DESC, l.id
          `).bind(member).all();
          return json(results);
        }
        case '/api/borrow': {
          const ids = await selectedIds(request);
          if (!ids) return json({ error: '請選擇 1 至 20 本書' }, 400);
          const days = Number(env.LOAN_DAYS ?? 14);
          if (!Number.isInteger(days) || days < 1 || days > 365) {
            return json({ error: '借閱天數設定錯誤' }, 500);
          }
          const now = Date.now();
          const due = new Date(now + days * 86400000).toISOString();
          const borrowed = new Date(now).toISOString();
          const addMember = db.prepare('INSERT OR IGNORE INTO members(id) VALUES (?)').bind(member);
          const addLoan = db.prepare(`
            INSERT INTO loans(id, member_id, book_id, borrowed_at, due_at) VALUES (?, ?, ?, ?, ?)
          `);
          const loans = ids.map(bookId => ({ bookId, loanId: crypto.randomUUID() }));
          try {
            await db.batch([addMember, ...loans.map(({ bookId, loanId }) =>
              addLoan.bind(loanId, member, bookId, borrowed, due))]);
          } catch (error) {
            if (/unavailable|UNIQUE constraint failed: loans\.member_id, loans\.book_id/.test(String(error))) {
              return json({ error: '館藏不足，或你已借閱這本書。請重新確認書單。' }, 409);
            }
            throw error;
          }
          return json({
            ok: true, due,
            loans: loans.map(({ bookId, loanId }) => ({ book_id: bookId, contact_code: loanId.slice(0, 8).toUpperCase() })),
          });
        }
        case '/api/return': {
          const ids = await selectedIds(request);
          if (!ids) return json({ error: '請選擇 1 至 20 筆借閱紀錄' }, 400);
          const returnLoan = db.prepare(`
            UPDATE loans SET returned_at = ? WHERE id = ? AND member_id = ? AND returned_at IS NULL
            RETURNING id
          `);
          const returned = new Date().toISOString();
          const results = await db.batch(ids.map(id => returnLoan.bind(returned, id, member)));
          return json({ ok: true, changed: results.reduce((sum, row) => sum + row.results.length, 0) });
        }
        case '/api/admin/loans': {
          const { results } = await db.prepare(`
            SELECT l.*, upper(substr(l.id,1,8)) AS contact_code, b.title,
                   c.phone AS contact_phone, c.email AS contact_email
            FROM loans l JOIN books b ON b.id = l.book_id
            LEFT JOIN member_contacts c ON c.member_id = l.member_id AND l.returned_at IS NULL
            ORDER BY l.borrowed_at DESC, l.id LIMIT 1000
          `).all();
          return json(results);
        }
        case '/api/admin/events': {
          const { results } = await db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 1000').all();
          return json(results);
        }
      }
    } catch {
      console.error('Library request failed', request.method, url.pathname);
      return json({ error: '借閱服務暫時無法使用，請稍後再試。' }, 500);
    }
  },
};
