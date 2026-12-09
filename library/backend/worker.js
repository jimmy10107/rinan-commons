import { emailAuth, sessionMember, endSession, memberForLine, linkLine, renewAndClean } from './membership.mjs';
import { isLibraryAdmin, libraryAccount } from './account.mjs';
import { parseContactPreferences, readContactPreferences, saveContactPreferences } from './contacts.mjs';
import { lineOfficialAccountId, lineRemindersEnabled, sendDueReminders } from './reminders.mjs';
import { libraryMonitor, libraryReport, matchesLibraryReportKey, parseReportPage } from './monitor.mjs';

import {chatWebhook, beginChatLink} from './chat.mjs';

const roomOnly = new Set(['book-117','book-118','book-119','book-120','book-121','book-122','book-123','book-124','book-125','book-132']);

const policyColumn = '(SELECT room_only FROM library_policy_log WHERE book_id=b.id ORDER BY id DESC LIMIT 1) AS override';
function isRoomOnly(book){ return book.override == null ? roomOnly.has(book.id) : Boolean(book.override); }
function circulation(book) {
  if (book.borrowed > 0 && book.borrowed >= book.copies) return '已出借';
  if (isRoomOnly(book)) return '限館內閱讀';
  return book.active && book.copies > book.borrowed ? '可借閱' : '暫停借閱';
}

const routes = new Map([
  ['/api/line/webhook',['POST']], ['/api/me/chat',['POST']],
  ['/api/auth/start',['POST']], ['/api/auth/verify',['POST']], ['/api/auth/logout',['POST']],
  ['/api/me/profile',['GET']], ['/api/me/line',['POST']],
  ['/api/health', ['GET']],
  ['/api/shelf-status', ['GET']],
  ['/api/books', ['GET']],
  ['/api/me/loans', ['GET']],
  ['/api/me/account', ['GET']],
  ['/api/me/contact', ['GET', 'PUT']],
  ['/api/borrow', ['POST']],
  ['/api/admin/return', ['POST']],
  ['/api/return', ['POST']],
  ['/api/admin/loans', ['GET']],
  ['/api/admin/catalog',['GET','POST']], ['/api/admin/followup',['POST']],
  ['/api/admin/events', ['GET']],
  ['/api/admin/monitor', ['GET']],
  ['/api/integrations/library-report', ['GET']],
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
    ctx.waitUntil(renewAndClean(env.DB).then(async()=>{await sendDueReminders(env); await sendDueReminders(env,Date.now(),fetch,true);}));
  },
  async fetch(request, env, ctx) {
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
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type, X-Library-Line, X-Line-Access, X-Library-Friend';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, OPTIONS';
    }
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });

    if (origin && origin !== env.APP_ORIGIN) return json({ error: 'origin denied' }, 403);
    const methods = routes.get(url.pathname);
    if (!methods) return json({ error: 'not found' }, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (!methods.includes(request.method)) return json({ error: 'method not allowed' }, 405);

    // Keep old tabs and direct clients from creating loans before the public launch.
    // Closing borrowing must not touch authentication, inventory or existing loans.
    const publicBorrowingEnabled = env.PUBLIC_BORROWING_ENABLED === 'true';
    if (url.pathname === '/api/borrow' && !publicBorrowingEnabled) {
      return json({
        code: 'BORROWING_NOT_OPEN',
        error: '借閱服務尚未開放，開放時間將另行公告。',
      }, 503);
    }

    try {
      const path = url.pathname;
      if (path === '/api/integrations/library-report') {
        if (!await matchesLibraryReportKey(request, env)) return json({ error: '需要有效的報表存取金鑰。' }, 401);
        const page = parseReportPage(url.searchParams);
        if (page.error) return json({ error: page.error }, 400);
        return json(await libraryReport(env, page));
      }
      // A report credential grants only the GET report above. Never forward it
      // to LINE verification or let it authorize an admin/member write.
      if (await matchesLibraryReportKey(request, env)) return json({ error: '此金鑰僅能讀取借閱報表。' }, 401);
      const db = env.DB;
      if (url.pathname === '/api/health') {
        const row = await db.prepare('SELECT EXISTS(SELECT 1 FROM books WHERE active = 1) AS ready').first();
        return json({ ok: row.ready === 1, publicBorrowingEnabled }, row.ready === 1 ? 200 : 503);
      }

      if (path === '/api/shelf-status') {
        const { results } = await db.prepare(`
          SELECT b.id,b.active,b.copies,${policyColumn},COUNT(l.id) AS borrowed FROM books b
          LEFT JOIN loans l ON l.book_id=b.id AND l.returned_at IS NULL GROUP BY b.id
        `).all();
        return json(results.map(book => ({ id: book.id, status: circulation(book) })));
      }
      if (path === '/api/line/webhook') return await chatWebhook(request,env,json);
      if (path === '/api/auth/start' || path === '/api/auth/verify') return await emailAuth(request,env,ctx,path.endsWith('/verify'),json);
      const token = request.headers.get('Authorization')?.replace(/^Bearer /,'') ?? '';
      const phoneSession = token.startsWith('lib.');
      const line = phoneSession ? null : await verifiedMember(request,env.LINE_CHANNEL_ID);
      const member = phoneSession ? await sessionMember(env,token) : line && await memberForLine(db,line);
      if (!member) return json({error:'請重新登入。'},401);
      if (url.pathname.startsWith('/api/admin/') && !(line && await isLibraryAdmin(line, env))) {
        return json({ error: '需要管理員權限' }, 403);
      }

      switch (url.pathname) {
        case '/api/me/chat':
          if (!phoneSession) return json({error:'請先用手機和信箱驗證登入。'},403);
          return await beginChatLink(request,env,member,json);
        case '/api/me/account':
          return json(line ? await libraryAccount(line, env) : {memberId:member,isAdmin:false});
        case '/api/auth/logout':
          if (phoneSession) await endSession(env,token);
          return json({ok:true});
        case '/api/me/profile': {
          const profile=await db.prepare('SELECT name,phone,email FROM library_profiles WHERE member_id=?').bind(member).first();
          const linked=await db.prepare('SELECT 1 FROM library_line_links WHERE member_id=?').bind(member).first();
          const chat=await db.prepare('SELECT 1 FROM library_chat_links WHERE member_id=?').bind(member).first();
          return json({profile,linked:Boolean(linked),chat:Boolean(chat)});
        }
        case '/api/me/line': {
          if (!phoneSession) return json({error:'請先以手機和信箱驗證碼登入。'},403);
          const lineToken=request.headers.get('X-Library-Line') || '';
          const verified=await verifiedMember(new Request(request.url,{headers:{Authorization:'Bearer '+lineToken}}),env.LINE_CHANNEL_ID);
          if (!verified) return json({error:'請先登入要連結的 LINE 帳戶。'},401);
          if (!await linkLine(db,member,verified)) return json({error:'帳戶已連結或有重複的未還書籍，請洽稻站核對。'},409);
          return json({ok:true});
        }
        case '/api/me/contact': {
          if (request.method === 'PUT') {
            const input = parseContactPreferences(await request.json().catch(() => null));
            if (input.error) return json({ error: input.error }, 400);
            if (input.lineReminder && !await db.prepare('SELECT 1 FROM library_chat_links WHERE member_id=?').bind(member).first()) return json({error:'請先在稻站聊天室完成綁定。'},409);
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
            SELECT b.id, b.title, b.author, b.isbn, b.cover, b.active, b.copies,${policyColumn},
              (SELECT COUNT(*) FROM loans l WHERE l.book_id = b.id AND l.returned_at IS NULL) AS borrowed
            FROM books b
            WHERE active = 1 AND (title LIKE ? ESCAPE '!' OR author LIKE ? ESCAPE '!' OR isbn LIKE ? ESCAPE '!')
            ORDER BY title, b.id LIMIT 200
          `).bind(query, query, query).all();
          return json(results.map(book => {
            const status = circulation(book);
            const {active, copies, borrowed, override, ...fields} = book;
            return {...fields, status, available: status === '可借閱' ? copies - borrowed : 0};
          }));
        }
        case '/api/me/loans': {
          const { results } = await db.prepare(`
            SELECT l.id, f.renewed, EXISTS(SELECT 1 FROM library_desk_receipts r WHERE r.loan_id=l.id
              AND date(r.received_at,'+8 hours')<=date(l.due_at,'+8 hours')) AS stamp, upper(substr(l.id,1,8)) AS contact_code, l.book_id, l.borrowed_at, l.due_at, l.returned_at, b.title
            FROM loans l JOIN books b ON b.id = l.book_id LEFT JOIN library_friend_loans f ON f.loan_id=l.id
            WHERE l.member_id = ? ORDER BY l.borrowed_at DESC, l.id
          `).bind(member).all();
          return json(results);
        }
        case '/api/borrow': {
          const ids = await selectedIds(request);
          if (!ids) return json({ error: '請選擇 1 至 20 本書' }, 400);
          if (!await db.prepare('SELECT 1 FROM library_profiles WHERE member_id=?').bind(member).first()) return json({error:'首次借書請先完成會員註冊。'},403);

          const claimFriend = request.headers.get('X-Library-Friend') === '1';
          if (claimFriend) {
            const eligible=await db.prepare('SELECT 1 FROM library_chat_links WHERE member_id=?').bind(member).first();
            if (!eligible) return json({error:'請先到稻站聊天室傳送「綁定借閱」，或選擇一般借閱 14 天。'},409);
          }
          const days = claimFriend ? 18 : 14;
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
              addLoan.bind(loanId, member, bookId, borrowed, due)), ...(claimFriend ? loans.map(({loanId})=>db.prepare('INSERT INTO library_friend_loans(loan_id,original_due) VALUES (?,?)').bind(loanId,due)) : [])]);
          } catch (error) {
            if (String(error).includes('room_only')) return json({error:'所選書籍限館內閱讀。'},409);
            if (String(error).includes('overdue_member')) return json({error:'你有逾期未還的書，請先到稻站面交歸還，再借下一本。'},409);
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
        case '/api/return':
          return json({error:'請將實體書交給稻站工作人員，現場點收後才會完成歸還。'}, 403);
        case '/api/admin/return': {
          const ids = await selectedIds(request);
          if (!ids) return json({error:'請選擇已收到的書。'},400);
          const received = new Date().toISOString();
          const receipt = db.prepare(`
            INSERT INTO library_desk_receipts(loan_id,staff_id,received_at)
            SELECT id,?,? FROM loans WHERE id=? AND returned_at IS NULL
            ON CONFLICT(loan_id) DO NOTHING RETURNING loan_id
          `);
          const results = await db.batch(ids.map(id => receipt.bind(line, received, id)));
          return json({changed:results.reduce((total,row)=>total+row.results.length,0)});
        }
        case '/api/admin/loans': {
          const { results } = await db.prepare(`
            SELECT l.*, f.renewed, b.isbn,
              (SELECT group_concat(entry,char(10)) FROM (SELECT created || ' UTC · ' || staff || ' · ' || note AS entry FROM library_followups WHERE loan_id=l.id ORDER BY id DESC)) AS followups, (l.returned_at IS NULL AND
              date(l.due_at,CASE WHEN f.renewed=0 THEN '+18 days' ELSE '+0 days' END,'+8 hours') < date('now','+8 hours')) AS overdue, upper(substr(l.id,1,8)) AS contact_code, b.title,
                   COALESCE(p.phone,c.phone) AS contact_phone, COALESCE(p.email,c.email) AS contact_email, p.name AS contact_name
            FROM loans l JOIN books b ON b.id = l.book_id LEFT JOIN library_friend_loans f ON f.loan_id=l.id
            LEFT JOIN member_contacts c ON c.member_id = l.member_id AND l.returned_at IS NULL
            LEFT JOIN library_profiles p ON p.member_id=l.member_id AND l.returned_at IS NULL
            ORDER BY (l.returned_at IS NULL) DESC, l.due_at, l.id
          `).all();
          return json(results);
        }
        case '/api/admin/catalog': {
          if (request.method==='GET'){
            const {results}=await db.prepare(`SELECT b.id,b.title,${policyColumn} FROM books b ORDER BY b.id`).all();
            return json(results.map(b=>({id:b.id,title:b.title,roomOnly:isRoomOnly(b)})));
          }
          const body=await request.json().catch(()=>null);
          if(typeof body?.roomOnly!=='boolean'||!Array.isArray(body.ids)||!body.ids.length||body.ids.length>200||body.ids.some(id=>typeof id!=='string'||!/^book-[0-9]+$/.test(id))) return json({error:'請選擇館藏。'},400);
          await db.prepare('INSERT INTO library_policy_log(book_id,room_only,staff) SELECT DISTINCT value,?,? FROM json_each(?)').bind(Number(body.roomOnly),line,JSON.stringify(body.ids)).run();
          return json({ok:true});
        }
        case '/api/admin/followup': {
          const body=await request.json().catch(()=>null);
          const note=typeof body?.note==='string'?body.note.trim():'';
          if(!note||note.length>300||typeof body.id!=='string') return json({error:'請填寫聯絡結果（最多 300 字）。'},400);
          const saved=await db.prepare('INSERT INTO library_followups(loan_id,staff,note) SELECT id,?,? FROM loans WHERE id=? AND returned_at IS NULL RETURNING id').bind(line,note,body.id).first();
          return saved?json({ok:true}):json({error:'此書已結案。'},409);
        }
        case '/api/admin/events': {
          const { results } = await db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 1000').all();
          return json(results);
        }
        case '/api/admin/monitor':
          return json(await libraryMonitor(env));
      }
    } catch {
      console.error('Library request failed', request.method, url.pathname);
      return json({ error: '借閱服務暫時無法使用，請稍後再試。' }, 500);
    }
  },
};
