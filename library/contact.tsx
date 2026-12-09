"use client";

import { useEffect, useRef, useState } from "react";
import { LineFriendLink } from "./line-friend";
import style from "./contact.module.css";

type Choices = { lineReminder: boolean; phone: string; email: string };
type Preferences = Choices & { officialAccountId: string | null; pushConfigured: boolean };
type ContactApi<S> = <T>(sdk: S, path: string, options?: { method?: "PUT"; body?: unknown; signal?: AbortSignal }) => Promise<T>;


export type LoanContactFields = { contact_code?: string; contact_name?:string; contact_phone?: string | null; contact_email?: string | null };
export type BorrowedBook = { title: string; contact_code?: string };

const endpoint = "/api/me/contact";

export function useReaderContact<S>(sdk: S, api: ContactApi<S>, enabled: boolean, refreshKey?: unknown) {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [checking, setChecking] = useState(false);
  const request = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const generation = useRef(0);
  const identity = useRef<{ sdk: S; api: ContactApi<S> } | null>(null);
  const current = useRef({ sdk, enabled });
  current.current = { sdk, enabled };

  useEffect(() => {
    if (!enabled) {
      setPreferences(null);
      setError("");
      setChecking(false);
      identity.current = null;
      return;
    }
    if (identity.current?.sdk !== sdk || identity.current?.api !== api) {
      setPreferences(null);
      setError("");
      identity.current = { sdk, api };
    }
    let disposed = false;
    async function refresh() {
      if (saving.current || disposed) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const version = ++generation.current;
      setChecking(true);
      try {
        const data = await api<Preferences>(sdk, endpoint, { signal: controller.signal });
        if (disposed || controller.signal.aborted || version !== generation.current) return;
        setPreferences(data);
        setError("");
      } catch (reason) {
        if (disposed || controller.signal.aborted || version !== generation.current) return;
        setError(reason instanceof Error ? reason.message : "暫時無法讀取提醒設定。");
      } finally {
        if (!disposed && !controller.signal.aborted && version === generation.current) setChecking(false);
      }
    }
    const whenVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    window.addEventListener("focus", whenVisible);
    window.addEventListener("pageshow", whenVisible);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      disposed = true;
      request.current?.abort();
      window.removeEventListener("focus", whenVisible);
      window.removeEventListener("pageshow", whenVisible);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [enabled, sdk, api, revision, refreshKey]);

  async function save(choices: Choices) {
    // A focus-triggered GET must not overwrite a preference saved just afterwards.
    request.current?.abort();
    generation.current += 1;
    saving.current = true;
    setChecking(false);
    try {
      const result = await api<Preferences>(sdk, endpoint, { method: "PUT", body: choices });
      if (current.current.sdk === sdk && current.current.enabled) {
        setPreferences(result);
        setError("");
      }
      return result;
    } finally {
      saving.current = false;
    }
  }

  return { preferences, error, checking, retry: () => setRevision(n => n + 1), save };
}

type ContactState = ReturnType<typeof useReaderContact>;

function oaChatUrl(id: string | null | undefined, text?: string) {
  if (!id || !/^@[A-Za-z0-9._-]+$/.test(id)) return null;
  const base = "https://line.me/R/oaMessage/" + encodeURIComponent(id);
  return text ? base + "/?" + encodeURIComponent(text) : base;
}

export function ContactSettings({ state, linked = true, bindingUncertain = false }: { state: ContactState; linked?: boolean; bindingUncertain?: boolean }) {
  const { preferences, error, checking, retry } = state;
  return <details className={style.settings}>
    <summary>LINE 還書提醒</summary>
    <LineFriendLink accountId={preferences?.officialAccountId} linked={linked} bind={!linked} />
    {error && <div className={style.feedback} role="status">
      <p>{preferences ? "暫時無法更新提醒狀態，以下保留上次確認的設定。" : "暫時無法確認提醒狀態。"}</p>
      <p>{error}</p>
      <button type="button" onClick={retry} disabled={checking}>{checking ? "確認中…" : "重新確認提醒狀態"}</button>
    </div>}
    {!preferences && !error && <p role="status">正在確認提醒狀態…</p>}
    {preferences && <ReminderSettings preferences={preferences} linked={linked} bindingUncertain={bindingUncertain} save={state.save} />}
  </details>;
}

function ReminderSettings({ preferences, linked, bindingUncertain, save }: {
  preferences: Preferences; linked: boolean; bindingUncertain: boolean; save: ContactState["save"];
}) {
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savingNow = useRef(false);
  const active = !bindingUncertain && linked && preferences.lineReminder && preferences.pushConfigured;

  async function toggle() {
    if (savingNow.current || (!preferences.lineReminder && (bindingUncertain || !linked || !preferences.pushConfigured))) return;
    savingNow.current = true;
    setSaving(true);
    setNotice("");
    try {
      const result = await save({ lineReminder: !preferences.lineReminder, phone: preferences.phone, email: preferences.email });
      setNotice(result.lineReminder ? "已開啟還書提醒。" : "已關閉還書提醒。");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "設定沒有更新，請再試一次。");
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  return <div className={style.reminder}>
    <p className={style.status} data-active={active}>
      <span aria-hidden="true">{active ? "✓" : "○"}</span>
      {bindingUncertain ? "LINE 綁定狀態待確認" : !linked ? "尚未完成 LINE 會員綁定" : active ? "已開啟還書提醒" : !preferences.lineReminder ? "還書提醒已關閉" : "已設定接收提醒，服務準備中"}
    </p>
    <p>{bindingUncertain
      ? "提醒設定已保留，請到會員設定重新確認 LINE 綁定。"
      : !linked
      ? "加入好友後，在聊天室傳送「綁定借閱」，再開啟回覆的連結完成會員綁定。"
      : !preferences.pushConfigured
        ? "自動提醒服務尚未開通，請以借閱紀錄上的還書日為準。"
        : active
          ? "稻站預計在還書日前一天透過 LINE 提醒你。記得保持稻站好友，才能收到訊息。"
          : "想收到還書日前一天的 LINE 提醒，可以按下方按鈕開啟。"}</p>
    {(linked || preferences.lineReminder) && <div className={style.actions}>
      <button className={style.preferenceButton} type="button" onClick={() => void toggle()} disabled={saving || (!preferences.lineReminder && (bindingUncertain || !linked || !preferences.pushConfigured))}>
        {saving ? "更新中…" : preferences.lineReminder ? "關閉還書提醒" : "開啟還書提醒"}
      </button>
    </div>}
    <div className={style.notice} role="status" aria-live="polite">{notice}</div>
  </div>;
}

export function BorrowerChat({ books, date, accountId, receipt = false, autoRenew=false }: {
  books: BorrowedBook[]; date: string; accountId?: string | null; receipt?: boolean; autoRenew?:boolean;
}) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "select">("idle");
  const text = "我在日南稻站借了" + books.map(book => "《" + book.title + "》" + (book.contact_code ? "（借閱碼 " + book.contact_code + "）" : "")).join("、") + (autoRenew ? "，首期借到 " + date + "，到期仍未歸還會免費續借一次。" : "，預計 " + date + " 前歸還。");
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
    {!loan.returned_at && loan.contact_name && <small>借閱人　{loan.contact_name}</small>}
    {loan.contact_code && <small>借閱碼 {loan.contact_code}</small>}
    {!loan.returned_at && loan.contact_phone && <small>手機　<a href={"tel:" + loan.contact_phone.replace(/[^+\d]/g, "")}>{loan.contact_phone}</a></small>}
    {!loan.returned_at && loan.contact_email && <small>電子郵件　<a href={"mailto:" + encodeURIComponent(loan.contact_email).replace("%40", "@")}>{loan.contact_email}</a></small>}
  </>;
}
