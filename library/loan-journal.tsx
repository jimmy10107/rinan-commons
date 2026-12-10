"use client";

import type { Loan } from "./reader";
import type { LoanContactFields } from "./contact";
import style from "./loan-journal.module.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const isoDate = (value: string) => value.includes("T") ? value : value.replace(" ", "T") + "Z";
function date(value: string, year = false) {
  return new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", ...(year ? { year: "numeric" as const } : {}), month: "long", day: "numeric" }).format(new Date(isoDate(value)));
}

function JournalMark() {
  return <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <circle cx="32" cy="32" r="27" strokeDasharray="2 3" /><circle cx="32" cy="32" r="22" />
    <path d="M19 24c5-2 9-1 13 2 4-3 8-4 13-2v18c-5-2-9-1-13 2-4-3-8-4-13-2V24ZM32 26v18M24 30l4 1M36 31l4-1M24 35l4 1M36 36l4-1" />
  </svg>;
}

function CalendarMark() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="4" /><path d="M8 3v4M16 3v4M4 11h16M8 15h3M8 18h6" /></svg>;
}

export function LoanJournal({ loans, onPassport, onFindBook }: {
  loans: (Loan & LoanContactFields)[];
  onPassport: (loanId?: string) => void;
  onFindBook: () => void;
}) {
  return <div className={style.journal}>
    {!loans.length ? <section className={style.empty}>
      <JournalMark /><h3>書袋空了，去挑一本吧。</h3><p>借還紀錄與收藏章，都在閱讀護照。</p>
      <button type="button" onClick={onFindBook}>找一本喜歡的書</button>
    </section> : <>
      <p className={style.count}>現在有 <strong>{loans.length}</strong> 本書在你這裡</p>
      <section className={style.grid} aria-label="目前借閱的書">
        {loans.map(loan => <article className={style.ticket} key={loan.id}>
          <div className={style.ticketHead}><span>我的閱讀小卡</span><span>書架 {loan.book_id?.replace("book-", "") || "—"}</span></div>
          <div className={style.book}>
            <div className={style.cover}>{loan.cover && /^\/books\/assets\/covers\/\d+\.webp$/.test(loan.cover)
              ? <img src={basePath + loan.cover} alt="" width={80} height={112} loading="lazy" />
              : <JournalMark />}</div>
            <div><span className={style.status} data-overdue={Boolean(loan.overdue)}>{loan.overdue ? "該還書了" : "閱讀中"}</span><h3>{loan.title}</h3>{loan.author && <p>{loan.author}</p>}</div>
          </div>
          <div className={style.dueDate} data-overdue={Boolean(loan.overdue)}>
            <CalendarMark /><div><span>還書日</span><time dateTime={isoDate(loan.due_at)}>{date(loan.due_at)}</time></div>
          </div>
          {loan.renewed != null && <p className={style.renewal}>{loan.renewed ? "已自動續借一次" : "好友借期：到期未還，自動續借一次。"}</p>}
          <ol className={style.readingSteps} aria-label="這本書的閱讀進度">
            <li data-complete="true"><span aria-hidden="true">✓</span>已借到</li>
            <li aria-current="step"><span aria-hidden="true">2</span>閱讀中</li>
            <li><span aria-hidden="true">3</span>待歸還</li>
          </ol>
          <div className={style.perforation} aria-hidden="true" />
          <div className={style.bottom}>
            <details><summary>借閱明細</summary><dl><div><dt>借書日</dt><dd><time dateTime={isoDate(loan.borrowed_at)}>{date(loan.borrowed_at, true)}</time></dd></div><div><dt>借閱碼</dt><dd><code>{loan.contact_code || loan.id.slice(0, 8).toUpperCase()}</code></dd></div></dl></details>
            <button type="button" onClick={() => onPassport(loan.id)} aria-label={`打開《${loan.title}》的閱讀護照`}><JournalMark /><span>閱讀護照</span></button>
          </div>
        </article>)}
      </section>
    </>}
    <section className={style.invitation} aria-label="我的閱讀護照">
      <div className={style.mark}><JournalMark /></div>
      <div><h3>閱讀護照</h3><p>借書留下書名，還書添上風景。</p></div>
      <button type="button" onClick={() => onPassport()} aria-label="打開閱讀護照">打開 <span aria-hidden="true">↗</span></button>
    </section>
  </div>;
}
