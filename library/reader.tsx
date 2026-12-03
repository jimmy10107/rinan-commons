"use client";

import { ScanBook, CatalogPolicies, Metrics } from "./desk-tools";
import Script from "next/script";
import { MemberLogin, libraryApi, type Profile } from "./member-login";
import { useEffect, useMemo, useState } from "react";
import styles from "./reader.module.css";
import accountStyles from "./account.module.css";
import { BorrowerChat, ContactSettings, StaffContact, useReaderContact, type BorrowedBook, type LoanContactFields } from "./contact";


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
  getAccessToken?(): string | null;
};

type Book = { id: string; title: string; author: string; cover: string; status?: string; available: number };
type Loan = {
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
  extraHeaders?: Record<string,string>;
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
      ...options.extraHeaders,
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

function PhoneReader({ line }: { line: Liff | null }) {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [view,setView]=useState<"home"|"current"|"login">("home");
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
    if(/^book-\d{3,}$/.test(book)){setWanted(book);setView("login");}
    if(location.hash.includes("chat="))setView("login");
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
  if (!ready) return <p>載入會員登入…</p>;
  return (
    <>
      <nav className={styles.tabs} aria-label="讀者入口"><a href={basePath+"/books/index.html#collection"}>找書</a>
        <button onClick={()=>{setWanted("");history.replaceState(null,"",location.pathname+location.hash);setView("current")}}>我的借閱</button>
        <button onClick={()=>setView("login")}>{state?.profile?"會員設定":"登入"}</button></nav>
      {wanted && !state?.profile && <p>你選了館藏 {wanted.slice(5)}。登入後即可確認書名與到期日。</p>}
      {view!=="home" && !state?.profile && (
        <a href={"https://liff.line.me/" + liffId}>
          以 LINE 開啟，查看原有借閱
        </a>
      )}
      {view!=="home" && (!state?.profile || (ticket && !phoneSdk)) && (
        <MemberLogin
          onLogin={(t) => {
            sessionStorage.setItem("library-member-session", t);
            setToken(t);
            if(!ticket)setView("current");
            setNotice("");
          }}
        />
      )}
      {state?.profile && view!=="home" && (
        <section className={accountStyles.account}>
          <strong>{state.profile.name}</strong>
          <p>
            {state.profile.phone} · {state.profile.email}
          </p>
          <details open={Boolean(ticket)||undefined}><summary>連結 LINE 與借閱提醒</summary><p>加入 @914zikih，傳「綁定借閱」，再開啟聊天室回覆的連結確認。綁定後，下次可借 18 天，到期自動續借一次。</p>
          {phoneSdk && !state.linked && (
            <button disabled={busy} onClick={connect}>
              連結原有 LINE 借閱紀錄
            </button>
          )}
          {ticket && phoneSdk ? <button disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const result=await callApi<{url:string}>(phoneSdk,"/api/me/chat",{body:{ticket}});
              window.location.assign(result.url);
            } catch(e) {
              setNotice(e instanceof Error ? e.message : "請重新開啟聊天室連結。");
            } finally { setBusy(false); }
          }}>確認綁定這個會員並接收 LINE 還書提醒</button> : state.chat ? <p>已綁定稻站聊天室</p> :
            <a href="https://line.me/R/oaMessage/%40914zikih/?%E7%B6%81%E5%AE%9A%E5%80%9F%E9%96%B1">加入稻站好友並傳送「綁定借閱」</a>}
          </details>
          {phoneSdk ? (
            <button onClick={logout}>登出會員</button>
          ) : (
            <button
              onClick={() => {
                setHideLine(true);
                setState(null);
              }}
            >
              用手機號碼登入
            </button>
          )}
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
      {auth && state && view!=="home" && (
        <LibraryRecords
          key={(state.profile?.phone || "existing")+wanted+view}
          wanted={wanted}
          sdk={auth}
          admin={false}
          registered={Boolean(state.profile)}
          linked={state.chat}
        />
      )}
    </>
  );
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
          一般會員借期 14 天。加入稻站 LINE 好友並確認資格後，可借 18 天。到期仍未歸還，系統會免費續借一次，再加 18 天。LINE 還書提醒可自行選擇。
        </p>
      )}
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

function LibraryRecords({ sdk, admin, registered=true, linked=false, wanted="" }: { wanted?:string; sdk: Liff; admin: boolean; registered?:boolean; linked?:boolean }) {
  const [tier,setTier]=useState<"general"|"friend"|null>(null);
  type ContactLoan = Loan & LoanContactFields;
  const contact = useReaderContact(sdk, callApi, !admin);
  const term = linked ? (tier ?? "friend") : "general";
  const [receipt, setReceipt] = useState<{ books: BorrowedBook[]; date: string; autoRenew:boolean } | null>(null);
  const [tab, setTab] = useState<Tab>(admin ? "staff-loans" : wanted ? "books" : "current");
  const [onlyOverdue,setOnlyOverdue] = useState(false);
  const [noteFor,setNoteFor]=useState(""),[note,setNote]=useState("");
  const [deskSearch,setDeskSearch] = useState("");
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
        if(wanted && tab==="books" && !query && revision===0){
          const book=data.find(row=>row.id===wanted && "available" in row) as Book|undefined;
          if(book){setRows([book]);setSelected({tab,query,ids:new Set(book.available?[book.id]:[])});return;}
        }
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
  }, [sdk, tab, query, revision, wanted]);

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
        const result = await callApi<{ due: string; loans?: { book_id: string; contact_code: string }[] }>(sdk, "/api/borrow", { ids: [...ids], extraHeaders:term==="friend"?{"X-Library-Friend":"1"}:{} });
        const date = taipeiDate(result.due);
        const books = rows.filter((row): row is Book => "available" in row && ids.has(row.id)).map(book => ({
          title: book.title, contact_code: result.loans?.find(loan => loan.book_id === book.id)?.contact_code,
        }));
        setReceipt({ books, date, autoRenew:term==="friend" });
        setMessage(term==="friend" ? "借閱成功。首期到 " + date + "，屆時仍未歸還會自動免費續借 18 天。" : "借閱成功。請於 " + date + " 前歸還。");
      } else if (admin && tab === "staff-loans") {
        const { changed } = await callApi<{ changed: number }>(sdk, "/api/admin/return", { ids: [...ids] });
        setMessage(changed ? "已面交點收 " + changed + " 本書。" : "這些紀錄已更新，請確認目前的借閱清單。");
      }
      refresh();
      setRevision(value => value + 1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "操作失敗。");
    } finally {
      setBusy(false);
    }
  }

  const canSelect = tab === "books" || (admin && tab === "staff-loans");

  return (
    <>
      {!admin && linked && <ContactSettings state={contact} />}
      {!admin && registered && tab==="books" && <fieldset><legend>這次借期</legend>
        <label><input type="radio" name="term" checked={term==="general"} onChange={()=>setTier("general")}/>一般借閱 14 天</label>
        <label><input type="radio" name="term" checked={term==="friend"} disabled={!linked} onChange={()=>setTier("friend")}/>LINE 好友 18 天，到期免費自動續借一次</label>
        <p><a href="https://line.me/R/ti/p/%40914zikih">加入稻站 LINE 好友</a></p></fieldset>}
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
      {tab==="books" && !!ids.size && <p>本次借閱：{rows.filter(row=>"title" in row && ids.has(row.id)).map(row=>("title" in row?row.title:"")).join("、")}。預計到期日 <strong>{taipeiDate(new Date(Date.now()+(term==="friend"?18:14)*86400000).toISOString())}</strong>。</p>}
      {!admin && <p>還書請面交日南稻站工作人員，點收後可在借閱紀錄查看。<a href={basePath+"/visit"}>查看位置與開館時間</a></p>}

      {admin && tab==="staff-loans" && <>
        <CatalogPolicies load={()=>callApi(sdk,"/api/admin/catalog")} save={(ids,roomOnly)=>callApi(sdk,"/api/admin/catalog",{body:{ids,roomOnly}})}/>
        {!loading && !error && <Metrics loans={rows.filter((r):r is ContactLoan=>"borrowed_at" in r)}/>}
        <ScanBook onCode={code=>{setDeskSearch(code);setOnlyOverdue(false);setSelected({tab,query,ids:new Set()});setMessage("請核對未還紀錄與手上的實體書，再勾選點收。")}}/>
        <p>收到實體書後，請核對書名與借閱人，勾選手上已收到的書再點收。</p>
        <label><input type="checkbox" checked={onlyOverdue} onChange={e=>{setOnlyOverdue(e.target.checked);setSelected({tab,query,ids:new Set()});}} />只看逾期未還</label>
        <input type="search" className={styles.search} aria-label="查找面交書籍" placeholder="書名、館藏編號、借閱碼或會員" value={deskSearch} onChange={e=>{setDeskSearch(e.target.value);setSelected({tab,query,ids:new Set()});}} /></>}
      {tab === "history" && !loading && !error && <p>準時還書章：{rows.filter(row=>"stamp" in row && row.stamp).length} 枚</p>}
      {canSelect && !loading && !error && rows.length > 0 && (
        <button type="button" disabled={busy || !ids.size || (tab==="books" && (!registered || !term))} className={styles.submit} onClick={submit}>
          {tab === "books" ? "確認借閱" : "已收到實體書，確認點收"}{ids.size > 0 && " " + ids.size + " 本"}
        </button>
      )}
      <p role="status" aria-live="polite">
        {message || error || (loading ? "讀取中…" : rows.length === 0 ? "目前沒有符合的紀錄。" : "")}
      </p>
      {receipt && <BorrowerChat receipt books={receipt.books} date={receipt.date} autoRenew={receipt.autoRenew} accountId={contact.preferences?.officialAccountId} />}
      <section aria-label={tabs[tab]}>
        {rows.map(row => {
          if (!("title" in row)) {
            return <article className={styles.record} key={row.id}>
              {row.action === "renew" ? "自動續借" : row.action === "borrow" ? "借閱" : "歸還"}｜{taipeiDate(row.created_at)}｜{row.actor}
            </article>;
          }
          const book = "available" in row ? row : undefined;
          const loan = "due_at" in row ? row : undefined;
          if (tab==="staff-loans" && onlyOverdue && !loan?.overdue) return null;
          if (tab==="staff-loans" && loan && ![loan.title,loan.book_id,loan.contact_code,loan.contact_name,loan.member_id].some(value=>value?.toLowerCase().includes(deskSearch.trim().toLowerCase()))) return null;
          return (
            <article className={styles.record} key={row.id}>
              {canSelect && !loan?.returned_at && (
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
                {book && <small>{[book.author, book.status ?? (book.available ? "可借閱" : "暫無可借館藏")].filter(Boolean).join(" · ")}</small>}
                {loan && <small>
                  借閱 {taipeiDate(loan.borrowed_at)}｜{loan.returned_at
                    ? "已還 " + taipeiDate(loan.returned_at)
                    : "到期 " + taipeiDate(loan.due_at)}
                </small>}
                {loan && !loan.returned_at && loan.renewed!=null && <small>{loan.renewed ? "已自動續借 1 次" : "到期自動續借 18 天"}</small>}
                {loan?.overdue === 1 && <small>逾期未還</small>}
                {loan?.stamp === 1 && <small>準時還書章 ＋1</small>}
                {loan && !admin && !loan.returned_at && <small>面交借閱碼 {loan.contact_code}</small>}
                {loan?.member_id && admin && <small>會員 {loan.member_id}</small>}
                {loan && admin && loan.followups && <details><summary>聯絡紀錄</summary><p style={{whiteSpace:"pre-line"}}>{loan.followups}</p></details>}
                {loan && admin && !!loan.overdue && <div>{noteFor===loan.id ? <><label>聯絡結果 <input value={note} maxLength={300} onChange={e=>setNote(e.target.value)}/></label>
                <button disabled={busy||!note.trim()} onClick={async()=>{setBusy(true);try{await callApi(sdk,"/api/admin/followup",{body:{id:loan.id,note}});setNoteFor("");setNote("");refresh();setRevision(v=>v+1)}catch(e){setMessage(e instanceof Error?e.message:"寫入失敗")}finally{setBusy(false)}}}>儲存聯絡紀錄</button></>:
                <button onClick={()=>{setNoteFor(loan.id);setNote("")}}>登記已聯絡</button>}</div>}
                {loan && admin && <StaffContact loan={loan} />}
                {loan && !admin && tab === "current" && <BorrowerChat books={[loan]} date={taipeiDate(loan.due_at)} autoRenew={loan.renewed===0} accountId={contact.preferences?.officialAccountId} />}
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
}
