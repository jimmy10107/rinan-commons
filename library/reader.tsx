"use client";

import { ScanBook, CatalogPolicies, Metrics } from "./desk-tools";
import Script from "next/script";
import { MemberLogin, libraryApi, type Profile } from "./member-login";
import { useEffect, useMemo, useRef, useState } from "react";
import styles from "./reader.module.css";
import accountStyles from "./account.module.css";
import { BorrowerChat, ContactSettings, StaffContact, useReaderContact, type BorrowedBook, type LoanContactFields } from "./contact";


const liffId = "2012936362-g8hruTYz";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export type Liff = {
  init(options: { liffId: string }): Promise<void>;
  isLoggedIn(): boolean;
  isInClient(): boolean;
  logout(): void;
  openWindow(options: { url: string; external: boolean }): void;
  getDecodedIDToken?(): { name?: string } | null;
  getFriendship?(): Promise<{ friendFlag: boolean }>;
  login(options: { redirectUri: string }): void;
  getIDToken(): string | null;
  getAccessToken?(): string | null;
};

export type Book = { id: string; title: string; author: string; cover: string; status?: string; available: number };
export type Loan = {
  id: string;
  title: string;
  member_id?: string;
  borrowed_at: string;
  due_at: string;
  returned_at: string | null;
  book_id?: string;
  stamp?: number;
  overdue?: number;
  isbn?: string;
  followups?: string;
  renewed?: number | null;
};
type AuditEvent = { id: number; actor: string; action: string; created_at: string };
export type Tab = "books" | "current" | "history" | "staff-loans" | "staff-events";

const tabs: Record<Tab, string> = {
  books: "找書",
  current: "我的借閱",
  history: "借閱紀錄",
  "staff-loans": "全部借閱",
  "staff-events": "異動日誌",
};

export type ApiOptions = {
  ids?: string[];
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  extraHeaders?: Record<string,string>;
};

export type LibraryTransport = <T>(sdk: Liff, path: string, options?: ApiOptions) => Promise<T>;

export class LibraryApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function callApi<T>(sdk: Liff, path: string, options: ApiOptions = {}): Promise<T> {
  const token = sdk.getIDToken();
  if (!token) throw new LibraryApiError("LINE 登入已過期，請重新登入。", 401);
  const body = options.body ?? (options.ids ? { ids: options.ids } : undefined);
  const controller = new AbortController();
  const cancel = () => controller.abort(options.signal?.reason);
  if (options.signal?.aborted) cancel();
  else options.signal?.addEventListener("abort", cancel, { once: true });
  // A timed-out write may already be committed; keep this a transport error for reconciliation.
  const timeout = setTimeout(() => controller.abort(new DOMException("連線逾時，請檢查網路並重新讀取。", "TimeoutError")), 15000);
  try {
    const response = await fetch(new URL(path, libraryApi), {
      method: options.method ?? (body === undefined ? "GET" : "POST"),
      headers: {
        Authorization: "Bearer " + token,
        ...options.extraHeaders,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new LibraryApiError(data?.error || "暫時無法讀取借閱資料。", response.status);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", cancel);
  }
}

function taipeiDate(value: string) {
  const iso = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

let liffInitialization: Promise<Liff> | undefined;

function initializeLiff() {
  if (liffInitialization) return liffInitialization;

  const sdk = (window as Window & { liff?: Liff }).liff;
  if (!sdk) return Promise.reject(new Error("無法載入 LINE 登入，請重新開啟借閱頁。"));

  // The LIFF endpoint is /library/. Keep its callback query when the host redirects to /library.
  const url = new URL(window.location.href);
  if (url.pathname.endsWith("/library")) {
    url.pathname += "/";
    window.history.replaceState(window.history.state, "", url);
  }
  liffInitialization = sdk.init({ liffId }).then(() => sdk).catch(error => {
    liffInitialization = undefined;
    throw error;
  });
  return liffInitialization;
}

type Account = { memberId: string; isAdmin: boolean };

function AccountSession({ sdk, admin, liffUrl }: { sdk: Liff; admin: boolean; liffUrl: string }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [revision, setRevision] = useState(0);
  const signedIn = sdk.isLoggedIn();
  const inLine = sdk.isInClient();
  const nickname = signedIn ? sdk.getDecodedIDToken?.()?.name : undefined;

  useEffect(() => {
    if (!signedIn || !admin) return;
    const controller = new AbortController();
    callApi<Account>(sdk, "/api/me/account", { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setAccount(result);
    }).catch(e => {
      if (controller.signal.aborted) return;
      setError(e instanceof LibraryApiError && e.status === 401
        ? "LINE 登入已過期，請重新登入後再開啟管理後台。"
        : "暫時無法確認管理員權限，請再試一次。");
    });
    return () => controller.abort();
  }, [sdk, admin, signedIn, revision]);

  function login() {
    setActionError("");
    try {
      const uri = new URL(window.location.pathname, window.location.origin);
      if (inLine) {
        // The LIFF browser always uses the account signed in to the LINE app.
        sdk.openWindow({ url: uri.href, external: true });
        return;
      }
      if (signedIn) sdk.logout();
      sdk.login({ redirectUri: uri.href });
    } catch {
      setActionError("無法開啟登入頁，請使用下方的 LINE 連結。");
    }
  }

  function checkAgain() {
    setAccount(null);
    setError("");
    setActionError("");
    setCopyStatus("");
    setRevision(n => n + 1);
  }

  async function copyId() {
    if (!account) return;
    try {
      await navigator.clipboard.writeText(account.memberId);
      setCopyStatus("已複製我的識別碼。");
    } catch {
      setCopyStatus("請選取上方識別碼並複製。");
    }
  }

  const denied = signedIn && account?.isAdmin === false;
  const checking = signedIn && admin && !account && !error;
  return <>
    <section className={accountStyles.account} aria-label="LINE 登入帳戶">
      <p role="status">{!signedIn ? "請先登入 LINE。" : error || (checking ? "正在核對管理員權限…" :
        denied ? "已登入 LINE，目前帳戶沒有借閱管理權限。" :
        admin ? "已登入借閱管理後台。" : "已登入 LINE。")}{nickname && <>　{nickname}</>}</p>
      {denied && <p>請用獲授權的 LINE 帳戶登入，或將下方識別碼私下提供給稻站，核對此借閱系統的帳戶。</p>}
      {admin && account && <details>
        <summary>查看我的借閱系統 LINE 識別碼</summary>
        <input aria-label="我的 LINE 識別碼" readOnly value={account.memberId} onFocus={event => event.target.select()} />
        <button type="button" onClick={() => void copyId()}>複製我的識別碼</button>
        <span role="status"> {copyStatus}</span>
      </details>}
      <div className={accountStyles.actions}>
        {(!signedIn && inLine) ? <a href={liffUrl}>以 LINE 重新開啟</a> :
          <button type="button" onClick={login}>{signedIn
            ? (inLine ? "用外部瀏覽器登入其他帳戶" : "重新登入／切換 LINE 帳戶")
            : (admin ? "以 LINE 登入管理後台" : "以 LINE 登入借閱")}</button>}
        {admin && signedIn && <button type="button" disabled={checking} onClick={checkAgain}>重新確認權限</button>}
      </div>
      {denied && <p>{inLine ? "LINE 內會沿用手機目前的帳戶。" : "若登入後仍是同一帳戶，可在瀏覽器無痕視窗開啟管理頁，再用管理員的 LINE 掃碼登入。"}</p>}
      {actionError && <p role="alert">{actionError} <a href={liffUrl}>開啟 LINE</a></p>}
    </section>
    {signedIn && (!admin || account?.isAdmin) && <LibraryRecords sdk={sdk} admin={admin} />}
  </>;
}

function PhoneReader({ line }: { line: Liff | null }) {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [wanted,setWanted]=useState("");
  const [ticket,setTicket] = useState("");
  const [hideLine, setHideLine] = useState(false);
  const [state, setState] = useState<{
    profile: Profile | null;
    linked: boolean;
    chat: boolean;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setToken(sessionStorage.getItem("library-member-session") || "");
    setTicket(new URLSearchParams(window.location.hash.slice(1)).get("chat") || "");
    const book=new URLSearchParams(location.search).get("book")||"";
    if(/^book-\d{3,}$/.test(book))setWanted(book);
    setReady(true);
  }, []);
  const phoneSdk = useMemo<Liff | null>(
    () =>
      token
        ? {
            init: async () => {},
            isLoggedIn: () => true,
            isInClient: () => false,
            logout: () => {},
            openWindow: () => {},
            login: () => {},
            getIDToken: () => token,

          }
        : null,
    [token, line],
  );
  const auth = phoneSdk || (!hideLine && line?.isLoggedIn() ? line : null);
  useEffect(() => {
    if (!auth) {
      setState(null);
      return;
    }
    const abort = new AbortController();
    setState(null);
    callApi<{ profile: Profile | null; linked: boolean; chat: boolean }>(
      auth,
      "/api/me/profile",
      { signal: abort.signal },
    )
      .then((r) => {
        if (!abort.signal.aborted) setState(r);
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        if (e instanceof LibraryApiError && e.status === 401 && phoneSdk) {
          sessionStorage.removeItem("library-member-session");
          setToken("");
        }
        setNotice(e.message);
      });
    return () => abort.abort();
  }, [auth, revision, phoneSdk]);
  async function connect() {
    if (!phoneSdk || busy) return;
    if (!line?.isLoggedIn()) {
      if (line)
        line.login({
          redirectUri: new URL(window.location.pathname, window.location.origin)
            .href,
        });
      else window.location.assign("https://liff.line.me/" + liffId);
      return;
    }
    setBusy(true);
    try {
      await callApi(phoneSdk, "/api/me/line", {
        method: "POST",
        extraHeaders: { "X-Library-Line": line.getIDToken() || "" },
      });
      setNotice("已連結 LINE。");
      setRevision((n) => n + 1);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "連結失敗。");
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    if (!phoneSdk) return;
    try {
      await callApi(phoneSdk, "/api/auth/logout", { method: "POST" });
    } catch {
      /* Clear this browser even when offline. */
    }
    sessionStorage.removeItem("library-member-session");
    setToken("");
    setHideLine(true);
    setState(null);
    setNotice("已登出會員。");
  }
  if (!ready) return <p role="status">載入會員登入…</p>;
  return <>
    {!auth && <section className={styles.loginIntro}>
      <p className={styles.eyebrow}>接著，完成你的借閱</p>
      <h2>登入稻站會員</h2>
      <p>用手機號碼找到帳號，驗證碼會寄到註冊信箱。</p>
      {wanted && <p>已保留館藏 {wanted.slice(5)}，登入後可核對書名與借期。</p>}
      <a href={basePath + "/books/index.html#collection"}>還想看看？先逛書架 ↗</a>
    </section>}
    {auth && !state && <div className={styles.loginIntro}>
      <p role="status">{notice || "正在載入會員資料…"}</p>
      {notice && <button type="button" onClick={() => { setNotice(""); setRevision(value => value + 1); }}>重新讀取會員資料</button>}
    </div>}
    {(!auth || (state && !state.profile) || (ticket && !phoneSdk)) && <>
      {auth && state && !state.profile && <p className={styles.supporting}>你可在下方查看原有借閱。首次借書請先註冊稻站會員，或登入已建立的手機會員。</p>}
      <MemberLogin onLogin={value => { sessionStorage.setItem("library-member-session", value); setToken(value); setNotice(""); }} />
      {!auth && <p className={styles.supporting}><a href={"https://liff.line.me/" + liffId}>以 LINE 開啟，查看原有借閱 ↗</a></p>}
    </>}
    {state?.profile && <details className={styles.memberSettings} open={Boolean(ticket) || undefined}>
      <summary><span>{state.profile.name}</span><span>會員設定</span></summary>
      <p>{state.profile.phone} · {state.profile.email}</p>
      <details className={styles.inlineDetails} open={Boolean(ticket) || undefined}>
        <summary>LINE 連結與還書提醒</summary>
        <p>加入 @914zikih，傳送「綁定借閱」，再開啟聊天室回覆的連結確認。完成後，下次可選好友借期。</p>
        {phoneSdk && !state.linked && <button type="button" disabled={busy} onClick={() => void connect()}>連結原有 LINE 借閱紀錄</button>}
        {ticket && phoneSdk ? <button type="button" disabled={busy} onClick={async () => {
          if (busy) return;
          setBusy(true);
          try {
            const result = await callApi<{ url: string }>(phoneSdk, "/api/me/chat", { body: { ticket } });
            window.location.assign(result.url);
          } catch (error) { setNotice(error instanceof Error ? error.message : "請重新開啟聊天室連結。"); }
          finally { setBusy(false); }
        }}>確認綁定會員並接收還書提醒</button> : state.chat ? <p>已綁定稻站聊天室</p> : <a href="https://line.me/R/oaMessage/%40914zikih/?%E7%B6%81%E5%AE%9A%E5%80%9F%E9%96%B1">加入稻站好友並傳送「綁定借閱」 ↗</a>}
      </details>
      <div className={styles.actions}>{phoneSdk ? <button type="button" disabled={busy} onClick={() => void logout()}>登出會員</button> : <button type="button" onClick={() => { setHideLine(true); setState(null); }}>改用手機號碼登入</button>}</div>
    </details>}
    {notice && state && <p role="status" className={styles.notice}>{notice}</p>}
    {auth && state && <LibraryRecords key={state.profile?.phone || "existing"} wanted={wanted} sdk={auth} admin={false} registered={Boolean(state.profile)} linked={state.chat} />}
  </>;
}

export function LibraryReader({ admin = false }: { admin?: boolean }) {
  const [sdk, setSdk] = useState<Liff | null>(null);
  const [loginError, setLoginError] = useState("");
  const liffUrl = "https://liff.line.me/" + liffId + (admin ? "/admin/" : "");
  return (
    <main id="content" className={styles.container}>
      <header className={styles.header}>
        <a href={basePath + "/books/index.html"}>← 稻站書架</a>
        <h1>{admin ? "借閱管理" : "稻站書架借閱"}</h1>
        {!admin && <p>在往返之間，認識日南。</p>}
      </header>
      {!admin && <details className={styles.privacy}>
        <summary>借閱與還書說明</summary>
        <p>一般借期 14 天；已完成資格確認的 LINE 好友可借 18 天，到期仍未歸還則免費續借一次。還書請面交工作人員，LINE 提醒可自行選擇。</p>
      </details>}
      <Script
        src="https://static.line-scdn.net/liff/edge/2/sdk.js"
        onReady={() => {
          void initializeLiff().then(setSdk).catch(() => setLoginError("LINE 登入暫時無法連線。"));
        }}
        onError={() => setLoginError("LINE 登入元件載入失敗。")}
      />
      {!admin && <PhoneReader line={sdk}/>}
      {!sdk && admin && <section className={accountStyles.account} aria-label="LINE 登入帳戶">
        <p role="status">{loginError || "正在連線至 LINE…"}</p>
        <div className={accountStyles.actions}>
          <a href={liffUrl}>{admin ? "以 LINE 開啟管理後台" : "以 LINE 開啟借閱頁"}</a>
          {loginError && <button type="button" onClick={() => window.location.reload()}>重新載入</button>}
        </div>
      </section>}
      {sdk && admin && <AccountSession sdk={sdk} admin={admin} liffUrl={liffUrl} />}
    </main>
  );
}

type ContactLoan = Loan & LoanContactFields;
type ReceiptBook = BorrowedBook & { due_at?: string };
type Receipt = { kind: "borrow" | "return"; books: ReceiptBook[]; date: string; autoRenew: boolean; changed?: number; reconciled?: boolean };
type PendingAttempt = { kind: "borrow" | "return"; books: Book[]; loans: ContactLoan[]; friend: boolean };

function errorStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error && typeof error.status === "number") return error.status;
  return undefined;
}

function loanIsOverdue(loan: Loan) {
  if (loan.returned_at) return false;
  if (loan.overdue !== undefined) return Boolean(loan.overdue);
  // A friend's first due date can be extended once by the existing backend.
  const due = loan.due_at.includes("T") ? loan.due_at : loan.due_at.replace(" ", "T") + "Z";
  const effectiveDue = new Date(new Date(due).getTime() + (loan.renewed === 0 ? 18 : 0) * 86400000).toISOString();
  return taipeiDate(effectiveDue) < taipeiDate(new Date().toISOString());
}

export function LibraryRecords({ sdk, admin, registered = true, linked = false, wanted = "", api = callApi, preview = false, initialTab }: {
  sdk: Liff;
  admin: boolean;
  registered?: boolean;
  linked?: boolean;
  wanted?: string;
  api?: LibraryTransport;
  preview?: boolean;
  initialTab?: Tab;
}) {
  const [tier, setTier] = useState<"general" | "friend" | null>(null);
  const term = linked ? (tier ?? "friend") : "general";
  const contact = useReaderContact(sdk, api, !admin && !preview);
  const [tab, setTab] = useState<Tab>(initialTab ?? (admin ? "staff-loans" : "books"));
  const [phase, setPhase] = useState<"list" | "confirm" | "success">("list");
  const [query, setQuery] = useState("");
  const [deskSearch, setDeskSearch] = useState("");
  const [staffFilter, setStaffFilter] = useState<"pending" | "returned" | "all">("pending");
  const [historyFilter, setHistoryFilter] = useState<"all" | "returned" | "current">("all");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [rows, setRows] = useState<(Book | ContactLoan | AuditEvent)[]>([]);
  const [basket, setBasket] = useState<Record<string, Book>>({});
  const [deskBasket, setDeskBasket] = useState<Record<string, ContactLoan>>({});
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [uncertain, setUncertain] = useState<PendingAttempt | null>(null);
  const [deskConfirmed, setDeskConfirmed] = useState(false);
  const [noteFor, setNoteFor] = useState("");
  const [note, setNote] = useState("");
  const submitGuard = useRef(false);
  const wantedApplied = useRef("");
  const confirmation = useRef<HTMLElement>(null);
  const receiptPanel = useRef<HTMLElement>(null);
  const selectedBooks = Object.values(basket);
  const selectedLoans = Object.values(deskBasket);
  const activeSelection = admin ? selectedLoans : selectedBooks;
  const locked = busy || checking || Boolean(uncertain);
  const expectedDate = taipeiDate(new Date(Date.now() + (term === "friend" ? 18 : 14) * 86400000).toISOString());

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    setRows([]);
    async function load() {
      try {
        const path = tab === "books" ? "/api/books?q=" + encodeURIComponent(query)
          : tab === "staff-loans" ? "/api/admin/loans"
          : tab === "staff-events" ? "/api/admin/events" : "/api/me/loans";
        const data = await api<(Book | ContactLoan | AuditEvent)[]>(sdk, path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setRows(data);
        if (tab === "books") {
          const fresh = data.filter((row): row is Book => "available" in row);
          const chosen = wanted && wantedApplied.current !== wanted ? fresh.find(book => book.id === wanted) : undefined;
          if (chosen) wantedApplied.current = wanted;
          setBasket(previous => {
            const next = { ...previous };
            for (const book of fresh) if (next[book.id]) next[book.id] = book;
            if (chosen && chosen.available > 0) next[chosen.id] = chosen;
            return next;
          });
        }
        if (tab === "staff-loans") {
          setDeskBasket(previous => {
            const next = { ...previous };
            for (const row of data) if ("due_at" in row && next[row.id]) next[row.id] = row;
            return next;
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "暫時無法讀取，請再試一次。");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = window.setTimeout(() => void load(), tab === "books" && query ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [sdk, api, tab, query, revision, wanted]);

  useEffect(() => {
    if (phase === "confirm") confirmation.current?.focus();
    if (phase === "success") receiptPanel.current?.focus();
  }, [phase]);

  const visibleRows = useMemo(() => rows.filter(row => {
    if (tab === "current") return "due_at" in row && !row.returned_at;
    if (tab === "history" && "due_at" in row) return historyFilter === "all" || (historyFilter === "returned" ? Boolean(row.returned_at) : !row.returned_at);
    if (tab !== "staff-loans" || !("due_at" in row)) return true;
    if (staffFilter === "pending" && row.returned_at) return false;
    if (staffFilter === "returned" && !row.returned_at) return false;
    if (onlyOverdue && !loanIsOverdue(row)) return false;
    const needle = deskSearch.trim().toLocaleLowerCase();
    return !needle || [row.title, row.book_id, row.contact_code, row.contact_name, row.member_id].some(value => value?.toLocaleLowerCase().includes(needle));
  }), [rows, tab, historyFilter, staffFilter, onlyOverdue, deskSearch]);

  function changeTab(next: Tab) {
    if (busy || checking) return;
    setTab(next);
    setPhase("list");
    setReceipt(null);
    if (!uncertain) { setMessage(""); setActionError(""); }
    if (tab === next) setRevision(value => value + 1);
  }

  function toggleBook(book: Book) {
    if (locked) return;
    setBasket(previous => {
      const next = { ...previous };
      if (next[book.id]) delete next[book.id];
      else if (book.available > 0 && Object.keys(next).length < 20) next[book.id] = book;
      return next;
    });
    setActionError("");
  }

  function toggleLoan(loan: ContactLoan) {
    if (locked) return;
    setDeskBasket(previous => {
      const next = { ...previous };
      if (next[loan.id]) delete next[loan.id];
      else if (!loan.returned_at && Object.keys(next).length < 20) next[loan.id] = loan;
      return next;
    });
    setDeskConfirmed(false);
    setActionError("");
  }

  async function refreshChosenBooks(books: Book[]) {
    const found = await Promise.all(books.map(async book => {
      const current = await api<Book[]>(sdk, "/api/books?q=" + encodeURIComponent(book.title));
      return current.find(row => row.id === book.id) ?? { ...book, available: 0, status: "館藏狀態待確認" };
    }));
    setBasket(previous => {
      const next = { ...previous };
      for (const book of found) if (next[book.id]) next[book.id] = book;
      return next;
    });
  }

  async function startConfirmation() {
    if (locked || !activeSelection.length) return;
    setPhase("confirm");
    setActionError("");
    setCheckError("");
    setDeskConfirmed(false);
    setChecking(true);
    try {
      if (admin) {
        const latest = await api<ContactLoan[]>(sdk, "/api/admin/loans");
        setDeskBasket(previous => Object.fromEntries(Object.values(previous).map(loan => [loan.id, latest.find(item => item.id === loan.id) ?? { ...loan, returned_at: "unknown" }])));
      } else await refreshChosenBooks(selectedBooks);
    } catch (error) {
      setCheckError(error instanceof Error ? error.message : "目前無法核對最新紀錄，請稍後重試。");
    } finally { setChecking(false); }
  }

  async function reconcile() {
    if (!uncertain || submitGuard.current) return;
    submitGuard.current = true;
    setBusy(true);
    setActionError("");
    try {
      const latest = await api<ContactLoan[]>(sdk, uncertain.kind === "borrow" ? "/api/me/loans" : "/api/admin/loans");
      if (uncertain.kind === "borrow") {
        const matched = uncertain.books.flatMap(book => {
          const loan = latest.find(row => row.book_id === book.id && !row.returned_at);
          return loan ? [{ book, loan }] : [];
        });
        setBasket(previous => {
          const next = { ...previous };
          matched.forEach(({ book }) => { delete next[book.id]; });
          return next;
        });
        if (matched.length === uncertain.books.length) {
          setReceipt({ kind: "borrow", books: matched.map(({ book, loan }) => ({ title: book.title, contact_code: loan.contact_code, due_at: loan.due_at })), date: "", autoRenew: uncertain.friend, reconciled: true });
          setPhase("success");
          setMessage("已從你的借閱紀錄確認這批書，請依下方日期歸還。");
        } else {
          setTab("current");
          setPhase("list");
          setMessage(matched.length ? `已確認 ${matched.length} 本在你的借閱中；其餘選書仍保留，請先核對下方紀錄。` : "最新紀錄尚未找到這批選書。選書仍保留；如不確定是否借閱成功，請向工作人員確認。");
        }
      } else {
        const completed = uncertain.loans.filter(loan => latest.some(row => row.id === loan.id && row.returned_at));
        setDeskBasket(previous => {
          const next = { ...previous };
          completed.forEach(loan => { delete next[loan.id]; });
          return next;
        });
        setTab("staff-loans");
        setPhase("list");
        setMessage(`已核對點收紀錄：${completed.length} 本已歸還，${uncertain.loans.length - completed.length} 本仍待確認。`);
      }
      setUncertain(null);
      setCheckError("");
      setRevision(value => value + 1);
    } catch (error) {
      setActionError((error instanceof Error ? error.message : "目前無法讀取紀錄。") + " 結果仍待確認，請稍後重新核對，先不要重送。");
    } finally { submitGuard.current = false; setBusy(false); }
  }

  async function submit() {
    if (submitGuard.current || locked || phase !== "confirm" || !activeSelection.length || checkError || (!admin && !registered)) return;
    if (admin ? (!deskConfirmed || selectedLoans.some(loan => loan.returned_at)) : selectedBooks.some(book => book.available <= 0)) return;
    const attempt: PendingAttempt = { kind: admin ? "return" : "borrow", books: selectedBooks, loans: selectedLoans, friend: term === "friend" };
    submitGuard.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      if (attempt.kind === "borrow") {
        const result = await api<{ due: string; loans?: { book_id: string; contact_code: string }[] }>(sdk, "/api/borrow", {
          ids: attempt.books.map(book => book.id), extraHeaders: attempt.friend ? { "X-Library-Friend": "1" } : {},
        });
        const date = taipeiDate(result.due);
        setReceipt({ kind: "borrow", date, autoRenew: attempt.friend, books: attempt.books.map(book => ({ title: book.title, due_at: result.due, contact_code: result.loans?.find(loan => loan.book_id === book.id)?.contact_code })) });
        setBasket({});
      } else {
        const result = await api<{ changed: number }>(sdk, "/api/admin/return", { ids: attempt.loans.map(loan => loan.id) });
        setReceipt({ kind: "return", date: taipeiDate(new Date().toISOString()), autoRenew: false, changed: result.changed, books: attempt.loans.map(loan => ({ title: loan.title, contact_code: loan.contact_code })) });
        setDeskBasket({});
        setDeskConfirmed(false);
      }
      setPhase("success");
      setRevision(value => value + 1);
    } catch (error) {
      const status = errorStatus(error);
      if (status === undefined || status >= 500) {
        setUncertain(attempt);
        setActionError("連線中斷，結果待確認。請先核對" + (admin ? "點收紀錄" : "我的借閱") + "，確認前不會再次送出。");
      } else {
        setActionError(error instanceof Error ? error.message : "本次操作未完成，請核對選書。");
        try {
          if (attempt.kind === "borrow") await refreshChosenBooks(attempt.books);
          else {
            const latest = await api<ContactLoan[]>(sdk, "/api/admin/loans");
            setDeskBasket(previous => Object.fromEntries(Object.values(previous).map(loan => [loan.id, latest.find(row => row.id === loan.id) ?? loan])));
          }
        } catch { setCheckError("尚未取得最新狀態。選書已保留，請重新核對後再送出。"); }
      }
      setRevision(value => value + 1);
    } finally { submitGuard.current = false; setBusy(false); }
  }

  async function saveFollowup(loan: ContactLoan) {
    if (submitGuard.current || !note.trim()) return;
    submitGuard.current = true;
    setBusy(true);
    setActionError("");
    try {
      await api(sdk, "/api/admin/followup", { body: { id: loan.id, note } });
      setNoteFor(""); setNote(""); setMessage("已儲存聯絡紀錄。"); setRevision(value => value + 1);
    } catch (error) { setActionError(error instanceof Error ? error.message : "聯絡紀錄未能儲存，請稍後確認。"); }
    finally { submitGuard.current = false; setBusy(false); }
  }

  const selectionUnavailable = admin ? selectedLoans.some(loan => Boolean(loan.returned_at)) : selectedBooks.some(book => book.available <= 0);
  return (
    <div className={styles.workspace} data-has-selection={phase === "list" && activeSelection.length > 0 && (tab === "books" || tab === "staff-loans") || undefined}>
      <nav aria-label={admin ? "管理功能" : "借閱功能"} className={styles.tabs}>
        {(admin ? ["staff-loans", "staff-events"] as const : ["books", "current", "history"] as const).map(name => (
          <button type="button" key={name} aria-pressed={tab === name} disabled={busy || checking} onClick={() => changeTab(name)}>
            {name === "staff-loans" ? "還書點收" : tabs[name]}
            {name === "books" && selectedBooks.length > 0 && <span className={styles.tabCount}>{selectedBooks.length}</span>}
          </button>
        ))}
      </nav>

      {uncertain && <section className={styles.alert} aria-label="結果待確認">
        <strong>結果待確認</strong>
        <p>送出後的回應沒有完整收到。已保留本次書單，確認前先不要再次借閱或點收。</p>
        <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void reconcile()}>{busy ? "正在核對…" : admin ? "重新讀取並核對點收紀錄" : "查看並核對我的借閱"}</button>
      </section>}
      {actionError && <p className={styles.error} role="alert">{actionError}</p>}
      {message && <p className={styles.notice} role="status">{message}</p>}

      {phase === "success" && receipt ? (
        <section ref={receiptPanel} tabIndex={-1} className={styles.receipt} aria-labelledby="receipt-title">
          <p className={styles.eyebrow}>{preview ? "流程預覽" : "本次紀錄"}</p>
          <h2 id="receipt-title">{receipt.kind === "borrow" ? receipt.reconciled ? "借閱紀錄已確認" : "借閱完成" : "點收已完成"}</h2>
          <p>{receipt.kind === "borrow" ? `共 ${receipt.books.length} 本書，已記錄在你的借閱中。` : `本次更新 ${receipt.changed ?? 0} 筆歸還紀錄。`}</p>
          {receipt.kind === "return" && receipt.changed !== receipt.books.length && <p>部分書籍可能先前已點收，請到點收紀錄確認。</p>}
          <ol className={styles.receiptList}>
            {receipt.books.map((book, index) => <li key={book.contact_code ?? `${book.title}-${index}`}>
              <strong>{book.title}</strong>
              {receipt.kind === "borrow" && <span>還書日 <b>{book.due_at ? taipeiDate(book.due_at) : receipt.date}</b></span>}
              <span>借閱碼 <code>{book.contact_code || "請在借閱紀錄查看"}</code></span>
            </li>)}
          </ol>
          {receipt.kind === "borrow" && <p className={styles.supporting}>{receipt.autoRenew ? "本次使用好友借期；到期仍未歸還，依原規則自動續借一次。" : "請於還書日前將書籍面交稻站工作人員，點收後即更新紀錄。"}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.primaryButton} onClick={() => changeTab(admin ? "staff-loans" : "current")}>{admin ? "繼續點收" : "查看我的借閱"}</button>
            {!admin && <button type="button" onClick={() => changeTab("books")}>繼續找書</button>}
          </div>
          {!admin && !preview && <BorrowerChat books={receipt.books} date={receipt.date || (receipt.books[0]?.due_at ? taipeiDate(receipt.books[0].due_at) : "借閱紀錄所示日期")} autoRenew={receipt.autoRenew} accountId={contact.preferences?.officialAccountId} />}
          {preview && <p className={styles.supporting}>這是流程預覽，未建立正式借閱或歸還紀錄。</p>}
        </section>
      ) : phase === "confirm" ? (
        <section ref={confirmation} tabIndex={-1} className={styles.confirmation} aria-labelledby="confirm-title">
          <button type="button" className={styles.backButton} disabled={busy || checking} onClick={() => setPhase("list")}>← {admin ? "返回點收清單" : "繼續選書"}</button>
          <p className={styles.eyebrow}>最後確認</p>
          <h2 id="confirm-title">{admin ? "核對手上的實體書" : "這次帶走的書"}</h2>
          <p>{admin ? "確認書名、借閱人與借閱碼，逐本點收。" : `共 ${selectedBooks.length} 本。請確認與手上的書一致，再完成借閱。`}</p>
          <ol className={styles.confirmList}>
            {activeSelection.map(item => <li key={item.id}>
              <div><strong>{item.title}</strong>
                {"available" in item ? <small>{item.author} · {item.available > 0 ? "可借閱" : item.status || "暫無可借館藏"}</small> : <small>借閱人 {item.contact_name || item.member_id || "請核對借閱碼"} · 借閱碼 {item.contact_code || item.id.slice(0, 8).toUpperCase()}{item.returned_at ? " · 已歸還或紀錄已變更" : ""}</small>}
              </div>
              <button type="button" disabled={locked} aria-label={`移除《${item.title}》`} onClick={() => "available" in item ? toggleBook(item) : toggleLoan(item)}>移除</button>
            </li>)}
          </ol>
          {!activeSelection.length && <p>這次沒有選書，請返回清單選擇。</p>}
          {!admin && <>
            <fieldset className={styles.termChoice} disabled={locked}>
              <legend>本次借期</legend>
              <label><input type="radio" name="term" checked={term === "general"} onChange={() => setTier("general")} /><span>一般借閱<strong>14 天</strong></span></label>
              <label><input type="radio" name="term" checked={term === "friend"} disabled={!linked} onChange={() => setTier("friend")} /><span>LINE 好友<strong>18 天</strong><small>{linked ? "到期仍未還，自動續借一次" : "尚未完成好友資格確認"}</small></span></label>
            </fieldset>
            <p className={styles.dueSummary}>預計還書日 <strong>{expectedDate}</strong><span>實際日期以借閱完成後的紀錄為準。</span></p>
            <p className={styles.supporting}>還書時請面交工作人員；確認點收後，系統才會更新為已歸還。</p>
            {!registered && <p className={styles.error}>首次借書請先完成上方會員登記，再確認這份書單。</p>}
          </>}
          {admin && <label className={styles.deskConfirm}><input type="checkbox" checked={deskConfirmed} disabled={locked} onChange={event => setDeskConfirmed(event.target.checked)} /><span>我已收到上述實體書，並逐本核對書名與借閱人。</span></label>}
          {checking && <p role="status">正在核對最新館藏與借閱紀錄…</p>}
          {selectionUnavailable && <p className={styles.error}>部分書籍狀態已變更，請移除後再確認。</p>}
          {checkError && <div className={styles.alert}><p role="alert">{checkError}</p><button type="button" disabled={locked} onClick={() => void startConfirmation()}>重新核對</button></div>}
          <button type="button" className={styles.submit} disabled={locked || !activeSelection.length || Boolean(checkError) || selectionUnavailable || (!admin && !registered) || (admin && !deskConfirmed)} onClick={() => void submit()}>
            {busy ? "正在記錄…" : admin ? `確認點收 ${selectedLoans.length} 本` : `確認借閱 ${selectedBooks.length} 本`}
          </button>
        </section>
      ) : (
        <>
          <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>{admin ? "日常管理" : "稻站書架"}</p><h2>{tab === "books" ? "找一本，想帶走的書。" : tab === "current" ? "正在陪你閱讀的書" : tab === "history" ? "你的閱讀足跡" : tab === "staff-loans" ? "收到書，再完成點收。" : "借還書異動紀錄"}</h2></div>
            <button type="button" className={styles.refreshButton} disabled={busy || loading} onClick={() => setRevision(value => value + 1)}>重新整理</button>
          </div>
          {tab === "books" && <label className={styles.searchLabel}>搜尋館藏<input className={styles.search} aria-label="搜尋書名、作者或 ISBN" placeholder="書名、作者或 ISBN" type="search" value={query} disabled={busy} onChange={event => setQuery(event.target.value)} /></label>}
          {tab === "current" && <p className={styles.supporting}>還書請面交日南稻站工作人員，點收後會更新為已歸還。{!preview && <a href={basePath + "/visit/"}>查看到訪資訊 ↗</a>}</p>}
          {tab === "history" && <label className={styles.filterLabel}>顯示紀錄<select value={historyFilter} onChange={event => setHistoryFilter(event.target.value as typeof historyFilter)}><option value="all">全部紀錄</option><option value="current">借閱中</option><option value="returned">已歸還</option></select></label>}
          {admin && tab === "staff-loans" && <>
            <div className={styles.deskFilters}>
              <label className={styles.filterLabel}>點收狀態<select value={staffFilter} onChange={event => setStaffFilter(event.target.value as typeof staffFilter)}><option value="pending">待點收</option><option value="returned">已歸還</option><option value="all">全部紀錄</option></select></label>
              <label className={styles.checkboxLabel}><input type="checkbox" checked={onlyOverdue} onChange={event => setOnlyOverdue(event.target.checked)} />只看逾期未還</label>
            </div>
            <label className={styles.searchLabel}>找這筆借閱<input className={styles.search} aria-label="查找面交書籍" placeholder="書名、借閱人、館藏編號或借閱碼" type="search" value={deskSearch} onChange={event => setDeskSearch(event.target.value)} /></label>
          </>}
          <div className={styles.resultLine}><span role="status">{loading ? "讀取中…" : `找到 ${visibleRows.length} ${tab === "books" ? "本書" : "筆紀錄"}`}</span>{tab === "books" && query && <button type="button" onClick={() => setQuery("")}>清除搜尋</button>}{tab === "staff-loans" && (deskSearch || onlyOverdue) && <button type="button" onClick={() => { setDeskSearch(""); setOnlyOverdue(false); }}>清除篩選</button>}</div>
          {loadError ? <div className={styles.alert} role="alert"><p>{loadError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>重新讀取</button></div> : loading ? <p className={styles.empty}>正在整理書單…</p> : !visibleRows.length ? <section className={styles.empty}><h3>{tab === "books" ? "還沒找到這本書" : tab === "current" ? "目前沒有借閱中的書" : "沒有符合的紀錄"}</h3><p>{tab === "books" ? "試試書名的一部分，或用作者搜尋。已選書單會保留。" : tab === "staff-loans" ? "可換個關鍵字，或調整點收狀態篩選。" : "紀錄更新後，會顯示在這裡。"}</p>{tab === "current" && <button type="button" onClick={() => changeTab("books")}>去找一本書</button>}</section> : (
            <section aria-label={tabs[tab]} className={styles.recordList}>
              {visibleRows.map(row => {
                if (!("title" in row)) return <article className={styles.record} key={row.id}><div className={styles.recordBody}><strong>{row.action === "renew" ? "自動續借" : row.action === "borrow" ? "借閱" : row.action === "return" ? "歸還" : row.action}</strong><small>{taipeiDate(row.created_at)} · {row.actor}</small></div></article>;
                const book = "available" in row ? row : undefined;
                const loan = "due_at" in row ? row : undefined;
                const selected = book ? Boolean(basket[book.id]) : Boolean(loan && deskBasket[loan.id]);
                const status = book ? book.status === "已出借" ? "借閱中" : book.status || (book.available > 0 ? "可借閱" : "暫無可借館藏") : loan?.returned_at ? "已歸還" : loan && loanIsOverdue(loan) ? "逾期未還" : "借閱中";
                return <article className={styles.record} data-selected={selected || undefined} key={row.id}>
                  {(book || (admin && loan && !loan.returned_at)) && <label className={styles.recordChoice}><input type="checkbox" aria-label={row.title + (loan?.contact_code ? `，借閱碼 ${loan.contact_code}` : "")} checked={selected} disabled={locked || Boolean(book && book.available <= 0 && !selected) || (activeSelection.length >= 20 && !selected)} onChange={() => book ? toggleBook(book) : loan && toggleLoan(loan)} /></label>}
                  {book?.cover && /^\/books\/assets\/covers\/\d+\.webp$/.test(book.cover) && <img src={basePath + book.cover} width={54} height={76} loading="lazy" alt="" />}
                  <div className={styles.recordBody}>
                    <span className={styles.status} data-kind={loan?.returned_at ? "returned" : status === "可借閱" ? "available" : loan && loanIsOverdue(loan) ? "overdue" : "neutral"}>{status}</span>
                    <strong className={styles.bookTitle}>{row.title}</strong>
                    {book && <small>{book.author || "日南稻站館藏"}</small>}
                    {book && <small>館藏 {book.id.replace("book-", "")}</small>}
                    {loan && <p className={styles.loanDate}>{loan.returned_at ? "歸還日" : "還書日"}<strong>{taipeiDate(loan.returned_at || loan.due_at)}</strong></p>}
                    {loan && <small>借出於 {taipeiDate(loan.borrowed_at)}</small>}
                    {loan && !loan.returned_at && loan.renewed != null && <small>{loan.renewed ? "已自動續借一次" : "到期仍未歸還，自動續借 18 天一次"}</small>}
                    {loan?.stamp === 1 && <small>準時還書章 ＋1</small>}
                    {loan && <small>借閱碼 <code>{loan.contact_code || loan.id.slice(0, 8).toUpperCase()}</code></small>}
                    {loan && admin && <small>借閱人 {loan.contact_name || loan.member_id || "請核對借閱碼"}</small>}
                    {loan && admin && loan.followups && <details className={styles.inlineDetails}><summary>聯絡紀錄</summary><p className={styles.followupText}>{loan.followups}</p></details>}
                    {loan && admin && loanIsOverdue(loan) && <div className={styles.followup}>
                      {noteFor === loan.id ? <><label>聯絡結果<textarea value={note} maxLength={300} rows={3} onChange={event => setNote(event.target.value)} /></label><div className={styles.actions}><button type="button" disabled={busy || !note.trim()} onClick={() => void saveFollowup(loan)}>儲存聯絡紀錄</button><button type="button" disabled={busy} onClick={() => { setNoteFor(""); setNote(""); }}>取消</button></div></> : <button type="button" onClick={() => { setNoteFor(loan.id); setNote(""); }}>登記聯絡結果</button>}
                    </div>}
                    {loan && admin && !preview && <details className={styles.inlineDetails}><summary>查看聯絡方式</summary><StaffContact loan={loan} /></details>}
                    {loan && !admin && tab === "current" && !preview && <BorrowerChat books={[loan]} date={taipeiDate(loan.due_at)} autoRenew={loan.renewed === 0} accountId={contact.preferences?.officialAccountId} />}
                  </div>
                </article>;
              })}
            </section>
          )}
          {admin && tab === "staff-loans" && <details className={styles.advanced}><summary>進階工具與統計</summary>
            {preview ? <p>預覽不會開啟相機、修改館藏政策或外連聯絡方式。</p> : <><ScanBook onCode={code => { setDeskSearch(code); setStaffFilter("pending"); setOnlyOverdue(false); setMessage("請核對找到的借閱與手上的實體書，再加入點收清單。"); }} /><CatalogPolicies load={() => api(sdk, "/api/admin/catalog")} save={(ids, roomOnly) => api(sdk, "/api/admin/catalog", { body: { ids, roomOnly } })} /></>}
            {!loading && !loadError && <Metrics loans={rows.filter((row): row is ContactLoan => "borrowed_at" in row)} />}
          </details>}
          {!admin && linked && !preview && <aside className={styles.advanced}><ContactSettings state={contact} /></aside>}
          {activeSelection.length > 0 && (tab === "books" || tab === "staff-loans") && <aside className={styles.selectionBar} aria-label={admin ? "本次點收清單" : "已選書單"}>
            <div><strong>{admin ? "待核對" : "已選"} {activeSelection.length} 本</strong><small>{activeSelection.slice(0, 2).map(item => item.title).join("、")}{activeSelection.length > 2 ? "…" : ""}</small></div>
            <button type="button" className={styles.primaryButton} disabled={locked} onClick={() => void startConfirmation()}>{admin ? "核對點收" : "確認書單"}<span aria-hidden="true"> →</span></button>
          </aside>}
        </>
      )}
    </div>
  );
}
