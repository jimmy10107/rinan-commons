"use client";

import { useMemo, useState } from "react";
import { LibraryRecords } from "./reader";
import { MemberLogin } from "./member-login";
import { createReviewLibrary, reviewSdk, type ReviewBook } from "./review-memory";
import readerStyles from "./reader.module.css";
import styles from "./review.module.css";

type View = "reader" | "staff" | "login";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function LibraryReview({ catalog }: { catalog: ReviewBook[] }) {
  const [view, setView] = useState<View>("reader");
  const [revision, setRevision] = useState(0);
  const [friend, setFriend] = useState(false);
  const [notice, setNotice] = useState("");
  const memory = useMemo(() => createReviewLibrary(catalog), [catalog, revision]);

  function changeView(next: View) {
    setNotice("");
    setView(next);
  }

  return <div className={styles.page}>
    <a href="#content" className={styles.skip}>跳至主要內容</a>
    <aside className={styles.previewBar} aria-label="預覽說明">
      <div><strong>借閱流程・設計預覽</strong><p>書目與封面沿用館藏；會員、書況與借閱均為示範資料。</p></div>
      <button type="button" onClick={() => { setRevision(n => n + 1); setNotice("預覽已重設，示範紀錄已恢復。"); }}>重設預覽</button>
    </aside>
    <main id="content" className={readerStyles.container}>
      <header className={readerStyles.header}>
        <span className={styles.brandName}>稻站書架</span>
        <span className={styles.edition}>RINAN READING ROOM</span>
        <h1>{view === "staff" ? "借閱工作臺" : view === "login" ? "登入稻站會員" : "稻站書架借閱"}</h1>
        <p>{view === "staff" ? "核對書籍與借閱人，收到實體書後再點收。" : "在往返之間，認識日南。"}</p>
      </header>

      <section className={styles.controls} aria-label="切換預覽情境">
        <p className={styles.controlLabel}>這次想試哪個流程？</p>
        <div className={styles.viewButtons}>
          <button type="button" aria-pressed={view === "reader"} onClick={() => changeView("reader")}>讀者借書</button>
          <button type="button" aria-pressed={view === "login"} onClick={() => changeView("login")}>首次註冊／登入</button>
          <button type="button" aria-pressed={view === "staff"} onClick={() => changeView("staff")}>工作人員點收</button>
        </div>
        <p className={styles.helper}>可以先借幾本書，再切換到工作人員點收，最後回來查看歸還紀錄。重新整理頁面也會重設。</p>
        {view === "reader" && <details className={styles.scenarios}>
          <summary>試試其他情境</summary>
          <label><input type="checkbox" checked={friend} onChange={event => { setFriend(event.target.checked); setNotice("已切換示範會員資格；本次選書會重新開始。"); }} />模擬已完成 LINE 好友資格綁定</label>
          <div className={styles.viewButtons}>
            <button type="button" onClick={() => { memory.armFault("stock-conflict"); setNotice("下一次確認借閱時，會模擬其中一本剛被借走。"); }}>模擬庫存衝突</button>
            <button type="button" onClick={() => { memory.armFault("lost-receipt"); setNotice("下一次會模擬借閱已成功，但回應中斷；可體驗重新核對紀錄。"); }}>模擬借閱回應中斷</button>
            <button type="button" onClick={() => { memory.armFault(null); setNotice("已恢復正常借閱情境。"); }}>恢復正常</button>
          </div>
        </details>}
      </section>
      {notice && <p role="status" className={styles.notice}>{notice}</p>}

      {view === "login" ? <section className={styles.loginPreview}>
        <p className={styles.demoCode}>無需輸入個人資料。可用範例手機 <strong>0900000000</strong>、信箱 <strong>reader@example.com</strong>；驗證碼固定為 <strong>246810</strong>。</p>
        <MemberLogin key={revision} request={memory.membership} onLogin={() => { setView("reader"); setNotice("示範登入完成，可以開始選書。沒有寄出信件或建立正式帳戶。"); }} />
      </section> : <LibraryRecords
        key={`${revision}:${view}:${friend}`}
        sdk={reviewSdk}
        api={view === "staff" ? memory.staffApi : memory.readerApi}
        admin={view === "staff"}
        registered
        linked={friend}
        initialTab={view === "staff" ? "staff-loans" : "books"}
        preview
      />}

      <footer className={styles.footer}>
        <p>此預覽不會連線到正式借閱系統，也不會寄信、傳送 LINE 訊息或保存個人資料。</p>
        <a href={`${basePath}/library/`}>離開預覽，查看目前對外的未開放頁面</a>
      </footer>
    </main>
  </div>;
}
