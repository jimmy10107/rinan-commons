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

// This is always the explicit desktop instructions action. The separate phone
// link is rendered beside it, so the reader chooses without device detection.
export function LineChatAction({ accountId, bind = false, children, className, ariaLabel }: {
  accountId: string; bind?: boolean; children: ReactNode; className?: string; ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!lineChatUrl(accountId)) return null;
  return <>
    <button ref={trigger} className={className} type="button" aria-haspopup="dialog" aria-label={ariaLabel} onClick={() => setOpen(true)}>
      {children}
    </button>
    {open && createPortal(<LineChatDialog accountId={accountId} bind={bind} returnFocusTo={trigger} onDismiss={() => setOpen(false)} />, document.body)}
  </>;
}

function LineChatDialog({ accountId, bind, returnFocusTo, onDismiss }: {
  accountId: string; bind: boolean; returnFocusTo: RefObject<HTMLButtonElement | null>; onDismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const accountField = useRef<HTMLInputElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [feedback, setFeedback] = useState<"idle" | "copied" | "select">("idle");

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

  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(accountId);
      setFeedback("copied");
    } catch {
      setFeedback("select");
      accountField.current?.focus();
      accountField.current?.select();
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
      <div><p className={styles.eyebrow}>日南稻站官方帳號</p><h2 id={`${id}-title`}><span className={styles.keepTogether}>電腦版 LINE</span>{" "}<span className={styles.keepTogether}>操作說明</span></h2></div>
      <button ref={closeButton} className={styles.close} type="button" aria-label="關閉 LINE 操作說明" onClick={onDismiss}>×</button>
    </div>
    <div className={styles.body}>
      <p id={`${id}-intro`} className={styles.intro}>開啟電腦裡的 LINE，跟著下面 3 個步驟找到稻站。借書頁會留在這裡。</p>
      <section className={styles.instructions} aria-label="電腦 LINE 操作步驟">
          <h3>先複製帳號，再到 <span className={styles.keepTogether}>LINE 搜尋</span></h3>
          <div className={styles.accountRow}>
            <label htmlFor={`${id}-account`}>官方帳號 ID</label>
            <input ref={accountField} id={`${id}-account`} value={accountId} readOnly spellCheck={false} onFocus={event => event.target.select()} />
            <button className={styles.primary} type="button" onClick={() => void copyAccount()}>{feedback === "copied" ? "✓ 已複製帳號" : "複製官方帳號"}</button>
          </div>
          <ol className={styles.steps}>
            <li><span>1</span><div>開啟你電腦裡的 <strong>LINE</strong>。</div></li>
            <li><span>2</span><div>點「<strong>加入好友</strong>」→「<strong>搜尋好友</strong>」，在 ID 欄位貼上帳號。</div></li>
            <li><span>3</span><div>按 <strong>Enter</strong>，找到日南稻站後加入好友，就可以開啟聊天。</div></li>
          </ol>
          <p className={styles.tip}>以前聊過嗎？也可以在 LINE 的「聊天」搜尋「日南稻站」，回到原本的聊天室。</p>
      </section>
      {bind && <p className={styles.bindingHint}><strong>還沒綁定借書會員？</strong>加入好友後，在聊天室傳送「綁定借閱」，再開啟回覆的連結完成綁定。</p>}
      <p className={styles.feedback} role="status" aria-live="polite">{feedback === "copied" ? "已複製官方帳號，請到電腦 LINE 的 ID 搜尋欄位貼上。" : feedback === "select" ? "無法自動複製，已幫你選取文字。請按 Ctrl+C（Mac 請按 ⌘C）複製。" : ""}</p>
    </div>
  </dialog>;
}
