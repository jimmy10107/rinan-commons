import type { ApiOptions, Book, LibraryTransport, Liff, Loan } from "./reader";
import type { LoanContactFields } from "./contact";
import type { MembershipRequest } from "./member-login";
import type { CatalogBook, CatalogSnapshot } from "./circulation";
import type { PassportData, PassportLoan, PassportStamp, StampRequest } from "./reading-passport";
import { isBotanicalRecipe } from "./botanical-config";

export type ReviewBook = Book & { isbn?: string };
type ReviewLoan = Loan & LoanContactFields & { book_id: string; member_id: string };
type Role = "reader" | "staff";
type Fault = "stock-conflict" | "lost-receipt" | null;
const DAY = 86400000;
const MEMBER = "preview-reader";
const taipeiDay = (time: number) => new Date(time + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

// This adapter has no fetch, storage, SDK, email or production fallback.
// All mutations below live only in this browser component's memory.
export const reviewSdk: Liff = {
  init: async () => {},
  isLoggedIn: () => true,
  isInClient: () => false,
  logout: () => {},
  openWindow: () => {},
  login: () => {},
  getIDToken: () => "preview-only-not-a-credential",
  getDecodedIDToken: () => ({ name: "預覽讀者" }),
};

function failure(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

async function waitForPreview(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  await new Promise<void>((resolve, reject) => {
    const finish = () => { signal?.removeEventListener("abort", cancel); resolve(); };
    const timer = setTimeout(finish, 120);
    const cancel = () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); };
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

export function createReviewLibrary(catalog: ReviewBook[], clock = () => Date.now()) {
  const books = catalog.map(book => ({ ...book }));
  const roomOnly = new Set(books.filter(book => /^book-12[0-5]$/.test(book.id)).map(book => book.id));
  let sequence = 0;
  let fault: Fault = null;
  const loans: ReviewLoan[] = [];
  const events: { id: number; actor: string; action: string; created_at: string }[] = [];
  const stamps = new Map<string, PassportStamp>();
  let choices = { lineReminder: false, phone: "", email: "" };
  let challengeNumber = 0;
  let activeChallenge = "";

  function addLoan(book: ReviewBook, member = MEMBER, dueDays = 14, borrowedDays = 0) {
    sequence += 1;
    const loan: ReviewLoan = {
      id: "preview-loan-" + sequence,
      book_id: book.id,
      member_id: member,
      title: book.title,
      author: book.author,
      cover: book.cover,
      isbn: book.isbn,
      contact_code: "D" + String(sequence).padStart(7, "0"),
      contact_name: member === MEMBER ? "預覽讀者" : "預覽讀者乙",
      borrowed_at: new Date(clock() + borrowedDays * DAY).toISOString(),
      due_at: new Date(clock() + dueDays * DAY).toISOString(),
      returned_at: null,
      received_at: null,
      overdue: dueDays < 0 ? 1 : 0,
      renewed: null,
      stamp: 0,
    };
    loans.push(loan);
    events.push({ id: events.length + 1, actor: loan.contact_name!, action: "borrow", created_at: loan.borrowed_at });
    return loan;
  }

  if (books[7]) addLoan(books[7], MEMBER, 5, -9);
  if (books[3]) addLoan(books[3], "preview-other", -2, -16);
  if (books[2]) addLoan(books[2], "preview-other", 8, -6);
  if (books[12]) {
    const returned = addLoan(books[12], MEMBER, -7, -21);
    returned.returned_at = new Date(clock() - 8 * DAY).toISOString();
    returned.received_at = returned.returned_at;
    returned.overdue = 0;
    returned.stamp = 1;
  }

  function status(book: ReviewBook): CatalogBook {
    const held = loans.filter(loan => loan.book_id === book.id && !loan.returned_at).length;
    const current = held ? "已出借" : roomOnly.has(book.id) ? "限館內閱讀" : "可借閱";
    return { ...book, isbn: book.isbn || "", copies: 1, borrowed: held, status: current, available: current === "可借閱" ? 1 : 0 };
  }

  function catalogSnapshot(): CatalogSnapshot {
    const current = books.map(status);
    return { schemaVersion: 1, generatedAt: new Date(clock()).toISOString(), publicBorrowingEnabled: true,
      summary: { titles: current.length, copies: current.length, borrowedCopies: current.reduce((n, book) => n + book.borrowed, 0),
        availableCopies: current.reduce((n, book) => n + book.available, 0),
        availableTitles: current.filter(book => book.status === "可借閱").length,
        borrowedTitles: current.filter(book => book.status === "已出借").length,
        roomOnlyTitles: current.filter(book => book.status === "限館內閱讀").length, pausedTitles: 0 }, books: current };
  }

  function passport(): PassportData {
    const own: PassportLoan[] = loans.filter(loan => loan.member_id === MEMBER).map((loan): PassportLoan => {
      const borrowStamp = stamps.get(loan.id + ":borrow") || null;
      const returnStamp = stamps.get(loan.id + ":return") || null;
      const effectiveDueAt = new Date(Date.parse(loan.due_at) + (loan.renewed === 0 ? 18 * DAY : 0)).toISOString();
      return { id: loan.id, bookId: loan.book_id, title: loan.title, author: loan.author || "", cover: loan.cover || "", contactCode: loan.contact_code || "",
        borrowedAt: loan.borrowed_at, dueAt: loan.due_at, effectiveDueAt, returnedAt: loan.returned_at, receivedAt: loan.received_at || null,
        renewal: loan.renewed == null ? "none" : loan.renewed === 0 ? "pending" : "completed",
        overdue: !loan.returned_at && taipeiDay(Date.parse(effectiveDueAt)) < taipeiDay(clock()),
        eligibleKinds: [...(!borrowStamp ? ["borrow" as const] : []), ...(loan.returned_at && loan.received_at && borrowStamp && !returnStamp ? ["return" as const] : [])],
        stamps: { borrow: borrowStamp, return: returnStamp } };
    }).reverse();
    const collected = own.flatMap(loan => [loan.stamps.borrow, loan.stamps.return].filter((stamp): stamp is PassportStamp => Boolean(stamp)))
      .sort((a, b) => b.stampedAt.localeCompare(a.stampedAt));
    return { schemaVersion: 1, generatedAt: new Date(clock()).toISOString(), loans: own, stamps: collected,
      summary: { borrowedBooks: new Set(own.map(loan => loan.bookId)).size, borrowCount: own.length, openLoans: own.filter(loan => !loan.returnedAt).length,
        returnedLoans: own.filter(loan => loan.returnedAt).length, receivedReturns: own.filter(loan => loan.returnedAt && loan.receivedAt).length,
        stampCount: collected.length, borrowStamps: collected.filter(stamp => stamp.kind === "borrow").length, returnStamps: collected.filter(stamp => stamp.kind === "return").length,
        claimableStamps: own.reduce((n, loan) => n + loan.eligibleKinds.length, 0) } };
  }

  function selected(options: ApiOptions): string[] {
    const body = options.body as { ids?: unknown } | undefined;
    const ids = options.ids ?? body?.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 20 || ids.some(id => typeof id !== "string")) {
      throw failure("請選擇 1 至 20 本書。", 400);
    }
    return [...new Set(ids)] as string[];
  }

  function transport(role: Role): LibraryTransport {
    return async <T,>(_sdk: Liff, path: string, options: ApiOptions = {}): Promise<T> => {
      await waitForPreview(options.signal);
      const url = new URL(path, "https://preview.invalid");
      const method = options.method ?? (options.body !== undefined || options.ids !== undefined ? "POST" : "GET");
      if (url.pathname.startsWith("/api/admin/") && role !== "staff") throw failure("需要工作人員權限。", 403);
      let result: unknown;
      if (url.pathname === "/api/catalog" && method === "GET") {
        result = catalogSnapshot();
      } else if (url.pathname === "/api/me/passport" && method === "GET") {
        result = passport();
      } else if (url.pathname === "/api/me/stamps" && method === "POST") {
        const input = options.body as StampRequest;
        if (!input || !["borrow", "return"].includes(input.kind) || !["rice", "river", "rail"].includes(input.design)) throw failure("請選擇章的種類與圖案。", 400);
        if (input.recipe !== undefined && (input.design !== "rice" || !isBotanicalRecipe(input.recipe))) throw failure("請重新選擇植物章。", 400);
        if (input.paper !== undefined && (input.kind !== "borrow" || input.design !== "rice" || input.recipe !== undefined || !Number.isInteger(input.paper) || input.paper < 0 || input.paper > 5)) throw failure("請重新選擇紙材。", 400);
        const loan = loans.find(loan => loan.id === input.loanId && loan.member_id === MEMBER);
        if (!loan) throw failure("找不到這筆借閱紀錄。", 404);
        if (input.kind === "return" && (!loan.returned_at || !loan.received_at)) throw failure("等工作人員點收後，就能蓋歸還紀念章。", 409);
        const id = input.loanId + ":" + input.kind;
        const existing = stamps.get(id);
        const base = stamps.get(input.loanId + ":borrow");
        if (!existing && input.kind === "return" && input.recipe && !base) throw failure("先選紙、蓋書名章，再來套印。", 409);
        const stamp: PassportStamp = existing || { id, loanId: input.loanId, kind: input.kind, design: input.design,
          eventAt: input.kind === "borrow" ? loan.borrowed_at : loan.received_at!, stampedAt: new Date(clock()).toISOString(),
          ...(input.paper !== undefined ? { paper: input.paper } : {}),
          ...(input.recipe ? { recipe: { ...input.recipe }, ...(input.kind === "return" ? { paper: base?.paper ?? 0 } : {}) } : {}) };
        stamps.set(id, stamp);
        result = { schemaVersion: 1, stamp, alreadyStamped: Boolean(existing) };
      } else if (url.pathname === "/api/books" && method === "GET") {
        const query = (url.searchParams.get("q") || "").trim().toLocaleLowerCase();
        result = books.filter(book => [book.title, book.author, book.id, book.isbn].some(value => value?.toLocaleLowerCase().includes(query))).map(status);
      } else if (url.pathname === "/api/me/loans" && method === "GET") {
        result = loans.filter(loan => loan.member_id === MEMBER).reverse();
      } else if (url.pathname === "/api/admin/loans" && method === "GET") {
        result = [...loans].sort((a, b) => Number(Boolean(a.returned_at)) - Number(Boolean(b.returned_at)) || a.due_at.localeCompare(b.due_at));
      } else if (url.pathname === "/api/admin/events" && method === "GET") {
        result = [...events].reverse();
      } else if (url.pathname === "/api/me/contact") {
        if (method === "PUT") {
          const input = options.body as Partial<typeof choices>;
          choices = { ...choices, lineReminder: Boolean(input.lineReminder) };
        }
        result = { ...choices, officialAccountId: null, pushConfigured: false };
      } else if (url.pathname === "/api/borrow" && method === "POST") {
        const ids = selected(options);
        const picked = ids.map(id => books.find(book => book.id === id));
        if (picked.some(book => !book)) throw failure("找不到這本館藏。", 409);
        if (fault === "stock-conflict") {
          fault = null;
          addLoan(picked[0]!, "preview-other", 14);
          throw failure("其中一本剛被借走。請重新確認書況與已選書單。", 409);
        }
        if (picked.some(book => !status(book!).available)) throw failure("館藏不足，或你已借閱這本書。請重新確認書單。", 409);
        const friend = options.extraHeaders?.["X-Library-Friend"] === "1";
        const added = picked.map(book => addLoan(book!, MEMBER, friend ? 18 : 14));
        for (const loan of added) loan.renewed = friend ? 0 : null;
        result = { ok: true, due: added[0].due_at, loans: added.map(loan => ({ id: loan.id, book_id: loan.book_id, contact_code: loan.contact_code })) };
        if (fault === "lost-receipt") {
          fault = null;
          throw new TypeError("模擬連線中斷：借閱結果需要重新核對。");
        }
      } else if (url.pathname === "/api/admin/return" && method === "POST") {
        const ids = selected(options);
        let changed = 0;
        for (const loan of loans) {
          if (!ids.includes(loan.id) || loan.returned_at) continue;
          loan.returned_at = new Date(clock()).toISOString();
          loan.received_at = loan.returned_at;
          loan.stamp = taipeiDay(clock()) <= taipeiDay(Date.parse(loan.due_at)) ? 1 : 0;
          loan.overdue = 0;
          changed += 1;
          events.push({ id: events.length + 1, actor: "預覽工作人員", action: "return", created_at: loan.returned_at });
        }
        result = { changed };
      } else if (url.pathname === "/api/admin/catalog") {
        if (method !== "GET") {
          const body = options.body as { ids: string[]; roomOnly: boolean };
          for (const id of body.ids) body.roomOnly ? roomOnly.add(id) : roomOnly.delete(id);
          result = { ok: true };
        } else {
          result = books.map(book => ({ id: book.id, title: book.title, roomOnly: roomOnly.has(book.id) }));
        }
      } else if (url.pathname === "/api/admin/followup" && method === "POST") {
        const body = options.body as { id: string; note: string };
        const loan = loans.find(item => item.id === body.id && !item.returned_at);
        if (!loan) throw failure("此書已結案。", 409);
        loan.followups = [new Date(clock()).toISOString() + " · 預覽工作人員 · " + body.note, loan.followups].filter(Boolean).join("\n");
        result = { ok: true };
      } else {
        throw failure("這項操作不在流程預覽範圍內。", 404);
      }
      return structuredClone(result) as T;
    };
  }

  const membership: MembershipRequest = async (path, body) => {
    await waitForPreview();
    if (path === "/api/auth/start") {
      activeChallenge = "preview-challenge-" + ++challengeNumber;
      return { id: activeChallenge };
    }
    if (body.id !== activeChallenge || body.code !== "246810") throw failure("預覽請輸入驗證碼 246810。", 400);
    return { token: "preview-session-only" };
  };

  return {
    readerApi: transport("reader"),
    staffApi: transport("staff"),
    membership,
    armFault: (next: Fault) => { fault = next; },
  };
}
