"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { LineIcon } from "./line-friend";
import style from "./member-login.module.css";
export const libraryApi =
  process.env.NEXT_PUBLIC_LIBRARY_API?.trim() ||
  "https://rinan-library.jimmy10107-tw.workers.dev";
export type Profile = { name: string; phone: string; email: string };
export type MembershipResponse = { id?: string; token?: string };
export type MembershipRequest = (
  path: "/api/auth/start" | "/api/auth/verify",
  body: Record<string, string>,
) => Promise<MembershipResponse>;

const post: MembershipRequest = async (path, body) => {
  const response = await fetch(new URL(path, libraryApi), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "請稍後再試。");
  return data;
};

const resendDelay = 60_000;
const secondsRemaining = (until: number) => Math.max(0, Math.ceil((until - Date.now()) / 1000));

function MemberIcon({ kind }: { kind: "phone" | "register" | "mail" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {kind === "phone" && <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10 5h4M11 18.5h2" /></>}
    {kind === "register" && <><circle cx="9" cy="7" r="3.5" /><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2M19 9v6M16 12h6" /></>}
    {kind === "mail" && <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="m3 7 9 6 9-6" /></>}
  </svg>;
}

export function MemberLogin({ onLogin, request = post, initialMode = "register", onBack, onLine, completionLabel }: {
  onLogin: (token: string) => void | Promise<void>;
  request?: MembershipRequest;
  initialMode?: "login" | "register";
  onBack?: () => void;
  onLine?: () => void;
  completionLabel?: string;
}) {
  const fieldId = useId();
  const [register, setRegister] = useState(initialMode === "register");
  const [challenge, setChallenge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState<Record<string, string>>({});
  const busyRef = useRef(false);
  const retryAt = useRef(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorPanel = useRef<HTMLParagraphElement>(null);
  const focusHeading = useRef(false);

  useEffect(() => {
    if (focusHeading.current) {
      heading.current?.focus({ preventScroll: true });
      focusHeading.current = false;
    }
  }, [register, challenge]);

  useEffect(() => {
    if (error) errorPanel.current?.focus();
  }, [error]);

  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = window.setInterval(() => {
      const remaining = secondsRemaining(cooldownUntil);
      setCooldownSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  function chooseMode(next: "login" | "register") {
    if (busyRef.current) return;
    if (form.current && !challenge) {
      const fields = Object.fromEntries([...new FormData(form.current)].map(([key, value]) => [key, String(value)]));
      setSaved(previous => ({ ...previous, ...fields }));
    }
    if (register === (next === "register")) {
      heading.current?.focus({ preventScroll: true });
      return;
    }
    focusHeading.current = true;
    setRegister(next === "register");
    setError("");
    setNotice("");
  }

  function editDetails() {
    if (busyRef.current) return;
    focusHeading.current = true;
    setChallenge("");
    setError("");
    setNotice("");
  }

  async function requestCode(fields: Record<string, string>, resending = false) {
    if (busyRef.current) return;
    const remaining = secondsRemaining(retryAt.current);
    if (remaining) {
      setCooldownSeconds(remaining);
      setNotice(`${remaining} 秒後可再寄一次。${challenge ? "仍可輸入目前的驗證碼。" : ""}`);
      return;
    }
    // Lock immediately, before React renders disabled buttons. A failed or delayed
    // request may still have reached the server, so it also starts the cooldown.
    busyRef.current = true;
    setBusy(true);
    retryAt.current = Date.now() + resendDelay;
    setCooldownUntil(retryAt.current);
    setCooldownSeconds(60);
    setError("");
    setNotice("");
    setSaved(fields);
    try {
      const response = await request("/api/auth/start", {
        ...fields,
        mode: register ? "register" : "login",
      });
      if (typeof response?.id !== "string" || !response.id) {
        throw new Error("暫時無法申請驗證碼，請稍後再試。");
      }
      setChallenge(response.id);
      setNotice(resending
        ? "已申請重寄，請使用最新一封信的驗證碼。"
        : "已收到申請，請到信箱查看驗證信。");
    } catch (e) {
      setError(e instanceof Error ? e.message : "暫時無法申請驗證碼，請稍後再試。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function resend() {
    if (!challenge) return;
    await requestCode(saved, true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    const fields = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]),
    );
    if (!challenge) {
      await requestCode(fields);
      return;
    }
    if (!/^\d{6}$/.test(fields.code || "")) {
      setError("請輸入 6 位數驗證碼。");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await request("/api/auth/verify", {
        id: challenge,
        code: fields.code,
      });
      if (typeof response?.token !== "string" || !response.token) {
        throw new Error("暫時無法完成登入，請重新確認驗證碼。");
      }
      await onLogin(response.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "暫時無法登入。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return (
    <section aria-label="手機會員" className={style.settings} data-mode={register ? "register" : "login"}>
      {onBack && <button className={style.back} type="button" disabled={busy} onClick={() => { if (!busyRef.current) onBack(); }}><span aria-hidden="true">←</span> 其他登入方式</button>}
      <div className={style.formHeading}>
        <span className={style.headingIcon}><MemberIcon kind={challenge ? "mail" : register ? "register" : "phone"} /></span>
        <div>
          <h2 ref={heading} tabIndex={-1}>{challenge ? "輸入驗證碼" : register ? "註冊借書會員" : "手機號碼登入"}</h2>
          <p className={style.intro}>{challenge ? "找到日南稻站寄來的信。" : register ? "填資料，再收信驗證。" : "用原本的手機，收信驗證。"}</p>
        </div>
      </div>
      <ol className={style.steps} aria-label={register ? "會員註冊進度" : "會員登入進度"}>
        <li aria-current={!challenge ? "step" : undefined} data-complete={Boolean(challenge)}><span>{challenge ? "✓" : "1"}</span><strong>{register ? "填資料" : "輸入手機"}</strong></li>
        <li aria-current={challenge ? "step" : undefined}><span>2</span><strong>收信驗證</strong></li>
      </ol>
      <form ref={form} onSubmit={submit} className={style.form} aria-busy={busy}>
        <fieldset disabled={busy} className={style.fields}>
          {challenge ? (
            <>
              <p id={`${fieldId}-code-help`} className={style.codeHelp}>{register && saved.email ? saved.email.slice(0,1)+"＊＊＊@"+saved.email.split("@")[1] : "請查看會員信箱"}<span>6 位數・10 分鐘內有效</span></p>
              <label htmlFor={`${fieldId}-code`}>
                信箱驗證碼
                <input
                  key={challenge}
                  className={style.codeInput}
                  id={`${fieldId}-code`}
                  name="code"
                  required
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-describedby={`${fieldId}-code-help`}
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="6 個數字"
                />
              </label>
            </>
          ) : (
            <>
              {register && <label htmlFor={`${fieldId}-name`}>
                姓名或暱稱
                <input
                  id={`${fieldId}-name`}
                  name="name" defaultValue={saved.name}
                  required
                  maxLength={60}
                  autoComplete="nickname"
                  placeholder="怎麼稱呼你？"
                />
              </label>}
              <div className={style.field}>
                <label htmlFor={`${fieldId}-phone`}>
                  手機號碼
                  <input
                    id={`${fieldId}-phone`}
                    name="phone" defaultValue={saved.phone}
                    type="tel"
                    required
                    autoComplete="tel"
                    placeholder="0912 345 678"
                  />
                </label>
              </div>
              {register && (
                  <div className={style.field}>
                    <label htmlFor={`${fieldId}-email`}>
                      <span className={style.labelRow}>電子信箱 <small id={`${fieldId}-email-help`} aria-hidden="true">用來收驗證碼</small></span>
                      <input
                        id={`${fieldId}-email`}
                        name="email" defaultValue={saved.email}
                        type="email"
                        required
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="you@example.com"
                        aria-describedby={`${fieldId}-email-help`}
                      />
                    </label>
                  </div>
              )}
            </>
          )}
        </fieldset>
        <div className={style.actions}>
          <button type="submit" className={style.primary} disabled={busy || (!challenge && cooldownSeconds > 0)}>
            {busy ? challenge ? "確認中…" : "寄送中…" : challenge ? completionLabel || "完成驗證，開始選書" : cooldownSeconds > 0 ? `${cooldownSeconds} 秒後可再寄` : "寄送驗證碼"}<span aria-hidden="true"> →</span>
          </button>
          {challenge && <button type="button" disabled={busy || cooldownSeconds > 0} onClick={resend}>
            {cooldownSeconds > 0 ? `${cooldownSeconds} 秒後可再寄` : "再寄一次"}
          </button>}
          {challenge && <button
            type="button"
            className={style.secondary}
            disabled={busy}
            onClick={editDetails}
          >
            修改資料
          </button>}
        </div>
      </form>
      {!challenge && <div className={style.alternatives}>
        <p>{register ? "已有會員" : "其他方式"}</p>
        <div className={style.modeChoices} role="group" aria-label="其他登入或註冊方式">
          {onLine && <button className={`${style.modeChoice} ${style.lineChoice}`} type="button" disabled={busy} onClick={() => { if (!busyRef.current) onLine(); }}>
            <span className={style.modeIcon}><LineIcon /></span><strong>LINE 登入</strong>
          </button>}
          <button className={style.modeChoice} type="button" disabled={busy} onClick={() => chooseMode(register ? "login" : "register")}>
            <span className={style.modeIcon}><MemberIcon kind={register ? "phone" : "register"} /></span><strong>{register ? "手機登入" : "新會員註冊"}</strong>
          </button>
        </div>
      </div>}
      <details className={style.help}>
        <summary>{challenge ? "收不到驗證信？" : "資料用途與協助"}</summary>
        {challenge ? <p>請查看垃圾郵件，並使用最新一封信的驗證碼。若資料有誤，可按「修改資料」。</p> : <>
          <p>資料用於會員登入及借還書聯絡。手機用來找帳號，信箱用來收驗證碼。</p>
          <p>沒有自己的手機或信箱？可請陪同的大人協助。</p>
        </>}
      </details>
      {notice && <p role="status" aria-live="polite" className={style.notice}>{notice}</p>}
      {error && <p ref={errorPanel} tabIndex={-1} role="alert" className={style.error}>{error}</p>}
    </section>
  );
}
