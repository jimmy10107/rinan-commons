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
const oauth = {
  client_id: Deno.env.get("LIBRARY_GOOGLE_CLIENT_ID") || "",
  client_secret: Deno.env.get("LIBRARY_GOOGLE_CLIENT_SECRET") || "",
  refresh_token: Deno.env.get("LIBRARY_GOOGLE_REFRESH_TOKEN") || "",
};
const useOAuth = Object.values(oauth).some(Boolean);
const mime = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" });

async function googleToken() {
  if (!Object.values(oauth).every(Boolean)) throw Error("Incomplete OAuth configuration");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({ ...oauth, grant_type: "refresh_token" }),
    redirect: "manual", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Google token exchange failed");
  const grant = await response.json();
  if (!grant.access_token || !grant.scope?.split(" ").includes("https://www.googleapis.com/auth/gmail.send"))
    throw Error("Missing Gmail send grant");
  return grant.access_token;
}

Deno.serve(async (req) => {
  if (
    !["GET", "POST"].includes(req.method) ||
    key.length < 32 ||
    req.headers.get("Authorization") !== "Bearer " + key
  )
    return new Response(null, { status: 403 });
  try {
    if (!useOAuth && !password) { console.error('Library mail check failed MISSING_CONFIG'); return new Response(null, { status: 503 }); }
    if (req.method === "GET") {
      if (useOAuth) await googleToken();
      else await transport.verify();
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
    const message = {
      from: `"稻站書架" <${user}>`,
      to: email,
      subject: "稻站書架會員驗證碼",
      text: `你的驗證碼是 ${code}，10 分鐘內有效。若你沒有申請，請忽略這封信。`,
    };
    if (useOAuth) {
      const token = await googleToken();
      const mail = await mime.sendMail(message);
      const sent = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ raw: mail.message.toString("base64url") }),
        redirect: "manual", signal: AbortSignal.timeout(15000),
      });
      if (!sent.ok) throw Error("Gmail send failed");
    } else await transport.sendMail(message);
    return new Response(null, { status: 204 });
  } catch (error) {
    const code = String(error?.code || '');
    console.error('Library mail check failed', ['EAUTH','ETIMEDOUT','ESOCKET','ECONNECTION','EDNS','EENVELOPE'].includes(code) ? code : 'SMTP_OTHER', Number(error?.responseCode) || 0);
    return new Response(null, { status: 503 });
  }
});
