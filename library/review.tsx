"use client";

import { useMemo, useRef, useState } from "react";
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const flowRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLElement>(null);
  const memory = useMemo(() => createReviewLibrary(catalog), [catalog, revision]);

  function goToFlow() {
    window.requestAnimationFrame(() => {
      flowRef.current?.focus({ preventScroll: true });
      flowRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    });
  }

  function changeView(next: View) {
    setNotice("");
    setView(next);
    goToFlow();
  }

  return <div className={styles.page}>
    <a href="#content" className={styles.skip}>跳至主要內容</a>
    <aside className={styles.previewBar} aria-label="預覽說明">
      <strong>試用版</strong><span>可以放心試。書況和借閱是示範，不會真的借出。</span>
    </aside>
    <main id="content" className={readerStyles.container}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandIcon} aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M16 9c-4-3-8-3-12-2v19c4-1 8-1 12 2 4-3 8-3 12-2V7c-4-1-8-1-12 2Zm0 0v19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <div><h1>稻站借書</h1><span className={styles.edition}>日南稻站 Rinan Commons</span></div>
        </div>
        <button type="button" className={styles.toolsShortcut} onClick={() => {
          setToolsOpen(true);
          window.requestAnimationFrame(() => {
            toolsRef.current?.focus({ preventScroll: true });
            toolsRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
          });
        }}>預覽工具 <span aria-hidden="true">↓</span></button>
      </header>

      <div id="borrowing-flow" ref={flowRef} className={styles.flow} tabIndex={-1}>
        {notice && <p role="status" className={styles.notice}>{notice}</p>}
        {view === "login" ? <section className={styles.loginPreview}>
          <aside className={styles.demoCode} aria-label="登入示範資料">
            <strong>試用時，用這組資料就好</strong>
            <p>不用填自己的資料，也不會真的寄信。</p>
            <dl><div><dt>手機</dt><dd>0900000000</dd></div><div><dt>信箱</dt><dd>reader@example.com</dd></div><div><dt>驗證碼</dt><dd>246810</dd></div></dl>
          </aside>
          <MemberLogin key={revision} request={memory.membership} onLogin={() => {
            setView("reader");
            setNotice("試用登入成功！現在可以選書了。沒有建立正式帳戶。");
            goToFlow();
          }} />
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
      </div>

      <details id="review-tools" className={styles.controls} open={toolsOpen} onToggle={event => setToolsOpen(event.currentTarget.open)}>
        <summary ref={toolsRef}>預覽工具<span>給大人測試</span></summary>
        <div className={styles.controlBody}>
          <p className={styles.controlLabel}>切換角色，走完一次借書與還書</p>
          <div className={styles.viewButtons}>
            <button type="button" aria-pressed={view === "reader"} onClick={() => changeView("reader")}>讀者借書</button>
            <button type="button" aria-pressed={view === "login"} onClick={() => changeView("login")}>首次註冊／登入</button>
            <button type="button" aria-pressed={view === "staff"} onClick={() => changeView("staff")}>工作人員點收</button>
          </div>
          <p className={styles.helper}>先用讀者身分借書，再切換工作人員點收，最後回讀者查看還書紀錄。切換角色會清空尚未送出的書袋。</p>
          {view === "reader" && <details className={styles.scenarios}>
            <summary>試試其他情境</summary>
            <label><input type="checkbox" checked={friend} onChange={event => { setFriend(event.target.checked); setNotice("已切換示範會員資格；請重新選書。"); }} />模擬已完成 LINE 好友資格綁定</label>
            <div className={styles.viewButtons}>
              <button type="button" onClick={() => { memory.armFault("stock-conflict"); setNotice("下一次確認借閱時，會模擬其中一本剛被借走。"); }}>模擬庫存衝突</button>
              <button type="button" onClick={() => { memory.armFault("lost-receipt"); setNotice("下一次會模擬借閱已成功，但回應中斷；可體驗重新核對紀錄。"); }}>模擬借閱回應中斷</button>
              <button type="button" onClick={() => { memory.armFault(null); setNotice("已恢復正常借閱情境。"); }}>恢復正常</button>
            </div>
          </details>}
          <div className={styles.resetRow}><button type="button" onClick={() => {
            setRevision(n => n + 1);
            setFriend(false);
            setNotice("試用資料已恢復，可以再借一次。");
            goToFlow();
          }}>重設預覽</button><p>重新整理頁面，也會恢復原本的示範紀錄。</p></div>
        </div>
      </details>
      <footer className={styles.footer}>
        <p>書目與封面沿用館藏；會員、庫存與借閱紀錄都是示範。此頁不會連線到正式借閱系統，也不會寄信或傳送 LINE 訊息。</p>
        <a href={`${basePath}/library/`}>離開預覽，查看目前對外的未開放頁面 <span aria-hidden="true">↗</span></a>
      </footer>
    </main>
  </div>;
}
