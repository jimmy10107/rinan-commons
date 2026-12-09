"use client";

import { LineChatAction, libraryLineAccountId } from "./line-chat";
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
  if (!/^@[A-Za-z0-9._-]+$/.test(account)) return null;
  return <div className={styles.entry}><LineChatAction className={styles.card} accountId={account} message={bind && !linked ? "綁定借閱" : undefined}>{mobile => <>
    <span className={styles.icon} aria-hidden="true">
      <LineIcon />
    </span>
    <span className={styles.copy}>
      <strong>{!mobile ? <>在 LINE <span className={styles.keepTogether}>聯絡稻站</span></> : linked ? <>開啟稻站 <span className={styles.keepTogether}>LINE 聊天室</span></> : <>開啟 LINE，<span className={styles.keepTogether}>加入稻站好友</span></>}</strong>
      <span className={styles.action}>{!mobile ? "點一下，查看電腦與手機的開啟方式。" : bind && !linked ? "已幫你填好「綁定借閱」，開啟後按傳送。" : "點一下，直接前往稻站聊天室。"} <span aria-hidden="true">{mobile ? "↗" : "→"}</span></span>
      <small>{linked ? "你的會員綁定已保留。" : "還不是好友？可在 LINE 裡加入。"}</small>
    </span>
  </>}</LineChatAction></div>;
}
