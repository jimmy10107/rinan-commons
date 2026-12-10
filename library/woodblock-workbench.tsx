"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { WoodblockArtwork, printDesigns, printInks, type InkId } from "./woodblock-art";
import type { StampDesign } from "./stamp-art";
import styles from "./woodblock-workbench.module.css";

export type WoodblockWorkbenchProps = {
  design: StampDesign;
  printed: InkId[];
  activeInk: InkId;
  pressId: number;
  reducedMotion: boolean;
  printing: boolean;
  onPrint?: () => void;
  saved?: boolean;
};

/** A visual press, not a persistence boundary. The parent owns the four passes
 * and commits the completed print through the existing authenticated stamp API. */
export function WoodblockWorkbench({ design, printed, activeInk, pressId, reducedMotion, printing, onPrint, saved = false }: WoodblockWorkbenchProps) {
  const stage = useRef<HTMLDivElement>(null);
  const lastPress = useRef(pressId);
  const inputs = useRef({ activeInk, design });
  inputs.current = { activeInk, design };
  const [animation, setAnimation] = useState<{ id: number; ink: InkId; design: StampDesign } | null>(null);
  const currentInk = printInks.find(ink => ink.id === activeInk) ?? printInks[0];
  const artworkName = printDesigns.find(item => item.id === design)?.name ?? "日南風景";
  const animationInk = printInks.find(ink => ink.id === animation?.ink) ?? currentInk;
  const complete = printed.length === printInks.length;
  const playing = animation !== null && !reducedMotion;

  useEffect(() => {
    if (reducedMotion) { lastPress.current = pressId; setAnimation(null); return; }
    if (pressId === lastPress.current) return;
    lastPress.current = pressId;
    // Snapshot this one press. Selecting the next ink is independent from the
    // animation timer: a parent's progress update must not cancel its cleanup.
    setAnimation({ id: pressId, ink: inputs.current.activeInk, design: inputs.current.design });
    const timer = window.setTimeout(() => setAnimation(null), 980);
    return () => window.clearTimeout(timer);
  }, [pressId, reducedMotion]);

  // No dragging gesture is required. A very small mouse-only change of light
  // and perspective makes the paper tangible without taking over touch scroll.
  function tilt(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || printing || playing || reducedMotion) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    event.currentTarget.style.setProperty("--paper-x", `${(-y * 2.6).toFixed(2)}deg`);
    event.currentTarget.style.setProperty("--paper-y", `${(x * 3.4).toFixed(2)}deg`);
  }
  function resetTilt() {
    stage.current?.style.setProperty("--paper-x", "0deg");
    stage.current?.style.setProperty("--paper-y", "0deg");
  }

  const style = { "--ink-color": currentInk.color, "--press-ink": animationInk.color } as CSSProperties;
  return <div className={styles.workbench} style={style} data-testid="woodblock-workbench" data-printing={printing} data-printed-count={printed.length} data-animation={playing ? "printing" : "idle"} data-complete={complete} data-reduced-motion={reducedMotion}>
    <div className={styles.deskHeader}>
      <span className={styles.workshop}>日南・套色工房</span>
      <span className={styles.aligned}><span aria-hidden="true">⌜</span>紙張已對齊</span>
    </div>
    <div ref={stage} className={styles.stage} onPointerMove={tilt} onPointerLeave={resetTilt}>
      <span className={styles.grain} aria-hidden="true" />
      <div className={styles.registration} aria-hidden="true"><i /><i /><i /><i /></div>
      <span className={styles.sideLabel} aria-hidden="true">RINAN · HAND PRINTED</span>
      <div className={styles.paperMount}>
        <div className={styles.paper}>
          <div className={styles.printedArt} data-testid="woodblock-paper" data-design={design} aria-label={`${artworkName}，已印上 ${printed.length} 種顏色`}>
            <WoodblockArtwork design={design} printed={printed} className={styles.artwork} label={`${artworkName}套色版畫`} />
          </div>
          {!complete && !printed.includes(activeInk) && <div className={styles.ghost} data-hidden-on-print={playing} aria-hidden="true"><WoodblockArtwork design={design} printed={[activeInk]} transparentPaper texture={false} className={styles.artwork} /></div>}
          {onPrint && !complete && <button type="button" className={styles.pressSurface} aria-label={`輕按紙張，印上${currentInk.name}`} disabled={printing || playing || saved} onClick={onPrint}><span className={styles.screenReader}>印上{currentInk.name}</span></button>}
          <span className={styles.paperCurl} aria-hidden="true" />
        </div>
        {playing && animation && <div className={styles.pressAssembly} key={animation.id} aria-hidden="true">
          <div className={styles.block}>
            <span className={styles.blockCorner}>色版 {String(printInks.findIndex(ink => ink.id === animation.ink) + 1).padStart(2, "0")}</span>
            <WoodblockArtwork design={animation.design} printed={[animation.ink]} transparentPaper texture={false} className={styles.blockArtwork} />
            <span className={styles.blockInk} />
          </div>
          <div className={styles.baren}><span /><i /></div>
        </div>}
      </div>
      <div className={styles.inkTrays} aria-hidden="true">{printInks.map(ink => <span key={ink.id} className={styles.inkTray} data-selected={ink.id === activeInk && !complete} data-done={printed.includes(ink.id)} style={{ "--tray-color": ink.color } as CSSProperties}><i />{printed.includes(ink.id) && <b>✓</b>}</span>)}</div>
      <span className={styles.paperCount} aria-hidden="true"><b>{String(printed.length).padStart(2, "0")}</b><i>/</i>04</span>
      {complete && <span className={styles.completionLabel}>{saved ? "這張風景，收好了。" : "四種顏色，一張日南。"}</span>}
    </div>
    <div className={styles.deskFooter}>
      <span className={styles.currentInk}><i aria-hidden="true" />{complete ? "四版套色完成" : `第 ${printed.length + 1} 色・${currentInk.name}`}</span>
      <span>{printing ? "壓印、輕刷，讓顏色留下來…" : complete ? "讓這次閱讀，有自己的顏色。" : "淺色是這一版將印上的位置"}</span>
    </div>
  </div>;
}
