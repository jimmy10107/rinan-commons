import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { verificationMail } from "../../supabase/functions/rinan-library-mail/template.mjs";

test("verification email is readable in HTML and plain text without leaking codes into links", () => {
  for (const purpose of ["register", "login"]) {
    const mail = verificationMail("012345", purpose);
    assert.match(mail.subject, /日南稻站/);
    assert.ok(mail.subject.includes(purpose === "register" ? "註冊" : "登入"));
    assert.ok(!mail.subject.includes("012345"));
    for (const body of [mail.text, mail.html]) {
      assert.match(body, /012345/);
      assert.match(body, /10 分鐘/);
      assert.match(body, /剛剛開著的/);
      assert.match(body, /www\.rinancommons\.com/);
      assert.match(body, /如果沒有申請/);
      assert.match(body, /請勿把驗證碼轉寄或提供給其他人/);
    }
    assert.match(mail.html, /<html lang="zh-Hant">/);
    assert.match(mail.html, /rinan-commons-circle-logo\.png/);
    assert.match(mail.html, /border-radius:50%/);
    const destinations = [...mail.html.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => new URL(match[1]));
    assert.ok(destinations.length > 0);
    for (const url of destinations) {
      assert.equal(url.origin, "https://www.rinancommons.com");
      assert.equal(url.search, "");
      assert.equal(url.hash, "");
      assert.ok(!url.href.includes("012345"));
    }
    assert.doesNotMatch(mail.html, /<script|<form|<iframe/i);
  }
});

test("verification email rejects HTML injection and preserves leading zeroes", () => {
  for (const code of ["<img>", "123456<script>", "12345", "1234567", 123456, null, { toString: () => "123456" }]) {
    assert.throws(() => verificationMail(code), TypeError);
  }
  assert.throws(() => verificationMail("123456", "reset-password"), TypeError);
  assert.throws(() => verificationMail("123456", "<script>"), TypeError);
  assert.match(verificationMail("000001").html, />000001<\/p>/);
  assert.match(verificationMail("000001").text, /你的驗證碼：000001/);
});

test("mail relay keeps authentication, supports the previous payload and only sends validated templates", async () => {
  const messages = [];
  let handler;
  let verified = 0;
  const secret = "test-only-library-mail-key-at-least-32-characters";
  const env = { GMAIL_USER: "isolated@example.invalid", GMAIL_APP_PASSWORD: "test-only-password", LIBRARY_MAIL_KEY: secret };
  const source = readFileSync(new URL("../../supabase/functions/rinan-library-mail/index.ts", import.meta.url), "utf8")
    .replace(/^import .*;\n/gm, "");
  runInNewContext(source, {
    Deno: { env: { get: (name) => env[name] }, serve: (callback) => { handler = callback; } },
    nodemailer: { createTransport: () => ({ verify: async () => { verified++; }, sendMail: async (mail) => { messages.push(mail); } }) },
    verificationMail, Response, console,
  });
  const send = (payload, authorization = "Bearer " + secret, method = "POST") => handler(new Request("https://mail.test/", {
    method, headers: { Authorization: authorization, "Content-Type": "application/json" },
    ...(method === "POST" ? { body: JSON.stringify(payload) } : {}),
  }));
  assert.equal((await send({ email: "reader@example.invalid", code: "123456" }, "Bearer incorrect")).status, 403);
  assert.equal(messages.length, 0);
  assert.equal((await send(null, "Bearer " + secret, "GET")).status, 204);
  assert.equal(verified, 1);
  assert.equal(messages.length, 0);
  for (const payload of [
    { email: "reader@example.invalid", code: 123456 },
    { email: "reader@example.invalid", code: "123456", purpose: "<script>" },
    { email: "reader@example.invalid\r\nBcc: someone@example.invalid", code: "123456" },
  ]) assert.equal((await send(payload)).status, 400);
  assert.equal(messages.length, 0);
  assert.equal((await send({ email: "reader@example.invalid", code: "123456" })).status, 204);
  assert.equal((await send({ email: "reader@example.invalid", code: "654321", purpose: "register" })).status, 204);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].from, '"日南稻站｜借書會員" <isolated@example.invalid>');
  assert.match(messages[0].subject, /登入/);
  assert.match(messages[1].subject, /註冊/);
  for (const message of messages) {
    assert.equal(message.to, "reader@example.invalid");
    assert.ok(message.html && message.text);
  }
});
