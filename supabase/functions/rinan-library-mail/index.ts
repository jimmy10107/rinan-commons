// Private transactional mail endpoint. Both services hold a dedicated shared key.
import nodemailer from "npm:nodemailer@6.9.16";
const user = Deno.env.get("GMAIL_USER") || "rinancommons@gmail.com";
const password = (Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "");
const key = Deno.env.get("LIBRARY_MAIL_KEY") || "";
const transport = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: { user, pass: password },
});
Deno.serve(async (req) => {
  if (
    !["GET", "POST"].includes(req.method) ||
    key.length < 32 ||
    req.headers.get("Authorization") !== "Bearer " + key
  )
    return new Response(null, { status: 403 });
  try {
    if (!password) { console.error('Library mail check failed MISSING_CONFIG'); return new Response(null, { status: 503 }); }
    if (req.method === "GET") {
      await transport.verify();
      return new Response(null, { status: 204 });
    }
    const { email, code } = await req.json();
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
      !/^\d{6}$/.test(code)
    )
      return new Response(null, { status: 400 });
    await transport.sendMail({
      from: `"稻站書架" <${user}>`,
      to: email,
      subject: "稻站書架會員驗證碼",
      text: `你的驗證碼是 ${code}，10 分鐘內有效。若你沒有申請，請忽略這封信。`,
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    const code = String(error?.code || '');
    console.error('Library mail check failed', ['EAUTH','ETIMEDOUT','ESOCKET','ECONNECTION','EDNS','EENVELOPE'].includes(code) ? code : 'SMTP_OTHER', Number(error?.responseCode) || 0);
    return new Response(null, { status: 503 });
  }
});
