"use client";

import { useEffect, useId, useRef, useState } from "react";
import { paperStocks } from "./botanical-config";
import { PaperTitleArtwork } from "./paper-title-art";
import { BotanicalArtwork } from "./botanical-art";
import { WoodblockArtwork } from "./woodblock-art";
import type { PassportLoan, PassportStamp, StampRequest, StampResult } from "./reading-passport";
import ui from "./botanical-ritual.module.css";
import styles from "./paper-title-ritual.module.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
type Props = {
  loan: PassportLoan;
  existing?: PassportStamp;
  claim: (request: StampRequest) => Promise<StampResult>;
  verify: (loanId: string, kind: "borrow") => Promise<PassportStamp | null>;
  preview: boolean;
  onDismiss: (saved?: PassportStamp) => void;
  onContinue?: (stamp: PassportStamp) => void;
};

export function PaperTitleRitual({ loan, existing, claim, verify, preview, onDismiss, onContinue }: Props) {
  const [paper, setPaper] = useState(existing?.paper ?? 0);
  const [result, setResult] = useState<PassportStamp | null>(existing ?? null);
  const [phase, setPhase] = useState<"ready" | "printing" | "saving" | "success" | "error" | "verifying">(existing ? "success" : "ready");
  const [feedback, setFeedback] = useState("");
  const [reduced, setReduced] = useState(true);
  const [simple, setSimple] = useState(false);
  const [imprinted, setImprinted] = useState(!!existing);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const live = useRef(true);
  const locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = useRef<((value: boolean) => void) | null>(null);
  const id = useId();
  const busy = phase === "printing" || phase === "saving" || phase === "verifying";
  const legacy = !!result && result.paper === undefined;
  const canContinue = !!result && !!onContinue && !!loan.returnedAt && !!loan.receivedAt && !loan.stamps.return;

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    live.current = true; document.body.style.overflow = "hidden";
    element.showModal(); close.current?.focus();
    return () => {
      live.current = false;
      if (timer.current) clearTimeout(timer.current);
      settle.current?.(false);
      element.close(); document.body.style.overflow = overflow;
    };
    // One mounted dialog belongs to this actual borrowing event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => { if (result && !existing) done.current?.focus({ preventScroll: true }); }, [result, existing]);

  function accept(stamp: PassportStamp, already = false) {
    if (stamp.loanId !== loan.id || stamp.kind !== "borrow" || (stamp.paper !== undefined && (!Number.isInteger(stamp.paper) || stamp.paper < 0 || stamp.paper > 5))) throw new Error("Invalid saved paper");
    setResult(stamp); setImprinted(true); setPaper(stamp.paper ?? 0); setPhase("success");
    setFeedback(preview ? "練習作品留在這一頁，重新整理會重置。" : already ? "為你保留原來存好的作品。" : "紙材和書名章，已收進護照。");
  }
  async function save() {
    setPhase("saving"); setFeedback("");
    try {
      const response = await claim({ loanId: loan.id, kind: "borrow", design: "rice", paper });
      if (live.current) accept(response.stamp, response.alreadyStamped);
    } catch { if (live.current) { setPhase("error"); setFeedback("書名章印好了，還沒確認存好。不用重蓋，再試一次就好。"); } }
  }
  async function press() {
    if (locked.current || result) return;
    locked.current = true;
    try {
      if (!imprinted) {
        setPhase("printing"); setFeedback("");
        const finished = reduced || simple ? true : await new Promise<boolean>(resolve => {
          settle.current = resolve;
          timer.current = setTimeout(() => { timer.current = null; settle.current = null; resolve(true); }, 850);
        });
        if (!finished || !live.current) return;
        setImprinted(true);
      }
      await save();
    } finally { locked.current = false; }
  }
  async function check() {
    if (locked.current || result) return;
    locked.current = true; setPhase("verifying");
    try {
      const found = await verify(loan.id, "borrow");
      if (!live.current) return;
      if (found) accept(found, true);
      else { setPhase("error"); setFeedback("還沒存好，按「再存一次」即可。"); }
    } catch { if (live.current) { setPhase("error"); setFeedback("暫時連不上。網路恢復後，再確認一次。"); } }
    finally { locked.current = false; }
  }

  function dismiss() { onDismiss(result ?? undefined); }

  return <dialog ref={dialog} className={ui.dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-book`} data-testid="paper-title-ritual" data-phase={phase} data-paper={paper}
    onCancel={event => { event.preventDefault(); dismiss(); }} onClose={event => { if (live.current && !event.currentTarget.open) dismiss(); }}
    onClick={event => { if (event.target !== event.currentTarget) return; const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss(); }}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), summary, [tabindex="0"]')].filter(node => node.offsetParent !== null);
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
    }}>
    <header className={ui.header}><span className={ui.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span><h2 className={ui.modalTitle} id={`${id}-title`}>{result ? legacy ? "閱讀印記" : "書名章已收藏" : "選一張紙"}</h2><button ref={close} type="button" className={ui.close} aria-label="關閉蓋章視窗" onClick={dismiss}>×</button></header>
    <p className={ui.srOnly} id={`${id}-book`}>{loan.title}</p>
    {preview && <p className={ui.previewNotice}>練習作品，重新整理後會重置。</p>}
    <div className={ui.layout}>
      <div className={ui.visual}><div className={styles.paperScene} data-printing={phase === "printing" && !reduced && !simple}>
        {legacy ? result!.recipe ? <BotanicalArtwork recipe={result!.recipe} label="原來收藏的植物章" /> : <WoodblockArtwork design={result!.design} label="原來收藏的紀念章" /> : <PaperTitleArtwork paper={paper} title={loan.title} borrowedAt={loan.borrowedAt} pressed={phase !== "printing"} />}
        {phase === "printing" && !reduced && !simple && <div className={styles.stampBlock} aria-hidden="true"><i /><span>書名章</span></div>}
        {!result && phase === "ready" && <span className={styles.previewLabel}>書名章預覽</span>}
      </div></div>
      <div className={ui.tools}>
        {!result && <fieldset className={ui.options} disabled={busy || imprinted}><legend className={ui.srOnly}>選一張喜歡的紙</legend><div className={styles.papers}>{paperStocks.map(item => <button key={item.id} type="button" data-testid={`paper-${item.id}`} aria-pressed={paper === item.id} disabled={busy || imprinted} onClick={() => { setPaper(item.id); setFeedback(""); }}><span className={styles.swatch} aria-hidden="true"><PaperTitleArtwork paper={item.id} title={loan.title} borrowedAt={loan.borrowedAt} pressed={false} texture={false} /></span><strong>{item.name}</strong>{paper === item.id && <i aria-hidden="true">✓</i>}</button>)}</div></fieldset>}
        {result && <div className={styles.nextChapter}><p>{loan.stamps.return ? "這是相遇時，留下的第一層。" : canContinue ? "書已點收，可以在這張紙上添色。" : "工作人員收到書後，就能繼續這張作品。"}</p></div>}
        <p className={phase === "error" ? `${ui.feedback} ${ui.error}` : ui.srOnly} role={phase === "error" ? "alert" : "status"} id={`${id}-status`}>{phase === "printing" ? "輕輕壓下，留下書名…" : phase === "saving" ? "正在收進護照…" : phase === "verifying" ? "正在確認…" : feedback}</p>
        <div className={ui.actions}>{result ? <button ref={done} type="button" className={ui.primary} onClick={() => canContinue ? onContinue?.(result) : dismiss()}>{canContinue ? "繼續，套印植物與風景" : existing ? "回到閱讀作品" : "查看我的作品"} <span aria-hidden="true">→</span></button> : <button type="button" className={ui.primary} data-testid="paper-stamp" disabled={busy} aria-describedby={`${id}-status`} onClick={() => void press()}>{phase === "printing" ? "正在蓋書名章…" : phase === "saving" ? "正在收進護照…" : phase === "verifying" ? "正在確認…" : imprinted ? "再存一次" : "蓋上書名章"}<span aria-hidden="true">↓</span></button>}{phase === "error" && <button type="button" className={ui.secondary} onClick={() => void check()}>確認是否已收好</button>}</div>
        {!result && <details className={ui.help}><summary>還書後，會怎麼繼續？</summary><p>工作人員點收後，就能在這張紙上套印植物與風景。現在關閉也可以，稍後再蓋。</p>{!reduced && <button type="button" aria-pressed={simple} disabled={busy} onClick={() => setSimple(value => !value)}>{simple ? "開啟壓印動態" : "減少動態效果"}</button>}</details>}
      </div>
    </div>
  </dialog>;
}
