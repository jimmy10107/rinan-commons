"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Book } from "./reader";
import type { BookMetadataMap } from "./book-categories";
import style from "./book-browser.module.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const pageSize = 12;
const emptyMetadata: BookMetadataMap = {};
type SearchableBook = Book & { category?: string; isbn?: string };

export type BookBrowserState = {
  query: string;
  category: string;
  availableOnly: boolean;
  visibleCount: number;
  randomId: string;
};

export function createInitialBookBrowserState(): BookBrowserState {
  return { query: "", category: "", availableOnly: true, visibleCount: pageSize, randomId: "" };
}

export type BookBrowserProps = {
  books: Book[];
  metadata?: BookMetadataMap;
  selectedIds: string[];
  onToggle: (book: Book, button: HTMLButtonElement) => void;
  /** Keep both props in the current member's parent component to survive confirmation. */
  state?: BookBrowserState;
  onStateChange?: (next: BookBrowserState) => void;
  disabled?: boolean;
  capacityReached?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onActionFocus?: (button: HTMLButtonElement) => void;
};

function BrowserIcon({ name }: { name: "book" | "search" | "dice" | "check" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {name === "search" && <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>}
    {name === "book" && <><path d="M12 5c-3-2-7-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-2-1-6-1-9 1Z" /><path d="M12 5v15" /></>}
    {name === "dice" && <><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8" cy="8" r=".8" fill="currentColor" /><circle cx="16" cy="8" r=".8" fill="currentColor" /><circle cx="12" cy="12" r=".8" fill="currentColor" /><circle cx="8" cy="16" r=".8" fill="currentColor" /><circle cx="16" cy="16" r=".8" fill="currentColor" /></>}
    {name === "check" && <path d="m5 12 4 4L19 6" />}
  </svg>;
}

const normalized = (text: string) => text.normalize("NFKC").toLocaleLowerCase("zh-TW").trim();

export function BookBrowser({
  books, metadata = emptyMetadata, selectedIds, onToggle, disabled = false,
  capacityReached = false, loading = false, error = "", onRetry, onActionFocus,
  state: controlledState, onStateChange,
}: BookBrowserProps) {
  const fieldId = useId();
  const [localState, setLocalState] = useState(createInitialBookBrowserState);
  const browserState = controlledState ?? localState;
  const { query, category, availableOnly, visibleCount, randomId } = browserState;
  const [announcement, setAnnouncement] = useState("");
  const randomButton = useRef<HTMLButtonElement>(null);
  const recommendation = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const firstNewIndex = useRef<number | null>(null);
  const focusPickedBook = useRef(false);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const getCategory = (book: SearchableBook) => book.category || metadata[book.id]?.category || "未分類";

  const searchMatches = useMemo(() => {
    const terms = normalized(query).split(/\s+/).filter(Boolean);
    return books.filter(book => {
      const enriched = book as SearchableBook;
      const isbn = enriched.isbn || metadata[book.id]?.isbn || "";
      const fields = normalized([book.title, book.author, book.id, book.id.replace("book-", ""), isbn, isbn.replace(/[-\s]/g, "")].join(" "));
      return terms.every(term => fields.includes(term) || (/^[\d-]+$/.test(term) && isbn.replace(/[-\s]/g, "").includes(term.replaceAll("-", ""))));
    });
  }, [books, metadata, query]);

  const availableCount = searchMatches.filter(book => book.available > 0).length;
  const availabilityMatches = useMemo(() => searchMatches.filter(book => !availableOnly || book.available > 0), [searchMatches, availableOnly]);
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const book of books) counts.set((book as SearchableBook).category || metadata[book.id]?.category || "未分類", 0);
    for (const book of availabilityMatches) {
      const label = (book as SearchableBook).category || metadata[book.id]?.category || "未分類";
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, "zh-Hant"));
  }, [books, availabilityMatches, metadata]);
  const matches = useMemo(() => availabilityMatches.filter(book => !category || ((book as SearchableBook).category || metadata[book.id]?.category || "未分類") === category), [availabilityMatches, category, metadata]);
  const visibleBooks = matches.slice(0, visibleCount);
  const randomCandidates = matches.filter(book => book.available > 0 && !selected.has(book.id));
  const pickedBook = matches.find(book => book.id === randomId && book.available > 0);
  const hasFilters = Boolean(query || category || !availableOnly);

  useEffect(() => {
    // Returning from confirmation restores content without stealing the parent's focus.
    if (!focusPickedBook.current || !randomId || !recommendation.current) return;
    focusPickedBook.current = false;
    recommendation.current.focus({ preventScroll: true });
    recommendation.current.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [randomId]);

  useEffect(() => {
    if (firstNewIndex.current === null) return;
    const target = grid.current?.querySelector<HTMLElement>(`[data-book-index="${firstNewIndex.current}"]`);
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      firstNewIndex.current = null;
    }
  }, [visibleCount]);

  function updateState(changes: Partial<BookBrowserState>) {
    const next = { ...browserState, ...changes };
    if (controlledState === undefined) setLocalState(next);
    onStateChange?.(next);
  }

  function updateFilters(changes: Partial<Pick<BookBrowserState, "query" | "category" | "availableOnly">>) {
    if (Object.entries(changes).every(([key, value]) => browserState[key as keyof BookBrowserState] === value)) return;
    // Reset only in response to a changed filter, never when the component remounts.
    updateState({ ...changes, visibleCount: pageSize, randomId: "" });
    setAnnouncement("");
    firstNewIndex.current = null;
    focusPickedBook.current = false;
  }

  function clearFilters() {
    updateFilters({ query: "", category: "", availableOnly: true });
  }

  function pickOne() {
    if (disabled || loading || error || !randomCandidates.length) return;
    const candidates = randomCandidates.length > 1 ? randomCandidates.filter(book => book.id !== randomId) : randomCandidates;
    const book = candidates[Math.floor(Math.random() * candidates.length)];
    focusPickedBook.current = book.id !== randomId;
    updateState({ randomId: book.id });
    setAnnouncement(`幫你挑了《${book.title}》。喜歡的話，再按「我想借」。`);
    if (book.id === randomId) recommendation.current?.focus();
  }

  function bookCard(book: Book, index?: number, suggested = false) {
    const isSelected = selected.has(book.id);
    const available = book.available > 0;
    const roomOnly = /館內|現場閱讀/.test(book.status || "");
    const status = available ? "現在可以借" : roomOnly ? "留在這裡看" : /出借|借閱中/.test(book.status || "") ? "有人借走了" : "這本先等等";
    const Heading = suggested ? "h4" : "h3";
    const details = metadata[book.id];
    return <article className={style.card} data-selected={isSelected || undefined} data-book-id={book.id} data-book-index={index} tabIndex={-1} key={book.id}>
      <div className={style.cardTop}>
        <div className={style.cover}>
          {book.cover && /^\/books\/assets\/covers\/\d+\.webp$/.test(book.cover)
            ? <img src={basePath + book.cover} width={144} height={192} loading="lazy" alt="" />
            : <span className={style.coverPlaceholder}><BrowserIcon name="book" /><span>{book.title.slice(0, 6)}</span></span>}
          {isSelected && <span className={style.selectedMark} aria-label="已選好"><BrowserIcon name="check" /></span>}
        </div>
        <div className={style.bookInfo}>
          <div className={style.cardMeta}><span>{getCategory(book)}</span><small>書架 {book.id.replace("book-", "")}</small></div>
          <span className={style.status} data-available={available}><span aria-hidden="true">●</span> {status}</span>
          <Heading className={style.title}>{book.title}</Heading>
          <p className={style.author}>{book.author || "日南稻站藏書"}</p>
        </div>
      </div>
      {details?.summary && <details className={style.bookDescription}>
        <summary>看看這本在說什麼</summary>
        {details.subtitle && <strong>{details.subtitle}</strong>}
        <p>{details.summary}</p>
      </details>}
      <div className={style.cardAction}>
        <button type="button" className={style.chooseButton} aria-pressed={isSelected}
          aria-label={isSelected ? `已放進書袋，按一下拿出《${book.title}》` : available ? `我想借《${book.title}》` : `${roomOnly ? "在稻站讀這本" : "暫時不能借"}：《${book.title}》`}
          disabled={disabled || (!available && !isSelected) || (capacityReached && !isSelected)}
          onFocus={event => onActionFocus?.(event.currentTarget)}
          onClick={event => onToggle(book, event.currentTarget)}>
          <span aria-hidden="true">{isSelected ? "✓" : available ? "＋" : "—"}</span>
          {isSelected ? "已放進書袋" : available ? "我想借" : roomOnly ? "在稻站讀這本" : "暫時不能借"}
        </button>
        <p className={style.cardHint}>{isSelected ? "再按一下，就能拿出書袋" : available ? "先放進書袋，下一步再借" : roomOnly ? "可以在稻站閱讀，不能帶走" : "可以先看看別本書"}</p>
      </div>
    </article>;
  }

  return <section className={style.browser} aria-label="選書與分類">
    <div className={style.controls}>
      <label className={style.searchLabel} htmlFor={`${fieldId}-search`}>找一本書<span>書名、作者、ISBN 都可以找</span></label>
      <div className={style.searchWrap}>
        <BrowserIcon name="search" />
        <input id={`${fieldId}-search`} type="search" className={style.search} placeholder="輸入書名或作者" aria-label="搜尋書名、作者或 ISBN" value={query} disabled={disabled} onChange={event => updateFilters({ query: event.target.value })} />
      </div>
      <div className={style.filterRow}>
        <label className={style.categoryLabel} htmlFor={`${fieldId}-category`}>想看哪一類？
          <select id={`${fieldId}-category`} aria-label="選擇書籍分類" value={category} disabled={disabled || loading} onChange={event => updateFilters({ category: event.target.value })}>
            <option value="">全部分類（{availabilityMatches.length} 本）</option>
            {categories.map(([label, count]) => <option value={label} key={label}>{label}（{count} 本）</option>)}
          </select>
        </label>
        <fieldset className={style.availability} disabled={disabled || loading}>
          <legend>借閱狀態</legend>
          <div>
            <button type="button" aria-pressed={availableOnly} onClick={() => updateFilters({ availableOnly: true })}><span aria-hidden="true">{availableOnly ? "✓" : ""}</span>現在可以借 <small>{availableCount}</small></button>
            <button type="button" aria-pressed={!availableOnly} onClick={() => updateFilters({ availableOnly: false })}><span aria-hidden="true">{!availableOnly ? "✓" : ""}</span>全部書 <small>{searchMatches.length}</small></button>
          </div>
        </fieldset>
      </div>
      <div className={style.randomPrompt}>
        <div><strong>還沒想到要讀什麼？</strong><span>從符合條件、現在可借的書裡，幫你挑一本。</span></div>
        <button ref={randomButton} type="button" className={style.randomButton} disabled={disabled || loading || Boolean(error) || !randomCandidates.length || capacityReached} onClick={pickOne}><BrowserIcon name="dice" />隨機挑一本</button>
      </div>
    </div>
    <p role="status" aria-live="polite" className={style.srOnly}>{announcement}</p>
    {!loading && !error && pickedBook && <section ref={recommendation} tabIndex={-1} className={style.recommendation} aria-labelledby={`${fieldId}-recommendation`}>
      <div className={style.recommendationHeading}><div><span>今天，試試這一本</span><h3 id={`${fieldId}-recommendation`}>幫你挑好了！</h3></div><button type="button" className={style.dismissButton} onClick={() => { updateState({ randomId: "" }); setAnnouncement(""); randomButton.current?.focus(); }}>先收起來</button></div>
      {bookCard(pickedBook, undefined, true)}
      <button type="button" className={style.pickAgain} disabled={disabled || !randomCandidates.length || capacityReached} onClick={pickOne}><BrowserIcon name="dice" />再挑一本</button>
    </section>}
    <div className={style.resultLine}>
      <p role="status">{loading ? "正在讀取書架…" : error ? "書架暫時沒有讀取成功" : <>找到 <strong>{matches.length}</strong> 本書{matches.length > visibleBooks.length && <>，先看 {visibleBooks.length} 本</>}</>}</p>
      {hasFilters && <button type="button" disabled={disabled} onClick={clearFilters}>清除篩選</button>}
    </div>
    {error ? <div className={style.empty} role="alert"><BrowserIcon name="book" /><h3>書單暫時沒有讀取成功</h3><p>{error}</p>{onRetry && <button type="button" onClick={onRetry}>重新讀取書單</button>}</div>
      : loading ? <div className={style.loading} role="status"><span aria-hidden="true" /><p>等一下，書單馬上就來…</p></div>
        : !matches.length ? <section className={style.empty}><BrowserIcon name="search" /><h3>{query || category ? "這次還沒找到" : "現在沒有可以外借的書"}</h3><p>{query || category ? "少打幾個字，或換個分類試試。書袋裡的書都還在。" : "可以先看看全部館藏，包含借閱中和留在稻站讀的書。"}</p><div>{hasFilters && <button type="button" onClick={clearFilters}>重新選分類</button>}{availableOnly && <button type="button" onClick={() => updateFilters({ query: "", category: "", availableOnly: false })}>看看全部書</button>}</div></section>
          : <>
            <p className={style.browseHint}>往下看，一本一本慢慢挑。</p>
            <div ref={grid} className={style.grid} aria-label="符合條件的書籍">{visibleBooks.map((book, index) => bookCard(book, index))}</div>
            <div className={style.more}>
              {matches.length > visibleCount ? <button type="button" disabled={disabled} onClick={() => { firstNewIndex.current = visibleCount; updateState({ visibleCount: visibleCount + pageSize }); }}>再看 {Math.min(pageSize, matches.length - visibleCount)} 本書 <span aria-hidden="true">↓</span></button> : <p>這次找到的 {matches.length} 本，都在這裡了。</p>}
              <small>已顯示 {visibleBooks.length}／{matches.length} 本</small>
            </div>
          </>}
    {capacityReached && <p className={style.capacity} role="status">書袋滿了，這次先借這 20 本吧。</p>}
  </section>;
}
