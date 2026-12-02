"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import styles from "./reader.module.css";

const libraryApi = process.env.NEXT_PUBLIC_LIBRARY_API?.trim() || "https://rinan-library.jimmy10107-tw.workers.dev";
const liffId = "2012936362-g8hruTYz";
const configured = Boolean(libraryApi);
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type Liff = {
  init(options: { liffId: string }): Promise<void>;
  isLoggedIn(): boolean;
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

async function callApi<T>(sdk: Liff, path: string, options?: { ids?: string[]; signal?: AbortSignal }): Promise<T> {
  const token = sdk.getIDToken();
  if (!token) throw new Error("請重新開啟 LINE 借閱頁並登入。");
  const ids = options?.ids;
  const response = await fetch(new URL(path, libraryApi), {
    method: ids ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      ...(ids ? { "Content-Type": "application/json" } : {}),
    },
    body: ids ? JSON.stringify({ ids }) : undefined,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: options?.signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "暫時無法讀取借閱資料。");
  return data;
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
  liffInitialization = sdk.init({ liffId }).then(() => sdk);
  return liffInitialization;
}

export function LibraryReader({ admin = false }: { admin?: boolean }) {
  const [sdk, setSdk] = useState<Liff | null>(null);
  const [loginError, setLoginError] = useState("");
  return (
    <main id="content" className={styles.container}>
      <header className={styles.header}>
        <a href={basePath + "/books/index.html"}>← 稻站書架</a>
        <h1>{admin ? "借閱管理" : "稻站書架借閱"}</h1>
        {!admin && <p>在往返之間，認識日南。</p>}
      </header>
      {!admin && (
        <p className={styles.privacy}>
          借期 14 天。稻站保存 LINE 識別碼及借閱、歸還紀錄，供本人與獲授權的稻站管理人員查閱。
        </p>
      )}
      {configured && (
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          onReady={() => {
            void initializeLiff().then(setSdk).catch(error => setLoginError(error.message));
          }}
          onError={() => setLoginError("無法載入 LINE 登入，請重新開啟借閱頁。")}
        />
      )}
      {!configured && <p role="status">借閱服務尚未開放。</p>}
      {configured && !sdk && <p role="status">{loginError || "正在連線至 LINE…"}</p>}
      {sdk && !sdk.isLoggedIn() && (
        <button type="button" onClick={() => sdk.login({ redirectUri: window.location.origin + window.location.pathname })}>
          以 LINE 登入{admin ? "" : "借閱"}
        </button>
      )}
      {sdk?.isLoggedIn() && <LibraryRecords sdk={sdk} admin={admin} />}
    </main>
  );
}

function LibraryRecords({ sdk, admin }: { sdk: Liff; admin: boolean }) {
  const [tab, setTab] = useState<Tab>(admin ? "staff-loans" : "books");
  const [query, setQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState<(Book | Loan | AuditEvent)[]>([]);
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
        const data = await callApi<(Book | Loan | AuditEvent)[]>(sdk, path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setRows(tab === "current" ? (data as Loan[]).filter(loan => !loan.returned_at) : data);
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
    try {
      if (tab === "books") {
        const { due } = await callApi<{ due: string }>(sdk, "/api/borrow", { ids: [...ids] });
        setMessage("借閱成功。請於 " + taipeiDate(due) + " 前歸還。");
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
      <nav aria-label="借閱功能" className={styles.tabs}>
        {(admin ? ["staff-loans", "staff-events"] as const : ["books", "current", "history"] as const).map(name => (
          <button type="button" key={name} aria-pressed={tab === name} disabled={busy} onClick={() => {
            setMessage("");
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
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
}
