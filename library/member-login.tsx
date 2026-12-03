"use client";
import { useState, type FormEvent } from "react";
import style from "./contact.module.css";
export const libraryApi =
  process.env.NEXT_PUBLIC_LIBRARY_API?.trim() ||
  "https://rinan-library.jimmy10107-tw.workers.dev";
export type Profile = { name: string; phone: string; email: string };
async function post(path: string, body: unknown) {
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
}
export function MemberLogin({ onLogin }: { onLogin: (token: string) => void }) {
  const [register, setRegister] = useState(false);
  const [challenge, setChallenge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved,setSaved]=useState<Record<string,string>>({});
  async function resend(){
    setBusy(true);setError("");
    try{const r=await post("/api/auth/start",{...saved,mode:register?"register":"login"});setChallenge(r.id);setError("已重新申請，請使用最新一封驗證信。");}
    catch(e){setError(e instanceof Error?e.message:"請稍後重試。");}finally{setBusy(false)}
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      if (challenge) {
        const response = await post("/api/auth/verify", {
          id: challenge,
          code: fields.code,
        });
        onLogin(response.token);
      } else {
        setSaved(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,String(v)])));
        const response = await post("/api/auth/start", {
          ...fields,
          mode: register ? "register" : "login",
        });
        setChallenge(response.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "暫時無法登入。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="手機會員" className={style.settings}>
      <h2>
        {challenge
          ? "確認註冊信箱"
          : register
            ? "首次借書・加入會員"
            : "登入稻站會員"}
      </h2>
      <p>用手機號碼找帳號，驗證碼會寄到你的 Email。</p>
      <form onSubmit={submit} className={style.form}>
        <fieldset disabled={busy} className={style.fields}>
          {challenge ? (
            <>
              <p>請查看{register && saved.email ? saved.email.slice(0,1)+"＊＊＊@"+saved.email.split("@")[1] : "註冊信箱"}，輸入 6 位數驗證碼。驗證碼 10 分鐘內有效。</p>
              <label>
                信箱驗證碼
                <input
                  name="code"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                手機號碼
                <input
                  name="phone" defaultValue={saved.phone}
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="0912 345 678"
                />
              </label>
              {register && (
                <>
                  <label>
                    姓名或綽號
                    <input
                      name="name" defaultValue={saved.name}
                      required
                      maxLength={60}
                      autoComplete="nickname"
                    />
                  </label>
                  <label>
                    電子郵件
                    <input
                      name="email" defaultValue={saved.email}
                      type="email"
                      required
                      autoComplete="email"
                    />
                  </label>
                </>
              )}
            </>
          )}
        </fieldset>
        {register && !challenge && (
          <p>稻站使用這三項資料辨識會員、驗證登入及聯絡借還書事宜。</p>
        )}
        <div className={style.actions}>
          <button type="submit" disabled={busy}>
            {busy ? "處理中…" : challenge ? "驗證並登入" : "寄出信箱驗證碼"}
          </button>
          {challenge && <button type="button" disabled={busy} onClick={resend}>重寄驗證碼</button>}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (challenge) setChallenge("");
              else setRegister(!register);
              setError("");
            }}
          >
            {challenge
              ? register ? "修改信箱或手機" : "修改手機號碼"
              : register
                ? "已有會員，手機登入"
                : "第一次借書，註冊會員"}
          </button>
        </div>
      </form>
      <p role="status">{error}</p>
    </section>
  );
}
