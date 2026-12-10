"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { stampDesigns, type StampDesign } from "./stamp-art";
import { WoodblockArtwork, printDesigns, printInks, type InkId } from "./woodblock-art";
import { WoodblockWorkbench } from "./woodblock-workbench";
import { BotanicalRitual, type BotanicalDraft } from "./botanical-ritual";
import { PaperTitleRitual } from "./paper-title-ritual";
import { PaperTitleArtwork } from "./paper-title-art";
import { BotanicalArtwork } from "./botanical-art";
import { defaultBotanicalRecipe, isBotanicalRecipe, botanicalRecipeName, type BotanicalRecipe } from "./botanical-config";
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
  const collection = useMemo(() => (data?.loans ?? []).filter(loan => loan.stamps.borrow || loan.stamps.return)
    .map(loan => ({ loan, stamp: (loan.stamps.return ?? loan.stamps.borrow)! }))
    .sort((a, b) => Date.parse(b.stamp.stampedAt) - Date.parse(a.stamp.stampedAt)), [data]);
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

  function choosePage(next: Page) { setPage(next); setLimit(6); }
  const pages: { value: Page; label: string; count: number }[] = [
    { value: "ready", label: "可以蓋章", count: opportunities.length },
    { value: "collection", label: "閱讀作品", count: collection.length },
    { value: "journey", label: "閱讀旅程", count: data?.summary.borrowCount ?? 0 },
  ];

  return <section className={styles.passport} aria-labelledby={`${id}-title`}>
    <header className={`${styles.cover} ${styles.botanicalCover}`}>
      <div className={styles.coverIdentity}>
        <span className={styles.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span>
        <div className={styles.coverTitle}><h2 ref={heading} tabIndex={-1} id={`${id}-title`}>我的閱讀護照</h2><p className={styles.brandLine}>在往返之間，認識日南。</p></div>
      </div>
      <div className={styles.coverArtwork} aria-hidden="true"><img src={`${basePath}/library/art/botanical-garden-v1.webp`} alt="" width={960} height={640} /></div>
      <dl className={styles.stats}>
        <div><dt>借過幾本</dt><dd>{data ? data.summary.borrowedBooks : "—"}<small>本</small></dd></div>
        <div><dt>點收歸還</dt><dd>{data ? data.summary.receivedReturns : "—"}<small>次</small></dd></div>
        <div><dt>留下印記</dt><dd>{data ? data.summary.stampCount : "—"}<small>枚</small></dd></div>
      </dl>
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
        <div className={styles.pageHeading}><h3>{opportunities.length ? "接著，留下這一刻。" : "你的下一段閱讀"}</h3></div>
        {opportunities.length > 0 && <p className={styles.intro}>借書留下書名，還書添上風景。</p>}
        {opportunities.length ? <div className={styles.opportunities}>{opportunities.slice(0, limit).map(({ loan, kind }) => <article className={styles.opportunity} key={loan.id + kind}>
          <div className={styles.bookCover}>{coverUrl(loan.cover) ? <img src={coverUrl(loan.cover)!} alt="" width={60} height={84} loading="lazy" /> : <BookSymbol />}</div>
          <div className={styles.bookCopy}><span className={styles.kind}>{kind === "return" ? "還書・添上風景" : "借書・留下書名"}</span><h4>{loan.title}</h4><p>{date(kind === "return" ? loan.receivedAt : loan.borrowedAt)}{kind === "return" ? " 完成點收" : " 借出"}</p></div>
          <button type="button" className={styles.claim} disabled={pending} onClick={event => setSelection({ loan, kind, trigger: event.currentTarget })} aria-label={`${loan.title}，蓋${kindName(kind)}`}>{kind === "borrow" ? "選紙，蓋書名章" : drafts.current.has(loan.id + ":" + kind) ? "繼續我的套色" : "套印植物與風景"}<NextSymbol /></button>
        </article>)}</div> : <div className={styles.empty}><BookSymbol /><h4>{data.summary.openLoans > 0 ? "借書印記收好了，風景慢慢來。" : data.loans.length ? "這一段閱讀，收好了。" : "從第一本喜歡的書開始。"}</h4><p>{data.summary.openLoans > 0 ? "工作人員收到書後，就能回到原來的紙上添色。" : data.loans.length ? "翻翻自己的作品，看看走過的閱讀旅程。" : "借好第一本書，就能選紙、蓋上書名章。"}</p>{data.loans.length > 0 && <button type="button" className={styles.secondary} onClick={() => choosePage("collection")}>看看閱讀作品</button>}</div>}
        {opportunities.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>還有 {opportunities.length - limit} 枚可以蓋，繼續看</button>}
        <details className={styles.passportHelp}><summary>一張作品，怎麼完成？</summary><ol><li><strong>借書成功・選紙，蓋書名</strong><span>把這本書的名字，留在喜歡的紙上。</span></li><li><strong>還書點收・回到同一張紙</strong><span>選植物、風景與顏色，一層層疊印。</span></li></ol><p>兩次留下印記，一張閱讀作品。想蓋的時候再來。</p></details>
      </>}

      {page === "collection" && <>
        <div className={styles.pageHeading}><h3>一張紙，一段閱讀。</h3></div>
        {collection.length > 0 && <p className={styles.intro}>書名記下相遇，風景留下往返。</p>}
        {collection.length ? <div className={styles.collection}>{collection.slice(0, limit).map(({ stamp: item, loan }, index) => {
          const complete = !!loan.stamps.return;
          const readyForColour = !!loan.returnedAt && !!loan.receivedAt && !!loan.stamps.borrow && !complete;
          return <article key={loan.id} className={styles.collectedStamp} data-testid="reading-artwork-card" data-loan-id={loan.id} data-complete={complete}>
            <button type="button" className={styles.collectedArt} aria-label={`放大《${loan.title}》的閱讀作品`} onClick={event => setSelection({ loan, kind: item.kind, existing: item, trigger: event.currentTarget })} style={{ "--print-turn": `${[-1.6, 1.2, -.7, 1.8][index % 4]}deg` } as CSSProperties}>
              {item.recipe ? <BotanicalArtwork recipe={item.recipe} texture={false} {...(item.paper !== undefined ? { paper: item.paper, title: loan.title, borrowedAt: loan.borrowedAt } : {})} /> : item.paper !== undefined ? <PaperTitleArtwork paper={item.paper} title={loan.title} borrowedAt={loan.borrowedAt} texture={false} /> : <WoodblockArtwork design={item.design} texture={false} />}
              <span>{item.recipe ? botanicalRecipeName(item.recipe) : item.paper !== undefined ? "相遇的第一頁" : printDesigns.find(design => design.id === item.design)?.name}</span>
            </button>
            <span className={styles.artworkState} data-complete={complete}>{complete ? "✓ 這次閱讀，套印完成" : readyForColour ? "可以添上植物與風景" : item.paper !== undefined ? "已留下書名，等還書後添色" : "借書印記已收好，等還書後添色"}</span><h4>{loan.title}</h4><p>{date(loan.borrowedAt)} 相遇{complete && <> · {date(loan.receivedAt ?? item.eventAt)} 歸還</>}</p>
            {readyForColour && <button type="button" className={styles.timelineClaim} disabled={pending} onClick={event => setSelection({ loan, kind: "return", trigger: event.currentTarget })}>繼續這張作品 <NextSymbol /></button>}
            {complete && loan.stamps.borrow && <details className={styles.artworkDetails}><summary>這張紙的兩次印記</summary><button type="button" onClick={event => setSelection({ loan, kind: "borrow", existing: loan.stamps.borrow!, trigger: event.currentTarget })}>看借書時的章</button><p>{loan.stamps.borrow.paper !== undefined ? "借書留下書名 · 還書完成套色" : "借書與還書的紀念，各自保留。"}</p></details>}
          </article>;
        })}</div> : <div className={styles.empty}><PaperTitleArtwork paper={0} title="你的第一本書" borrowedAt="" className={styles.emptyPrint} texture={false} pressed={false} /><h4>第一張紙，從你開始。</h4><p>借書後，選一張紙，蓋上書名章。</p>{opportunities.length > 0 && <button type="button" className={styles.secondary} onClick={() => choosePage("ready")}>選一張紙</button>}</div>}
        {collection.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>再翻 {Math.min(6, collection.length - limit)} 張作品</button>}
      </>}

      {page === "journey" && <>
        <div className={styles.pageHeading}><h3>我的閱讀旅程</h3></div>
        <p className={styles.intro}>每次借書、還書，都記在這裡。</p>
        {journey.length ? <ol className={styles.timeline}>{journey.slice(0, limit * 2).map(item => <li key={item.key}>
          <span className={`${styles.timelineDot} ${item.kind === "return" ? styles.returnDot : ""}`} aria-hidden="true">{item.kind === "return" ? "✓" : <BookSymbol />}</span>
          <div><time dateTime={item.at}>{date(item.at)}</time><span className={styles.timelineKind}>{item.text}</span><h4>{item.loan.title}</h4>
            {item.loan.stamps[item.kind] ? <p className={styles.collectedLabel}>已收下{kindName(item.kind)}</p> : item.loan.eligibleKinds.includes(item.kind) && <button type="button" className={styles.timelineClaim} disabled={pending} onClick={event => setSelection({ loan: item.loan, kind: item.kind, trigger: event.currentTarget })}>為這一刻蓋章 <NextSymbol /></button>}
          </div>
        </li>)}</ol> : <div className={styles.empty}><BookSymbol /><h4>第一頁，從你開始。</h4><p>借好第一本書，旅程就會出現在這裡。</p></div>}
        {journey.length > limit * 2 && <button type="button" className={styles.more} onClick={() => setLimit(value => value + 6)}>看看更早的旅程</button>}
      </>}
    </div>}

    <p className={styles.privateFootnote}><LockSymbol />只屬於你的閱讀紀錄</p>
    {selection && createPortal(selection.existing && selection.existing.paper === undefined && !selection.existing.recipe ? <StampRitual selection={selection} claim={claim} verify={verify} preview={preview}
      onDismiss={() => setSelection(null)} returnFocus={() => { if (selection.trigger?.isConnected) selection.trigger.focus({ preventScroll: true }); else heading.current?.focus({ preventScroll: true }); }} /> : selection.kind === "borrow" && (!selection.existing || selection.existing.paper !== undefined) ? <PaperTitleRitual loan={selection.loan} existing={selection.existing} claim={claim} verify={verify} preview={preview}
      onDismiss={() => setSelection(null)} returnFocus={() => { if (selection.trigger?.isConnected) selection.trigger.focus({ preventScroll: true }); else heading.current?.focus({ preventScroll: true }); }}
      onContinue={selection.loan.returnedAt && selection.loan.receivedAt && !selection.loan.stamps.return ? saved => setSelection({ loan: { ...selection.loan, stamps: { ...selection.loan.stamps, borrow: saved } }, kind: "return", trigger: selection.trigger }) : undefined} /> : <BotanicalRitual selection={selection} claim={claim} verify={verify} preview={preview}
      initialDraft={drafts.current.get(selection.loan.id + ":" + selection.kind)}
      onDraftChange={draft => { const key = selection.loan.id + ":" + selection.kind; if (draft) drafts.current.set(key, draft); else drafts.current.delete(key); }}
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

const allPrintInks = printInks.map(ink => ink.id);

function StampRitual({ selection, claim, verify, onDismiss, returnFocus, preview }: {
  selection: Selection; claim: (request: StampRequest) => Promise<StampResult>; verify: (loanId: string, kind: StampKind) => Promise<PassportStamp | null>;
  onDismiss: () => void; returnFocus: () => void; preview: boolean;
}) {
  const [design, setDesign] = useState<StampDesign>(selection.existing?.design ?? "rice");
  const [phase, setPhase] = useState<"ready" | "printing" | "saving" | "success" | "error" | "verifying">(selection.existing ? "success" : "ready");
  const [result, setResult] = useState<PassportStamp | null>(selection.existing ?? null);
  const [printed, setPrinted] = useState<InkId[]>(selection.existing ? allPrintInks : []);
  const [activeInk, setActiveInk] = useState<InkId>("ochre");
  const [feedback, setFeedback] = useState(selection.existing ? "這幅風景，已經好好收在你的護照裡。" : "");
  const [pressId, setPressId] = useState(0);
  const [simple, setSimple] = useState(false);
  const reduce = useReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const completedAction = useRef<HTMLButtonElement>(null);
  const live = useRef(true);
  const locked = useRef(false);
  const animation = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleAnimation = useRef<((finished: boolean) => void) | null>(null);
  const id = useId();

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    live.current = true; document.body.style.overflow = "hidden";
    element.showModal(); close.current?.focus();
    return () => {
      live.current = false;
      if (animation.current) clearTimeout(animation.current);
      settleAnimation.current?.(false);
      element.close(); document.body.style.overflow = overflow; returnFocus();
    };
    // The invoking element belongs to this one mounted ritual, including a
    // read-only enlargement of an already-persisted print.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (result && !selection.existing) completedAction.current?.focus({ preventScroll: true });
  }, [result, selection.existing]);

  function impression() {
    if (reduce || simple) return Promise.resolve(true);
    return new Promise<boolean>(resolve => {
      settleAnimation.current = resolve;
      animation.current = setTimeout(() => {
        animation.current = null; settleAnimation.current = null; resolve(true);
      }, 1000);
    });
  }

  async function saveFinishedPrint() {
    setPhase("saving"); setFeedback("");
    try {
      const response = await claim({ loanId: selection.loan.id, kind: selection.kind, design });
      if (!live.current) return;
      // Only a persisted response (including an existing choice from another
      // tab) may turn this locally printed proof into a collected stamp.
      setResult(response.stamp); setDesign(response.stamp.design); setPrinted(allPrintInks); setPhase("success");
      setFeedback(preview ? "練習版畫已印好，重新整理後會重置。" : response.alreadyStamped ? "這次借閱的紀念已經收好了，保留你原來選的風景。" : "四種顏色，一段閱讀。這幅風景已收進你的護照。");
    } catch {
      if (live.current) { setPhase("error"); setFeedback("版畫已經印好，還沒確認存進護照。先查查看，或再試一次，顏色都會保留。"); }
    }
  }

  async function press() {
    if (locked.current || result) return;
    locked.current = true;
    try {
      if (printed.length === allPrintInks.length) { await saveFinishedPrint(); return; }
      if (printed.includes(activeInk)) return;
      const ink = printInks.find(item => item.id === activeInk)!;
      setPhase("printing"); setFeedback(""); setPressId(value => value + 1);
      const finished = await impression();
      if (!finished || !live.current) return;
      const next = [...printed, activeInk];
      setPrinted(next);
      const remaining = printInks.find(item => !next.includes(item.id));
      if (remaining) {
        setActiveInk(remaining.id); setPhase("ready");
        setFeedback(`${ink.name}印好了。已完成 ${next.length} 色，接著可以印${remaining.name}。`);
      } else {
        // The first three impressions have no network side effects. The fourth
        // completes the artwork and makes the existing single idempotent claim.
        await saveFinishedPrint();
      }
    } finally { locked.current = false; }
  }

  async function check() {
    if (locked.current || result) return;
    locked.current = true; setPhase("verifying");
    try {
      const found = await verify(selection.loan.id, selection.kind);
      if (!live.current) return;
      if (found) {
        if (!stampDesigns.some(item => item.id === found.design)) throw new Error("Unknown saved design");
        setResult(found); setDesign(found.design); setPrinted(allPrintInks); setPhase("success");
        setFeedback(preview ? "找到了，練習版畫留在這一頁，重新整理後會重置。" : "找到了，這幅風景已經收在你的護照裡。");
      } else { setPhase("error"); setFeedback("護照裡還沒有這枚章。印好的四種顏色都保留著，再試一次就好。"); }
    } catch { if (live.current) { setPhase("error"); setFeedback("現在還無法確認。版畫留在這裡，網路恢復後可以再試一次。"); } }
    finally { locked.current = false; }
  }

  function startAgain() {
    if (locked.current || result) return;
    setPrinted([]); setActiveInk("ochre"); setPhase("ready"); setFeedback("換一張紙，選一幅喜歡的風景，再開始套色。");
  }

  const busy = phase === "printing" || phase === "saving" || phase === "verifying";
  const ink = printInks.find(item => item.id === activeInk)!;
  const chosen = printDesigns.find(item => item.id === design)!;
  const eventAt = result?.eventAt ?? (selection.kind === "return" ? selection.loan.receivedAt : selection.loan.borrowedAt);
  const progress = `${printed.length} / ${allPrintInks.length}`;
  const status = phase === "printing" ? `正在印上${ink.name}…` : phase === "saving" ? "四種顏色印好了，正在收進護照…" : phase === "verifying" ? "正在確認你的收藏…" : feedback || (preview ? "這是練習版畫。選一個色版，按下試試看。" : "按一下，印一色。也可以先選喜歡的顏色。 ");

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`} data-testid="print-ritual" data-phase={phase} data-printed-count={printed.length}
    onCancel={event => { event.preventDefault(); onDismiss(); }} onClose={event => { if (!event.currentTarget.open) onDismiss(); }} onClick={event => {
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
    <div className={styles.ritualHeader}>
      <span className={styles.logo}><img src={`${basePath}/images/rinan-commons-circle-logo.png`} alt="日南稻站 Rinan Commons" width={1638} height={2048} /></span>
      <div className={styles.studioBrand}><span>RINAN PRINT STUDIO</span><strong>稻站・套色小工坊</strong></div>
      <button ref={close} type="button" className={styles.close} aria-label="關閉蓋章視窗" onClick={onDismiss}>×</button>
    </div>
    <div className={styles.studioIntro}>
      <p className={styles.kind}>{preview ? "練習章" : kindName(selection.kind)}<span aria-hidden="true"> / </span>{result ? "已收藏" : "四版套色"}</p>
      <h2 id={`${id}-title`}>{result ? preview ? "練習版畫，印好了。" : "這幅風景，收好了。" : "一色一色，印下日南。"}</h2>
      <p className={styles.ritualBook}>{selection.loan.title}</p>
    </div>
    <div className={styles.studioLayout}>
      <div className={styles.studioArt}>
        <WoodblockWorkbench design={design} printed={printed} activeInk={activeInk} pressId={pressId} reducedMotion={reduce || simple}
          printing={phase === "printing"} saved={!!result} onPrint={!result && printed.length < 4 ? () => void press() : undefined} />
        <div className={styles.printCaption}><span>{chosen.name}<small>{chosen.subtitle}</small></span><span>{date(eventAt)}<small>{selection.kind === "return" ? "把書送回來的日子" : "與這本書出發的日子"}</small></span></div>
        <p className={styles.craftNote}>以套色木版畫為靈感，印下日南的稻田、溪流與鐵道。</p>
      </div>
      <div className={styles.studioTools}>
        {result ? <div className={styles.finishedNote}>
          <span className={styles.finishedSeal} aria-hidden="true">藏</span><p className={styles.eyebrow}>A MOMENT TO KEEP</p><h3>一段閱讀，<br />一幅自己的風景。</h3>
          <p>{selection.existing ? "再翻到這一頁，還能看見與這本書相遇的日子。" : "讓顏色留在紙上，也把這一次的往返留在心裡。"}</p>
          <dl><div><dt>風景</dt><dd>{chosen.name}</dd></div><div><dt>收藏日期</dt><dd>{date(result.stampedAt)}</dd></div></dl>
          <div className={styles.finishedInks} aria-label="四版套色完成">{printInks.map(item => <span key={item.id} style={{ background: item.color }} />)}<small>四版・日南印象</small></div>
        </div> : <>
          <fieldset className={`${styles.designPicker} ${printed.length ? styles.designLocked : ""}`} disabled={busy || printed.length > 0}>
            <legend><span>01</span> 選一幅風景</legend><div>
              {printDesigns.map(item => <button type="button" key={item.id} data-testid={`design-${item.id}`} className={styles.design} aria-label={`選擇${stampDesigns.find(legacy => legacy.id === item.id)?.name}風景：${item.name}`} aria-pressed={design === item.id} disabled={busy || printed.length > 0} onClick={() => { setDesign(item.id); setFeedback(""); }}>
                <WoodblockArtwork design={item.id} texture={false} /><strong>{item.name}</strong><span>{design === item.id ? "已選擇" : "選這幅"}</span>
              </button>)}
            </div>
          </fieldset>
          <fieldset className={styles.inkPicker} disabled={busy || printed.length === 4}>
            <legend><span>02</span> 把顏色印上去 <small>已印 {progress} 色</small></legend>
            <div>{printInks.map((item, index) => {
              const done = printed.includes(item.id);
              return <button type="button" key={item.id} data-testid={`ink-${item.id}`} className={styles.inkChoice} style={{ "--pigment": item.color } as CSSProperties}
                aria-pressed={!done && activeInk === item.id} aria-label={`${item.name}，${done ? "已印好" : activeInk === item.id ? "目前色版" : "選擇這個色版"}`} disabled={busy || done || printed.length === 4}
                onClick={() => { setActiveInk(item.id); setFeedback(`已選${item.name}。按下面的按鈕，把這一色印上紙。`); }}>
                <span className={styles.inkWell} aria-hidden="true">{done ? "✓" : String(index + 1).padStart(2, "0")}</span><strong>{item.name}</strong><small>{done ? "已印好" : activeInk === item.id ? "接著印" : "選色版"}</small>
              </button>;
            })}</div>
          </fieldset>
          <div className={styles.printProgress} aria-label={`已完成 ${printed.length} 個色版，共 4 版`}>{printInks.map(item => <span key={item.id} data-done={printed.includes(item.id)} style={{ "--pigment": item.color } as CSSProperties} />)}</div>
          {printed.length > 0 && printed.length < 4 && <button type="button" className={styles.restart} onClick={startAgain} disabled={busy}>換一幅圖，重新套印</button>}
        </>}
        <div className={styles.studioActionDock}>
          <div id={`${id}-feedback`} className={`${styles.ritualFeedback} ${phase === "error" ? styles.ritualError : ""}`} role={phase === "error" ? "alert" : "status"} aria-live="polite">{status}</div>
          <div className={styles.ritualActions}>
            {result ? <button ref={completedAction} type="button" className={styles.primary} onClick={onDismiss}>收好，回到我的護照<NextSymbol /></button> : <>
              <button type="button" data-testid="print-next" className={styles.primary} disabled={busy} onClick={() => void press()} aria-describedby={`${id}-feedback`}>
                {phase === "printing" ? "輕輕壓印，顏色慢慢出來…" : phase === "saving" ? "正在收進護照…" : phase === "verifying" ? "正在確認…" : printed.length === 4 ? "再試一次，收進護照" : <>印上{ink.name}<span className={styles.actionCount}>{String(printed.length + 1).padStart(2, "0")} / 04</span></>}
              </button>
              {phase === "error" && <button type="button" className={styles.secondary} onClick={() => void check()}>確認是否已收好</button>}
            </>}
          </div>
        </div>
        <div className={styles.studioPreferences}>
          {!reduce && !result && <button type="button" className={styles.motionToggle} aria-pressed={simple} disabled={busy} onClick={() => setSimple(value => !value)}>{simple ? "開啟壓印動態" : "減少動態效果"}</button>}
          {!result && <button type="button" className={styles.later} onClick={onDismiss}>下次再蓋也可以</button>}
        </div>
        {!result && <p className={styles.studioFootnote}>{printed.length === 4 ? "印好的畫留在這個視窗，確認收好後就能回護照。" : "四種顏色印好後，會一起收進護照。中途離開，下次從新紙開始。"}</p>}
      </div>
    </div>
  </dialog>;
}
