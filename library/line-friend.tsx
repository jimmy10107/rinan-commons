import styles from "./line-friend.module.css";

export const libraryLineAccountId = "@914zikih";

export function LineFriendLink({ accountId }: { accountId?: string | null }) {
  const account = accountId ?? libraryLineAccountId;
  if (!/^@[A-Za-z0-9._-]+$/.test(account)) return null;

  return <a
    className={styles.card}
    href={"https://line.me/R/ti/p/" + encodeURIComponent(account)}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="加入稻站 LINE 好友（另開視窗）"
  >
    <span className={styles.icon} aria-hidden="true">
      <svg viewBox="0 0 72 72" focusable="false">
        <rect width="72" height="72" rx="19" fill="#06c755" />
        <path d="M59 32c0-11-10-19-23-19S13 21 13 32c0 10 8 18 20 19 1 .1 2 .5 2 1.5l-.6 4c-.2 1.2.5 1.8 1.7 1.2C42 55 59 43 59 32Z" fill="white" />
        <text x="36" y="38" fill="#06a847" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="17" textAnchor="middle">LINE</text>
      </svg>
    </span>
    <span className={styles.copy}>
      <strong>加入稻站 <span className={styles.keepTogether}>LINE 好友</span></strong>
      <span className={styles.action}>點一下，前往加好友頁面 <span aria-hidden="true">↗</span></span>
      <small>已經是好友？點開就能聊天。</small>
    </span>
  </a>;
}
