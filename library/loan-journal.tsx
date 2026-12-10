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

export function LoanJournal({ loans, onPassport, onFindBook }: {
  loans: (Loan & LoanContactFields)[];
  onPassport: (loanId?: string) => void;
  onFindBook: () => void;
}) {
  return <div className={style.journal}>
    <section className={style.invitation} aria-label="我的閱讀護照">
      <div className={style.mark}><JournalMark /></div>
      <div><span className={style.eyebrow}>每一次借書，都是一次相遇</span><h3>把故事，留在自己的護照裡。</h3><p>選一枚喜歡的章，親手蓋下。慢慢讀，也慢慢收藏。</p></div>
      <button type="button" onClick={() => onPassport()}>打開閱讀護照 <span aria-hidden="true">↗</span></button>
    </section>
    {!loans.length ? <section className={style.empty}>
      <JournalMark /><h3>書袋空了，下一段故事等你來。</h3><p>以前借過的書和蓋過的章，都留在閱讀護照裡。</p>
      <button type="button" onClick={onFindBook}>找一本喜歡的書</button>
    </section> : <>
      <p className={style.count}>現在有 <strong>{loans.length}</strong> 本書在你這裡</p>
      <section className={style.grid} aria-label="目前借閱的書">
        {loans.map(loan => <article className={style.ticket} key={loan.id}>
          <div className={style.ticketHead}><span>RINAN · 借閱小卡</span><span>書架 {loan.book_id?.replace("book-", "") || "—"}</span></div>
          <div className={style.book}>
            <div className={style.cover}>{loan.cover && /^\/books\/assets\/covers\/\d+\.webp$/.test(loan.cover)
              ? <img src={basePath + loan.cover} alt="" width={80} height={112} loading="lazy" />
              : <JournalMark />}</div>
            <div><span className={style.status} data-overdue={Boolean(loan.overdue)}>{loan.overdue ? "記得把書帶回來" : "正在陪你的書"}</span><h3>{loan.title}</h3>{loan.author && <p>{loan.author}</p>}</div>
          </div>
          <div className={style.dates}>
            <div><span>帶走這本書</span><time dateTime={isoDate(loan.borrowed_at)}>{date(loan.borrowed_at, true)}</time></div>
            <div><span>約好還書的日子</span><time dateTime={isoDate(loan.due_at)}>{date(loan.due_at)}</time></div>
          </div>
          {loan.renewed != null && <p className={style.renewal}>{loan.renewed ? "已依好友借期，自動續借一次。" : "使用好友借期；到期未還，依原規則自動續借一次。"}</p>}
          <div className={style.perforation} aria-hidden="true" />
          <div className={style.bottom}>
            <details><summary>查看借閱碼</summary><code>{loan.contact_code || loan.id.slice(0, 8).toUpperCase()}</code></details>
            <button type="button" onClick={() => onPassport(loan.id)} aria-label={`打開《${loan.title}》的閱讀護照`}><JournalMark /><span>這本的閱讀護照</span></button>
          </div>
        </article>)}
      </section>
    </>}
  </div>;
}
