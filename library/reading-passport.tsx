"use client";

import { Component, lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { StampArtwork, stampDesigns, type StampDesign } from "./stamp-art";
import { FlatStampScene } from "./stamp-scene-flat";
import styles from "./reading-passport.module.css";

export type { StampDesign } from "./stamp-art";
export type StampKind = "borrow" | "return";
export type PassportStamp = { id: string; loanId: string; kind: StampKind; design: StampDesign; eventAt: string; stampedAt: string };
export type PassportLoan = {
  id: string; bookId: string; title: string; author: string; cover: string; contactCode: string;
  borrowedAt: string; dueAt: string; effectiveDueAt: string; returnedAt: string | null; receivedAt: string | null;
  renewal: "none" | "pending" | "completed"; overdue: boolean; eligibleKinds: StampKind[];
  stamps: { borrow: PassportStamp | null; return: PassportStamp | null };
};
export type PassportData = {
  schemaVersion: 1; generatedAt: string;
  summary: { borrowedBooks: number; borrowCount: number; openLoans: number; returnedLoans: number; receivedReturns: number; stampCount: number; borrowStamps: number; returnStamps: number; claimableStamps: number };
  loans: PassportLoan[]; stamps: PassportStamp[];
};
export type StampRequest = { loanId: string; kind: StampKind; design: StampDesign };
export type StampResult = { schemaVersion: 1; stamp: PassportStamp; alreadyStamped: boolean };
export type ReadingPassportProps = {
  load: (signal: AbortSignal) => Promise<PassportData>;
  stamp: (request: StampRequest) => Promise<StampResult>;
  onChanged?: () => void;
  revision?: number;
  preview?: boolean;
  initialLoanId?: string;
  onInitialLoanHandled?: () => void;
};

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const ThreeStampScene = lazy(() => import("./stamp-scene"));
const kindName = (kind: StampKind) => kind === "return" ? "歸還紀念章" : "借閱紀念章";
const date = (value: string | null | undefined) => {
  if (!value || !Number.isFinite(Date.parse(value))) return "日期待確認";
  return new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
};
const coverUrl = (cover: string) => /^\/books\/assets\/covers\/[A-Za-z0-9_.-]+\.(?:webp|png|jpg|jpeg)$/.test(cover) ? basePath + cover : null;

function BookSymbol() { return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 7C9 5 13 6 16 8C19 6 23 5 27 7V26C23 24 19 25 16 27C13 25 9 24 5 26V7Z" stroke="currentColor" strokeWidth="1.6" /><path d="M16 8V27M9 11L12 12M20 12L23 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>; }
function LockSymbol() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="4" y="8" width="12" height="9" rx="3" stroke="currentColor" strokeWidth="1.4" /><path d="M7 8V6A3 3 0 0 1 13 6V8M10 11V14" stroke="currentColor" strokeWidth="1.4" /></svg>; }
function NextSymbol() { return <svg className={styles.nextSymbol} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10H16M11 5L16 10L11 15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>; }

function mergeStamp(data: PassportData, stamp: PassportStamp): PassportData {
  const stamps = [...data.stamps.filter(item => item.id !== stamp.id), stamp];
  const loans = data.loans.map(loan => loan.id !== stamp.loanId ? loan : {
    ...loan, eligibleKinds: loan.eligibleKinds.filter(kind => kind !== stamp.kind), stamps: { ...loan.stamps, [stamp.kind]: stamp },
  });
  return { ...data, loans, stamps, summary: { ...data.summary, stampCount: stamps.length,
    borrowStamps: stamps.filter(item => item.kind === "borrow").length,
    returnStamps: stamps.filter(item => item.kind === "return").length,
    claimableStamps: loans.reduce((total, loan) => total + loan.eligibleKinds.length, 0),
  } };
}

type Selection = { loan: PassportLoan; kind: StampKind; trigger: HTMLElement | null };
type Page = "ready" | "collection" | "journey";

export function ReadingPassport({ load, stamp, onChanged, revision = 0, preview = false, initialLoanId, onInitialLoanHandled }: ReadingPassportProps) {
  const [data, setData] = useState<PassportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState<Page>("ready");
  const [limit, setLimit] = useState(6);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  const pendingRef = useRef(false);
  const generation = useRef(0);
  const controllers = useRef(new Set<AbortController>());
  const initialHandled = useRef<string | null>(null);
  const id = useId();

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; for (const controller of controllers.current) controller.abort(); }; }, []);

  const reload = useCallback(async (externalSignal?: AbortSignal) => {
    const controller = new AbortController();
    controllers.current.add(controller);
    const abort = () => controller.abort();
    externalSignal?.addEventListener("abort", abort, { once: true });
    if (externalSignal?.aborted) controller.abort();
    const version = ++generation.current;
    if (mounted.current) setLoading(true);
    try {
      const next = await load(controller.signal);
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (mounted.current && generation.current === version) { setData(next); setError(""); }
      return next;
    } finally {
      controllers.current.delete(controller); externalSignal?.removeEventListener("abort", abort);
      if (mounted.current && generation.current === version) setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal).catch(() => { if (!controller.signal.aborted && mounted.current) setError("護照暫時打不開。請確認網路，再試一次。"); });
    return () => controller.abort();
  }, [reload, revision]);

  useEffect(() => {
    if (!initialLoanId) { initialHandled.current = null; return; }
    if (!data || initialHandled.current === initialLoanId) return;
    const loan = data.loans.find(item => item.id === initialLoanId);
    if (!loan) return;
    initialHandled.current = initialLoanId;
    if (loan.eligibleKinds.length) setSelection({ loan, kind: loan.eligibleKinds[0], trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null });
    else { setPage("collection"); setNotice("這本書的紀念章已經在護照裡了。"); }
    onInitialLoanHandled?.();
  }, [data, initialLoanId, onInitialLoanHandled]);

  const opportunities = useMemo(() => data?.loans.flatMap(loan => loan.eligibleKinds.map(kind => ({ loan, kind }))) ?? [], [data]);
  const collection = useMemo(() => [...(data?.stamps ?? [])].sort((a, b) => Date.parse(b.stampedAt) - Date.parse(a.stampedAt)), [data]);
  const journey = useMemo(() => (data?.loans ?? []).flatMap(loan => [
    { key: loan.id + ":borrow", loan, at: loan.borrowedAt, text: "借出一本書", kind: "borrow" as const },
    ...(loan.returnedAt ? [{ key: loan.id + ":return", loan, at: loan.receivedAt ?? loan.returnedAt, text: loan.receivedAt ? "完成歸還點收" : "留下歸還紀錄", kind: "return" as const }] : []),
  ]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), [data]);

  async function refresh() {
    try { await reload(); setNotice("閱讀護照已更新。"); } catch { if (mounted.current) setError("暫時無法更新，先為你保留目前的護照。"); }
  }

  async function claim(request: StampRequest) {
    if (pendingRef.current) throw new Error("上一枚章還在確認中，請稍等一下。");
    pendingRef.current = true; setPending(true);
    try {
      const result = await stamp(request);
      if (result.stamp.loanId !== request.loanId || result.stamp.kind !== request.kind || !stampDesigns.some(item => item.id === result.stamp.design)) throw new Error("還沒確認好這枚章，請更新護照查看。");
      // No optimistic collection: this path runs only after the authenticated
      // POST returns its persisted, possibly already-existing stamp.
      ++generation.current;
      if (mounted.current) {
        setData(previous => previous ? mergeStamp(previous, result.stamp) : previous);
        setNotice(preview ? "練習章收好了，重新整理後會重置。" : result.alreadyStamped ? "這枚章已經收在你的護照裡。" : "新的一枚紀念章，收好了。");
        void reload().catch(() => { if (mounted.current) setError("章已收好。其他旅程資料暫時無法更新，稍後可以再試一次。"); });
        onChanged?.();
      }
      return result;
    } finally {
      pendingRef.current = false;
      if (mounted.current) setPending(false);
    }
  }

  async function verify(loanId: string, kind: StampKind) {
    const next = await reload();
    return next.stamps.find(item => item.loanId === loanId && item.kind === kind) ?? null;
  }

  function choosePage(next: Page) { setPage(next); setLimit(6); }
  const pages: { value: Page; label: string; count: number }[] = [
    { value: "ready", label: "可以蓋章", count: opportunities.length },
    { value: "collection", label: "收藏章", count: collection.length },
    { value: "journey", label: "閱讀旅程", count: data?.summary.borrowCount ?? 0 },
  ];

  return <section className={styles.passport} aria-labelledby={`${id}-title`}>
    <header className={styles.cover}>
      <div className={styles.coverTop}>
        <span className={styles.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span>
        <span className={styles.privacy}><LockSymbol />只屬於你的紀錄</span>
      </div>
      <div className={styles.coverTitle}><p className={styles.eyebrow}>RINAN READING JOURNAL</p><h2 ref={heading} tabIndex={-1} id={`${id}-title`}>我的閱讀護照</h2><p>每一次借書，都是新的出發。</p></div>
      <span className={styles.coverLines} aria-hidden="true" />
      <dl className={styles.stats}>
        <div><dt>借過幾本</dt><dd>{data ? data.summary.borrowedBooks : "—"}<small>本</small></dd></div>
        <div><dt>點收歸還</dt><dd>{data ? data.summary.receivedReturns : "—"}<small>次</small></dd></div>
        <div><dt>收藏紀念章</dt><dd>{data ? data.summary.stampCount : "—"}<small>枚</small></dd></div>
      </dl>
      <p className={styles.brandLine}>在往返之間，認識日南。</p>
    </header>

    {preview && <p className={styles.preview}>這是練習護照，選一枚章試試看。練習章只留在這一頁，重新整理後會重置。</p>}
    <div className={styles.toolbar}>
      <div className={styles.pageTabs} role="tablist" aria-label="閱讀護照分頁">
        {pages.map((item, index) => <button key={item.value} type="button" id={`${id}-${item.value}-tab`} role="tab" aria-selected={page === item.value} aria-controls={`${id}-page`} tabIndex={page === item.value ? 0 : -1} onClick={() => choosePage(item.value)} onKeyDown={event => {
          let target = index;
          if (event.key === "ArrowRight") target = (index + 1) % pages.length;
          else if (event.key === "ArrowLeft") target = (index + pages.length - 1) % pages.length;
          else if (event.key === "Home") target = 0;
          else if (event.key === "End") target = pages.length - 1;
          else return;
          event.preventDefault(); choosePage(pages[target].value); document.getElementById(`${id}-${pages[target].value}-tab`)?.focus();
        }}>{item.label}<span>{item.count}</span></button>)}
      </div>
      <button type="button" className={styles.refresh} onClick={() => void refresh()} disabled={loading || pending} aria-label="更新閱讀護照">{loading ? "更新中…" : "更新"}</button>
    </div>
    <p role="status" aria-live="polite" className={styles.liveNotice}>{notice}</p>
    {error && <div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={() => void refresh()} disabled={loading}>再試一次</button></div>}
    {loading && !data && <div className={styles.empty} role="status"><BookSymbol /><h3>正在翻開你的閱讀護照…</h3><p>借閱紀錄和紀念章，一起收在這裡。</p></div>}

    {data && <div className={styles.page} id={`${id}-page`} role="tabpanel" aria-labelledby={`${id}-${page}-tab`} tabIndex={0}>
      {page === "ready" && <>
        <div className={styles.pageHeading}><div><span className={styles.chapter}>01 / 一枚小小的紀念</span><h3>{opportunities.length ? "為這段旅程，蓋一枚章。" : "下一段旅程，慢慢來。"}</h3></div><span className={styles.pageNumber}>01</span></div>
        <p className={styles.intro}>選一個喜歡的章樣，親手按印。現在蓋，或下次再來都可以。</p>
        {opportunities.length ? <div className={styles.opportunities}>{opportunities.slice(0, limit).map(({ loan, kind }) => <article className={styles.opportunity} key={loan.id + kind}>
          <div className={styles.bookCover}>{coverUrl(loan.cover) ? <img src={coverUrl(loan.cover)!} alt="" width={60} height={84} loading="lazy" /> : <BookSymbol />}</div>
          <div className={styles.bookCopy}><span className={styles.kind}>{kindName(kind)}</span><h4>{loan.title}</h4><p>{date(kind === "return" ? loan.receivedAt : loan.borrowedAt)}{kind === "return" ? " 完成點收" : " 借出"}</p></div>
          <button type="button" className={styles.claim} disabled={pending} onClick={event => setSelection({ loan, kind, trigger: event.currentTarget })} aria-label={`${loan.title}，蓋${kindName(kind)}`}>自己蓋章<NextSymbol /></button>
        </article>)}</div> : <div className={styles.empty}><BookSymbol /><h4>{data.loans.length ? "這一頁的章，都收好了。" : "從第一本喜歡的書開始。"}</h4><p>{data.loans.length ? "可以翻翻收藏章，看看自己的閱讀旅程。" : "到「找書借書」選一本，借好後就能來蓋章。"}</p>{data.loans.length > 0 && <button type="button" className={styles.secondary} onClick={() => choosePage("collection")}>看看收藏章</button>}</div>}
        {opportunities.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>還有 {opportunities.length - limit} 枚可以蓋，繼續看</button>}
        <p className={styles.pageNote}>把書交給工作人員，等他確認收到，就能領取歸還紀念章。</p>
      </>}

      {page === "collection" && <>
        <div className={styles.pageHeading}><div><span className={styles.chapter}>02 / 留在書頁上的足跡</span><h3>這些章，都是你的。</h3></div><span className={styles.pageNumber}>02</span></div>
        {collection.length ? <div className={styles.collection}>{collection.slice(0, limit).map((item, index) => {
          const loan = data.loans.find(value => value.id === item.loanId);
          return <article key={item.id} className={styles.collectedStamp}><StampArtwork design={item.design} className={styles.ink} style={{ transform: `rotate(${[-7, 4, -2, 6][index % 4]}deg)` }} /><span className={styles.kind}>{kindName(item.kind)}</span><h4>{loan?.title ?? "一段閱讀旅程"}</h4><p>{date(item.eventAt)} {item.kind === "return" ? "點收" : "借出"}</p><small>{stampDesigns.find(design => design.id === item.design)?.name}章 · {date(item.stampedAt)} 蓋下</small></article>;
        })}</div> : <div className={styles.empty}><StampArtwork design="rice" className={styles.emptyStamp} /><h4>留一個位置，給你的第一枚章。</h4><p>蓋下後，就會好好收在這一頁。</p>{opportunities.length > 0 && <button type="button" className={styles.secondary} onClick={() => choosePage("ready")}>選一枚來蓋</button>}</div>}
        {collection.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>再翻 {Math.min(6, collection.length - limit)} 枚章</button>}
      </>}

      {page === "journey" && <>
        <div className={styles.pageHeading}><div><span className={styles.chapter}>03 / 一本一本，慢慢走</span><h3>我的閱讀旅程</h3></div><span className={styles.pageNumber}>03</span></div>
        <p className={styles.intro}>這裡記下借書與歸還的足跡。閱讀到哪裡，由你自己決定。</p>
        {journey.length ? <ol className={styles.timeline}>{journey.slice(0, limit * 2).map(item => <li key={item.key}>
          <span className={`${styles.timelineDot} ${item.kind === "return" ? styles.returnDot : ""}`} aria-hidden="true">{item.kind === "return" ? "✓" : <BookSymbol />}</span>
          <div><time dateTime={item.at}>{date(item.at)}</time><span className={styles.timelineKind}>{item.text}</span><h4>{item.loan.title}</h4>
            {item.loan.stamps[item.kind] ? <p className={styles.collectedLabel}>已收下{kindName(item.kind)}</p> : item.loan.eligibleKinds.includes(item.kind) && <button type="button" className={styles.timelineClaim} disabled={pending} onClick={event => setSelection({ loan: item.loan, kind: item.kind, trigger: event.currentTarget })}>為這一刻蓋章 <NextSymbol /></button>}
          </div>
        </li>)}</ol> : <div className={styles.empty}><BookSymbol /><h4>第一頁，從你開始。</h4><p>借好第一本書，旅程就會出現在這裡。</p></div>}
        {journey.length > limit * 2 && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>看看更早的旅程</button>}
      </>}
    </div>}

    {selection && createPortal(<StampRitual selection={selection} claim={claim} verify={verify} preview={preview}
      onDismiss={() => setSelection(null)} returnFocus={() => { if (selection.trigger?.isConnected) selection.trigger.focus({ preventScroll: true }); else heading.current?.focus({ preventScroll: true }); }} />, document.body)}
  </section>;
}

function useReducedMotion() {
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(media.matches);
    update(); media.addEventListener("change", update); return () => media.removeEventListener("change", update);
  }, []);
  return reduce;
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function StampRitual({ selection, claim, verify, onDismiss, returnFocus, preview }: {
  selection: Selection; claim: (request: StampRequest) => Promise<StampResult>; verify: (loanId: string, kind: StampKind) => Promise<PassportStamp | null>;
  onDismiss: () => void; returnFocus: () => void; preview: boolean;
}) {
  const [design, setDesign] = useState<StampDesign>("rice");
  const [phase, setPhase] = useState<"ready" | "saving" | "success" | "error" | "verifying">("ready");
  const [result, setResult] = useState<PassportStamp | null>(null);
  const [feedback, setFeedback] = useState("");
  const [pressId, setPressId] = useState(0);
  const [simple, setSimple] = useState(false);
  const reduce = useReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const live = useRef(true);
  const locked = useRef(false);
  const id = useId();

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    live.current = true; document.body.style.overflow = "hidden";
    element.showModal(); close.current?.focus();
    return () => { live.current = false; element.close(); document.body.style.overflow = overflow; returnFocus(); };
    // The invoking element is captured for this one mounted ritual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function press() {
    if (locked.current || result) return;
    locked.current = true; setPhase("saving"); setFeedback(""); setPressId(value => value + 1);
    try {
      const response = await claim({ loanId: selection.loan.id, kind: selection.kind, design });
      if (!live.current) return;
      setResult(response.stamp); setDesign(response.stamp.design); setPhase("success");
      setFeedback(preview ? "練習章已蓋好，重新整理後會重置。" : response.alreadyStamped ? "這枚章已經收好了，原來選的章樣也留著。" : "這一刻，已經好好收進你的護照。");
    } catch {
      if (live.current) { setPhase("error"); setFeedback("這次還沒確認存好。先查查看，或再按一次都可以。"); }
    } finally { locked.current = false; }
  }

  async function check() {
    if (locked.current) return;
    locked.current = true; setPhase("verifying");
    try {
      const found = await verify(selection.loan.id, selection.kind);
      if (!live.current) return;
      if (found) { setResult(found); setDesign(found.design); setPhase("success"); setFeedback(preview ? "找到了，練習章留在這一頁，重新整理後會重置。" : "找到了，這枚章已經收在你的護照裡。"); }
      else { setPhase("error"); setFeedback("護照裡還沒有這枚章，可以再按一次。"); }
    } catch { if (live.current) { setPhase("error"); setFeedback("現在還無法確認。請檢查網路，稍後再查查看。"); } }
    finally { locked.current = false; }
  }

  const busy = phase === "saving" || phase === "verifying";
  const flat = <FlatStampScene design={design} saved={!!result} />;
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`} onCancel={event => { event.preventDefault(); onDismiss(); }}
    onClose={event => { if (!event.currentTarget.open) onDismiss(); }} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onDismiss();
    }} onKeyDown={event => {
      if (event.key !== "Tab") return;
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(button => button.offsetParent !== null);
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <div className={styles.ritualHeader}><span className={styles.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span><span className={styles.eyebrow}>一枚章，一段旅程</span><button ref={close} type="button" className={styles.close} aria-label="關閉蓋章視窗" onClick={onDismiss}>×</button></div>
    <div className={styles.ritualBody}>
      <p className={styles.kind}>{preview ? "練習章" : kindName(selection.kind)}</p><h2 id={`${id}-title`}>{result ? preview ? "練習章，蓋好了。" : "這枚章，收好了。" : "選一枚，親手蓋下。"}</h2>
      <p className={styles.ritualBook}>{selection.loan.title}</p>
      <div className={styles.sceneFrame}>
        {reduce || simple ? flat : <SceneBoundary fallback={flat}><Suspense fallback={flat}><ThreeStampScene design={design} saved={!!result} pressId={pressId} /></Suspense></SceneBoundary>}
        <span className={styles.sceneDate}>{date(result?.eventAt ?? (selection.kind === "return" ? selection.loan.receivedAt : selection.loan.borrowedAt))} {selection.kind === "return" ? "點收" : "借出"}</span>
      </div>
      {!result && <fieldset className={styles.designPicker} disabled={busy}><legend>你想留下哪一種章樣？</legend><div>
        {stampDesigns.map(item => <button type="button" key={item.id} className={styles.design} aria-pressed={design === item.id} onClick={() => setDesign(item.id)}><StampArtwork design={item.id} /><strong>{item.name}</strong><span>{design === item.id ? "已選擇" : "選這個"}</span></button>)}
      </div><p>{stampDesigns.find(item => item.id === design)?.note}</p></fieldset>}
      <div className={`${styles.ritualFeedback} ${phase === "error" ? styles.ritualError : ""}`} role={phase === "error" ? "alert" : "status"} aria-live="polite">{busy ? (phase === "saving" ? "正在把這枚章收進護照…" : "正在確認你的收藏…") : feedback || (preview ? "選一枚練習章，按下試試看。重新整理後會重置。" : "選好後，按下面的按鈕。章樣會留在你的護照裡。")}</div>
      <div className={styles.ritualActions}>
        {result ? <button type="button" className={styles.primary} onClick={onDismiss}>收好，回到我的護照</button> : <>
          <button type="button" className={styles.primary} disabled={busy} onClick={() => void press()}>{busy ? "請稍等一下…" : phase === "error" ? "再按一次，蓋章" : preview ? "按下，蓋一枚練習章" : "按下，蓋好這枚章"}<span aria-hidden="true">↓</span></button>
          {phase === "error" && <button type="button" className={styles.secondary} onClick={() => void check()}>確認是否已收好</button>}
        </>}
      </div>
      {!reduce && <button type="button" className={styles.motionToggle} aria-pressed={simple} onClick={() => setSimple(value => !value)}>{simple ? "看看立體印章" : "改用靜態畫面"}</button>}
      {!result && <button type="button" className={styles.later} onClick={onDismiss}>下次再蓋也可以</button>}
    </div>
  </dialog>;
}
