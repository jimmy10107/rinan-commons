"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { BotanicalArtwork } from "./botanical-art";
import { BotanicalWorkbench } from "./botanical-workbench";
import { botanicalPlants, botanicalPalettes, botanicalLayouts, botanicalPatterns, defaultBotanicalRecipe, isBotanicalRecipe, botanicalRecipeName, type BotanicalRecipe } from "./botanical-config";
import { printInks, WoodblockArtwork, printDesigns, type InkId } from "./woodblock-art";
import type { PassportLoan, PassportStamp, StampKind, StampRequest, StampResult } from "./reading-passport";
import styles from "./botanical-ritual.module.css";

type Step = "plant" | "palette" | "print";
export type BotanicalDraft = { recipe: BotanicalRecipe; printed: InkId[]; step: Step };
type Selection = { loan: PassportLoan; kind: StampKind; existing?: PassportStamp };
type Props = {
  selection: Selection;
  claim: (request: StampRequest) => Promise<StampResult>;
  verify: (loanId: string, kind: StampKind) => Promise<PassportStamp | null>;
  onDismiss: () => void;
  returnFocus: () => void;
  preview: boolean;
  initialDraft?: BotanicalDraft;
  onDraftChange: (draft: BotanicalDraft | null) => void;
};
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const inks = printInks.map(item => item.id);
const passNames = ["染上底色", "壓上植物", "添一層色", "留下紋理"];
const passLabels = ["底色", "植物", "色韻", "細脈"];
const date = (value: string | null) => value ? new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value)) : "日期待確認";

function Arrow() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function Check() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>; }

export function BotanicalRitual({ selection, claim, verify, onDismiss, returnFocus, preview, initialDraft, onDraftChange }: Props) {
  const [recipe, setRecipe] = useState<BotanicalRecipe>(selection.existing?.recipe ?? initialDraft?.recipe ?? { ...defaultBotanicalRecipe });
  const [step, setStep] = useState<Step>(selection.existing ? "print" : initialDraft?.step ?? "plant");
  const [printed, setPrinted] = useState<InkId[]>(selection.existing ? inks : initialDraft?.printed ?? []);
  const [phase, setPhase] = useState<"ready" | "printing" | "saving" | "success" | "error" | "verifying">(selection.existing ? "success" : "ready");
  const [result, setResult] = useState<PassportStamp | null>(selection.existing ?? null);
  const [feedback, setFeedback] = useState("");
  const [pressId, setPressId] = useState(0);
  const [reduce, setReduce] = useState(true);
  const [simple, setSimple] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const live = useRef(true);
  const locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settle = useRef<((finished: boolean) => void) | null>(null);
  const previousStep = useRef(step);
  const id = useId();
  const palette = botanicalPalettes[recipe.palette];
  const activeInk = inks.find(ink => !printed.includes(ink)) ?? "key";
  const pass = Math.min(printed.length, 3);
  const busy = phase === "printing" || phase === "saving" || phase === "verifying";
  const legacyResult = !!result && !result.recipe;
  const paper = result?.paper ?? selection.loan.stamps.borrow?.paper ?? 0;
  const sheetProps = result && result.paper === undefined ? {} : { paper, title: selection.loan.title, borrowedAt: selection.loan.borrowedAt };

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    live.current = true; document.body.style.overflow = "hidden";
    element.showModal(); close.current?.focus();
    return () => {
      live.current = false;
      if (timer.current) clearTimeout(timer.current);
      settle.current?.(false);
      element.close(); document.body.style.overflow = overflow; returnFocus();
    };
    // One dialog belongs to one real loan event; its caller manages focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step; dialog.current?.scrollTo({ top: 0 }); title.current?.focus({ preventScroll: true });
    }
  }, [step]);
  useEffect(() => {
    onDraftChange(result ? null : { recipe, printed, step });
    // Drafts stay inside this member's mounted passport, never in browser storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipe, printed, step, result]);
  useEffect(() => { if (result && !selection.existing) done.current?.focus({ preventScroll: true }); }, [result, selection.existing]);

  function accept(stamp: PassportStamp, already = false) {
    if (stamp.loanId !== selection.loan.id || stamp.kind !== selection.kind || (stamp.recipe !== undefined && !isBotanicalRecipe(stamp.recipe))) throw new Error("Invalid saved print");
    setResult(stamp);
    if (stamp.recipe) setRecipe(stamp.recipe);
    setPrinted(inks); setPhase("success");
    setFeedback(preview ? "練習章留在這一頁，重新整理後會重置。" : already ? "這枚章已經收好了，為你保留原來的作品。" : "已收進你的閱讀護照。");
  }
  async function save() {
    setPhase("saving"); setFeedback("");
    try {
      const response = await claim({ loanId: selection.loan.id, kind: selection.kind, design: "rice", recipe: { ...recipe } });
      if (!live.current) return;
      accept(response.stamp, response.alreadyStamped);
    } catch { if (live.current) { setPhase("error"); setFeedback("章印好了，還沒確認存好。顏色都保留著。 "); } }
  }
  function impression() {
    if (reduce || simple) return Promise.resolve(true);
    return new Promise<boolean>(resolve => {
      settle.current = resolve;
      timer.current = setTimeout(() => { timer.current = null; settle.current = null; resolve(true); }, 1000);
    });
  }
  async function press() {
    if (locked.current || result || step !== "print") return;
    locked.current = true;
    try {
      if (printed.length === 4) { await save(); return; }
      setPhase("printing"); setFeedback(""); setPressId(value => value + 1);
      const finished = await impression();
      if (!finished || !live.current) return;
      const next = [...printed, activeInk];
      setPrinted(next);
      if (next.length < 4) { setPhase("ready"); setFeedback(`第 ${next.length} 色印好了。`); }
      else await save();
    } finally { locked.current = false; }
  }
  async function check() {
    if (locked.current || result) return;
    locked.current = true; setPhase("verifying");
    try {
      const found = await verify(selection.loan.id, selection.kind);
      if (!live.current) return;
      if (found) accept(found, true);
      else { setPhase("error"); setFeedback("還沒存好。按「再存一次」就好，不用重印。"); }
    } catch { if (live.current) { setPhase("error"); setFeedback("暫時連不上。網路恢復後，再確認一次。"); } }
    finally { locked.current = false; }
  }
  function reset() {
    if (locked.current || result) return;
    setPrinted([]); setStep("plant"); setPhase("ready"); setFeedback("");
  }
  function randomRecipe() {
    const values = new Uint32Array(4); crypto.getRandomValues(values);
    setRecipe({ version: 1, plant: values[0] % 6, palette: values[1] % 6, layout: values[2] % 6, pattern: values[3] % 6 });
    setFeedback("幫你配好了，也可以再調整。");
  }
  const heading = result ? "這張作品，完成了。" : step === "plant" ? "書回來了，添一株植物。" : step === "palette" ? "為這段閱讀，配上顏色。" : "一色一色，留下風景。";
  const savedName = legacyResult ? printDesigns.find(item => item.id === result!.design)?.name : botanicalRecipeName(recipe);
  const status = phase === "printing" ? `${passNames[pass]}…` : phase === "saving" ? "正在收進護照…" : phase === "verifying" ? "正在確認…" : feedback;

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`} data-testid="print-ritual" data-step={step} data-phase={phase} data-printed-count={printed.length}
    onCancel={event => { event.preventDefault(); onDismiss(); }} onClose={event => { if (!event.currentTarget.open) onDismiss(); }}
    onClick={event => { if (event.target !== event.currentTarget) return; const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onDismiss(); }}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), summary, a[href], input:not(:disabled), [tabindex="0"]')].filter(node => node.offsetParent !== null);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <header className={styles.header}>
      <span className={styles.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span>
      <span className={styles.studioName}>回到同一張紙，繼續套色</span>
      <button ref={close} type="button" className={styles.close} aria-label="關閉蓋章視窗" onClick={onDismiss}>×</button>
    </header>
    <div className={styles.intro}>
      <p className={styles.event}>{preview ? "練習章" : selection.kind === "return" ? "還書紀念章" : "借書紀念章"}{result && <span><Check /> 已收藏</span>}</p>
      <h2 ref={title} tabIndex={-1} id={`${id}-title`}>{heading}</h2>
      <p className={styles.book}>{selection.loan.title}</p>
    </div>
    {!result && <ol className={styles.steps} aria-label="製作自己的章">{(["plant", "palette", "print"] as Step[]).map((item, index) => <li key={item} aria-current={step === item ? "step" : undefined} data-complete={index < ["plant", "palette", "print"].indexOf(step)}><span aria-hidden="true">{index < ["plant", "palette", "print"].indexOf(step) ? <Check /> : index + 1}</span>{["選植物", "配顏色", "蓋章"][index]}</li>)}</ol>}
    <div className={styles.layout}>
      <div className={styles.visual}>
        {step === "print" ? legacyResult ? <div className={styles.proof}><WoodblockArtwork design={result!.design} label={savedName} /></div> : <BotanicalWorkbench recipe={recipe} {...sheetProps} printed={printed} activeInk={activeInk} pressId={pressId} reducedMotion={reduce || simple} printing={phase === "printing"} saved={!!result} onPrint={!result && printed.length < 4 ? () => void press() : undefined} /> : <div className={styles.proof} data-testid="botanical-proof"><BotanicalArtwork recipe={recipe} {...sheetProps} label={`${botanicalRecipeName(recipe)}的完成預覽`} /><span>原來的紙，新的風景</span></div>}
        {(step !== "print" || result) && <p className={styles.artName}>{savedName}{!legacyResult && <small>{botanicalPlants[recipe.plant].note}</small>}</p>}
      </div>
      <div className={styles.tools}>
        {!result && step === "plant" && <fieldset className={styles.options}><legend>喜歡哪一株？</legend><div className={styles.plants}>{botanicalPlants.map(plant => <button type="button" key={plant.id} data-testid={`plant-${plant.id}`} aria-pressed={recipe.plant === plant.id} onClick={() => { setRecipe(value => ({ ...value, plant: plant.id })); setFeedback(""); }}><BotanicalArtwork recipe={{ ...recipe, plant: plant.id }} texture={false} /><span>{plant.name}</span>{recipe.plant === plant.id && <i><Check /></i>}</button>)}</div></fieldset>}
        {!result && step === "palette" && <>
          <fieldset className={styles.options}><legend>哪一組顏色，像今天的你？</legend><div className={styles.palettes}>{botanicalPalettes.map(item => <button type="button" key={item.id} data-testid={`palette-${item.id}`} aria-pressed={recipe.palette === item.id} onClick={() => { setRecipe(value => ({ ...value, palette: item.id })); setFeedback(""); }}><span className={styles.swatches} aria-hidden="true">{item.colors.map((color, index) => <i key={index} style={{ backgroundColor: color }} />)}</span><span>{item.name}</span>{recipe.palette === item.id && <Check />}</button>)}</div></fieldset>
          <details className={styles.adjust}><summary>再調整一下 <span>構圖・風景</span></summary>
            <fieldset className={styles.options}><legend>植物怎麼排列？</legend><div className={styles.miniOptions}>{botanicalLayouts.map(item => <button type="button" key={item.id} data-testid={`layout-${item.id}`} aria-pressed={recipe.layout === item.id} onClick={() => setRecipe(value => ({ ...value, layout: item.id }))}><BotanicalArtwork recipe={{ ...recipe, layout: item.id }} texture={false} /><span>{item.name}</span></button>)}</div></fieldset>
            <fieldset className={styles.options}><legend>想留下哪一片風景？</legend><div className={styles.miniOptions}>{botanicalPatterns.map(item => <button type="button" key={item.id} data-testid={`pattern-${item.id}`} aria-pressed={recipe.pattern === item.id} onClick={() => setRecipe(value => ({ ...value, pattern: item.id }))}><BotanicalArtwork recipe={{ ...recipe, pattern: item.id }} texture={false} /><span>{item.name}</span></button>)}</div></fieldset>
            <p className={styles.combinations}>6 種植物 × 配色 × 構圖 × 風景，共 1,296 種套色；搭配借書時的紙材，能留下 7,776 種作品。</p>
          </details>
        </>}
        {!result && step === "print" && <div className={styles.printingGuide}>
          <h3>{printed.length === 4 ? "四層顏色，印好了。" : `第 ${printed.length + 1} 色・${passNames[pass]}`}</h3>
          <ol className={styles.layers} aria-label={`已印 ${printed.length} 色，共 4 色`}>{inks.map((ink, index) => <li key={ink} data-done={printed.includes(ink)} aria-current={ink === activeInk && printed.length < 4 ? "step" : undefined}><span style={{ "--dye": palette.colors[index] } as CSSProperties}>{printed.includes(ink) ? <Check /> : index + 1}</span><small>{passLabels[index]}</small></li>)}</ol>
          <p>按一下，印一色。</p>
        </div>}
        {result && <div className={styles.complete}>
          <span className={styles.savedMark} aria-hidden="true"><Check /></span><h3>從書名到風景，一段往返留好了。</h3>
          <dl><div><dt>{selection.kind === "return" ? "還書點收" : "借書完成"}</dt><dd>{date(result.eventAt)}</dd></div><div><dt>套色完成</dt><dd>{date(result.stampedAt)}</dd></div></dl>
          <details className={styles.record}><summary>看看這枚章</summary><p>{savedName}</p>{result.recipe && <p>{botanicalLayouts[result.recipe.layout].name}・{botanicalPatterns[result.recipe.pattern].name}</p>}<p>這枚章對應這一次{selection.kind === "return" ? "還書點收" : "借書"}。</p></details>
        </div>}
        <p className={`${styles.feedback} ${phase === "error" ? styles.error : ""}`} role={phase === "error" ? "alert" : "status"} aria-live="polite" id={`${id}-status`}>{status}</p>
        <div className={styles.actions}>
          {result ? <button ref={done} type="button" className={styles.primary} onClick={onDismiss}>收好，回到我的護照 <Arrow /></button> : step !== "print" ? <button type="button" className={styles.primary} data-testid="botanical-next" onClick={() => { setStep(step === "plant" ? "palette" : "print"); setFeedback(""); }}>{step === "plant" ? "選好了，配顏色" : "配好了，開始蓋章"}<Arrow /></button> : <button type="button" className={styles.primary} data-testid="print-next" disabled={busy} onClick={() => void press()} aria-describedby={`${id}-status`}>{phase === "printing" ? "輕輕壓印…" : phase === "saving" ? "正在收進護照…" : phase === "verifying" ? "正在確認…" : printed.length === 4 ? "再存一次" : <><span className={styles.dyeDot} style={{ backgroundColor: palette.colors[pass] }} />蓋第 {printed.length + 1} 色 <span className={styles.passCount}>{printed.length + 1} / 4</span></>}</button>}
          {!result && phase === "error" && <button type="button" className={styles.secondary} onClick={() => void check()}>確認是否已收好</button>}
        </div>
        {!result && <div className={styles.secondaryActions}>
          {step === "plant" && <button type="button" onClick={randomRecipe}>幫我配一枚 ↻</button>}
          {step === "palette" && <button type="button" onClick={() => setStep("plant")}>← 換植物</button>}
          {step === "print" && printed.length === 0 && <button type="button" onClick={() => setStep("palette")} disabled={busy}>← 調整顏色</button>}
          {step === "print" && printed.length > 0 && printed.length < 4 && <button type="button" onClick={reset} disabled={busy}>重新設計</button>}
          <button type="button" onClick={onDismiss}>{printed.length > 0 ? "先收起" : "下次再蓋"}</button>
        </div>}
        {!result && step === "print" && <details className={styles.help}><summary>小提醒與動態設定</summary><p>四色完成後，才會收進護照。蓋章不會改變借還書紀錄。</p><p>先收起後，留在這一頁就能繼續；重新整理會從新紙開始。</p>{!reduce && <button type="button" aria-pressed={simple} disabled={busy} onClick={() => setSimple(value => !value)}>{simple ? "開啟壓印動態" : "減少動態效果"}</button>}{reduce && <p>已使用減少動態模式。</p>}</details>}
        {step !== "print" && <p className={styles.materialNote}>植物染意象・數位套色創作</p>}
      </div>
    </div>
  </dialog>;
}
