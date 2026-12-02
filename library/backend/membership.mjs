const utf8 = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const digest = (value) =>
  crypto.subtle.digest("SHA-256", utf8.encode(value)).then(hex);
const emailPattern = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const mailEndpoint =
  "https://oikecalsogotyqtbivhw.supabase.co/functions/v1/rinan-library-mail";
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export function normalizePhone(input) {
  const phone = String(input ?? "")
    .trim()
    .replace(/[()\s-]/g, "")
    .replace(/^\+8869/, "09");
  return /^09\d{8}$/.test(phone) || /^\+[1-9]\d{7,14}$/.test(phone)
    ? phone
    : "";
}
async function codeDigest(env, id, code) {
  const key = await crypto.subtle.importKey(
    "raw",
    utf8.encode(env.LIBRARY_MAIL_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign(
      "HMAC",
      key,
      utf8.encode("otp:" + id + ":" + code),
    ),
  );
}
async function limit(db, kind, value, max, window, now) {
  const bucket =
    kind + ":" + Math.floor(now / window) + ":" + (await digest(value));
  return db
    .prepare(
      "INSERT INTO library_rate_limits VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits",
    )
    .bind(bucket, now + window, max)
    .first();
}
export async function emailAuth(request, env, ctx, verify, json) {
  if ((env.LIBRARY_MAIL_KEY || "").length < 32)
    return json({ error: "會員信箱驗證尚未開通。" }, 503);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object")
    return json({ error: "請確認填寫的資料。" }, 400);
  const db = env.DB,
    now = Date.now(),
    ip = request.headers.get("CF-Connecting-IP") || "local";
  if (verify) {
    const { id, code } = input;
    if (
      typeof id !== "string" ||
      id.length !== 36 ||
      !/^\d{6}$/.test(code) ||
      !(await limit(db, "verify", ip, 60, 600000, now))
    )
      return json({ error: "請稍後再試。" }, 429);
    const row = await db
      .prepare(
        "UPDATE library_email_codes SET tries=tries+1 WHERE id=? AND expires>? AND tries<5 RETURNING digest",
      )
      .bind(id, now)
      .first();
    const invalid = () =>
      json({ error: "驗證碼錯誤或已失效，請重新申請。" }, 400);
    if (!row || row.digest !== (await codeDigest(env, id, code)))
      return invalid();
    const c = await db
      .prepare(
        "DELETE FROM library_email_codes WHERE id=? AND expires>? RETURNING *",
      )
      .bind(id, now)
      .first();
    if (!c) return invalid();
    const existing = await db
      .prepare("SELECT * FROM library_profiles WHERE phone=?")
      .bind(c.phone)
      .first();
    if ((existing && existing.email !== c.email) || (!existing && !c.name))
      return invalid();
    const member = existing?.member_id || "member-" + crypto.randomUUID();
    const token = "lib." + randomToken();
    const ops = [];
    if (!existing)
      ops.push(
        db.prepare("INSERT INTO members(id) VALUES (?)").bind(member),
        db
          .prepare("INSERT INTO library_profiles VALUES (?,?,?,?)")
          .bind(member, c.phone, c.email, c.name),
      );
    ops.push(
      db
        .prepare("INSERT INTO library_sessions VALUES (?,?,?)")
        .bind(await digest(token), member, now + 12 * 3600000),
    );
    try {
      await db.batch(ops);
    } catch (e) {
      if (/UNIQUE/.test(String(e))) return invalid();
      throw e;
    }
    return json({ token });
  }
  const phone = normalizePhone(input.phone),
    registering = input.mode === "register",
    name = String(input.name ?? "").trim(),
    email = String(input.email ?? "")
      .trim()
      .toLowerCase();
  if (
    !phone ||
    !["login", "register"].includes(input.mode) ||
    (registering &&
      (!name ||
        name.length > 60 ||
        email.length > 254 ||
        !emailPattern.test(email)))
  )
    return json({ error: "請確認手機、姓名或綽號及電子郵件。" }, 400);
  const id = crypto.randomUUID();
  const accepted = () => json({ id }, 202);
  if (!(await limit(db, "ip", ip, 20, 600000, now)))
    return json({ error: "操作頻繁，請稍後再試。" }, 429);
  if (!(await limit(db, "phone", phone, 1, 60000, now))) return accepted();
  const person = await db
    .prepare("SELECT email FROM library_profiles WHERE phone=?")
    .bind(phone)
    .first();
  if (
    (!person && !registering) ||
    (person && registering && person.email !== email)
  )
    return accepted();
  const destination = person?.email || email;
  if (!(await limit(db, "mail", destination, 5, 3600000, now)))
    return accepted();
  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
  ).padStart(6, "0");
  await db
    .prepare(
      "INSERT INTO library_email_codes(id,phone,name,email,digest,expires) VALUES (?,?,?,?,?,?)",
    )
    .bind(
      id,
      phone,
      person ? null : name,
      destination,
      await codeDigest(env, id, code),
      now + 600000,
    )
    .run();
  ctx.waitUntil(
    fetch(mailEndpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.LIBRARY_MAIL_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: destination, code }),
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    })
      .then((r) => {
        if (!r.ok) throw Error("Email delivery failed");
      })
      .catch(() => console.error("Library verification email delivery failed")),
  );
  return accepted();
}
export async function sessionMember(env, token) {
  if (!/^lib\.[a-f0-9]{64}$/.test(token)) return null;
  return (
    await env.DB.prepare(
      "SELECT member_id FROM library_sessions WHERE digest=? AND expires>?",
    )
      .bind(await digest(token), Date.now())
      .first()
  )?.member_id;
}
export async function endSession(env, token) {
  await env.DB.prepare("DELETE FROM library_sessions WHERE digest=?")
    .bind(await digest(token))
    .run();
}
export async function memberForLine(db, line) {
  return (
    (
      await db
        .prepare("SELECT member_id FROM library_line_links WHERE line_id=?")
        .bind(line)
        .first()
    )?.member_id || line
  );
}
export async function linkLine(db, member, line) {
  const links = await db
    .prepare("SELECT * FROM library_line_links WHERE line_id=? OR member_id=?")
    .bind(line, member)
    .all();
  if (links.results.length)
    return (
      links.results.length === 1 &&
      links.results[0].line_id === line &&
      links.results[0].member_id === member
    );
  try {
    await db.batch([
      db
        .prepare("INSERT INTO library_line_links VALUES (?,?)")
        .bind(line, member),
      db
        .prepare("UPDATE loans SET member_id=? WHERE member_id=?")
        .bind(member, line),
      db
        .prepare(
          "INSERT OR IGNORE INTO member_contacts(member_id,line_reminder) SELECT ?,line_reminder FROM member_contacts WHERE member_id=?",
        )
        .bind(member, line),
    ]);
    return true;
  } catch (e) {
    if (/UNIQUE/.test(String(e))) return false;
    throw e;
  }
}
export async function friendAtCheckout(env, line, access) {
  if (!line || !access || env.LIBRARY_FRIEND_CHANNEL_LINKED !== "true")
    return false;
  const options = {
    headers: { Authorization: "Bearer " + access },
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  };
  const check = await fetch(
    "https://api.line.me/oauth2/v2.1/verify?access_token=" +
      encodeURIComponent(access),
    { redirect: "manual", signal: AbortSignal.timeout(5000) },
  );
  if (!check.ok || (await check.json()).client_id !== env.LINE_CHANNEL_ID)
    return false;
  const profile = await fetch("https://api.line.me/v2/profile", options);
  if (!profile.ok || (await profile.json()).userId !== line) return false;
  const state = await fetch(
    "https://api.line.me/friendship/v1/status",
    options,
  );
  return state.ok && (await state.json()).friendFlag === true;
}
export async function renewAndClean(db, now = Date.now()) {
  await db.batch([
    db
      .prepare(
        "UPDATE library_friend_loans SET renewed=1 WHERE renewed=0 AND original_due<=? AND EXISTS (SELECT 1 FROM loans l WHERE l.id=loan_id AND l.returned_at IS NULL AND l.due_at=original_due)",
      )
      .bind(new Date(now).toISOString()),
    ...["library_sessions", "library_rate_limits", "library_email_codes"].map(
      (table) =>
        db.prepare("DELETE FROM " + table + " WHERE expires<=?").bind(now),
    ),
  ]);
}
