import type { Metadata } from "next";
import release from "../../library/public-release.json";
import styles from "./notice.module.css";
import { StaffHandoff } from "./staff-handoff";
import { readBookMetadata } from "../../library/book-categories";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "稻站書架｜借閱服務",
  description: release.borrowingEnabled
    ? "登入稻站會員，選好手上的書、確認借期，完成借閱。還書請面交日南稻站工作人員，點收後更新紀錄。"
    : "稻站書架持續開放瀏覽，線上借閱服務的開放時間將另行公告。",
  robots: { index: false, follow: false },
};

export default async function LibraryPage() {
  if (release.borrowingEnabled) {
    const { LibraryReader } = await import("../../library/reader");
    return <LibraryReader bookMetadata={readBookMetadata()} />;
  }

  return (
    <div className={styles.page} id="top">
      <a href="#content" className={styles.skip}>跳至主要內容</a>
      <header className={styles.header}>
        <a className={styles.brand} href={`${basePath}/books/index.html`} aria-label="稻站書架">
          <strong>日南稻站</strong>
          <span lang="en">RINAN COMMONS</span>
        </a>
        <span className={styles.sectionName}>稻站書架</span>
      </header>
      <main className={styles.content} id="content">
        <StaffHandoff />
        <p className={styles.eyebrow}>先找一本，想讀的書。</p>
        <h1>借閱服務<br className={styles.mobileBreak} />尚未開放</h1>
        <p className={styles.intro}>
          書架持續開放瀏覽，歡迎看看書籍與介紹。<br />
          線上借閱的開放時間，將另行公告。
        </p>
        <nav className={styles.actions} aria-label="接著逛逛">
          <a className={styles.primary} href={`${basePath}/books/index.html`}>
            繼續逛書架
            <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="16" height="16">
              <path d="M3 8h10m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <a className={styles.secondary} href={`${basePath}/`}>回到官網</a>
        </nav>
        <p className={styles.returnNote}>
          已有借閱需要歸還，請將書籍面交稻站工作人員。<br />
          <a href={`${basePath}/visit/`}>查看到訪資訊</a>
        </p>
      </main>
      <footer className={styles.footer}>
        <p>在往返之間，認識日南。</p>
        <div>
          <small>© 2026 日南稻站 Rinan Commons</small>
          <a href={`${basePath}/copyright/`}>版權聲明</a>
        </div>
      </footer>
    </div>
  );
}
