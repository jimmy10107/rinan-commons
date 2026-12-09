"use client";

import { useEffect, useState } from "react";
import styles from "./line-friend.module.css";

export const libraryLineAccountId = "@914zikih";

export function LineIcon() {
  return <svg viewBox="0 0 72 72" focusable="false" aria-hidden="true">
    <rect width="72" height="72" rx="19" fill="#06c755" />
    <path d="M59 32c0-11-10-19-23-19S13 21 13 32c0 10 8 18 20 19 1 .1 2 .5 2 1.5l-.6 4c-.2 1.2.5 1.8 1.7 1.2C42 55 59 43 59 32Z" fill="white" />
    <text x="36" y="38" fill="#06a847" fontFamily="Arial, sans-serif" fontWeight="800" fontSize="17" textAnchor="middle">LINE</text>
  </svg>;
}

export function LineFriendLink({ accountId, linked = false, bind = false }: { accountId?: string | null; linked?: boolean; bind?: boolean }) {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  }, []);
  const account = accountId ?? libraryLineAccountId;
  if (!/^@[A-Za-z0-9._-]+$/.test(account)) return null;
  const title = linked ? "開啟稻站 LINE 聊天室" : "開啟 LINE，加入稻站好友";
  const chatUrl = "https://line.me/R/oaMessage/" + encodeURIComponent(account) + (bind && !linked ? "/?" + encodeURIComponent("綁定借閱") : "");
  return <div className={styles.entry}><a
    className={styles.card}
    href={chatUrl}
    target={mobile ? undefined : "_blank"}
    rel="noopener noreferrer"
    aria-label={title + (mobile ? "" : "（另開視窗）")}
  >
    <span className={styles.icon} aria-hidden="true">
      <LineIcon />
    </span>
    <span className={styles.copy}>
      <strong>{linked ? <>開啟稻站 <span className={styles.keepTogether}>LINE 聊天室</span></> : <>開啟 LINE，<span className={styles.keepTogether}>加入稻站好友</span></>}</strong>
      <span className={styles.action}>{bind && !linked ? "已幫你填好「綁定借閱」，開啟後按傳送。" : "點一下，直接前往稻站聊天室。"} <span aria-hidden="true">↗</span></span>
      <small>{linked ? "你的會員綁定已保留。" : "還不是好友？可在 LINE 裡加入。"}</small>
    </span>
  </a>
    {!mobile && <p className={styles.desktopHelp}>電腦版可能由 LINE 顯示 QR。手機點上方按鈕，可直接開啟 LINE。</p>}
  </div>;
}
