const api = 'https://api.line.me/v2/bot';
const encoder = new TextEncoder();
async function hash(value) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2,'0')).join('');
}
export async function beginChatLink(request, env, member, json) {
  const {ticket} = await request.json().catch(() => ({}));
  if (typeof ticket !== 'string' || !ticket.length || ticket.length > 256) return json({error:'請重新向稻站傳送「綁定借閱」。'},400);
  const nonce = crypto.randomUUID().replaceAll('-','');
  const row = await env.DB.prepare('UPDATE library_chat_requests SET nonce=?,member_id=? WHERE ticket=? AND expires>? AND nonce IS NULL RETURNING recipient')
    .bind(await hash(nonce),member,await hash(ticket),Date.now()).first();
  if (!row) return json({error:'連結已使用或過期，請再次傳送「綁定借閱」。'},409);
  return json({url:'https://access.line.me/dialog/bot/accountLink?' + new URLSearchParams({linkToken:ticket,nonce})});
}
async function handleEvent(e,env) {
  if (e.source?.type !== 'user' || !/^U[0-9a-f]{32}$/.test(e.source.userId)) return;
  const uid = e.source.userId;
  const db = env.DB;
  if (e.type === 'unfollow') {
    await db.batch([
      db.prepare('DELETE FROM library_chat_links WHERE recipient=? AND linked_at<=?').bind(uid,e.timestamp),
      db.prepare('DELETE FROM library_chat_requests WHERE recipient=? AND expires<=?').bind(uid,e.timestamp+600000)
    ]);
  }
  if (e.type === 'accountLink' && e.link?.result === 'ok' && typeof e.link.nonce === 'string') {
    const nonce = await hash(e.link.nonce);
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO library_chat_links(member_id,recipient,linked_at) SELECT member_id,recipient,? FROM library_chat_requests WHERE nonce=? AND recipient=? AND expires>?').bind(e.timestamp,nonce,uid,Date.now()),
      db.prepare('INSERT INTO member_contacts(member_id,line_reminder) SELECT r.member_id,1 FROM library_chat_requests r JOIN library_chat_links c ON c.member_id=r.member_id AND c.recipient=r.recipient WHERE r.nonce=? AND r.recipient=? AND r.expires>? ON CONFLICT(member_id) DO UPDATE SET line_reminder=1').bind(nonce,uid,Date.now()),
      db.prepare('DELETE FROM library_chat_requests WHERE nonce=? AND recipient=?').bind(nonce,uid)
    ]);
  }
  if (e.type !== 'message' || e.message?.type !== 'text' || e.message.text.trim() !== '綁定借閱') return;
  const post = async (path,body) => {
    const response = await fetch(api+path,{method:'POST',headers:{Authorization:'Bearer '+env.LINE_MESSAGING_ACCESS_TOKEN,'Content-Type':'application/json'},body:body && JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(8000)});
    return response;
  };
  const response = await post('/user/'+uid+'/linkToken');
  if (!response.ok) throw Error('LINE link unavailable');
  const {linkToken} = await response.json();
  if (!linkToken) throw Error('Missing LINE token');
  await db.prepare('INSERT INTO library_chat_requests(ticket,recipient,expires) VALUES (?,?,?)').bind(await hash(linkToken),uid,Date.now()+600000).run();
  const link = env.APP_ORIGIN+'/library/#chat='+encodeURIComponent(linkToken);
  const reply = await post('/message/reply',{replyToken:e.replyToken,messages:[{type:'text',text:'請在 10 分鐘內開啟連結，以自己的手機會員登入並確認綁定。請勿轉傳。\n'+link}]});
  if (!reply.ok && !(e.deliveryContext?.isRedelivery && reply.status===400)) throw Error('LINE reply unavailable');
}
export async function chatWebhook(request,env,json) {
  if (!env.LINE_MESSAGING_CHANNEL_SECRET || !env.LINE_MESSAGING_ACCESS_TOKEN) return json({error:'unconfigured'},503);
  const sig=request.headers.get('x-line-signature') || '';
  if (!/^[A-Za-z0-9+/]{43}=$/.test(sig)) return json({},403);
  const raw = await request.arrayBuffer();
  const key = await crypto.subtle.importKey('raw',encoder.encode(env.LINE_MESSAGING_CHANNEL_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if (!await crypto.subtle.verify('HMAC',key,Uint8Array.from(atob(sig),c=>c.charCodeAt(0)),raw)) return json({},403);
  const data=JSON.parse(new TextDecoder().decode(raw));
  for (const event of data.events) await handleEvent(event,env);
  return json({ok:true});
}
