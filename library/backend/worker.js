export default {async fetch(req,env){
 const u=new URL(req.url), origin=req.headers.get('Origin'), allowed=env.APP_ORIGIN;
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(origin===allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}:{})};
 const out=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin&&origin!==allowed)return out({error:'origin denied'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 try{
 const token=req.headers.get('Authorization')?.replace(/^Bearer /,'');
 if(!token)return out({error:'login required'},401);
 const verify=await fetch('https://api.line.me/oauth2/v2.1/verify',{method:'POST',body:new URLSearchParams({id_token:token,client_id:env.LINE_CHANNEL_ID})});
 if(!verify.ok)return out({error:'invalid login'},401);
 const {sub}=await verify.json(); if(!sub)return out({error:'invalid identity'},401);
 const db=env.DB; await db.prepare('INSERT OR IGNORE INTO members(id) VALUES(?)').bind(sub).run();
 const admin=(env.ADMIN_IDS||'').split(',').includes(sub);
 if(req.method==='GET'&&u.pathname==='/api/books'){
 const q='%'+(u.searchParams.get('q')||'').slice(0,100)+'%';
 return out((await db.prepare('SELECT b.*,copies-(SELECT count(*) FROM loans l WHERE l.book_id=b.id AND l.returned_at IS NULL) AS available FROM books b WHERE active=1 AND (title LIKE ? OR author LIKE ? OR isbn LIKE ?) ORDER BY title LIMIT 200').bind(q,q,q).all()).results);}
 if(req.method==='GET'&&u.pathname==='/api/me/loans')return out((await db.prepare('SELECT l.*,b.title FROM loans l JOIN books b ON b.id=l.book_id WHERE member_id=? ORDER BY borrowed_at DESC').bind(sub).all()).results);
 if(req.method==='POST'&&u.pathname==='/api/borrow'){
 const {ids}=await req.json(); if(!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(x=>typeof x!=='string')||new Set(ids).size!==ids.length)return out({error:'invalid selection'},400);
 const days=Number(env.LOAN_DAYS||14); if(!Number.isInteger(days)||days<1||days>365)return out({error:'invalid configuration'},500);
 const due=new Date(Date.now()+days*86400000).toISOString();
 try{await db.batch(ids.map(id=>db.prepare('INSERT INTO loans(id,member_id,book_id,due_at) VALUES(?,?,?,?)').bind(crypto.randomUUID(),sub,id,due)));}catch{return out({error:'借閱失敗，請重新確認館藏'},409);}return out({ok:true,due});}
 if(req.method==='POST'&&u.pathname==='/api/return'){
 const {ids}=await req.json(); if(!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(x=>typeof x!=='string'))return out({error:'invalid selection'},400);
 const r=await db.batch([...new Set(ids)].map(id=>db.prepare('UPDATE loans SET returned_at=CURRENT_TIMESTAMP WHERE id=? AND member_id=? AND returned_at IS NULL').bind(id,sub)));return out({ok:true,changed:r.reduce((n,x)=>n+(x.meta.changes||0),0)});}
 if(req.method==='GET'&&u.pathname==='/api/admin/loans'&&admin)return out((await db.prepare('SELECT l.*,b.title FROM loans l JOIN books b ON b.id=l.book_id ORDER BY borrowed_at DESC LIMIT 1000').all()).results);
 if(req.method==='GET'&&u.pathname==='/api/admin/events'&&admin)return out((await db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 1000').all()).results);
 return out({error:'not found or forbidden'},404);
 }catch(e){console.error(e);return out({error:'server error'},500);}
}};