"use client";

import { useEffect, useState, type FormEvent } from "react";
import style from "./contact.module.css";

type Choices = { lineReminder: boolean; phone: string; email: string };
type Preferences = Choices & { officialAccountId: string | null; pushConfigured: boolean };
type ContactApi<S> = <T>(sdk: S, path: string, options?: { method?: "PUT"; body?: unknown; signal?: AbortSignal }) => Promise<T>;
type FriendSdk = { getFriendship?(): Promise<{ friendFlag: boolean }> };

export type LoanContactFields = { contact_code?: string; contact_phone?: string | null; contact_email?: string | null };
export type BorrowedBook = { title: string; contact_code?: string };

const endpoint = "/api/me/contact";

export function useReaderContact<S extends FriendSdk>(sdk: S, api: ContactApi<S>, enabled: boolean) {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [friend, setFriend] = useState<boolean | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api<Preferences>(sdk, endpoint, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        setPreferences(data);
        setError("");
        if (data.officialAccountId && sdk.getFriendship) {
          void sdk.getFriendship().then(({ friendFlag }) => {
            if (!controller.signal.aborted) setFriend(friendFlag);
          }).catch(() => { /* Joining remains accessible when friendship status is unavailable. */ });
        }
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "暫時無法讀取聯絡設定。");
      });
    return () => controller.abort();
  }, [enabled, sdk, api, revision]);

  async function save(choices: Choices) {
    const result = await api<Preferences>(sdk, endpoint, { method: "PUT", body: choices });
    setPreferences(result);
    return result;
  }

  return { preferences, friend, error, retry: () => setRevision(n => n + 1), save };
}

type ContactState = ReturnType<typeof useReaderContact>;

function oaChatUrl(id: string | null | undefined, text?: string) {
  if (!id || !/^@[A-Za-z0-9._-]+$/.test(id)) return null;
  const base = "https://line.me/R/oaMessage/" + encodeURIComponent(id);
  return text ? base + "/?" + encodeURIComponent(text) : base;
}

export function ContactSettings({ state }: { state: ContactState }) {
  const { preferences, error, retry } = state;
  return <details className={style.settings}>
    <summary>還書提醒與聯絡方式</summary>
    {!preferences && (error
      ? <div role="status"><p>{error}</p><button type="button" onClick={retry}>重試</button></div>
      : <p role="status">正在讀取設定…</p>)}
    {preferences && <ContactForm preferences={preferences} friend={state.friend} save={state.save} />}
  </details>;
}

function ContactForm({ preferences, friend, save }: {
  preferences: Preferences; friend: boolean | null; save: ContactState["save"];
}) {
  const [draft, setDraft] = useState<Choices>({ lineReminder: preferences.lineReminder, phone: preferences.phone, email: preferences.email });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const account = oaChatUrl(preferences.officialAccountId);

  function change(update: Partial<Choices>) {
    setDraft(previous => ({ ...previous, ...update }));
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setNotice("");
    try {
      const result = await save({ lineReminder: draft.lineReminder, phone: draft.phone.trim(), email: draft.email.trim() });
      setDraft({ lineReminder: result.lineReminder, phone: result.phone, email: result.email });
      setNotice("已儲存聯絡設定。");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "儲存失敗，請再試一次。");
    } finally {
      setSaving(false);
    }
  }

  return <form className={style.form} onSubmit={submit}>
    <fieldset disabled={saving}>
      <legend>LINE 到期提醒</legend>
      <label className={style.choice}>
        <input type="checkbox" checked={draft.lineReminder} onChange={e => change({ lineReminder: e.target.checked })} />
        我願意接收稻站的還書提醒
      </label>
      <p>{preferences.pushConfigured
        ? "稻站預計在還書日前一天透過 LINE 官方帳號傳送提醒。請先加入稻站好友。"
        : "自動提醒尚未開通。你可以先登記意願並加入稻站好友。開通後，稻站預計在還書日前一天透過官方帳號傳送提醒。"}</p>
      {account && <a className={style.link} href={account}>{friend ? "開啟稻站 LINE 聊天" : "開啟稻站 LINE 並加入好友"} ↗</a>}
    </fieldset>
    <fieldset disabled={saving}>
      <legend>備用聯絡方式</legend>
      <p>兩欄皆可留白。填寫即同意稻站管理員在你有書未還時，以這些方式聯絡你。清空後儲存即可移除。</p>
      <div className={style.fields}>
        <label>手機（選填）<input type="tel" autoComplete="tel" inputMode="tel" maxLength={30} value={draft.phone} onChange={e => change({ phone: e.target.value })} /></label>
        <label>電子郵件（選填）<input type="email" autoComplete="email" maxLength={254} value={draft.email} onChange={e => change({ email: e.target.value })} /></label>
      </div>
    </fieldset>
    <div className={style.actions}>
      <button type="submit" disabled={saving}>{saving ? "儲存中…" : "儲存設定"}</button>
      <span role="status" aria-live="polite">{notice}</span>
    </div>
  </form>;
}

export function BorrowerChat({ books, date, accountId, receipt = false }: {
  books: BorrowedBook[]; date: string; accountId?: string | null; receipt?: boolean;
}) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "select">("idle");
  const text = "我在日南稻站借了" + books.map(book => "《" + book.title + "》" + (book.contact_code ? "（借閱碼 " + book.contact_code + "）" : "")).join("、") + "，預計 " + date + " 前歸還。";
  const prefilled = oaChatUrl(accountId, text);
  const url = prefilled && prefilled.length <= 2000 ? prefilled : oaChatUrl(accountId);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("copied");
    } catch {
      setFeedback("select");
    }
  }

  return <details className={style.chat} open={receipt || undefined}>
    <summary>聯絡稻站</summary>
    <p>{!url ? "複製借閱訊息，貼到稻站 LINE 官方帳號的聊天室。若尚未加入好友，請向現場人員確認帳號。" : prefilled === url
      ? "開啟聊天室後，按「傳送」就能讓稻站找到這筆借閱。"
      : "請先複製借閱訊息，再開啟稻站聊天室貼上並傳送。"}</p>
    <div className={style.actions}>
      {url && <a className={style.link} href={url}>開啟稻站 LINE 聊天 ↗</a>}
      <button type="button" onClick={copy}>複製借閱訊息</button>
    </div>
    {feedback === "copied" && <p role="status">已複製，請到稻站聊天室貼上。</p>}
    {feedback === "select" && <label className={style.fallback}>請選取並複製這段訊息<textarea readOnly rows={3} value={text} onFocus={e => e.target.select()} /></label>}
  </details>;
}

export function StaffContact({ loan }: { loan: LoanContactFields & { returned_at: string | null } }) {
  return <>
    {loan.contact_code && <small>借閱碼 {loan.contact_code}</small>}
    {!loan.returned_at && loan.contact_phone && <small>手機　<a href={"tel:" + loan.contact_phone.replace(/[^+\d]/g, "")}>{loan.contact_phone}</a></small>}
    {!loan.returned_at && loan.contact_email && <small>電子郵件　<a href={"mailto:" + encodeURIComponent(loan.contact_email).replace("%40", "@")}>{loan.contact_email}</a></small>}
  </>;
}
