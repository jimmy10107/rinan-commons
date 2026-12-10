"use client";

import { ScanBook, CatalogPolicies, Metrics } from "./desk-tools";
import Script from "next/script";
import { MemberLogin, libraryApi, type Profile } from "./member-login";
import { LibraryBrand } from "./brand";
import { LineIcon } from "./line-friend";
import { LoginChoices } from "./entry";
import { BookBrowser, createInitialBookBrowserState } from "./book-browser";
import { AdminMonitor } from "./admin-monitor";
import { ReadingPassport, type PassportData, type StampRequest, type StampResult } from "./reading-passport";
import { LoanJournal } from "./loan-journal";
import { announceCirculationChange, circulationEvent, parseCatalog, readerDestination, readerBook, destinationView, type CatalogSnapshot } from "./circulation";
import type { BookMetadataMap } from "./book-categories";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./reader.module.css";
import accountStyles from "./account.module.css";
import shellStyles from "./shell.module.css";
import { ContactSettings, StaffContact, useReaderContact, type BorrowedBook, type LoanContactFields } from "./contact";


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
  author?: string;
  cover?: string;
  member_id?: string;
  borrowed_at: string;
  due_at: string;
  returned_at: string | null;
  received_at?: string | null;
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
  books: "找書借書",
  current: "我的借閱",
  history: "閱讀護照",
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

function friendlyDate(value: string) {
  const iso = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei", month: "long", day: "numeric", weekday: "short",
  }).format(new Date(iso));
}

function ReaderIcon({ name }: { name: "book" | "bag" | "check" | "search" | "return" }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {name === "book" && <><path d="M12 5c-3-2-7-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-2-1-6-1-9 1Z"/><path d="M12 5v15"/></>}
    {name === "bag" && <><path d="M5 8h14l1 13H4L5 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></>}
    {name === "check" && <path d="m5 12 4 4L19 6"/>}
    {name === "search" && <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>}
    {name === "return" && <><path d="m8 3-5 5 5 5"/><path d="M3 8h11a7 7 0 0 1 0 14"/></>}
  </svg>;
}

function ReturnGuide({ visit = false }: { visit?: boolean }) {
  return <details className={styles.returnGuide}>
    <summary><ReaderIcon name="return" /><span>怎麼還書？</span><span className={styles.disclosureMark} aria-hidden="true">＋</span></summary>
    <ol className={styles.returnSteps}>
      <li><span aria-hidden="true">1</span><p>還書時，把書交給工作人員。</p></li>
      <li><span aria-hidden="true">2</span><p>等他確認收到，這本書就還好了。</p></li>
    </ol>
    <p className={styles.returnStampNote}>點收後，就能回到同一張紙，套印植物與風景。</p>
    {visit && <a href={basePath + "/visit/"}>稻站位置 ↗</a>}
  </details>;
}

function MemberContactSettings({ sdk, linked, bindingUncertain, embedded = false }: { sdk: Liff; linked: boolean; bindingUncertain: boolean; embedded?: boolean }) {
  const contact = useReaderContact(sdk, callApi, true, linked);
  return <ContactSettings state={contact} linked={linked} bindingUncertain={bindingUncertain} embedded={embedded} />;
}

let liffInitialization: Promise<Liff> | undefined;

function initializeLiff() {
  if (liffInitialization) return liffInitialization;

  const sdk = (window as Window & { liff?: Liff }).liff;
  if (!sdk) return Promise.reject(new Error("無法載入 LINE 登入，請重新開啟借閱頁。"));

  // LIFF restores its callback path, query and fragment during initialization.
  // The host preserves /library/; do not rewrite the URL before this resolves.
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

type MemberState = { profile: Profile | null; linked: boolean; chat: boolean };
type EntryMode = "choose" | "phone" | "register" | "line";
type LineIntent = "records" | "link";
type AuthChoice = "auto" | "phone" | "line" | "entry";
const lineIntentKey = "library-line-login-intent";

function savedLineIntent(memberSession: string): LineIntent | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(lineIntentKey) || "null");
    const age = saved && Date.now() - saved.at;
    // URL parameters alone are never permission to join two identities.
    if (saved && Number.isFinite(age) && age >= 0 && age < 10 * 60_000 &&
        (saved.intent === "records" || (saved.intent === "link" && memberSession && saved.memberSession === memberSession))) return saved.intent;
  } catch { /* Ignore malformed or expired local intent. */ }
  sessionStorage.removeItem(lineIntentKey);
  return null;
}

function phoneSessionSdk(token: string): Liff {
  return {
    init: async () => {}, isLoggedIn: () => true, isInClient: () => false,
    logout: () => {}, openWindow: () => {}, login: () => {}, getIDToken: () => token,
  };
}

function PhoneReader({ line, lineError, bookMetadata }: { line: Liff | null; lineError: string; bookMetadata: BookMetadataMap }) {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [wanted, setWanted] = useState("");
  const [ticket, setTicket] = useState("");
  const [hideLine, setHideLine] = useState(false);
  const [authChoice, setAuthChoice] = useState<AuthChoice>("auto");
  const [loadedState, setState] = useState<MemberState | null>(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [profileChecking, setProfileChecking] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [entryMode, setEntryMode] = useState<EntryMode>("register");
  const [initialTab, setInitialTab] = useState<Tab>("books");
  const [lineIntent, setLineIntent] = useState<LineIntent | null>(null);
  const [pendingLineLogin, setPendingLineLogin] = useState(false);
  const [lineActionError, setLineActionError] = useState("");
  const profileAuth = useRef<Liff | null>(null);
  const lineAttempt = useRef(false);
  const lineMustReopen = useRef(false);
  const entryTouched = useRef(false);
  const entryUrlRead = useRef(false);
  const urlCleanupPending = useRef(false);
  const actionGuard = useRef(false);
  const entryPanel = useRef<HTMLElement>(null);

  useEffect(() => {
    const savedToken = sessionStorage.getItem("library-member-session") || "";
    setToken(savedToken);
    const params = new URLSearchParams(window.location.search);
    setInitialTab(readerDestination(window.location.search));
    const directBook = params.get("book") || "";
    if (/^book-\d{3,}$/.test(directBook)) setWanted(directBook);
    const savedIntent = savedLineIntent(savedToken);
    // Reserve the LINE entry while LIFF restores its URL. Do not show a stale
    // phone identity or consume callback values before initialization finishes.
    if (params.get("login") === "line" || params.has("liff.state") || savedIntent) {
      setEntryMode("line");
      setInitialTab(readerDestination(window.location.search, "current"));
      setLineIntent(savedIntent || "records");
      setAuthChoice(savedIntent === "link" ? "phone" : "line");
    }
    setReady(true);
  }, []);

  const phoneSdk = useMemo(() => token ? phoneSessionSdk(token) : null, [token]);
  const lineAuth = !hideLine && line?.isLoggedIn() ? line : null;
  const auth = authChoice === "entry" ? null : authChoice === "line" ? lineAuth : authChoice === "phone" ? phoneSdk : phoneSdk || lineAuth;
  // Do not briefly render a previous member while another credential is being checked.
  const state = profileAuth.current === auth ? loadedState : null;

  function clearLineIntent() {
    sessionStorage.removeItem(lineIntentKey);
    setLineIntent(null);
    if (!line) { urlCleanupPending.current = true; return; }
    urlCleanupPending.current = false;
    const url = new URL(window.location.href);
    for (const name of ["login", "intent", "line_return"]) url.searchParams.delete(name);
    window.history.replaceState(window.history.state, "", url);
  }

  function chooseEntry(mode: EntryMode) {
    entryTouched.current = true;
    setHideLine(true);
    setAuthChoice("entry");
    setEntryMode(mode);
    setPendingLineLogin(false);
    setLineActionError("");
    lineAttempt.current = false;
    clearLineIntent();
    setState(null);
    window.requestAnimationFrame(() => entryPanel.current?.focus({ preventScroll: true }));
  }

  function startLineLogin(intent: LineIntent = "records") {
    entryTouched.current = true;
    if (intent === "link" && !phoneSdk) intent = "records";
    setHideLine(false);
    setAuthChoice(intent === "link" ? "phone" : "line");
    setEntryMode("line");
    const destination = readerDestination(window.location.search, "current");
    setInitialTab(destination);
    setLineIntent(intent);
    setLineActionError("");
    setNotice("");
    sessionStorage.setItem(lineIntentKey, JSON.stringify({ intent, at: Date.now(), ...(intent === "link" ? { memberSession: token } : {}) }));
    if (!line) { setPendingLineLogin(true); return; }
    setPendingLineLogin(false);
    if (line.isLoggedIn() && !lineMustReopen.current) {
      if (intent === "records") clearLineIntent();
      return;
    }
    if (lineAttempt.current) return;
    lineAttempt.current = true;
    try {
      if (line.isInClient()) {
        // Initialization normally signs in inside LINE. Never redirect again automatically
        // if it failed; a reader may explicitly reopen the app with the retry button.
        lineAttempt.current = false;
        setLineActionError("LINE 登入尚未完成。請按「再試一次 LINE 登入」重新開啟。");
        return;
      }
      const redirect = new URL("https://www.rinancommons.com/library/");
      redirect.searchParams.set("login", "line");
      redirect.searchParams.set("intent", intent);
      redirect.searchParams.set("view", destinationView(destination));
      redirect.searchParams.set("line_return", "1");
      const requestedBook = readerBook(window.location.search, wanted);
      if (requestedBook) redirect.searchParams.set("book", requestedBook);
      if (ticket) redirect.hash = "chat=" + encodeURIComponent(ticket);
      line.login({ redirectUri: redirect.href });
    } catch (error) {
      lineAttempt.current = false;
      setLineActionError(error instanceof Error ? error.message : "暫時無法開啟 LINE 登入，請再試一次。");
    }
  }

  useEffect(() => {
    if (!ready || (!line && !lineError) || entryUrlRead.current) return;
    const params = new URLSearchParams(window.location.search);
    const book = params.get("book") || "";
    if (/^book-\d{3,}$/.test(book)) setWanted(book);
    setInitialTab(readerDestination(window.location.search, line?.isInClient() ? "current" : "books"));
    setTicket(new URLSearchParams(window.location.hash.slice(1)).get("chat") || "");
    if (!line) return;
    entryUrlRead.current = true;
    const savedIntent = savedLineIntent(token);
    if (!entryTouched.current && (params.get("login") === "line" || savedIntent || line.isInClient())) {
      setEntryMode("line"); setInitialTab(readerDestination(window.location.search, "current"));
      setAuthChoice(savedIntent === "link" ? "phone" : "line");
      setLineIntent(savedIntent || "records");
      // A cancelled callback must offer a retry instead of starting a new login.
      if (!line.isLoggedIn() && params.get("login") === "line" && params.get("line_return") !== "1") setPendingLineLogin(true);
    }
    if (urlCleanupPending.current) clearLineIntent();
  // Read LIFF-restored values once; a deliberate phone choice must not be overridden.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, lineError, ready]);

  function retryLineLogin() {
    lineAttempt.current = false;
    if (!line) { window.location.reload(); return; }
    if (line.isInClient()) {
      const retry = new URL("https://liff.line.me/" + liffId + "/");
      retry.searchParams.set("login", "line");
      retry.searchParams.set("intent", lineIntent || "records");
      retry.searchParams.set("view", destinationView(readerDestination(window.location.search, "current")));
      retry.searchParams.set("line_return", "1");
      const requestedBook = readerBook(window.location.search, wanted);
      if (requestedBook) retry.searchParams.set("book", requestedBook);
      if (ticket) retry.hash = "chat=" + encodeURIComponent(ticket);
      window.location.assign(retry.href);
      return;
    }
    startLineLogin(lineIntent || "records");
  }

  useEffect(() => {
    if (!ready || !line) return;
    if (line.isLoggedIn() && !hideLine) {
      if (!phoneSdk || lineIntent) setInitialTab(readerDestination(window.location.search, "current"));
      if (lineIntent === "records") clearLineIntent();
      setLineActionError("");
      return;
    }
    if (pendingLineLogin) startLineLogin(lineIntent || "records");
    else if (entryMode === "line" && !line.isLoggedIn() && !lineAttempt.current) {
      setLineActionError("LINE 登入尚未完成。請再試一次，或改用手機與信箱驗證。");
    }
  // These events resume an explicit login request after the SDK is initialized.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, ready, pendingLineLogin]);

  useEffect(() => {
    if (!auth) {
      setState(null); profileAuth.current = null;
      setProfileChecking(false); setProfileError("");
      return;
    }
    const abort = new AbortController();
    if (profileAuth.current !== auth) { setState(null); profileAuth.current = auth; }
    setProfileChecking(true); setProfileError("");
    callApi<MemberState>(auth, "/api/me/profile", { signal: abort.signal })
      .then(result => { if (!abort.signal.aborted) setState(result); })
      .catch(error => {
        if (abort.signal.aborted) return;
        if (error instanceof LibraryApiError && error.status === 401) {
          if (auth === phoneSdk) {
            sessionStorage.removeItem("library-member-session"); setToken("");
            setHideLine(true); setAuthChoice("entry"); setEntryMode("phone"); clearLineIntent(); setNotice("登入已過期，請再用信箱驗證一次。");
          } else {
            setHideLine(true); setEntryMode("line");
            if (line && !line.isInClient()) line.logout();
            lineMustReopen.current = Boolean(line?.isInClient());
            lineAttempt.current = false;
            setLineActionError("LINE 登入已過期，請重新登入。");
          }
        }
        setProfileError(error instanceof Error ? error.message : "暫時無法確認會員資料，請再試一次。");
      })
      .finally(() => { if (!abort.signal.aborted) setProfileChecking(false); });
    return () => abort.abort();
  }, [auth, revision, phoneSdk, line]);

  useEffect(() => {
    if (!auth) return;
    let lastRefresh = 0;
    const refreshWhenBack = () => {
      if (document.visibilityState === "hidden" || Date.now() - lastRefresh < 1000) return;
      lastRefresh = Date.now(); setRevision(value => value + 1);
    };
    window.addEventListener("focus", refreshWhenBack);
    window.addEventListener("pageshow", refreshWhenBack);
    document.addEventListener("visibilitychange", refreshWhenBack);
    return () => {
      window.removeEventListener("focus", refreshWhenBack);
      window.removeEventListener("pageshow", refreshWhenBack);
      document.removeEventListener("visibilitychange", refreshWhenBack);
    };
  }, [auth]);

  async function connect() {
    if (!phoneSdk || auth !== phoneSdk || actionGuard.current) return;
    if (!line?.isLoggedIn()) { startLineLogin("link"); return; }
    actionGuard.current = true; setBusy(true);
    try {
      await callApi(phoneSdk, "/api/me/line", { method: "POST", extraHeaders: { "X-Library-Line": line.getIDToken() || "" } });
      setNotice("LINE 登入已連結。下次可直接用 LINE 查看借閱紀錄。");
      setRevision(value => value + 1);
    } catch (error) { setNotice(error instanceof Error ? error.message : "LINE 連結未完成，請再試一次。"); }
    finally { clearLineIntent(); actionGuard.current = false; setBusy(false); }
  }

  useEffect(() => {
    if (lineIntent === "link" && auth === phoneSdk && phoneSdk && line?.isLoggedIn() && !actionGuard.current) void connect();
  // An explicit link intent survives the LINE authentication redirect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineIntent, phoneSdk, line, auth]);

  async function finishPhoneLogin(nextToken: string, linkAfterVerification = false) {
    const shouldLink = Boolean(linkAfterVerification && line?.isLoggedIn());
    let resultNotice = "";
    if (shouldLink && line) {
      try {
        await callApi(phoneSessionSdk(nextToken), "/api/me/line", { method: "POST", extraHeaders: { "X-Library-Line": line.getIDToken() || "" } });
        resultNotice = "驗證完成，LINE 登入也已連結。下次可以直接查看借閱紀錄。";
      } catch (error) {
        resultNotice = "手機驗證已完成；LINE 尚未連結。" + (error instanceof Error ? error.message : "請在會員設定再確認一次。");
      }
    }
    sessionStorage.setItem("library-member-session", nextToken);
    setToken(nextToken); setAuthChoice("phone"); setNotice(resultNotice);
    setInitialTab(readerDestination(window.location.search, shouldLink ? "current" : "books"));
    setHideLine(false); setEntryMode("choose"); clearLineIntent();
  }

  async function logout() {
    if (actionGuard.current) return;
    actionGuard.current = true; setBusy(true);
    try { if (phoneSdk && auth === phoneSdk) await callApi(phoneSdk, "/api/auth/logout", { method: "POST" }); }
    catch { /* Clear this browser even when offline. */ }
    finally {
      sessionStorage.removeItem("library-member-session"); setToken("");
      setHideLine(true); setAuthChoice("entry"); setState(null); setEntryMode("choose"); clearLineIntent();
      setNotice("已登出會員。"); actionGuard.current = false; setBusy(false);
    }
  }

  if (!ready) return <p role="status">載入會員登入…</p>;
  const connectingLine = entryMode === "line" && (!auth || lineIntent === "link");
  const needsLineLink = Boolean(auth === line && state && !state.profile && line?.isLoggedIn());
  const ticketNeedsPhone = Boolean(ticket && (!phoneSdk || auth !== phoneSdk));
  const phoneForm = (!auth && ["phone", "register"].includes(entryMode)) || needsLineLink || ticketNeedsPhone;
  const lineComplete = Boolean(state?.chat && state?.linked);
  const lineStatus = profileError ? "LINE 狀態待確認" : profileChecking ? "確認 LINE 中…" : lineComplete ? "LINE 已綁定" : state?.linked ? "LINE 可登入" : state?.chat ? "LINE 聊天室已綁定" : "LINE 尚未綁定";
  const lineStatusDescription = profileError ? "LINE 綁定狀態待確認" : profileChecking ? "正在確認 LINE 綁定" : lineComplete ? "LINE 登入與聊天室已綁定" : state?.linked ? "LINE 登入已連結，聊天室尚未綁定" : state?.chat ? "LINE 聊天室已綁定，登入尚未連結" : "LINE 登入與聊天室尚未綁定";

  return <>
    {!auth && entryMode === "choose" && !ticketNeedsPhone && <LoginChoices onLine={() => startLineLogin()} onPhone={() => chooseEntry("phone")} onRegister={() => chooseEntry("register")} />}
    {connectingLine && <section ref={entryPanel} tabIndex={-1} className={styles.lineLoginPanel} aria-label="LINE 登入進度">
      <span className={styles.lineLoginIcon}><LineIcon /></span>
      <h2>{lineActionError || lineError ? "LINE 還沒登入完成" : "正在開啟 LINE 登入"}</h2>
      <p role="status">{lineActionError || lineError || (line ? "完成 LINE 登入後，會直接顯示你的借閱紀錄。" : "正在連線，請稍等一下。")}</p>
      <div className={styles.actions}>
        {(lineActionError || lineError) && <button type="button" className={styles.primaryButton} onClick={retryLineLogin}>再試一次 LINE 登入</button>}
        <button type="button" onClick={() => chooseEntry("phone")}>改用手機與信箱驗證</button>
        <button type="button" onClick={() => chooseEntry("choose")}>回到登入選擇</button>
      </div>
    </section>}
    {auth && !state && <section className={styles.lineLoginPanel}>
      <h2>正在確認你的會員</h2>
      <p role="status">{profileError || "讀取會員資料與借閱紀錄…"}</p>
      {profileError && <div className={styles.actions}><button type="button" disabled={profileChecking} onClick={() => setRevision(value => value + 1)}>重新讀取會員資料</button><button type="button" onClick={() => void logout()}>回到登入選擇</button></div>}
    </section>}
    {phoneForm && <section ref={entryPanel} tabIndex={-1} className={shellStyles.loginForm} aria-label={needsLineLink ? "首次連結 LINE 會員" : "手機與信箱驗證"} onFocusCapture={() => {
      // A reader can now start typing without choosing an entry card first.
      // A late LIFF initialization must not replace their in-progress form.
      if (!auth && (entryMode === "register" || entryMode === "phone")) {
        entryTouched.current = true;
        setHideLine(true);
        setAuthChoice("entry");
      }
    }}>
      {needsLineLink && <div className={styles.lineLinkIntro}><h2>連結你的借書會員</h2><p>完成手機驗證，下次就能用 LINE 登入。</p></div>}
      {ticketNeedsPhone && <p className={styles.notice}>先驗證你的手機會員，接著確認 LINE 聊天室綁定。</p>}
      <MemberLogin key={(needsLineLink ? "line-" : "phone-") + (entryMode === "register" ? "register" : "login")} initialMode={entryMode === "register" ? "register" : "login"} onLine={!needsLineLink && !ticketNeedsPhone ? () => startLineLogin() : undefined} completionLabel={needsLineLink ? "驗證並連結 LINE" : undefined} onLogin={nextToken => finishPhoneLogin(nextToken, needsLineLink)} />
    </section>}
    {state?.profile && <>
      <details className={styles.memberSettings} open={Boolean(ticket) || undefined}>
        <summary><span className={styles.memberIdentity}><span>{state.profile.name}</span><span className={styles.lineSummaryStatus} data-testid="member-binding-status" data-kind={profileError ? "unknown" : profileChecking ? "checking" : lineComplete ? "linked" : "partial"} role="status" aria-live="polite" aria-label={lineStatusDescription}>{lineComplete && !profileError && !profileChecking && <span aria-hidden="true">✓ </span>}{lineStatus}</span></span><span className={styles.memberSettingsLabel}>會員設定</span></summary>
        <dl className={styles.memberContact}><div><dt>手機</dt><dd>{state.profile.phone}</dd></div><div><dt>信箱</dt><dd>{state.profile.email}</dd></div></dl>
        <section className={styles.lineMembership} aria-label="LINE 聯絡與提醒">
          {auth && <MemberContactSettings sdk={auth} linked={state.chat} bindingUncertain={Boolean(profileError)} embedded />}
          {ticket && phoneSdk && auth === phoneSdk && <button type="button" className={styles.primaryButton} disabled={busy} onClick={async () => {
            if (actionGuard.current) return;
            actionGuard.current = true; setBusy(true);
            try { const result = await callApi<{ url: string }>(phoneSdk, "/api/me/chat", { body: { ticket } }); window.location.assign(result.url); }
            catch (error) { setNotice(error instanceof Error ? error.message : "請重新開啟聊天室連結。"); }
            finally { actionGuard.current = false; setBusy(false); }
          }}>確認綁定並接收還書提醒</button>}
          {phoneSdk && auth === phoneSdk && !state.linked && <div className={styles.connectLogin}><button type="button" disabled={busy} onClick={() => void connect()}>連結 LINE 登入</button><p>下次可以直接用 LINE 登入。</p></div>}
          <div className={styles.memberActions}>{!lineComplete && !profileError && <button type="button" disabled={profileChecking} onClick={() => setRevision(value => value + 1)}>{profileChecking ? "確認中…" : "更新 LINE 狀態"}</button>}<button type="button" disabled={busy} onClick={() => void logout()}>登出會員</button></div>
        </section>
      </details>
      {profileError && <div className={styles.memberAttention} role="alert"><p>{profileError}</p><button type="button" disabled={profileChecking} onClick={() => setRevision(value => value + 1)}>重新確認</button></div>}
    </>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {auth && state && !state.profile && <MemberContactSettings sdk={auth} linked={state.chat} bindingUncertain={Boolean(profileError)} />}
    {auth && state && <LibraryRecords key={state.profile?.phone || "existing"} wanted={wanted} sdk={auth} admin={false} registered={Boolean(state.profile)} linked={state.chat} bindingUncertain={Boolean(profileError)} bookMetadata={bookMetadata} initialTab={initialTab} />}
  </>;
}

const emptyBookMetadata: BookMetadataMap = {};

export function LibraryReader({ admin = false, bookMetadata = emptyBookMetadata }: { admin?: boolean; bookMetadata?: BookMetadataMap }) {
  const [sdk, setSdk] = useState<Liff | null>(null);
  const [loginError, setLoginError] = useState("");
  const liffUrl = "https://liff.line.me/" + liffId + (admin ? "/admin/" : "");
  return (
    <div className={`${shellStyles.page} ${styles.page}`} id="top">
      <a href="#content" className={shellStyles.skip}>跳至主要內容</a>
      <main id="content" className={styles.container}>
        <header className={shellStyles.header}>
          <LibraryBrand admin={admin} />
          <a className={shellStyles.back} href={basePath + "/books/index.html"}>← 逛書架</a>
        </header>
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          onReady={() => {
            void initializeLiff().then(value => { setSdk(value); setLoginError(""); }).catch(() => setLoginError("LINE 登入暫時無法連線。"));
          }}
          onError={() => setLoginError("LINE 登入元件載入失敗。")}
        />
        {!admin && <PhoneReader line={sdk} lineError={loginError} bookMetadata={bookMetadata}/>}
        {!sdk && admin && <section className={accountStyles.account} aria-label="LINE 登入帳戶">
          <p role="status">{loginError || "正在連線至 LINE…"}</p>
          <div className={accountStyles.actions}>
            <a href={liffUrl}>{admin ? "以 LINE 開啟管理後台" : "以 LINE 開啟借閱頁"}</a>
            {loginError && <button type="button" onClick={() => window.location.reload()}>重新載入</button>}
          </div>
        </section>}
        {sdk && admin && <AccountSession sdk={sdk} admin={admin} liffUrl={liffUrl} />}
        <footer className={shellStyles.footer}>
          {!admin && <details className={styles.privacy}>
            <summary>借閱與還書說明</summary>
            <p>一般借期 14 天。已完成資格確認的 LINE 好友可選 18 天；選擇好友方案，到期尚未歸還會自動延長 18 天一次。還書請面交工作人員，LINE 提醒可自行選擇。</p>
          </details>}
          <p>在往返之間，認識日南。</p>
          <nav aria-label="借書頁尾導覽">
            <a href={`${basePath}/books/index.html`}>稻站書架</a>
            <a href={`${basePath}/`}>回到官網</a>
            <a href={`${basePath}/copyright/`}>版權聲明</a>
          </nav>
          <small>© 2026 日南稻站 Rinan Commons</small>
        </footer>
      </main>
    </div>
  );
}

type ContactLoan = Loan & LoanContactFields;
type ReceiptBook = BorrowedBook & { due_at?: string; loanId?: string };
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

export function LibraryRecords({ sdk, admin, registered = true, linked = false, bindingUncertain = false, wanted = "", api = callApi, preview = false, initialTab, bookMetadata = emptyBookMetadata }: {
  sdk: Liff;
  admin: boolean;
  registered?: boolean;
  linked?: boolean;
  bindingUncertain?: boolean;
  wanted?: string;
  api?: LibraryTransport;
  preview?: boolean;
  initialTab?: Tab;
  bookMetadata?: BookMetadataMap;
}) {
  const [tier, setTier] = useState<"general" | "friend" | null>(null);
  const term = linked ? (tier ?? "friend") : "general";
  const [tab, setTab] = useState<Tab>(initialTab ?? (admin ? "staff-loans" : "books"));
  const [phase, setPhase] = useState<"list" | "confirm" | "success">("list");
  const [bookBrowserState, setBookBrowserState] = useState(createInitialBookBrowserState);
  const [deskSearch, setDeskSearch] = useState("");
  const [staffFilter, setStaffFilter] = useState<"pending" | "returned" | "all">("pending");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [rows, setRows] = useState<(Book | ContactLoan | AuditEvent)[]>([]);
  const [basket, setBasket] = useState<Record<string, Book>>({});
  const [deskBasket, setDeskBasket] = useState<Record<string, ContactLoan>>({});
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [catalog, setCatalog] = useState<CatalogSnapshot | null>(null);
  const [showCatalogDetails, setShowCatalogDetails] = useState(false);
  const catalogDetailsId = useId();
  const [passportLoanId, setPassportLoanId] = useState("");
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
  const loadedTab = useRef<Tab | null>(null);
  const listLoad = useRef<AbortController | null>(null);
  const catalogGeneration = useRef(0);
  const lastInitialTab = useRef(initialTab);
  const wantedApplied = useRef("");
  const confirmation = useRef<HTMLElement>(null);
  const receiptPanel = useRef<HTMLElement>(null);
  const selectionPanel = useRef<HTMLElement>(null);
  const restoreSelectionFocus = useRef(false);
  const selectionBar = useRef<HTMLElement>(null);
  const pendingCardReveal = useRef<HTMLButtonElement | null>(null);
  const focusRevealFrame = useRef<number | undefined>(undefined);
  const selectedBooks = Object.values(basket);
  const selectedLoans = Object.values(deskBasket);
  const activeSelection = admin ? selectedLoans : selectedBooks;
  const locked = busy || checking || Boolean(uncertain);
  const expectedDate = taipeiDate(new Date(Date.now() + (term === "friend" ? 18 : 14) * 86400000).toISOString());

  const loadPassport = useCallback((signal: AbortSignal) => api<PassportData>(sdk, "/api/me/passport", { signal }), [sdk, api]);
  const claimStamp = useCallback((request: StampRequest) => api<StampResult>(sdk, "/api/me/stamps", { method: "POST", body: request }), [sdk, api]);
  const passportChanged = useCallback(() => { if (!preview) announceCirculationChange(); }, [preview]);
  const passportTargetHandled = useCallback(() => setPassportLoanId(""), []);

  useEffect(() => {
    if (initialTab && initialTab !== lastInitialTab.current) {
      lastInitialTab.current = initialTab;
      setTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (tab === "history") { setLoading(false); setRefreshing(false); return; }
    const controller = new AbortController();
    listLoad.current = controller;
    const catalogVersion = tab === "books" ? ++catalogGeneration.current : 0;
    const firstLoad = loadedTab.current !== tab;
    setLoading(firstLoad);
    setRefreshing(!firstLoad);
    setLoadError("");
    if (firstLoad) { setRows([]); loadedTab.current = null; }
    async function load() {
      try {
        const path = tab === "books" ? "/api/catalog"
          : tab === "staff-loans" ? "/api/admin/loans"
          : tab === "staff-events" ? "/api/admin/events" : "/api/me/loans";
        const response = await api<unknown>(sdk, path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (tab === "books" && catalogVersion !== catalogGeneration.current) return;
        const snapshot = tab === "books" ? parseCatalog(response) : null;
        const data = snapshot ? snapshot.books : response as (Book | ContactLoan | AuditEvent)[];
        if (!Array.isArray(data)) throw new Error("紀錄尚未讀取完成，請重新整理。");
        if (snapshot) setCatalog(snapshot);
        loadedTab.current = tab;
        setRows(data);
        if (tab === "books") {
          const fresh = data.filter((row): row is Book => "available" in row);
          const chosen = wanted && wantedApplied.current !== wanted ? fresh.find(book => book.id === wanted) : undefined;
          if (wanted && wantedApplied.current !== wanted) {
            wantedApplied.current = wanted;
            setMessage(chosen ? chosen.available > 0 && snapshot?.publicBorrowingEnabled
              ? `已把《${chosen.title}》放進書袋。核對手上的書，再按「下一步」。`
              : `《${chosen.title}》目前${chosen.status || "暫時不能借閱"}，可以先看看其他書。`
              : "這本書尚未同步到借閱館藏，可以先看看其他書。");
          }
          setBasket(previous => {
            const next = { ...previous };
            for (const book of fresh) if (next[book.id]) next[book.id] = book;
            if (chosen && chosen.available > 0 && snapshot?.publicBorrowingEnabled) next[chosen.id] = chosen;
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
        if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
      }
    }
    void load();
    return () => controller.abort();
  }, [sdk, api, tab, revision, wanted]);

  useEffect(() => {
    if (phase === "confirm") confirmation.current?.focus();
    if (phase === "success") receiptPanel.current?.focus();
  }, [phase]);

  useEffect(() => {
    if (preview) return;
    const refresh = () => {
      if (document.visibilityState !== "visible" || phase !== "list" || locked || selectedLoans.length > 0) return;
      setRevision(value => value + 1);
    };
    const timer = window.setInterval(refresh, admin ? 60000 : 30000);
    const storage = (event: StorageEvent) => { if (event.key === circulationEvent) refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener(circulationEvent, refresh);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(circulationEvent, refresh);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [admin, preview, phase, locked, selectedLoans.length]);

  useEffect(() => {
    if (phase === "list" && restoreSelectionFocus.current) {
      const target = selectionPanel.current;
      if (target) {
        target.focus({ preventScroll: true });
        restoreSelectionFocus.current = false;
      }
    }
  }, [phase, loading]);

  function revealBookAction(button: HTMLButtonElement) {
    const bar = selectionBar.current;
    if (!bar || !button.isConnected) return;
    const buttonRect = button.getBoundingClientRect();
    const hint = button.nextElementSibling;
    const actionBottom = Math.max(buttonRect.bottom, hint?.getBoundingClientRect().bottom ?? 0);
    const clearBottom = bar.getBoundingClientRect().top - 14;
    // Keep the just-used control and its undo hint above the floating book bag.
    // Only adjust a control that is already on screen; do not jump to off-screen books.
    if (buttonRect.top < window.innerHeight && buttonRect.bottom > 0 && actionBottom > clearBottom) {
      window.scrollBy({ top: Math.ceil(actionBottom - clearBottom), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }

  function revealFocusedBook(button: HTMLButtonElement) {
    if (focusRevealFrame.current !== undefined) window.cancelAnimationFrame(focusRevealFrame.current);
    // Let native keyboard focus reveal the action before checking the floating bag.
    focusRevealFrame.current = window.requestAnimationFrame(() => revealBookAction(button));
  }

  useEffect(() => {
    const button = pendingCardReveal.current;
    if (!button || phase !== "list" || !selectedBooks.length) return;
    pendingCardReveal.current = null;
    const frame = window.requestAnimationFrame(() => revealBookAction(button));
    return () => window.cancelAnimationFrame(frame);
  }, [selectedBooks.length, phase]);

  useEffect(() => () => {
    if (focusRevealFrame.current !== undefined) window.cancelAnimationFrame(focusRevealFrame.current);
  }, []);

  const visibleRows = useMemo(() => rows.filter(row => {
    if (tab === "current") return "due_at" in row && !row.returned_at;
    if (tab !== "staff-loans" || !("due_at" in row)) return true;
    if (staffFilter === "pending" && row.returned_at) return false;
    if (staffFilter === "returned" && !row.returned_at) return false;
    if (onlyOverdue && !loanIsOverdue(row)) return false;
    const needle = deskSearch.trim().toLocaleLowerCase();
    return !needle || [row.title, row.book_id, row.contact_code, row.contact_name, row.member_id].some(value => value?.toLocaleLowerCase().includes(needle));
  }), [rows, tab, staffFilter, onlyOverdue, deskSearch]);

  function changeTab(next: Tab) {
    if (busy || checking) return;
    setTab(next);
    setPhase("list");
    setReceipt(null);
    if (!admin && !preview && (next === "books" || next === "current" || next === "history")) {
      const url = new URL(window.location.href);
      url.searchParams.set("view", destinationView(next));
      url.searchParams.delete("book");
      window.history.replaceState(window.history.state, "", url);
    }
    if (!uncertain) { setMessage(""); setActionError(""); }
    if (tab === next) setRevision(value => value + 1);
  }

  function openPassport(loanId?: string) {
    setPassportLoanId(loanId || "");
    changeTab("history");
  }

  function backToSelection() {
    restoreSelectionFocus.current = true;
    setPhase("list");
  }

  function toggleBook(book: Book) {
    if (locked || Boolean(loadError) || !catalog?.publicBorrowingEnabled) return;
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
    const version = ++catalogGeneration.current;
    listLoad.current?.abort();
    setLoading(false); setRefreshing(false);
    const current = parseCatalog(await api<unknown>(sdk, "/api/catalog"));
    if (version !== catalogGeneration.current) throw new Error("書況已再次更新，請重新確認這次選書。");
    setCatalog(current);
    setRows(current.books);
    loadedTab.current = "books";
    setLoadError("");
    if (!current.publicBorrowingEnabled) throw new Error("借閱服務目前暫停，可以先逛逛書架。");
    const found = books.map(book => current.books.find(row => row.id === book.id) ?? { ...book, available: 0, status: "館藏狀態待確認" });
    setBasket(previous => {
      const next = { ...previous };
      for (const book of found) if (next[book.id]) next[book.id] = book;
      return next;
    });
  }

  async function startConfirmation() {
    if (locked || !activeSelection.length) return;
    listLoad.current?.abort();
    setLoading(false); setRefreshing(false);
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
          setReceipt({ kind: "borrow", books: matched.map(({ book, loan }) => ({ title: book.title, loanId: loan.id, contact_code: loan.contact_code, due_at: loan.due_at })), date: "", autoRenew: uncertain.friend, reconciled: true });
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
      if (!preview) announceCirculationChange();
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
        const result = await api<{ due: string; loans?: { id: string; book_id: string; contact_code: string }[] }>(sdk, "/api/borrow", {
          ids: attempt.books.map(book => book.id), extraHeaders: attempt.friend ? { "X-Library-Friend": "1" } : {},
        });
        const date = taipeiDate(result.due);
        setReceipt({ kind: "borrow", date, autoRenew: attempt.friend, books: attempt.books.map(book => ({ title: book.title, loanId: result.loans?.find(loan => loan.book_id === book.id)?.id, due_at: result.due, contact_code: result.loans?.find(loan => loan.book_id === book.id)?.contact_code })) });
        setBasket({});
      } else {
        const result = await api<{ changed: number }>(sdk, "/api/admin/return", { ids: attempt.loans.map(loan => loan.id) });
        setReceipt({ kind: "return", date: taipeiDate(new Date().toISOString()), autoRenew: false, changed: result.changed, books: attempt.loans.map(loan => ({ title: loan.title, contact_code: loan.contact_code })) });
        setDeskBasket({});
        setDeskConfirmed(false);
      }
      setPhase("success");
      setRevision(value => value + 1);
      if (!preview) announceCirculationChange();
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

  const selectionUnavailable = admin ? selectedLoans.some(loan => Boolean(loan.returned_at)) : !catalog?.publicBorrowingEnabled || selectedBooks.some(book => book.available <= 0);
  const progressStep = phase === "success" ? 3 : phase === "confirm" ? 2 : 1;
  const showProgress = !admin && phase !== "list";

  return (
    <div className={styles.workspace} data-reader={!admin || undefined} data-has-selection={phase === "list" && activeSelection.length > 0 && (tab === "books" || tab === "staff-loans") || undefined}>
      <nav aria-label={admin ? "管理功能" : "借閱功能"} className={styles.tabs} data-admin={admin || undefined}>
        <span className={styles.tabIndicator} aria-hidden="true" style={{ transform: `translateX(${(admin ? ["staff-loans", "staff-events"] : ["books", "current", "history"]).indexOf(tab) * 100}%)` }} />
        {(admin ? ["staff-loans", "staff-events"] as const : ["books", "current", "history"] as const).map(name => (
          <button type="button" key={name} aria-label={name === "staff-loans" ? "還書點收" : tabs[name]} aria-pressed={tab === name} disabled={busy || checking} onClick={() => changeTab(name)}>
            {!admin && <ReaderIcon name={name === "books" ? "book" : name === "current" ? "bag" : "return"} />}
            <span>{admin ? name === "staff-loans" ? "還書點收" : tabs[name] : name === "books" ? "找書" : name === "current" ? "我的借閱" : "閱讀護照"}</span>
            {name === "books" && selectedBooks.length > 0 && <span className={styles.tabCount}>{selectedBooks.length}</span>}
          </button>
        ))}
      </nav>

      {admin && !preview && phase === "list" && <AdminMonitor sdk={sdk} api={api} revision={revision} onRefresh={() => setRevision(value => value + 1)} />}

      {showProgress && <ol className={styles.progress} aria-label="借書三步驟">
        {["選書", "確認", "借好了"].map((label, index) => <li key={label} aria-current={progressStep === index + 1 ? "step" : undefined} data-complete={progressStep > index + 1 || undefined}><span aria-hidden="true">{progressStep > index + 1 ? "✓" : index + 1}</span><strong>{label}</strong></li>)}
      </ol>}
      {!admin && <p className={styles.srOnly} role="status">書袋裡有 {selectedBooks.length} 本書。{selectedBooks.length > 0 ? "還沒借出，請按下一步。" : ""}</p>}
      {uncertain && <section className={styles.alert} aria-label="結果待確認">
        <strong>{admin ? "結果待確認" : "先等等，幫你查一下"}</strong>
        <p>{admin ? "送出後的回應沒有完整收到。已保留本次書單，確認前先不要再次點收。" : "剛才的結果還沒收到。書單還在，我們先查有沒有借成功，請不要再借一次。"}</p>
        <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void reconcile()}>{busy ? "正在查詢…" : admin ? "重新讀取並核對點收紀錄" : "幫我查有沒有借到"}</button>
      </section>}
      {actionError && <p className={styles.error} role="alert">{actionError}</p>}
      {message && <p className={styles.notice} role="status">{message}</p>}

      {phase === "success" && receipt ? (
        <section ref={receiptPanel} tabIndex={-1} className={styles.receipt} aria-labelledby="receipt-title">
          <div className={styles.receiptMark}><ReaderIcon name="check" /></div>
          {preview && <p className={styles.eyebrow}>這是練習，不會真的借出</p>}
          <h2 id="receipt-title">{receipt.kind === "borrow" ? receipt.reconciled ? "查到了，借好了！" : "借好了，開心閱讀！" : "點收已完成"}</h2>
          <p>{receipt.kind === "borrow" ? `這 ${receipt.books.length} 本書，已放進「我的借閱」。` : `本次更新 ${receipt.changed ?? 0} 筆歸還紀錄。`}</p>
          {receipt.kind === "return" && receipt.changed !== receipt.books.length && <p>部分書籍可能先前已點收，請到點收紀錄確認。</p>}
          <ol className={styles.receiptList}>
            {receipt.books.map((book, index) => <li key={book.contact_code ?? `${book.title}-${index}`}>
              <strong>{book.title}</strong>
              {receipt.kind === "borrow" && <span>記得在 <b>{book.due_at ? friendlyDate(book.due_at) : receipt.date}</b> 前還書</span>}
              <details className={styles.receiptCode}><summary>借閱碼</summary><code>{book.contact_code || "請在借還紀錄查看"}</code></details>
            </li>)}
          </ol>
          {receipt.kind === "borrow" && <ReturnGuide />}
          {receipt.kind === "borrow" && receipt.autoRenew && <p className={styles.supporting}>好友借期：到期未還，自動延長 18 天一次。</p>}
          {receipt.kind === "borrow" && <section className={styles.stampInvitation} aria-label="收藏這次借書的紀念">
            <div><span>可以晚點再蓋</span><h3>為這本書蓋書名章</h3><p>選一張紙，留下這次相遇。</p><details className={styles.inlineDetails}><summary>還書後會怎樣？</summary><p>還書後，再添上植物與風景。</p></details></div>
            <button type="button" onClick={() => openPassport(receipt.books[0]?.loanId)}>選紙，蓋書名章 <span aria-hidden="true">↗</span></button>
          </section>}
          <div className={styles.actions}>
            <button type="button" className={styles.primaryButton} onClick={() => changeTab(admin ? "staff-loans" : "current")}>{admin ? "繼續點收" : "看看我借的書"}</button>
            {!admin && <button type="button" onClick={() => changeTab("books")}>再找別本書</button>}
          </div>
          {preview && <p className={styles.supporting}>練習完成。正式借閱與歸還紀錄都不會改變。</p>}
        </section>
      ) : phase === "confirm" ? (
        <section ref={confirmation} tabIndex={-1} className={styles.confirmation} aria-labelledby="confirm-title">
          <button type="button" className={styles.backButton} disabled={busy || checking} onClick={backToSelection}>← {admin ? "返回點收清單" : "回去選書"}</button>
          <h2 id="confirm-title">{admin ? "核對手上的實體書" : "確認借書"}</h2>
          {admin && <p>確認書名、借閱人與借閱碼，逐本點收。</p>}
          <ol className={styles.confirmList}>
            {activeSelection.map(item => <li key={item.id}>
              {"cover" in item && item.cover && /^\/books\/assets\/covers\/\d+\.webp$/.test(item.cover) && <img src={basePath + item.cover} width={44} height={62} alt="" />}
              <div><strong>{item.title}</strong>
                {"available" in item ? <small>{item.author} · {item.available > 0 ? "可以借" : item.status || "這本暫時不能借"}</small> : <small>借閱人 {item.contact_name || item.member_id || "請核對借閱碼"} · 借閱碼 {item.contact_code || item.id.slice(0, 8).toUpperCase()}{item.returned_at ? " · 已歸還或紀錄已變更" : ""}</small>}
              </div>
              <button type="button" disabled={locked} aria-label={`${admin ? "移除" : "先不借"}《${item.title}》`} onClick={() => "available" in item ? toggleBook(item) : toggleLoan(item)}>{admin ? "移除" : "先不借"}</button>
            </li>)}
          </ol>
          {!activeSelection.length && <p>書袋空了，按「回去選書」再挑一本吧。</p>}
          {!admin && <>
            <div className={styles.dueSummary}><span>這次可以借 {term === "friend" ? 18 : 14} 天</span><p>請在 <strong><time dateTime={expectedDate.replaceAll("/", "-")}>{friendlyDate(new Date(Date.now() + (term === "friend" ? 18 : 14) * 86400000).toISOString())}</time></strong> 前還書</p>{term === "friend" && <small>到期未還，自動延長 18 天一次。</small>}</div>
            {linked && <details className={styles.termDetails}>
              <summary>調整借書天數</summary>
              <fieldset className={styles.termChoice} disabled={locked}>
                <legend>這次要借幾天？</legend>
                <label><input type="radio" name="term" checked={term === "general"} onChange={() => setTier("general")} /><span>一般借閱<strong>14 天</strong></span></label>
                <label><input type="radio" name="term" checked={term === "friend"} onChange={() => setTier("friend")} /><span>LINE 好友<strong>18 天</strong><small>到期還沒還，自動續借一次</small></span></label>
              </fieldset>
            </details>}
            <ReturnGuide />
            {!registered && <p className={styles.error}>請先完成會員驗證，再借書。</p>}
          </>}
          {admin && <label className={styles.deskConfirm}><input type="checkbox" checked={deskConfirmed} disabled={locked} onChange={event => setDeskConfirmed(event.target.checked)} /><span>我已收到上述實體書，並逐本核對書名與借閱人。</span></label>}
          {checking && <p role="status">{admin ? "正在核對最新館藏與借閱紀錄…" : "等一下，看看這幾本還能不能借…"}</p>}
          {selectionUnavailable && <p className={styles.error}>{admin ? "部分書籍狀態已變更，請移除後再確認。" : "有一本書現在不能借了。請按它旁邊的「先不借」，再借其他本。"}</p>}
          {checkError && <div className={styles.alert}><p role="alert">{checkError}</p><button type="button" disabled={locked} onClick={() => void startConfirmation()}>再確認一次</button></div>}
          <button type="button" className={styles.submit} disabled={locked || !activeSelection.length || Boolean(checkError) || selectionUnavailable || (!admin && !registered) || (admin && !deskConfirmed)} onClick={() => void submit()}>
            {busy ? "等一下，正在記錄…" : admin ? `確認點收 ${selectedLoans.length} 本` : `借這 ${selectedBooks.length} 本`}<span aria-hidden="true"> →</span>
          </button>
          {!admin && <p className={styles.submitHint}>看到「借好了」，才算借書完成喔。</p>}
        </section>
      ) : (
        <>
          {tab !== "history" && <div className={styles.sectionHeading}><div>{admin && <p className={styles.eyebrow}>日常管理</p>}<h2>{tab === "books" ? "找一本書" : tab === "current" ? "我借的書" : tab === "staff-loans" ? "收到書，再完成點收。" : "借還書異動紀錄"}</h2></div>
            {tab !== "books" && <button type="button" className={styles.refreshButton} disabled={busy || loading || refreshing} onClick={() => setRevision(value => value + 1)}>{refreshing ? "更新中…" : "重新整理"}</button>}
            {tab === "books" && <section className={styles.catalogSummary} aria-label="館藏同步數量" data-stale={Boolean(loadError)} data-expanded={showCatalogDetails}>
              <div id={`${catalogDetailsId}-titles`} hidden={!showCatalogDetails}><span>館藏書目</span><strong>{catalog?.summary.titles ?? "—"}<small> 種</small></strong></div>
              <div id={`${catalogDetailsId}-available`} hidden={!showCatalogDetails}><span>現在可借</span><strong>{catalog?.summary.availableCopies ?? "—"}<small> 冊</small></strong></div>
              <div id={`${catalogDetailsId}-borrowed`} hidden={!showCatalogDetails}><span>借閱中</span><strong>{catalog?.summary.borrowedCopies ?? "—"}<small> 冊</small></strong></div>
              <p><span className={styles.syncTime}>{loadError ? "書況待更新" : catalog ? `與書架同步 · ${new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" }).format(new Date(catalog.generatedAt))}${refreshing ? " · 更新中" : ""}` : "正在同步館藏…"}</span><span className={styles.syncActions}><button type="button" aria-label={showCatalogDetails ? "收起書況" : "更多書況"} aria-expanded={showCatalogDetails} aria-controls={`${catalogDetailsId}-titles ${catalogDetailsId}-available ${catalogDetailsId}-borrowed`} onClick={() => setShowCatalogDetails(value => !value)}>{showCatalogDetails ? "收起" : "書況"}<span aria-hidden="true">{showCatalogDetails ? " −" : " ＋"}</span></button><button type="button" aria-label="更新書況" disabled={loading || refreshing || locked} onClick={() => setRevision(value => value + 1)}>更新</button></span></p>
            </section>}
          </div>}
          {tab === "books" && <section ref={selectionPanel} tabIndex={-1} className={styles.shelf} aria-label="選一本想借的書">
            {catalog && !catalog.publicBorrowingEnabled && <p className={styles.notice}>借閱服務目前暫停，可以先逛逛書架。</p>}
            <BookBrowser
              books={rows.filter((row): row is Book => "available" in row)}
              metadata={bookMetadata}
              state={bookBrowserState}
              onStateChange={setBookBrowserState}
              selectedIds={selectedBooks.map(book => book.id)}
              onToggle={(book, button) => {
                if (!basket[book.id]) pendingCardReveal.current = button;
                toggleBook(book);
              }}
              onActionFocus={revealFocusedBook}
              disabled={locked || !catalog?.publicBorrowingEnabled}
              capacityReached={selectedBooks.length >= 20}
              loading={loading}
              error={loadError}
              onRetry={() => setRevision(value => value + 1)}
            />
          </section>}
          {tab === "current" && <>
            {loadError ? <div className={styles.alert} role="alert"><p>{loadError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>重新讀取我的借閱</button></div>
              : loading ? <p className={styles.empty} role="status">正在打開你的書袋…</p>
                : <LoanJournal loans={visibleRows.filter((row): row is ContactLoan => "due_at" in row).map(loan => ({ ...loan, overdue: Number(loanIsOverdue(loan)) }))} onPassport={openPassport} onFindBook={() => changeTab("books")} />}
            {!loading && !loadError && visibleRows.length > 0 && <ReturnGuide visit={!preview} />}
          </>}
          {tab === "history" && <ReadingPassport load={loadPassport} stamp={claimStamp} revision={revision} preview={preview} onChanged={passportChanged} initialLoanId={passportLoanId} onInitialLoanHandled={passportTargetHandled} />}
          {admin && tab === "staff-loans" && <>
            <div className={styles.deskFilters}>
              <label className={styles.filterLabel}>點收狀態<select value={staffFilter} onChange={event => setStaffFilter(event.target.value as typeof staffFilter)}><option value="pending">待點收</option><option value="returned">已歸還</option><option value="all">全部紀錄</option></select></label>
              <label className={styles.checkboxLabel}><input type="checkbox" checked={onlyOverdue} onChange={event => setOnlyOverdue(event.target.checked)} />只看逾期未還</label>
            </div>
            <label className={styles.searchLabel}>找這筆借閱<input className={styles.search} aria-label="查找面交書籍" placeholder="書名、借閱人、館藏編號或借閱碼" type="search" value={deskSearch} onChange={event => setDeskSearch(event.target.value)} /></label>
          </>}
          {admin && <><div className={styles.resultLine}><span role="status">{loading ? "正在讀取紀錄…" : `找到 ${visibleRows.length} 筆紀錄`}</span>{tab === "staff-loans" && (deskSearch || onlyOverdue) && <button type="button" onClick={() => { setDeskSearch(""); setOnlyOverdue(false); }}>清除篩選</button>}</div>
          {loadError ? <div className={styles.alert} role="alert"><p>{loadError}</p><button type="button" onClick={() => setRevision(value => value + 1)}>再試一次</button></div> : loading ? <p className={styles.empty}>等一下，紀錄馬上就來…</p> : !visibleRows.length ? <section className={styles.empty}><ReaderIcon name="search" /><h3>{tab === "current" ? "現在沒有借書" : "還沒有這樣的紀錄"}</h3><p>{tab === "staff-loans" ? "可換個關鍵字，或調整點收狀態篩選。" : "借書、還書後，就會記在這裡。"}</p>{tab === "current" && <button type="button" onClick={() => changeTab("books")}>去找一本書</button>}</section> : (
            <section ref={selectionPanel} tabIndex={-1} aria-label={tabs[tab]} className={styles.recordList}>
              {visibleRows.map(row => {
                if (!("title" in row)) return <article className={styles.record} key={row.id}><div className={styles.recordBody}><strong>{row.action === "renew" ? "自動續借" : row.action === "borrow" ? "借閱" : row.action === "return" ? "歸還" : row.action}</strong><small>{taipeiDate(row.created_at)} · {row.actor}</small></div></article>;
                const loan = "due_at" in row ? row : undefined;
                const selected = Boolean(loan && deskBasket[loan.id]);
                const status = loan?.returned_at ? admin ? "已歸還" : "還好了" : loan && loanIsOverdue(loan) ? admin ? "逾期未還" : "該還書囉" : admin ? "借閱中" : "還在你這裡";
                return <article className={styles.record} data-selected={selected || undefined} key={row.id}>
                  {admin && loan && !loan.returned_at && <label className={styles.recordChoice}><input type="checkbox" aria-label={row.title + (loan.contact_code ? `，借閱碼 ${loan.contact_code}` : "")} checked={selected} disabled={locked || (activeSelection.length >= 20 && !selected)} onChange={() => toggleLoan(loan)} /></label>}
                  {!admin && <span className={styles.loanIcon}><ReaderIcon name={loan?.returned_at ? "check" : "book"} /></span>}
                  <div className={styles.recordBody}>
                    <span className={styles.status} data-kind={loan?.returned_at ? "returned" : loan && loanIsOverdue(loan) ? "overdue" : "neutral"}>{status}</span>
                    <strong className={styles.bookTitle}>{row.title}</strong>
                    {loan && <p className={styles.loanDate}>{loan.returned_at ? "還好的日子" : "還書日"}<strong>{admin ? taipeiDate(loan.returned_at || loan.due_at) : friendlyDate(loan.returned_at || loan.due_at)}</strong></p>}
                    {loan && <small>借出於 {taipeiDate(loan.borrowed_at)}</small>}
                    {loan && !loan.returned_at && loan.renewed != null && <small>{loan.renewed ? "已自動續借一次" : "到期還沒還，自動續借 18 天一次"}</small>}
                    {loan?.stamp === 1 && <small>已準時點收</small>}
                    {loan && <details className={styles.inlineDetails}><summary>查看借閱碼</summary><code>{loan.contact_code || loan.id.slice(0, 8).toUpperCase()}</code></details>}
                    {loan && admin && <small>借閱人 {loan.contact_name || loan.member_id || "請核對借閱碼"}</small>}
                    {loan && admin && loan.followups && <details className={styles.inlineDetails}><summary>聯絡紀錄</summary><p className={styles.followupText}>{loan.followups}</p></details>}
                    {loan && admin && loanIsOverdue(loan) && <div className={styles.followup}>
                      {noteFor === loan.id ? <><label>聯絡結果<textarea value={note} maxLength={300} rows={3} onChange={event => setNote(event.target.value)} /></label><div className={styles.actions}><button type="button" disabled={busy || !note.trim()} onClick={() => void saveFollowup(loan)}>儲存聯絡紀錄</button><button type="button" disabled={busy} onClick={() => { setNoteFor(loan.id); setNote(""); }}>取消</button></div></> : <button type="button" onClick={() => { setNoteFor(loan.id); setNote(""); }}>登記聯絡結果</button>}
                    </div>}
                    {loan && admin && !preview && <details className={styles.inlineDetails}><summary>查看聯絡方式</summary><StaffContact loan={loan} /></details>}
                  </div>
                </article>;
              })}
            </section>
          )}
          </>}
          {admin && tab === "staff-loans" && <details className={styles.advanced}><summary>進階工具與統計</summary>
            {preview ? <p>預覽不會開啟相機、修改館藏政策或外連聯絡方式。</p> : <><ScanBook onCode={code => { setDeskSearch(code); setStaffFilter("pending"); setOnlyOverdue(false); setMessage("請核對找到的借閱與手上的實體書，再加入點收清單。"); }} /><CatalogPolicies load={() => api(sdk, "/api/admin/catalog")} save={async (ids, roomOnly) => { const result = await api(sdk, "/api/admin/catalog", { body: { ids, roomOnly } }); announceCirculationChange(); setRevision(value => value + 1); return result; }} /></>}
            {!loading && !loadError && <Metrics loans={rows.filter((row): row is ContactLoan => "borrowed_at" in row)} />}
          </details>}
          {activeSelection.length > 0 && (tab === "books" || tab === "staff-loans") && <aside ref={selectionBar} className={styles.selectionBar} aria-label={admin ? "本次點收清單" : "我的書袋"}>
            {!admin && <span className={styles.bagIcon}><ReaderIcon name="bag" /></span>}
            <div><strong>{admin ? "待核對" : "書袋裡有"} {activeSelection.length} 本</strong><small>{admin ? activeSelection.slice(0, 2).map(item => item.title).join("、") : "還沒借出，下一步看一看。"}</small></div>
            <button type="button" className={styles.primaryButton} disabled={locked} onClick={() => void startConfirmation()}>{admin ? "核對點收" : "下一步"}<span aria-hidden="true"> →</span></button>
          </aside>}
        </>
      )}
    </div>
  );
}
