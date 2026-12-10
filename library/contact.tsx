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

export function ContactSettings({ state, linked = true, bindingUncertain = false, embedded = false }: { state: ContactState; linked?: boolean; bindingUncertain?: boolean; embedded?: boolean }) {
  const { preferences, error, checking, retry } = state;
  const content = <>
    {embedded && <h3 className={style.heading}>LINE 聯絡與提醒</h3>}
    <LineFriendLink accountId={preferences?.officialAccountId} linked={linked} bind={!linked} />
    {error && <div className={style.feedback} role="status">
      <p>{preferences ? "暫時無法更新提醒狀態，以下保留上次確認的設定。" : "暫時無法確認提醒狀態。"}</p>
      <p>{error}</p>
      <button type="button" onClick={retry} disabled={checking}>{checking ? "確認中…" : "重新確認提醒狀態"}</button>
    </div>}
    {!preferences && !error && <p role="status">正在確認提醒狀態…</p>}
    {preferences && <ReminderSettings preferences={preferences} linked={linked} bindingUncertain={bindingUncertain} save={state.save} />}
  </>;
  return embedded ? <div className={style.embedded}>{content}</div> : <details className={style.settings}><summary>LINE 聯絡與提醒</summary>{content}</details>;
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
      {bindingUncertain ? "提醒狀態待確認" : !linked ? "尚未啟用還書提醒" : active ? "已開啟還書提醒" : !preferences.lineReminder ? "還書提醒已關閉" : "還書提醒準備中"}
    </p>
    <p>{bindingUncertain
      ? "提醒設定已保留，請重新確認 LINE 綁定。"
      : !linked
      ? "開啟 LINE，傳送「綁定借閱」，再點回覆的連結。"
      : !preferences.pushConfigured
        ? "提醒服務尚未開通，請以還書日為準。"
        : active
          ? "還書日前一天提醒你。請保持稻站好友。"
          : "開啟後，會在還書日前一天提醒你。"}</p>
    {(linked || preferences.lineReminder) && <div className={style.actions}>
      <button className={style.preferenceButton} type="button" onClick={() => void toggle()} disabled={saving || (!preferences.lineReminder && (bindingUncertain || !linked || !preferences.pushConfigured))}>
        {saving ? "更新中…" : preferences.lineReminder ? "關閉還書提醒" : "開啟還書提醒"}
      </button>
    </div>}
    <div className={style.notice} role="status" aria-live="polite">{notice}</div>
  </div>;
}

export function StaffContact({ loan }: { loan: LoanContactFields & { returned_at: string | null } }) {
  return <>
    {!loan.returned_at && loan.contact_name && <small>借閱人　{loan.contact_name}</small>}
    {loan.contact_code && <small>借閱碼 {loan.contact_code}</small>}
    {!loan.returned_at && loan.contact_phone && <small>手機　<a href={"tel:" + loan.contact_phone.replace(/[^+\d]/g, "")}>{loan.contact_phone}</a></small>}
    {!loan.returned_at && loan.contact_email && <small>電子郵件　<a href={"mailto:" + encodeURIComponent(loan.contact_email).replace("%40", "@")}>{loan.contact_email}</a></small>}
  </>;
}
