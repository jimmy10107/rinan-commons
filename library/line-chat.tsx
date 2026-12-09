"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import styles from "./line-chat.module.css";

export const libraryLineAccountId = "@914zikih";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function lineChatUrl(accountId: string, message?: string) {
  if (!/^@[A-Za-z0-9._-]+$/.test(accountId)) return null;
  const base = "https://line.me/R/oaMessage/" + encodeURIComponent(accountId);
  if (base.length > 2000) return null;
  const draft = message ? base + "/?" + encodeURIComponent(message) : base;
  return draft.length <= 2000 ? draft : base;
}

// LINE's oaMessage scheme supports iOS/Android, not Windows/macOS.
// Desktop actions must stay here instead of following LINE's homepage fallback.
export function LineChatAction({ accountId, message, children, className }: {
  accountId: string; message?: string; children: (mobile: boolean) => ReactNode; className?: string;
}) {
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  }, []);
  const url = lineChatUrl(accountId, message);
  if (!url) return null;
  if (mobile) return <a className={className} href={url}>{children(true)}</a>;
  return <>
    <button ref={trigger} className={className} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {children(false)}
    </button>
    {open && createPortal(<LineChatDialog accountId={accountId} message={message} returnFocusTo={trigger} onDismiss={() => setOpen(false)} />, document.body)}
  </>;
}

function LineChatDialog({ accountId, message, returnFocusTo, onDismiss }: {
  accountId: string; message?: string; returnFocusTo: RefObject<HTMLButtonElement | null>; onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const accountField = useRef<HTMLInputElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [mode, setMode] = useState<"desktop" | "phone">("desktop");
  const [feedback, setFeedback] = useState<{ kind: "account" | "message"; copied: boolean } | null>(null);

  useEffect(() => {
    const element = dialog.current!;
    const trigger = returnFocusTo.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    closeButton.current?.focus();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [returnFocusTo]);

  async function copy(kind: "account" | "message") {
    try {
      await navigator.clipboard.writeText(kind === "account" ? accountId : message ?? "");
      setFeedback({ kind, copied: true });
    } catch {
      setFeedback({ kind, copied: false });
      const field = kind === "account" ? accountField.current : messageField.current;
      field?.focus();
      field?.select();
    }
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-intro`}
    onCancel={event => { event.preventDefault(); onDismiss(); }}
    onClose={event => { if (!event.currentTarget.open) onDismiss(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onDismiss();
    }}>
    <div className={styles.header}>
      <span className={styles.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span>
      <div><p className={styles.eyebrow}>日南稻站官方帳號</p><h2 id={`${id}-title`}>在 LINE 聯絡稻站</h2></div>
      <button ref={closeButton} className={styles.close} type="button" aria-label="關閉 LINE 操作說明" onClick={onDismiss}>×</button>
    </div>
    <div className={styles.body}>
      <p id={`${id}-intro`} className={styles.intro}>選一種方便的方式。這個借書頁會留著，回來可以繼續操作。</p>
      <div className={styles.modes} role="group" aria-label="選擇使用 LINE 的裝置">
        <button type="button" aria-pressed={mode === "desktop"} aria-controls={`${id}-instructions`} onClick={() => setMode("desktop")}>用電腦 LINE</button>
        <button type="button" aria-pressed={mode === "phone"} aria-controls={`${id}-instructions`} onClick={() => setMode("phone")}>用手機接續</button>
      </div>
      <section id={`${id}-instructions`} className={styles.instructions} aria-label={mode === "desktop" ? "電腦 LINE 操作步驟" : "用手機開啟稻站 LINE"}>
        {mode === "desktop" ? <>
          <h3>先複製帳號，再到 LINE 搜尋</h3>
          <div className={styles.accountRow}>
            <label htmlFor={`${id}-account`}>官方帳號 ID</label>
            <input ref={accountField} id={`${id}-account`} value={accountId} readOnly spellCheck={false} onFocus={event => event.target.select()} />
            <button className={styles.primary} type="button" onClick={() => void copy("account")}>{feedback?.kind === "account" && feedback.copied ? "✓ 已複製帳號" : "複製官方帳號"}</button>
          </div>
          <ol className={styles.steps}>
            <li><span>1</span><div>開啟你電腦裡的 <strong>LINE</strong>。</div></li>
            <li><span>2</span><div>點「<strong>加入好友</strong>」→「<strong>搜尋好友</strong>」，在 ID 欄位貼上帳號。</div></li>
            <li><span>3</span><div>按 <strong>Enter</strong>，找到日南稻站後加入好友，就可以開啟聊天。</div></li>
          </ol>
          <p className={styles.tip}>以前聊過嗎？也可以在 LINE 的「聊天」搜尋「日南稻站」，回到原本的聊天室。</p>
        </> : <>
          <h3>用手機開啟稻站聊天室</h3>
          {accountId === libraryLineAccountId ? <div className={styles.phone}>
            <img className={styles.qr} src={`${basePath}/images/rinan-line-chat-qr.svg`} width={246} height={246} alt="用手機掃描，開啟日南稻站 LINE 官方聊天室" />
            <div><p>拿起手機，用相機或 LINE 掃描。</p><p>開啟後，就可以加入好友或聊天。</p><strong>{accountId}</strong></div>
          </div> : <p>在手機 LINE 點「加入好友」→「搜尋」→「ID」，輸入 <strong>{accountId}</strong>。</p>}
          {message && <p className={styles.tip}>{message === "綁定借閱" ? "開啟聊天室後，傳送「綁定借閱」，再依回覆完成綁定。" : "QR 會開啟聊天室。下方的借閱訊息保留在這個頁面，需要時可以複製。"}</p>}
        </>}
      </section>
      {message && <section className={styles.draft} aria-labelledby={`${id}-draft-title`}>
        <h3 id={`${id}-draft-title`}>{message === "綁定借閱" ? "加入好友後，傳送這句話" : "要告訴稻站的借閱訊息"}</h3>
        <label htmlFor={`${id}-message`}>複製後，貼到稻站聊天室，再按「傳送」。</label>
        <textarea ref={messageField} id={`${id}-message`} readOnly value={message} rows={message === "綁定借閱" ? 1 : 3} onFocus={event => event.target.select()} />
        <button className={styles.secondary} type="button" onClick={() => void copy("message")}>{feedback?.kind === "message" && feedback.copied ? "✓ 已複製訊息" : "複製訊息"}</button>
      </section>}
      <p className={styles.feedback} role="status" aria-live="polite">{feedback && (feedback.copied
        ? feedback.kind === "account" ? "已複製官方帳號，請到電腦 LINE 的 ID 搜尋欄位貼上。" : "已複製訊息，請到稻站聊天室貼上，再按「傳送」。"
        : "無法自動複製，已幫你選取文字。請按 Ctrl+C（Mac 請按 ⌘C）複製。")}</p>
    </div>
  </dialog>;
}
