import {createHmac} from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Miniflare, Response } from "miniflare";
import { renewAndClean } from "./membership.mjs";

test("registered phone member, verified LINE friend and one renewal", async (t) => {
  const mail = [];
  async function waitForMail(count) {
    for (let i = 0; i < 100 && mail.length < count; i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(mail.length, count);
  }
  const channel = "channel-test";
  let reply;
  const recipient="U"+"a".repeat(32);
  const runtime = new Miniflare({
    modules: true,
    scriptPath: fileURLToPath(new URL("./worker.js", import.meta.url)),
    compatibilityDate: "2026-05-01",
    d1Databases: ["DB"],
    bindings: {
      APP_ORIGIN: "https://www.rinancommons.com",
      LINE_CHANNEL_ID: channel, ADMIN_IDS:"desk-staff",
      PUBLIC_BORROWING_ENABLED: "true",
      LIBRARY_MAIL_KEY: "test-only-mail-key-with-more-than-32-characters",
      LINE_MESSAGING_CHANNEL_SECRET:"test-secret", LINE_MESSAGING_ACCESS_TOKEN:"test-token",
    },
    outboundService: async (req) => {
      if (req.url.endsWith("/rinan-library-mail")) {
        mail.push(await req.json());
        return new Response(null, { status: 204 });
      }
      if (req.url.endsWith("/oauth2/v2.1/verify")) {
        const id = new URLSearchParams(await req.text()).get("id_token");
        if (id === "desk-token") return Response.json({aud:channel,sub:"desk-staff"});
        if (id === "chat-only-line-test") return Response.json({aud:channel,sub:recipient});
        return id === "line-test"
          ? Response.json({ aud: channel, sub: "line-reader" })
          : Response.json({}, { status: 400 });
      }
      if (req.url.endsWith("/linkToken")) return Response.json({linkToken:"ticket1"});
      if (req.url.endsWith("/message/reply")) {reply=await req.json(); return Response.json({});}
      throw Error("Unexpected request");
    },
  });
  t.after(() => runtime.dispose());
  const db = await runtime.getD1Database("DB");
  const parser = new DatabaseSync(":memory:");
  for (
    let rest = readFileSync(
      new URL("./schema.sql", import.meta.url),
      "utf8",
    ).trim();
    rest;

  ) {
    const st = parser.prepare(rest);
    st.run();
    await db.prepare(st.sourceSQL).run();
    rest = rest.slice(st.sourceSQL.length).trim();
  }
  parser.close();
  async function api(path, token, body, extra = {}) {
    return runtime.dispatchFetch("https://test.invalid/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        "Content-Type": "application/json",
        ...extra,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  const phone = "0912345678",
    email = "fiction@example.org";
  assert.equal(
    (await api("auth/start", null, { mode: "register", phone, email })).status,
    400,
  );
  const start = await api("auth/start", null, {
    mode: "register",
    phone: "+886 912345678",
    email,
    name: "小禾",
  });
  assert.equal(start.status, 202);
  const { id } = await start.json();
  await waitForMail(1);
  assert.equal(mail[0].email, email);
  assert.equal(mail[0].purpose, "register");
  const verify = () => api("auth/verify", null, { id, code: mail[0].code });
  assert.equal((await api("me/profile")).status, 401);
  const session = await verify();
  assert.equal(session.status, 200);
  const token = (await session.json()).token;
  assert.equal((await verify()).status, 400);
  assert.deepEqual((await (await api("me/profile", token)).json()).profile, {
    phone,
    email,
    name: "小禾",
  });
  assert.equal((await api("admin/loans", token)).status, 403);
  await db.prepare("DELETE FROM library_rate_limits").run();
  const unknown = await (
    await api("auth/start", null, { mode: "login", phone: "0900000000" })
  ).json();
  const known = await (
    await api("auth/start", null, { mode: "login", phone })
  ).json();
  assert.deepEqual(Object.keys(unknown), Object.keys(known));
  await waitForMail(2);
  assert.equal(mail[1].email, email);
  assert.equal(mail[1].purpose, "login");
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await api("auth/verify", null, {
          id: known.id,
          code: mail[1].code === "000000" ? "000001" : "000000",
        })
      ).status,
      400,
    );
  assert.equal(
    (await api("auth/verify", null, { id: known.id, code: mail[1].code }))
      .status,
    400,
  );
  for (const book of ["general", "friend", "returned"])
    await db
      .prepare("INSERT INTO books(id,title,copies) VALUES (?,?,1)")
      .bind(book, book)
      .run();
  const general = await (
    await api("borrow", token, { ids: ["general"] })
  ).json();
  assert.ok(
    Math.abs(Date.parse(general.due) - Date.now() - 14 * 86400000) < 5000,
  );
  // A LINE token alone or a claimed display identity must never link a phone member.
  assert.equal((await (await api("me/profile", "line-test")).json()).profile, null);
  assert.equal((await api("me/line", "line-test", {}, { "X-Library-Line": "line-test" })).status, 403);
  assert.equal((await api("me/line", token, {}, { "X-Library-Line": "not-a-verified-token" })).status, 401);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM library_line_links").first()).n, 0);
  assert.equal(
    (await api("me/line", token, {}, { "X-Library-Line": "line-test" })).status,
    200,
  );
  assert.equal(
    (await (await api("me/profile", "line-test")).json()).profile.name,
    "小禾",
  );
  const headers={"X-Library-Friend":"1"};
  const webhook=async (event,secret="test-secret")=>{
    const body=JSON.stringify({events:[{source:{type:"user",userId:recipient},timestamp:Date.now(),...event}]});
    return runtime.dispatchFetch("https://test.invalid/api/line/webhook",{method:"POST",body,headers:{"x-line-signature":createHmac("sha256",secret).update(body).digest("base64")}});
  };
  const message={type:"message",message:{type:"text",text:"綁定借閱"},replyToken:"test"};
  assert.equal((await api("borrow",token,{ids:["friend"]},headers)).status,409);
  assert.equal((await webhook(message,"wrong")).status,403);
  assert.equal((await webhook(message)).status,200);
  assert.match(reply.messages[0].text,/#chat=ticket1/);
  const startLink=await api("me/chat",token,{ticket:"ticket1"});
  const nonce=new URL((await startLink.json()).url).searchParams.get("nonce");
  assert.equal((await api("me/chat",token,{ticket:"ticket1"})).status,409);
  const success={type:"accountLink",link:{result:"ok",nonce}};
  await webhook({...success,source:{type:"user",userId:"U"+"b".repeat(32)}});
  assert.equal((await api("borrow",token,{ids:["friend"]},headers)).status,409);
  assert.equal((await webhook(success)).status,200);
  assert.equal((await webhook(success)).status,200);
  assert.equal((await (await api("me/profile",token)).json()).chat,true);
  // Chat recipients may belong to a different provider; only the explicit login link grants access.
  assert.equal((await (await api("me/profile", "chat-only-line-test")).json()).profile, null);
  assert.deepEqual(await (await api("me/loans", "chat-only-line-test")).json(), []);
  assert.equal((await api("me/line", token, {}, { "X-Library-Line": "chat-only-line-test" })).status, 409);
  assert.equal((await (await api("me/profile", "line-test")).json()).profile.name, "小禾");
  const borrow = await api(
    "borrow",
    token,
    { ids: ["friend", "returned"] },
    headers,
  );
  assert.equal(borrow.status, 200);
  const { due } = await borrow.json(),
    dueMs = Date.parse(due);
  assert.ok(Math.abs(dueMs - Date.now() - 18 * 86400000) < 5000);
  await webhook({type:"unfollow"});
  assert.equal((await (await api("me/profile",token)).json()).chat,false);
  const loans = async () => (await api("me/loans", token)).json();
  const returned = (await loans()).find((r) => r.book_id === "returned");
  assert.equal(
    (await api("admin/return", "desk-token", { ids: [returned.id] })).status,
    200,
  );
  await renewAndClean(db, dueMs - 1);
  const status = () =>
    db
      .prepare(
        "SELECT l.book_id,l.due_at,f.renewed FROM loans l LEFT JOIN library_friend_loans f ON f.loan_id=l.id",
      )
      .all();
  assert.equal(
    (await status()).results.find((r) => r.book_id === "friend").renewed,
    0,
  );
  await Promise.all([renewAndClean(db, dueMs), renewAndClean(db, dueMs)]);
  await renewAndClean(db, dueMs + 19 * 86400000);
  const results = (await status()).results;
  assert.equal(
    Date.parse(results.find((r) => r.book_id === "friend").due_at),
    dueMs + 18 * 86400000,
  );
  assert.equal(results.find((r) => r.book_id === "returned").renewed, 0);
  assert.equal(
    results.find((r) => r.book_id === "general").due_at,
    general.due,
  );
  assert.equal(
    (
      await db
        .prepare("SELECT COUNT(*) AS n FROM events WHERE action='renew'")
        .first()
    ).n,
    1,
  );
  assert.equal((await api("me/profile", token)).status, 401);
});
