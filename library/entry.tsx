"use client";

import { LineIcon } from "./line-friend";
import styles from "./entry.module.css";

function EntryIcon({ person = false }: { person?: boolean }) {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {person ? <><circle cx="13" cy="10" r="5"/><path d="M4 27v-3a9 9 0 0 1 18 0v3M26 9v10M21 14h10"/></> : <><rect x="8" y="3" width="16" height="26" rx="4"/><path d="M13 7h6M14 25h4"/></>}
  </svg>;
}

export function LoginChoices({ onLine, onPhone, onRegister }: {
  onLine: () => void; onPhone: () => void; onRegister: () => void;
}) {
  return <section className={styles.entry} aria-labelledby="library-entry-title">
    <div className={styles.heading}>
      <h2 id="library-entry-title">開始借書</h2>
    </div>
    <button className={styles.register} type="button" onClick={onRegister}>
      <span className={styles.registerIcon}><EntryIcon person /></span>
      <span><strong>第一次來？先註冊</strong><small>建立你的借書會員</small></span>
      <span className={styles.registerArrow} aria-hidden="true">→</span>
    </button>
    <p className={styles.choiceLabel}>已有會員</p>
    <div className={styles.choices}>
      <button type="button" className={`${styles.choice} ${styles.line}`} onClick={onLine}>
        <span className={styles.choiceIcon}><LineIcon /></span>
        <span className={styles.choiceCopy}>
          <strong>LINE 登入</strong>
          <span>已綁定 LINE</span>
        </span>
        <span className={styles.choiceArrow} aria-hidden="true">→</span>
      </button>
      <button type="button" className={styles.choice} onClick={onPhone}>
        <span className={`${styles.choiceIcon} ${styles.phoneIcon}`}><EntryIcon /></span>
        <span className={styles.choiceCopy}>
          <strong>手機登入</strong>
          <span>用信箱驗證</span>
        </span>
        <span className={styles.choiceArrow} aria-hidden="true">→</span>
      </button>
    </div>
  </section>;
}

export function LineMemberBanner({ chat, loginLinked, checking, uncertain, onConnect }: {
  chat: boolean; loginLinked: boolean; checking: boolean; uncertain: boolean; onConnect?: () => void;
}) {
  const complete = chat && loginLinked;
  const title = uncertain ? "LINE 綁定狀態待確認" : checking ? "正在確認 LINE 綁定…" : complete ? "LINE 已綁定" : loginLinked ? "LINE 登入已連結" : chat ? "LINE 聊天室已綁定" : "LINE 尚未綁定";
  return <section className={styles.memberBanner} data-linked={complete && !uncertain} aria-label="我的 LINE 會員狀態">
    <span className={styles.bannerIcon} aria-hidden="true">{complete && !uncertain ? "✓" : <LineIcon />}</span>
    <div className={styles.bannerCopy} role="status" aria-live="polite">
      <strong>{title}</strong>
      <p>{uncertain ? "請到會員設定重新確認。" : checking ? "請稍候。" : complete ? "登入與聊天室都已連結。" : loginLinked ? "可用 LINE 登入，聊天室待綁定。" : chat ? "聊天室已連結，登入待綁定。" : "連結後，下次登入更方便。"}</p>
    </div>
    {onConnect && !loginLinked && !checking && !uncertain && <button type="button" onClick={onConnect}>連結登入 <span aria-hidden="true">→</span></button>}
  </section>;
}
