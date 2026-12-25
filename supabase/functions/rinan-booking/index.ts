// 日南稻站 場地預約｜Supabase Edge Function `rinan-booking`
// 1. type=notify：資料庫（pg_net）新增通知時呼叫，透過 Gmail SMTP 寄信。
// 2. type=review_get / review_decide：Gmail 信中的「審核這筆預約」連結，用簽章 token 檢視與核准／婉拒。
// 3. GET ?feed=<token>：已核准預約的 iCal 行事曆，可在 Google 日曆「透過網址新增」訂閱。
// 信件連結以 rinan_booking.config 的 site_url 為「預約頁面網址」：正式上架後是 https://www.rinancommons.com/booking（舊的 /booking/test 連結由網站轉址）。
// 部署時 verify_jwt=false：notify 只會寄出尚未寄出的佇列信件，review 需要伺服器簽發的 token，feed 需要私密金鑰。
import nodemailer from "npm:nodemailer@6.9.16";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const GMAIL_USER = Deno.env.get("GMAIL_USER") ?? "rinancommons@gmail.com";
const GMAIL_APP_PASSWORD = (Deno.env.get("GMAIL_APP_PASSWORD") ?? "").replace(/\s+/g, "");
const REVIEW_SECRET = Deno.env.get("BOOKING_REVIEW_SECRET") ?? SERVICE_KEY;
const REVIEW_DAYS = 1; // Only new links: previously signed expiries remain valid.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Slot = { space_id: string; space: string; starts_at: string; ends_at: string; active: boolean };
type Booking = {
  id: string; code: string; status: string; source: string; title: string; category: string; attendees: number;
  contact_name: string; phone: string; email: string; organization: string; notes: string; nl_input: string;
  public_title: boolean; decision_note: string; cancel_reason: string; created_at: string; slots: Slot[];
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.message ?? `資料庫錯誤（${res.status}）`);
  return data as T;
}

// ── 時間格式（臺灣無日光節約時間，固定 UTC+8）─────────────────────────────
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
function local(iso: string) {
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay(), hh: d.getUTCHours(), mm: d.getUTCMinutes() };
}
const pad = (n: number) => String(n).padStart(2, "0");
function slotLabel(s: Slot) {
  const a = local(s.starts_at), b = local(s.ends_at);
  const end = b.hh === 0 && b.mm === 0 && b.d !== a.d ? "24:00" : `${pad(b.hh)}:${pad(b.mm)}`;
  return `${a.m}/${a.d}（${WEEK[a.w]}）${pad(a.hh)}:${pad(a.mm)}–${end}｜${s.space}`;
}
// 同一時間的多個空間合併成一行（例如包場）
function slotLines(slots: Slot[]) {
  const groups = new Map<string, Slot[]>();
  for (const s of slots) {
    const key = `${s.starts_at}|${s.ends_at}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return [...groups.values()].map(g => slotLabel({ ...g[0], space: g.map(s => s.space).join("＋") }));
}
function stamp(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
// Calendar output is not the booking record: keep the reservation and staff access unchanged.
function safeCalendarTitle(title: unknown, contact: unknown = "") {
  const raw = String(title ?? "").trim();
  const name = String(contact ?? "").trim();
  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]+/i.test(raw);
  const hasPhone = /(?:\+?886[-\s]?)?0?9(?:[-\s]?\d){8}(?!\d)|0[2-8](?:[-\s]?\d){7,8}(?!\d)/.test(raw);
  if (!raw || hasEmail || hasPhone || (name.length >= 2 && name !== "日南稻站" && raw.includes(name))) return "場地預約";
  return raw;
}
function googleCalendarLink(b: Booking, location: string, tentative: boolean) {
  const slots = b.slots.filter(s => s.active || tentative);
  if (!slots.length) return "";
  const first = slots.reduce((a, s) => (s.starts_at < a.starts_at ? s : a));
  const last = slots.reduce((a, s) => (s.ends_at > a.ends_at ? s : a));
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${tentative ? "【待審】" : ""}${safeCalendarTitle(b.title, b.contact_name)}｜日南稻站`,
    dates: `${stamp(first.starts_at)}/${stamp(last.ends_at)}`,
    details: `預約編號 ${b.code}\n${slotLines(slots).join("\n")}`,
    location,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

// ── 審核 token（HMAC-SHA256）──────────────────────────────────────────────
const enc = new TextEncoder();
function b64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
async function sign(data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(`rinan-booking-review:${REVIEW_SECRET}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}
async function makeToken(requestId: string) {
  const payload = b64url(enc.encode(JSON.stringify({ r: requestId, e: Date.now() + REVIEW_DAYS * 86400_000 })));
  return `${payload}.${await sign(payload)}`;
}
async function readToken(token: unknown): Promise<string> {
  if (typeof token !== "string" || token.length > 1024 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) throw new Error("審核連結不完整，請從 Gmail 重新開啟。");
  const [payload, sig] = token.split(".");
  const expected = await sign(payload);
  let diff = expected.length ^ (sig ?? "").length;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (sig ?? "").charCodeAt(i);
  if (diff !== 0) throw new Error("審核連結無效，請改用管理後台。");
  const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
  if (typeof data.r !== "string" || typeof data.e !== "number") throw new Error("審核連結無效。");
  if (Date.now() > data.e) throw new Error("審核連結已過期，請改用管理後台。");
  return data.r;
}

// ── 信件 ─────────────────────────────────────────────────────────────────
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
function row(label: string, value: string) {
  return `<tr><td style="padding:7px 12px 7px 0;color:#57665f;font-size:13px;white-space:nowrap;vertical-align:top">${esc(label)}</td><td style="padding:7px 0;color:#183e35;font-size:14px;line-height:1.6">${value}</td></tr>`;
}
function button(href: string, label: string, primary = true) {
  return `<a href="${esc(href)}" style="display:inline-block;margin:6px 8px 6px 0;padding:12px 20px;border-radius:999px;text-decoration:none;font-size:14px;font-weight:600;${primary ? "background:#183e35;color:#fffef9" : "border:1px solid #183e35;color:#183e35"}">${esc(label)}</a>`;
}
function layout(heading: string, intro: string, body: string) {
  return `<!doctype html><html lang="zh-Hant"><body style="margin:0;background:#f7f8f4;font-family:'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif">
<div style="max-width:600px;margin:0 auto;padding:28px 18px">
<p style="margin:0 0 6px;color:#ad3f2e;font-size:12px;letter-spacing:.14em;font-weight:700">日南稻站 RINAN COMMONS｜場地預約</p>
<h1 style="margin:0 0 10px;color:#183e35;font-family:'Noto Serif TC',serif;font-size:24px;line-height:1.4">${esc(heading)}</h1>
<p style="margin:0 0 18px;color:#28493f;font-size:14px;line-height:1.8">${intro}</p>
<div style="background:#fffef9;border:1px solid #d5dcd5;border-radius:14px;padding:18px 20px">${body}</div>
<p style="margin:18px 0 0;color:#57665f;font-size:12px;line-height:1.8">這封信由日南稻站預約系統自動寄出。有任何問題，直接回覆這封信即可。<br>437 臺中市大甲區孟春里中山路二段 6 號｜www.rinancommons.com</p>
</div></body></html>`;
}
function detailTable(b: Booking, withContact: boolean) {
  const lines = slotLines(b.slots).map(esc).join("<br>");
  let rows = row("預約編號", `<b style="font-family:ui-monospace,Menlo,monospace;letter-spacing:.06em">${esc(b.code)}</b>`) +
    row("活動", `${esc(b.title)}<br><span style="color:#57665f;font-size:12px">${esc(b.category)}・約 ${b.attendees} 人</span>`) +
    row("時段", lines);
  if (withContact) {
    rows += row("聯絡人", `${esc(b.contact_name)}${b.organization ? `（${esc(b.organization)}）` : ""}`) +
      row("電話", `<a href="tel:${esc(b.phone.replace(/[^\d+]/g, ""))}" style="color:#183e35">${esc(b.phone)}</a>`) +
      row("Email", `<a href="mailto:${esc(b.email)}" style="color:#183e35">${esc(b.email)}</a>`);
    if (b.notes) rows += row("備註", esc(b.notes).replace(/\n/g, "<br>"));
    if (b.nl_input) rows += row("一句話描述", `<span style="color:#57665f">「${esc(b.nl_input)}」</span>`);
    rows += row("行事曆公開", b.public_title ? "同意公開活動名稱" : "不公開，只顯示已預約");
  }
  return `<table role="presentation" style="width:100%;border-collapse:collapse">${rows}</table>`;
}
function plain(b: Booking) {
  return [`預約編號：${b.code}`, `活動：${b.title}（${b.category}，約 ${b.attendees} 人）`, ...slotLines(b.slots).map(l => `時段：${l}`)].join("\n");
}

type Mail = { to: string; replyTo?: string; subject: string; html: string; text: string };

async function compose(kind: string, b: Booking, ctx: { notifyTo: string; siteUrl: string; location: string }): Promise<Mail | null> {
  const site = ctx.siteUrl.replace(/\/$/, "");
  const first = b.slots[0] ? slotLines([b.slots[0]])[0].split("｜")[0] : "";
  const adminSummary={...b,title:safeCalendarTitle(b.title,b.contact_name)};
  if (kind === "admin_new") {
    const review = `${site}/review/?t=${encodeURIComponent(await makeToken(b.id))}`;
    const admin = `${site}/admin/`;
    const gcal = googleCalendarLink(b, ctx.location, true);
    return {
      to: ctx.notifyTo,
      replyTo: b.email || undefined,
      subject: `【新預約待審核】${first}｜${b.code}`,
      html: layout(
        "有一筆新的場地預約等你審核",
        `有一筆預約申請，時段已先以「審核中」保留。聯絡資料及備註請在管理後台查看；仍可直接回覆這封信。`,
        detailTable(adminSummary, false) + `<div style="margin-top:16px">${button(review, "審核這筆預約")}${button(admin, "打開管理後台", false)}${gcal ? button(gcal, "先放進 Google 日曆", false) : ""}</div>
<p style="margin:12px 0 0;color:#57665f;font-size:12px">審核連結 ${REVIEW_DAYS} 天內有效。直接回覆這封信會寄給申請人。</p>`,
      ),
      text: `新的場地預約待審核\n\n${plain(adminSummary)}\n聯絡資料請登入管理後台查看。\n審核：${review}\n管理後台：${admin}`,
    };
  }
  if (kind === "admin_cancel") {
    return {
      to: ctx.notifyTo,
      replyTo: b.email || undefined,
      subject: `【預約已取消】${first}｜${b.code}`,
      html: layout(
        "申請人取消了一筆預約",
        "這些時段已自動釋出，其他人可以重新預約。取消原因請由管理後台查看。",
        detailTable(adminSummary, false) + `<div style="margin-top:16px">${button(`${site}/admin/`, "打開管理後台", false)}</div>`,
      ),
      text: `申請人取消了預約\n\n${plain(adminSummary)}\n取消原因請由管理後台查看。`,
    };
  }
  if (kind === "applicant_decision") {
    if (!b.email) return null;
    const lookup = `${site}/#lookup`;
    const note = b.decision_note ? `<p style="margin:14px 0 0;padding:12px 14px;border-left:4px solid #e3bb68;background:#f7f8f4;color:#28493f;font-size:14px;line-height:1.8">${esc(b.decision_note).replace(/\n/g, "<br>")}</p>` : "";
    const textNote = b.decision_note ? `\n稻站留言：${b.decision_note}\n` : "";
    if (b.status === "approved") {
      const gcal = googleCalendarLink(b, ctx.location, false);
      return {
        to: b.email, replyTo: ctx.notifyTo,
        subject: `【預約成功】${first}｜${b.title}｜日南稻站`,
        html: layout("你的場地預約已確認", `${esc(b.contact_name)} 你好，日南稻站已確認你的預約，期待見面。`,
          detailTable(b, false) + note + `<div style="margin-top:16px">${gcal ? button(gcal, "加入 Google 日曆") : ""}${button(lookup, "查詢或取消預約", false)}</div>
<p style="margin:12px 0 0;color:#57665f;font-size:12px">地點：${esc(ctx.location)}。需要更改時間，請回覆這封信。</p>`),
        text: `你的場地預約已確認\n\n${plain(b)}\n${textNote}\n查詢或取消：${lookup}`,
      };
    }
    if (b.status === "rejected" || b.status === "cancelled") {
      const verb = b.status === "rejected" ? "這次無法安排" : "已由稻站取消";
      return {
        to: b.email, replyTo: ctx.notifyTo,
        subject: `【預約${b.status === "rejected" ? "未能安排" : "已取消"}】${first}｜${b.title}｜日南稻站`,
        html: layout(`你的預約${verb}`, `${esc(b.contact_name)} 你好，謝謝你想在日南稻站辦活動。這次的時段${verb}，原本保留的時段已釋出。歡迎回覆這封信，和我們討論其他時間。`,
          detailTable(b, false) + note + `<div style="margin-top:16px">${button(`${site}/`, "看看其他時段")}</div>`),
        text: `你的預約${verb}\n\n${plain(b)}\n${textNote}\n重新預約：${site}/`,
      };
    }
  }
  return null;
}

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;
async function send(mail: Mail) {
  if (!GMAIL_APP_PASSWORD) throw new Error("尚未設定 GMAIL_APP_PASSWORD（Gmail 應用程式密碼），信件暫存於佇列。");
  transporter ??= nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
  await transporter.sendMail({ from: `"日南稻站預約系統" <${GMAIL_USER}>`, ...mail });
}

async function notify(id: unknown) {
  if (typeof id !== "number" && typeof id !== "string") return json({ ok: false, error: "缺少 notification_id" }, 400);
  const job = await rpc<{ notification: { id: number; kind: string }; request: Booking; notify_to: string; site_url: string; location: string } | null>("booking_srv_claim", { p_notification: Number(id) });
  if (!job) return json({ ok: true, skipped: true });
  const ctx = { notifyTo: job.notify_to || GMAIL_USER, siteUrl: job.site_url || "https://www.rinancommons.com/booking", location: job.location || "日南稻站" };
  let recipient = "";
  try {
    const mail = await compose(job.notification.kind, job.request, ctx);
    if (!mail) {
      await rpc("booking_srv_finish", { p_notification: job.notification.id, p_ok: true, p_error: null, p_recipient: "（無需寄送）" });
      return json({ ok: true, skipped: true });
    }
    recipient = mail.to;
    await send(mail);
    await rpc("booking_srv_finish", { p_notification: job.notification.id, p_ok: true, p_error: null, p_recipient: recipient });
    return json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await rpc("booking_srv_finish", { p_notification: job.notification.id, p_ok: false, p_error: message, p_recipient: recipient || null });
    return json({ ok: false, error: message }, 502);
  }
}


// Lookup verification: the numeric code is never stored or logged. HMAC uses a separate
// purpose string; opaque capability is limited to matched bookings and kept in browser memory.
async function otpDigest(value: string) {
  if (!REVIEW_SECRET) throw new Error("服務尚未設定");
  const key = await crypto.subtle.importKey("raw", enc.encode("rinan-booking-otp-v1:" + REVIEW_SECRET), {name:"HMAC", hash:"SHA-256"}, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value))), v => v.toString(16).padStart(2,"0")).join("");
}
function randomOtp() {
  const n = new Uint32Array(1);
  do { crypto.getRandomValues(n); } while (n[0] >= 4294000000);
  return String(n[0] % 1000000).padStart(6,"0");
}
const bounded = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0,max) : "";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function otpIssue(body: Record<string,unknown>) {
  const mode = body.mode === "code" ? "code" : body.mode === "find" ? "find" : "";
  const bookingCode = bounded(body.code,80), contact = bounded(body.contact,254);
  const phone = bounded(body.phone,32), email = bounded(body.email,254).toLowerCase();
  if (!mode || (mode === "code" && (!bookingCode || !contact)) ||
      (mode === "find" && (phone.replace(/\D/g,"").length<8 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)))) {
    return json({ok:false,error:"請填預約時留下的聯絡資料。"},400);
  }
  const identity = mode === "code" ? contact.includes("@") ? contact.toLowerCase() : contact.replace(/\D/g,"") : email;
  if (!identity) return json({ok:false,error:"請填預約時留下的聯絡資料。"},400);
  const id = crypto.randomUUID(), otp = randomOtp();
  const result = await rpc<{recipient?:string,throttled?:boolean}|null>("booking_srv_otp_issue",{
    p_id:id,p_identity_key:await otpDigest("identity:"+identity),p_hash:await otpDigest("code:"+id+":"+otp),
    p_mode:mode,p_code:bookingCode,p_contact:contact,p_phone:phone,p_email:email
  });
  if (result?.throttled) return json({ok:false,error:"驗證碼要求太頻繁，請稍後再試。"},429);
  if (result?.recipient) {
    try {
      await send({to:result.recipient,subject:"【日南稻站】預約查詢驗證碼",
        html:layout("預約查詢驗證碼","請在日南稻站預約頁輸入這組驗證碼，十分鐘內有效。",
          '<p style="font:700 32px monospace;letter-spacing:.15em">'+otp+'</p><p>請勿將驗證碼轉傳給任何人。如果不是你要求的，請忽略這封信。</p>'),
        text:"日南稻站預約查詢驗證碼："+otp+"\n十分鐘內有效，請勿轉傳。如果不是你要求的，請忽略。"});
    } catch { console.error("booking OTP mail delivery failed"); }
  }
  // Same response for unknown identities and valid requests; no email or booking details.
  return json({ok:true,challenge_id:id,expires_in:600});
}
async function otpVerify(body: Record<string,unknown>) {
  const id=bounded(body.challenge_id,80), code=bounded(body.otp,12);
  if (!uuidPattern.test(id)||!/^\d{6}$/.test(code)) return json({ok:false,error:"請輸入六位數驗證碼。"},400);
  const capability=b64url(crypto.getRandomValues(new Uint8Array(32)));
  const bookings=await rpc<unknown[]|null>("booking_srv_otp_verify",{p_id:id,p_hash:await otpDigest("code:"+id+":"+code),p_capability_hash:await otpDigest("session:"+capability)});
  if (!bookings) return json({ok:false,error:"驗證碼錯誤、已使用或過期，請再試或重新寄送。"},400);
  return json({ok:true,bookings,capability,expires_in:900});
}
async function otpCancel(body: Record<string,unknown>) {
  const cap=bounded(body.capability,100),code=bounded(body.code,80);
  if (!/^[A-Za-z0-9_-]{43}$/.test(cap)||!code) return json({ok:false,error:"請先完成 Email 驗證。"},400);
  const booking=await rpc<Booking>("booking_srv_otp_cancel",{p_capability_hash:await otpDigest("session:"+cap),p_code:code,p_reason:bounded(body.reason,300)});
  return json({ok:true,booking});
}
// Once a real administrator has enrolled, email review links require an authenticated AAL2
// session as well as the original signed review token. The token is never sufficient alone.
async function reviewMfaAllowed(req: Request) {
  const required=await rpc<boolean>("booking_srv_mfa_required",{});
  if (!required) return true;
  const authorization=req.headers.get("authorization")??"";
  if (!authorization.startsWith("Bearer ")) return false;
  const res=await fetch(SUPABASE_URL+"/rest/v1/rpc/booking_admin_mfa_state",{method:"POST",headers:{apikey:SERVICE_KEY,Authorization:authorization,"Content-Type":"application/json"},body:"{}"});
  if (!res.ok) return false;
  const data=await res.json().catch(()=>null);
  return data?.is_admin===true && data?.aal==="aal2";
}

// ── iCal 訂閱 ────────────────────────────────────────────────────────────
function icsText(s: string) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}
function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > 73) { out.push(cur); cur = " " + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}
async function feed(token: string) {
  const data = await rpc<{ location: string; events: Array<Record<string, string | number>> } | null>("booking_srv_feed", { p_token: token });
  if (!data) return new Response("Not found", { status: 404, headers: cors });
  const now = stamp(new Date().toISOString());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Rinan Commons//Booking//ZH-TW", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:日南稻站 場地預約", "X-WR-TIMEZONE:Asia/Taipei", "REFRESH-INTERVAL;VALUE=DURATION:PT1H"];
  for (const e of data.events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@rinancommons.com`, `DTSTAMP:${now}`,
      `DTSTART:${stamp(String(e.starts_at))}`, `DTEND:${stamp(String(e.ends_at))}`,
      `SUMMARY:${icsText(`［${e.space}］${safeCalendarTitle(e.title, e.contact_name)}`)}`,
      `DESCRIPTION:${icsText(`預約編號 ${e.code}\n${e.category}・約 ${e.attendees} 人`)}`,
      `LOCATION:${icsText(data.location)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url);
    if (req.method === "GET") {
      const token = url.searchParams.get("feed");
      if (token) return await feed(token);
      return json({ ok: true, service: "rinan-booking" });
    }
    if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
    const body = await req.json().catch(() => ({}));
    switch (body.type) {
      case "notify":
        return await notify(body.notification_id);
      case "otp_issue": return await otpIssue(body);
      case "otp_verify": return await otpVerify(body);
      case "otp_cancel": return await otpCancel(body);
      case "review_get": {
        const id = await readToken(body.token);
        if (!(await reviewMfaAllowed(req))) return json({ok:false,error:"請先到管理後台登入並完成雙因素驗證，再重新開啟審核連結。"},403);
        const booking = await rpc<Booking | null>("booking_srv_request", { p_id: id });
        if (!booking) return json({ ok: false, error: "找不到這筆預約，可能已被刪除。" }, 404);
        return json({ ok: true, booking });
      }
      case "review_decide": {
        const id = await readToken(body.token);
        if (!(await reviewMfaAllowed(req))) return json({ok:false,error:"請先到管理後台登入並完成雙因素驗證，再重新開啟審核連結。"},403);
        if (body.action !== "approve" && body.action !== "reject") return json({ ok: false, error: "不支援的操作。" }, 400);
        const note = typeof body.note === "string" ? body.note.slice(0, 1000) : "";
        const booking = await rpc<Booking>("booking_srv_decide", { p_id: id, p_action: body.action, p_note: note });
        return json({ ok: true, booking });
      }
      default:
        return json({ ok: false, error: "Unknown request" }, 400);
    }
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 400);
  }
});
