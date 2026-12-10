"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { stampDesigns, type StampDesign } from "./stamp-art";
import { WoodblockArtwork } from "./woodblock-art";
import { BotanicalRitual, type BotanicalDraft } from "./botanical-ritual";
import { PaperTitleRitual } from "./paper-title-ritual";
import { PaperTitleArtwork } from "./paper-title-art";
import { BotanicalArtwork } from "./botanical-art";
import { isBotanicalRecipe, type BotanicalRecipe } from "./botanical-config";
import styles from "./reading-passport.module.css";

export type { StampDesign } from "./stamp-art";
export type StampKind = "borrow" | "return";
export type PassportStamp = { id: string; loanId: string; kind: StampKind; design: StampDesign; eventAt: string; stampedAt: string; recipe?: BotanicalRecipe; paper?: number };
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
export type StampRequest = { loanId: string; kind: StampKind; design: StampDesign; recipe?: BotanicalRecipe; paper?: number };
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
const kindName = (kind: StampKind) => kind === "return" ? "歸還紀念章" : "借閱紀念章";
const date = (value: string | null | undefined) => {
  if (!value || !Number.isFinite(Date.parse(value))) return "日期待確認";
  return new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
};
const coverUrl = (cover: string) => /^\/books\/assets\/covers\/[A-Za-z0-9_.-]+\.(?:webp|png|jpg|jpeg)$/.test(cover) ? basePath + cover : null;

function BookSymbol() { return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 7C9 5 13 6 16 8C19 6 23 5 27 7V26C23 24 19 25 16 27C13 25 9 24 5 26V7Z" stroke="currentColor" strokeWidth="1.6" /><path d="M16 8V27M9 11L12 12M20 12L23 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>; }
function LockSymbol() { return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="4" y="8" width="12" height="9" rx="3" stroke="currentColor" strokeWidth="1.4" /><path d="M7 8V6A3 3 0 0 1 13 6V8M10 11V14" stroke="currentColor" strokeWidth="1.4" /></svg>; }
function NextSymbol() { return <svg className={styles.nextSymbol} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10H16M11 5L16 10L11 15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function RefreshSymbol() { return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 9a7 7 0 1 0 .3 5M19 4v5h-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>; }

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

type Selection = { loan: PassportLoan; kind: StampKind; trigger: HTMLElement | null; existing?: PassportStamp };
type Page = "ready" | "collection" | "journey";
type FocusDestination = { kind: "artwork"; loanId: string } | { kind: "trigger"; element: HTMLElement | null };

function collectedArtworks(data: PassportData | null) {
  return (data?.loans ?? []).filter(loan => loan.stamps.borrow || loan.stamps.return)
    .map(loan => ({ loan, stamp: (loan.stamps.return ?? loan.stamps.borrow)! }))
    .sort((a, b) => Date.parse(b.stamp.stampedAt) - Date.parse(a.stamp.stampedAt));
}

export function ReadingPassport({ load, stamp, onChanged, revision = 0, preview = false, initialLoanId, onInitialLoanHandled }: ReadingPassportProps) {
  const [data, setData] = useState<PassportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState<Page>("ready");
  const [limit, setLimit] = useState(6);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [focusDestination, setFocusDestination] = useState<FocusDestination | null>(null);
  const artworkButtons = useRef(new Map<string, HTMLButtonElement>());
  const mounted = useRef(true);
  const pendingRef = useRef(false);
  const generation = useRef(0);
  const controllers = useRef(new Set<AbortController>());
  const initialHandled = useRef<string | null>(null);
  const drafts = useRef(new Map<string, BotanicalDraft>());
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

  const opportunities = useMemo(() => data?.loans.flatMap(loan => loan.eligibleKinds.filter(kind => kind === "borrow" || !!loan.stamps.borrow).map(kind => ({ loan, kind }))) ?? [], [data]);
  const collection = useMemo(() => collectedArtworks(data), [data]);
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
      if (result.stamp.loanId !== request.loanId || result.stamp.kind !== request.kind || !stampDesigns.some(item => item.id === result.stamp.design) || (result.stamp.recipe !== undefined && !isBotanicalRecipe(result.stamp.recipe)) || (result.stamp.paper !== undefined && (!Number.isInteger(result.stamp.paper) || result.stamp.paper < 0 || result.stamp.paper > 5))) throw new Error("還沒確認好這枚章，請更新護照查看。");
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

  function dismissSelection(saved?: PassportStamp) {
    if (!selection) return;
    const completed = !selection.existing && saved?.loanId === selection.loan.id && saved.kind === selection.kind;
    if (completed && saved) {
      // A confirmed result may also come from verifying a lost POST response.
      // Reveal that exact saved work, even when an older result is past page six.
      const next = data ? mergeStamp(data, saved) : data;
      setData(previous => previous ? mergeStamp(previous, saved) : previous);
      setPage("collection");
      setLimit(Math.max(6, collectedArtworks(next).findIndex(item => item.loan.id === saved.loanId) + 1));
      setNotice("");
      setFocusDestination({ kind: "artwork", loanId: saved.loanId });
    } else {
      setFocusDestination({ kind: "trigger", element: selection.trigger });
    }
    setSelection(null);
  }

  useEffect(() => {
    if (selection || !focusDestination) return;
    const target = focusDestination.kind === "artwork"
      ? artworkButtons.current.get(focusDestination.loanId)
      : focusDestination.element?.isConnected ? focusDestination.element : null;
    // Restore after the destination page has rendered. A paper → botanical
    // handoff has no destination, so the next dialog keeps its own focus.
    const control = target ?? document.getElementById(`${id}-${page}-tab`);
    control?.focus({ preventScroll: true });
    if (target && focusDestination.kind === "artwork") target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    setFocusDestination(null);
  }, [selection, focusDestination, page, id]);

  function choosePage(next: Page) { setPage(next); setLimit(6); }
  const pages: { value: Page; label: string; count: number }[] = [
    { value: "ready", label: "可以蓋章", count: opportunities.length },
    { value: "collection", label: "閱讀作品", count: collection.length },
    { value: "journey", label: "閱讀旅程", count: data?.summary.borrowCount ?? 0 },
  ];

  return <section className={styles.passport} aria-labelledby={`${id}-title`}>
    <header className={styles.compactHeader}>
      <h2 id={`${id}-title`}>我的閱讀護照</h2>
      <button type="button" className={styles.compactRefresh} onClick={() => void refresh()} disabled={loading || pending} aria-label="更新閱讀護照" title="更新閱讀護照"><RefreshSymbol /></button>
    </header>

    {preview && <p className={styles.preview}>練習護照，重新整理後會重置。</p>}
    <div className={styles.flatToolbar}>
      <div className={styles.flatTabs} role="tablist" aria-label="閱讀護照分頁">
        {pages.map((item, index) => <button key={item.value} type="button" id={`${id}-${item.value}-tab`} role="tab" aria-selected={page === item.value} aria-controls={`${id}-page`} tabIndex={page === item.value ? 0 : -1} onClick={() => choosePage(item.value)} onKeyDown={event => {
          let target = index;
          if (event.key === "ArrowRight") target = (index + 1) % pages.length;
          else if (event.key === "ArrowLeft") target = (index + pages.length - 1) % pages.length;
          else if (event.key === "Home") target = 0;
          else if (event.key === "End") target = pages.length - 1;
          else return;
          event.preventDefault(); choosePage(pages[target].value); document.getElementById(`${id}-${pages[target].value}-tab`)?.focus();
        }}>{item.label}{item.value === "ready" && item.count > 0 && <span>{item.count}</span>}</button>)}
      </div>
    </div>
    <p role="status" aria-live="polite" className={styles.liveNotice}>{notice}</p>
    {error && <div className={styles.error} role="alert"><p>{error}</p><button type="button" onClick={() => void refresh()} disabled={loading}>再試一次</button></div>}
    {loading && !data && <div className={styles.empty} role="status"><BookSymbol /><h3>正在打開閱讀護照…</h3></div>}

    {data && <div className={styles.flatPage} id={`${id}-page`} role="tabpanel" aria-labelledby={`${id}-${page}-tab`} tabIndex={0}>
      {page === "ready" && <>
        {opportunities.length ? <div className={styles.bookRows}>{opportunities.slice(0, limit).map(({ loan, kind }) => <article key={loan.id + kind}>
          <button type="button" className={styles.bookRow} disabled={pending} onClick={event => setSelection({ loan, kind, trigger: event.currentTarget })} aria-label={`${loan.title}，蓋${kindName(kind)}`}>
            <span className={styles.rowCover}>{coverUrl(loan.cover) ? <img src={coverUrl(loan.cover)!} alt="" width={48} height={64} loading="lazy" /> : <BookSymbol />}</span>
            <span className={styles.rowCopy}><strong>{loan.title}</strong><span className={styles.rowStage}>{kind === "borrow" ? "蓋書名" : drafts.current.has(loan.id + ":" + kind) ? "繼續添風景" : "添風景"}</span></span>
            <NextSymbol />
          </button>
        </article>)}</div> : <div className={styles.empty}><BookSymbol /><h4>{data.summary.openLoans > 0 ? "借書印記已收好。" : data.loans.length ? "這次閱讀，收好了。" : "從第一本喜歡的書開始。"}</h4><p>{data.summary.openLoans > 0 ? "工作人員點收後，就能添上風景。" : data.loans.length ? "到「閱讀作品」看看自己的收藏。" : "借書成功後，就能選紙、蓋書名。"}</p>{data.loans.length > 0 && <button type="button" className={styles.secondary} onClick={() => choosePage("collection")}>看看閱讀作品</button>}</div>}
        {opportunities.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>再看 {Math.min(6, opportunities.length - limit)} 本</button>}
      </>}

      {page === "collection" && <>
        {collection.length ? <div className={styles.plainCollection}>{collection.slice(0, limit).map(({ stamp: item, loan }) => {
          const complete = !!loan.stamps.return;
          const readyForColour = !!loan.returnedAt && !!loan.receivedAt && !!loan.stamps.borrow && !complete;
          return <article key={loan.id} className={styles.collectedStamp} data-testid="reading-artwork-card" data-loan-id={loan.id} data-complete={complete}>
            <button ref={node => { if (node) artworkButtons.current.set(loan.id, node); else artworkButtons.current.delete(loan.id); }} type="button" className={styles.collectedArt} aria-label={`放大《${loan.title}》的閱讀作品`} onClick={event => setSelection({ loan, kind: item.kind, existing: item, trigger: event.currentTarget })}>
              {item.recipe ? <BotanicalArtwork recipe={item.recipe} texture={false} {...(item.paper !== undefined ? { paper: item.paper, title: loan.title, borrowedAt: loan.borrowedAt } : {})} /> : item.paper !== undefined ? <PaperTitleArtwork paper={item.paper} title={loan.title} borrowedAt={loan.borrowedAt} texture={false} /> : <WoodblockArtwork design={item.design} texture={false} />}
            </button>
            <h4>{loan.title}</h4><span className={styles.artworkState} data-complete={complete}>{complete ? "套色完成" : readyForColour ? "可以添風景" : "等還書點收"}</span>
            {readyForColour && <button type="button" className={styles.timelineClaim} disabled={pending} onClick={event => setSelection({ loan, kind: "return", trigger: event.currentTarget })}>繼續這張作品 <NextSymbol /></button>}
            <details className={styles.artworkDetails}><summary>借還紀錄</summary><p>{date(loan.borrowedAt)} 借書{complete && <> · {date(loan.receivedAt ?? item.eventAt)} 還書</>}</p>{complete && loan.stamps.borrow && <button type="button" onClick={event => setSelection({ loan, kind: "borrow", existing: loan.stamps.borrow!, trigger: event.currentTarget })}>看借書時的章</button>}</details>
          </article>;
        })}</div> : <div className={styles.empty}><PaperTitleArtwork paper={0} title="你的第一本書" borrowedAt="" className={styles.emptyPrint} texture={false} pressed={false} /><h4>第一張紙，從你開始。</h4><p>借書後，選一張紙，蓋上書名章。</p>{opportunities.length > 0 && <button type="button" className={styles.secondary} onClick={() => choosePage("ready")}>選一張紙</button>}</div>}
        {collection.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>再翻 {Math.min(6, collection.length - limit)} 張作品</button>}
      </>}

      {page === "journey" && <>
        {journey.length ? <ol className={styles.plainTimeline}>{journey.slice(0, limit * 2).map(item => <li key={item.key}>
          <span className={`${styles.timelineDot} ${item.kind === "return" ? styles.returnDot : ""}`} aria-hidden="true">{item.kind === "return" ? "✓" : <BookSymbol />}</span>
          <div><time dateTime={item.at}>{date(item.at)}</time><span className={styles.timelineKind}>{item.text}</span><h4>{item.loan.title}</h4>
            {item.loan.stamps[item.kind] ? <p className={styles.collectedLabel}>{item.kind === "borrow" ? item.loan.stamps.borrow?.paper !== undefined ? "書名已留下" : "借書印記已收好" : item.loan.stamps.return?.recipe ? "風景已添上" : "還書印記已收好"}</p> : item.loan.eligibleKinds.includes(item.kind) && (item.kind === "borrow" || !!item.loan.stamps.borrow) && <button type="button" className={styles.timelineClaim} disabled={pending} onClick={event => setSelection({ loan: item.loan, kind: item.kind, trigger: event.currentTarget })}>{item.kind === "borrow" ? "蓋書名" : "添風景"} <NextSymbol /></button>}
          </div>
        </li>)}</ol> : <div className={styles.empty}><BookSymbol /><h4>第一頁，從你開始。</h4><p>借好第一本書，旅程就會出現在這裡。</p></div>}
        {journey.length > limit * 2 && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>看看更早的旅程</button>}
      </>}
    </div>}

    {data && <details className={styles.recordHelp}><summary>集章方式與紀錄</summary>
      <p>借書蓋書名，還書點收後，在同一張紙上添風景。</p>
      <dl className={styles.compactStats}><div><dt>借過的書</dt><dd>{data.summary.borrowedBooks}本</dd></div><div><dt>點收歸還</dt><dd>{data.summary.receivedReturns}次</dd></div><div><dt>留下印記</dt><dd>{data.summary.stampCount}枚</dd></div></dl>
      <p className={styles.privateFootnote}><LockSymbol />紀錄僅你可見</p>
    </details>}
    {selection && createPortal(selection.kind === "borrow" && (!selection.existing || selection.existing.paper !== undefined) ? <PaperTitleRitual loan={selection.loan} existing={selection.existing} claim={claim} verify={verify} preview={preview}
      onDismiss={dismissSelection}
      onContinue={selection.loan.returnedAt && selection.loan.receivedAt && !selection.loan.stamps.return ? saved => setSelection({ loan: { ...selection.loan, stamps: { ...selection.loan.stamps, borrow: saved } }, kind: "return", trigger: selection.trigger }) : undefined} /> : <BotanicalRitual selection={selection} claim={claim} verify={verify} preview={preview}
      initialDraft={drafts.current.get(selection.loan.id + ":" + selection.kind)}
      onDraftChange={draft => { const key = selection.loan.id + ":" + selection.kind; if (draft) drafts.current.set(key, draft); else drafts.current.delete(key); }}
      onDismiss={dismissSelection} />, document.body)}
  </section>;
}
