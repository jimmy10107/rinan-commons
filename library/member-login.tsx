"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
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

export function MemberLogin({ onLogin, request = post }: {
  onLogin: (token: string) => void;
  request?: MembershipRequest;
}) {
  const fieldId = useId();
  const [register, setRegister] = useState(false);
  const [challenge, setChallenge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState<Record<string, string>>({});
  const busyRef = useRef(false);
  const retryAt = useRef(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = window.setInterval(() => {
      const remaining = secondsRemaining(cooldownUntil);
      setCooldownSeconds(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  async function requestCode(fields: Record<string, string>, resending = false) {
    if (busyRef.current) return;
    const remaining = secondsRemaining(retryAt.current);
    if (remaining) {
      setCooldownSeconds(remaining);
      setNotice(`請等 ${remaining} 秒後再申請驗證碼。${challenge ? "目前的驗證碼仍可繼續輸入。" : ""}`);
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
        ? "已收到重寄申請。收到新信後，請用新信裡的 6 個數字；沒看到，也看看垃圾郵件。"
        : "已收到你的申請。如果資料正確，請到信箱找驗證信；沒看到，也看看垃圾郵件。");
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
      onLogin(response.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "暫時無法登入。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return (
    <section aria-label="手機會員" className={style.settings}>
      <p className={style.step}>登入第 {challenge ? "2" : "1"} 步，共 2 步</p>
      <h2>{challenge ? "輸入信裡的 6 個數字" : register ? "第一次來？先認識你。" : "歡迎回來！"}</h2>
      <p className={style.intro}>{challenge ? "打開信箱，找到日南稻站的驗證信。" : "先填手機號碼，再用信箱收到的驗證碼登入。"}</p>
      {!challenge && <p className={style.help}>沒有自己的手機或信箱？請找陪同的大人或現場工作人員協助。</p>}
      <form onSubmit={submit} className={style.form} aria-busy={busy}>
        <fieldset disabled={busy} className={style.fields}>
          {challenge ? (
            <>
              <p id={`${fieldId}-code-help`} className={style.codeHelp}>請查看{register && saved.email ? saved.email.slice(0,1)+"＊＊＊@"+saved.email.split("@")[1] : "註冊時填的信箱"}。驗證碼在 10 分鐘內有效。</p>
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
              <label htmlFor={`${fieldId}-phone`}>
                手機號碼
                <input
                  id={`${fieldId}-phone`}
                  name="phone" defaultValue={saved.phone}
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="例如：0912 345 678"
                />
              </label>
              {register && (
                <>
                  <label htmlFor={`${fieldId}-name`}>
                    姓名或綽號
                    <input
                      id={`${fieldId}-name`}
                      name="name" defaultValue={saved.name}
                      required
                      maxLength={60}
                      autoComplete="nickname"
                      placeholder="你想讓我們怎麼叫你？"
                    />
                  </label>
                  <label htmlFor={`${fieldId}-email`}>
                    電子郵件信箱
                    <input
                      id={`${fieldId}-email`}
                      name="email" defaultValue={saved.email}
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="驗證碼會寄到這個信箱"
                    />
                  </label>
                </>
              )}
            </>
          )}
        </fieldset>
        {register && !challenge && <p className={style.privacy}>這些資料用來認出你、確認登入，以及聯絡借書或還書的事。</p>}
        <div className={style.actions}>
          <button type="submit" className={style.primary} disabled={busy || (!challenge && cooldownSeconds > 0)}>
            {busy ? "請等一下…" : challenge ? "登入，開始選書" : cooldownSeconds > 0 ? `${cooldownSeconds} 秒後可以再申請` : "取得驗證碼"}<span aria-hidden="true"> →</span>
          </button>
          {challenge && <button type="button" disabled={busy || cooldownSeconds > 0} onClick={resend}>
            {cooldownSeconds > 0 ? `${cooldownSeconds} 秒後可以再寄一次` : "再寄一次驗證碼"}
          </button>}
          <button
            type="button"
            className={style.secondary}
            disabled={busy}
            onClick={() => {
              if (busyRef.current) return;
              if (challenge) setChallenge("");
              else setRegister(!register);
              setError("");
              setNotice("");
            }}
          >
            {challenge ? "回去改資料" : register ? "我已經有帳號了" : "第一次來，我要加入"}
          </button>
        </div>
      </form>
      {notice && <p role="status" aria-live="polite" className={style.notice}>{notice}</p>}
      {error && <p role="alert" className={style.error}>{error}</p>}
    </section>
  );
}
