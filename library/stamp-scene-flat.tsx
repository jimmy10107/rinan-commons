import { StampArtwork, type StampDesign } from "./stamp-art";
import styles from "./reading-passport.module.css";

export function FlatStampScene({ design, saved }: { design: StampDesign; saved: boolean }) {
  return <div className={styles.flatScene} aria-hidden="true">
    <div className={styles.flatPaper}>
      <span className={styles.paperCaption}>READING JOURNEY</span>
      {saved ? <StampArtwork design={design} className={styles.flatImprint} /> : <span className={styles.blankImprint}>留給這段旅程</span>}
    </div>
    {!saved && <div className={styles.flatTool}><span /><i /></div>}
  </div>;
}
