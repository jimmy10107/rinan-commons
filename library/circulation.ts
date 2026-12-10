import type { Book } from "./reader";

export const circulationEvent = "library:circulation-updated";
export type ReaderDestination = "books" | "current" | "history";
export type CatalogBook = Book & { isbn: string; copies: number; borrowed: number };
export type CatalogSnapshot = {
  schemaVersion: 1;
  generatedAt: string;
  publicBorrowingEnabled: boolean;
  summary: {
    titles: number; copies: number; borrowedCopies: number; availableCopies: number;
    availableTitles: number; borrowedTitles: number; roomOnlyTitles: number; pausedTitles: number;
  };
  books: CatalogBook[];
};

const statuses = ["可借閱", "已出借", "限館內閱讀", "暫停借閱"];
const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** A failed or incompatible response must never become an empty/available shelf. */
export function parseCatalog(value: unknown): CatalogSnapshot {
  if (!value || typeof value !== "object") throw new Error("館藏資料尚未同步，請再試一次。");
  const data = value as CatalogSnapshot;
  if (data.schemaVersion !== 1 || !Number.isFinite(Date.parse(data.generatedAt)) || typeof data.publicBorrowingEnabled !== "boolean" || !Array.isArray(data.books) || !data.summary) {
    throw new Error("館藏資料格式尚未更新，請稍後重新讀取。");
  }
  const ids = new Set<string>();
  const summary = { titles: data.books.length, copies: 0, borrowedCopies: 0, availableCopies: 0,
    availableTitles: 0, borrowedTitles: 0, roomOnlyTitles: 0, pausedTitles: 0 };
  for (const book of data.books) {
    if (!book || typeof book.id !== "string" || !book.id || ids.has(book.id) || typeof book.title !== "string" ||
      typeof book.author !== "string" || typeof book.cover !== "string" || !statuses.includes(book.status || "") ||
      !count(book.copies) || !count(book.borrowed) || !count(book.available) ||
      book.available !== (book.status === "可借閱" ? Math.max(0, book.copies - book.borrowed) : 0)) {
      throw new Error("館藏數量尚未核對完成，請重新讀取。");
    }
    ids.add(book.id);
    summary.copies += book.copies;
    summary.borrowedCopies += book.borrowed;
    summary.availableCopies += book.available;
    if (book.status === "可借閱") summary.availableTitles++;
    else if (book.status === "已出借") summary.borrowedTitles++;
    else if (book.status === "限館內閱讀") summary.roomOnlyTitles++;
    else summary.pausedTitles++;
  }
  if (Object.entries(summary).some(([key, number]) => data.summary[key as keyof typeof summary] !== number)) {
    throw new Error("館藏總數正在核對，請重新讀取。");
  }
  return data;
}

/** Book links and personal destinations survive both phone and LINE sign-in. */
export function readerDestination(search: string, fallback: ReaderDestination = "books"): ReaderDestination {
  const params = new URLSearchParams(search);
  if (/^book-\d{3,}$/.test(params.get("book") || "")) return "books";
  const view = params.get("view");
  if (view === "passport" || view === "history") return "history";
  if (view === "loans" || view === "current") return "current";
  if (view === "books") return "books";
  return fallback;
}

export function destinationView(destination: ReaderDestination): string {
  return destination === "history" ? "passport" : destination === "current" ? "loans" : "books";
}

/** LIFF may restore a book link in the same render that resumes pending login. */
export function readerBook(search: string, fallback = ""): string {
  const params = new URLSearchParams(search);
  const current = params.get("book") || "";
  if (/^book-\d{3,}$/.test(current)) return current;
  // A deliberate personal-tab navigation should not resurrect an old book link.
  if (params.has("view")) return "";
  return /^book-\d{3,}$/.test(fallback) ? fallback : "";
}

/** Broadcast only a refresh signal. No member, book, loan or credential is stored. */
export function announceCirculationChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(circulationEvent));
  try { window.localStorage.setItem(circulationEvent, String(Date.now())); } catch { /* Focus/polling remain available. */ }
}
