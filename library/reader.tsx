"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import styles from "./reader.module.css";
import accountStyles from "./account.module.css";
import { BorrowerChat, ContactSettings, StaffContact, useReaderContact, type BorrowedBook, type LoanContactFields } from "./contact";

const libraryApi = process.env.NEXT_PUBLIC_LIBRARY_API?.trim() || "https://rinan-library.jimmy10107-tw.workers.dev";
const liffId = "2012936362-g8hruTYz";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type Liff = {
  init(options: { liffId: string }): Promise<void>;
  isLoggedIn(): boolean;
  isInClient(): boolean;
  logout(): void;
  openWindow(options: { url: string; external: boolean }): void;
  getDecodedIDToken?(): { name?: string } | null;
  getFriendship?(): Promise<{ friendFlag: boolean }>;
  login(options: { redirectUri: string }): void;
  getIDToken(): string | null;
};

type Book = { id: string; title: string; author: string; cover: string; available: number };
type Loan = {
  id: string;
  title: string;
  member_id?: string;
  borrowed_at: string;
  due_at: string;
  returned_at: string | null;
};
type AuditEvent = { id: number; actor: string; action: string; created_at: string };
type Tab = "books" | "current" | "history" | "staff-loans" | "staff-events";
type Selection = { tab: Tab; query: string; ids: Set<string> };

const tabs: Record<Tab, string> = {
  books: "找書",
  current: "我的借閱",
  history: "借閱紀錄",
  "staff-loans": "全部借閱",
  "staff-events": "異動日誌",
};

type ApiOptions = {
  ids?: string[];
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

class LibraryApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function callApi<T>(sdk: Liff, path: string, options: ApiOptions = {}): Promise<T> {
  const token = sdk.getIDToken();
  if (!token) throw new LibraryApiError("LINE 登入已過期，請重新登入。", 401);
  const body = options.body ?? (options.ids ? { ids: options.ids } : undefined);
  const response = await fetch(new URL(path, libraryApi), {
    method: options.method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      Authorization: "Bearer " + token,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: options.signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new LibraryApiError(data?.error || "暫時無法讀取借閱資料。", response.status);
  }
  return response.json();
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
      {!admin && (
        <p className={styles.privacy}>
          借期 14 天。稻站保存 LINE 識別碼與借還紀錄。你可以選擇接收還書提醒，或提供備用聯絡方式，供稻站借閱服務使用。
        </p>
      )}
      <Script
        src="https://static.line-scdn.net/liff/edge/2/sdk.js"
        onReady={() => {
          void initializeLiff().then(setSdk).catch(() => setLoginError("LINE 登入暫時無法連線。"));
        }}
        onError={() => setLoginError("LINE 登入元件載入失敗。")}
      />
      {!sdk && <section className={accountStyles.account} aria-label="LINE 登入帳戶">
        <p role="status">{loginError || "正在連線至 LINE…"}</p>
        <div className={accountStyles.actions}>
          <a href={liffUrl}>{admin ? "以 LINE 開啟管理後台" : "以 LINE 開啟借閱頁"}</a>
          {loginError && <button type="button" onClick={() => window.location.reload()}>重新載入</button>}
        </div>
      </section>}
      {sdk && <AccountSession sdk={sdk} admin={admin} liffUrl={liffUrl} />}
    </main>
  );
}

function LibraryRecords({ sdk, admin }: { sdk: Liff; admin: boolean }) {
  type ContactLoan = Loan & LoanContactFields;
  const contact = useReaderContact(sdk, callApi, !admin);
  const [receipt, setReceipt] = useState<{ books: BorrowedBook[]; date: string } | null>(null);
  const [tab, setTab] = useState<Tab>(admin ? "staff-loans" : "books");
  const [query, setQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<(Book | ContactLoan | AuditEvent)[]>([]);
  const [selected, setSelected] = useState<Selection>({ tab, query, ids: new Set() });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const ids = selected.tab === tab && selected.query === query ? selected.ids : new Set<string>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const path = tab === "books" ? "/api/books?q=" + encodeURIComponent(query)
          : tab === "staff-loans" ? "/api/admin/loans"
          : tab === "staff-events" ? "/api/admin/events"
          : "/api/me/loans";
        const data = await callApi<(Book | ContactLoan | AuditEvent)[]>(sdk, path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setRows(tab === "current" ? (data as ContactLoan[]).filter(loan => !loan.returned_at) : data);
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "讀取失敗。");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    const timer = window.setTimeout(load, tab === "books" && query ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [sdk, tab, query, revision]);

  function refresh() {
    setRows([]);
    setError("");
    setLoading(true);
    setSelected({ tab, query, ids: new Set() });
  }

  async function submit() {
    if (busy || loading || !ids.size) return;
    setBusy(true);
    setMessage("");
    setReceipt(null);
    try {
      if (tab === "books") {
        const result = await callApi<{ due: string; loans?: { book_id: string; contact_code: string }[] }>(sdk, "/api/borrow", { ids: [...ids] });
        const date = taipeiDate(result.due);
        const books = rows.filter((row): row is Book => "available" in row && ids.has(row.id)).map(book => ({
          title: book.title, contact_code: result.loans?.find(loan => loan.book_id === book.id)?.contact_code,
        }));
        setReceipt({ books, date });
        setMessage("借閱成功。請於 " + date + " 前歸還。");
      } else {
        const { changed } = await callApi<{ changed: number }>(sdk, "/api/return", { ids: [...ids] });
        setMessage(changed ? "已登記歸還 " + changed + " 本書。" : "這些紀錄已更新，請確認目前的借閱清單。");
      }
      refresh();
      setRevision(value => value + 1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "操作失敗。");
    } finally {
      setBusy(false);
    }
  }

  const canSelect = tab === "books" || tab === "current";

  return (
    <>
      {!admin && <ContactSettings state={contact} />}
      <nav aria-label="借閱功能" className={styles.tabs}>
        {(admin ? ["staff-loans", "staff-events"] as const : ["books", "current", "history"] as const).map(name => (
          <button type="button" key={name} aria-pressed={tab === name} disabled={busy} onClick={() => {
            setMessage("");
            setReceipt(null);
            if (tab === name) setRevision(value => value + 1);
            refresh();
            setTab(name);
          }}>
            {tabs[name]}
          </button>
        ))}
      </nav>
      {tab === "books" && (
        <input
          className={styles.search}
          aria-label="搜尋書名、作者或 ISBN"
          placeholder="搜尋書名、作者或 ISBN"
          type="search"
          value={query}
          disabled={busy}
          onChange={event => {
            refresh();
            setMessage("");
            setReceipt(null);
            setQuery(event.target.value);
          }}
        />
      )}
      {tab === "current" && <p>請先把書交回稻站，再確認歸還。</p>}
      {canSelect && !loading && !error && rows.length > 0 && (
        <button type="button" disabled={busy || !ids.size} className={styles.submit} onClick={submit}>
          {tab === "books" ? "確認借閱" : "確認歸還"}{ids.size > 0 && " " + ids.size + " 本"}
        </button>
      )}
      <p role="status" aria-live="polite">
        {message || error || (loading ? "讀取中…" : rows.length === 0 ? "目前沒有符合的紀錄。" : "")}
      </p>
      {receipt && <BorrowerChat receipt books={receipt.books} date={receipt.date} accountId={contact.preferences?.officialAccountId} />}
      <section aria-label={tabs[tab]}>
        {rows.map(row => {
          if (!("title" in row)) {
            return <article className={styles.record} key={row.id}>
              {row.action === "borrow" ? "借閱" : "歸還"}｜{taipeiDate(row.created_at)}｜{row.actor}
            </article>;
          }
          const book = "available" in row ? row : undefined;
          const loan = "due_at" in row ? row : undefined;
          return (
            <article className={styles.record} key={row.id}>
              {canSelect && (
                <input
                  type="checkbox"
                  aria-label={row.title}
                  checked={ids.has(row.id)}
                  disabled={busy || Boolean(book && book.available === 0) || (ids.size >= 20 && !ids.has(row.id))}
                  onChange={event => {
                    const next = new Set(ids);
                    if (event.target.checked) next.add(row.id);
                    else next.delete(row.id);
                    setSelected({ tab, query, ids: next });
                  }}
                />
              )}
              {book?.cover && /^\/books\/assets\/covers\/\d+\.webp$/.test(book.cover) &&
                <img src={basePath + book.cover} width={48} height={64} loading="lazy" alt="" />}
              <div>
                <strong>{row.title}</strong>
                {book && <small>{[book.author, "可借 " + book.available + " 本"].filter(Boolean).join(" · ")}</small>}
                {loan && <small>
                  借閱 {taipeiDate(loan.borrowed_at)}｜{loan.returned_at
                    ? "已還 " + taipeiDate(loan.returned_at)
                    : "到期 " + taipeiDate(loan.due_at)}
                </small>}
                {loan?.member_id && admin && <small>會員 {loan.member_id}</small>}
                {loan && admin && <StaffContact loan={loan} />}
                {loan && !admin && tab === "current" && <BorrowerChat books={[loan]} date={taipeiDate(loan.due_at)} accountId={contact.preferences?.officialAccountId} />}
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
}
