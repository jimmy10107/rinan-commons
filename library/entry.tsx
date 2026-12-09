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
      <p>找到喜歡的書，帶一段故事回家。</p>
      <h2 id="library-entry-title">選一種方式，開始借書</h2>
      <span>已經有會員，選下面其中一種登入。</span>
    </div>
    <div className={styles.choices}>
      <button type="button" className={`${styles.choice} ${styles.line}`} onClick={onLine}>
        <span className={styles.choiceIcon}><LineIcon /></span>
        <span className={styles.choiceCopy}>
          <strong>用 LINE 登入</strong>
          <span>已用 LINE 綁定會員<br/>直接查看借閱紀錄</span>
          <span className={styles.callToAction}>LINE 登入 <span aria-hidden="true">→</span></span>
        </span>
      </button>
      <button type="button" className={styles.choice} onClick={onPhone}>
        <span className={`${styles.choiceIcon} ${styles.phoneIcon}`}><EntryIcon /></span>
        <span className={styles.choiceCopy}>
          <strong>手機號碼與信箱驗證</strong>
          <span>沒有綁定 LINE 會員<br/>用手機找到帳號，從信箱取得驗證碼</span>
          <span className={styles.callToAction}>用手機號碼登入 <span aria-hidden="true">→</span></span>
        </span>
      </button>
    </div>
    <button className={styles.register} type="button" onClick={onRegister}>
      <span className={styles.registerIcon}><EntryIcon person /></span>
      <span><strong>第一次使用？點我註冊</strong><small>建立你的稻站借書會員，跟著步驟就能完成。</small></span>
      <span className={styles.registerArrow} aria-hidden="true">→</span>
    </button>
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
      <p>{uncertain ? "會員資料已保留，請展開會員設定重新確認。" : checking ? "確認後，這裡會顯示你的最新狀態。" : complete ? "下次直接用 LINE 登入，就能查看借閱紀錄。" : loginLinked ? "可以直接用 LINE 登入。完成聊天室綁定後，也能接收還書提醒。" : chat ? "已連結稻站聊天室。再連結 LINE 登入，下次查看紀錄更方便。" : "連結後，下次可以直接用 LINE 查看借閱紀錄。"}</p>
    </div>
    {onConnect && !loginLinked && !checking && !uncertain && <button type="button" onClick={onConnect}>連結 LINE 登入 <span aria-hidden="true">→</span></button>}
  </section>;
}
