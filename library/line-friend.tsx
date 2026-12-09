"use client";

import { LineChatAction, libraryLineAccountId, lineChatUrl } from "./line-chat";
import styles from "./line-friend.module.css";

export { libraryLineAccountId } from "./line-chat";

export function LineIcon() {
  return <svg viewBox="0 0 72 72" focusable="false" aria-hidden="true">
    <rect width="72" height="72" rx="19" fill="#06c755" />
    <path d="M59 32c0-11-10-19-23-19S13 21 13 32c0 10 8 18 20 19 1 .1 2 .5 2 1.5l-.6 4c-.2 1.2.5 1.8 1.7 1.2C42 55 59 43 59 32Z" fill="white" />
    <text x="36" y="38" fill="#06a847" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="17" textAnchor="middle">LINE</text>
  </svg>;
}

export function LineFriendLink({ accountId, linked = false, bind = false }: { accountId?: string | null; linked?: boolean; bind?: boolean }) {
  const account = accountId ?? libraryLineAccountId;
  const needsBinding = bind && !linked;
  const mobileUrl = lineChatUrl(account, needsBinding ? "綁定借閱" : undefined);
  if (!mobileUrl) return null;
  return <section className={styles.entry} aria-label="選擇開啟稻站 LINE 的方式">
    <div className={styles.heading}>
      <span className={styles.icon} aria-hidden="true"><LineIcon /></span>
      <div className={styles.copy}>
        <strong>用 LINE <span className={styles.keepTogether}>聯絡稻站</span></strong>
        <span>{linked ? "✓ 聊天室已綁定" : "還不是好友？開啟後就能加入。"}</span>
      </div>
    </div>
    <p className={styles.intro}>選你正在使用的裝置。</p>
    <div className={styles.choices}>
      <a className={`${styles.choice} ${styles.mobile}`} href={mobileUrl} aria-label="手機直接開啟 LINE">
        <span className={styles.deviceIcon} aria-hidden="true"><DeviceIcon /></span>
        <strong><span>手機直接</span><span>開啟 LINE</span></strong>
        <small>前往 LINE <span aria-hidden="true">↗</span></small>
      </a>
      <LineChatAction className={`${styles.choice} ${styles.desktop}`} accountId={account} bind={needsBinding} ariaLabel="電腦版操作說明">
        <span className={styles.deviceIcon} aria-hidden="true"><DeviceIcon desktop /></span>
        <strong><span>電腦版</span><span>操作說明</span></strong>
        <small>查看步驟 <span aria-hidden="true">→</span></small>
      </LineChatAction>
    </div>
  </section>;
}

function DeviceIcon({ desktop = false }: { desktop?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
    {desktop ? <><rect x="2.5" y="3.5" width="19" height="13" rx="2" /><path d="M12 16.5v4M7.5 20.5h9" /></> : <><rect x="6.5" y="2" width="11" height="20" rx="2.5" /><path d="M10 5h4M11 18.5h2" /></>}
  </svg>;
}
