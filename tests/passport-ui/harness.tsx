import { StrictMode, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ReadingPassport,
  type PassportData,
  type PassportLoan,
  type PassportStamp,
  type StampRequest,
  type StampResult,
} from "../../library/reading-passport";
import readerStyles from "../../library/reader.module.css";

// Synthetic records only. These adapters never fetch or fall back to a live API.
const existingStamp: PassportStamp = {
  id: "loan-3:borrow", loanId: "loan-3", kind: "borrow", design: "rail",
  eventAt: "2026-12-01T02:00:00.000Z", stampedAt: "2026-12-01T02:00:30.000Z",
};
const loanDefaults = {
  author: "", cover: "", contactCode: "", renewal: "none" as const, overdue: false,
  dueAt: "2026-12-24T02:00:00.000Z", effectiveDueAt: "2026-12-24T02:00:00.000Z",
};
const loans: PassportLoan[] = [
  {
    ...loanDefaults, id: "loan-1", bookId: "book-1", title: "綠色生活的第一步",
    borrowedAt: "2026-12-10T02:00:00.000Z", returnedAt: null, receivedAt: null,
    eligibleKinds: ["borrow"], stamps: { borrow: null, return: null },
  },
  {
    ...loanDefaults, id: "loan-2", bookId: "book-2",
    title: "沿著鐵道，找回日常風景：一本名稱很長很長的書，看看小螢幕是否依然容易閱讀",
    borrowedAt: "2026-12-01T02:00:00.000Z",
    returnedAt: "2026-12-08T02:00:00.000Z", receivedAt: "2026-12-08T02:00:00.000Z",
    eligibleKinds: ["borrow", "return"], stamps: { borrow: null, return: null },
  },
  {
    ...loanDefaults, id: "loan-3", bookId: "book-3", title: "把故事帶回家",
    borrowedAt: "2026-12-01T02:00:00.000Z", returnedAt: null, receivedAt: null,
    eligibleKinds: [], stamps: { borrow: existingStamp, return: null },
  },
];
const initial: PassportData = {
  schemaVersion: 1, generatedAt: "2026-12-10T03:00:00.000Z",
  summary: {
    borrowedBooks: 3, borrowCount: 3, openLoans: 2, returnedLoans: 1, receivedReturns: 1,
    stampCount: 1, borrowStamps: 1, returnStamps: 0, claimableStamps: 3,
  },
  loans, stamps: [existingStamp],
};
type HarnessState = {
  data: PassportData;
  calls: ({ method: "GET"; path: "/api/me/passport" } | ({ method: "POST"; path: "/api/me/stamps" } & StampRequest))[];
  mode: "ok" | "slow" | "fail" | "commit-fail" | "race-existing";
  loadFail: boolean;
  release: (() => void) | null;
  bump: () => void;
  changed: number;
  handled: boolean;
  outside: number;
};
declare global { interface Window { __passportQa: HarnessState } }
const qa: HarnessState = window.__passportQa = {
  data: structuredClone(initial), calls: [], mode: "ok", loadFail: false,
  release: null, bump: () => {}, changed: 0, handled: false, outside: 0,
};

function App() {
  const [revision, setRevision] = useState(0);
  const [initialLoanId, setInitialLoanId] = useState(new URLSearchParams(location.search).get("initial") ?? undefined);
  const preview = new URLSearchParams(location.search).has("preview");
  qa.bump = () => setRevision(value => value + 1);
  const load = useCallback(async (signal: AbortSignal): Promise<PassportData> => {
    qa.calls.push({ method: "GET", path: "/api/me/passport" });
    if (qa.loadFail) throw new Error("Simulated offline response");
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return structuredClone(qa.data);
  }, []);
  const stamp = useCallback(async (request: StampRequest): Promise<StampResult> => {
    qa.calls.push({ method: "POST", path: "/api/me/stamps", ...request });
    if (qa.mode === "slow") await new Promise<void>(resolve => { qa.release = resolve; });
    if (qa.mode === "fail") throw new Error("Simulated offline response");
    let found = qa.data.stamps.find(item => item.loanId === request.loanId && item.kind === request.kind);
    const alreadyStamped = !!found || qa.mode === "race-existing";
    if (!found) {
      const loan = qa.data.loans.find(item => item.id === request.loanId);
      if (!loan?.eligibleKinds.includes(request.kind)) throw new Error("This fixture is not eligible");
      found = {
        id: `${request.loanId}:${request.kind}`, ...request,
        // Another browser saved an earlier choice just before this POST.
        // The real API returns that persisted design without overwriting it.
        design: qa.mode === "race-existing" ? "rail" : request.design,
        eventAt: request.kind === "return" ? loan.receivedAt! : loan.borrowedAt,
        stampedAt: "2026-12-10T03:00:00.000Z",
      };
      qa.data.stamps.push(found);
      loan.stamps[request.kind] = found;
      loan.eligibleKinds = loan.eligibleKinds.filter(kind => kind !== request.kind);
      qa.data.summary.stampCount++;
      qa.data.summary.claimableStamps--;
      qa.data.summary[request.kind === "borrow" ? "borrowStamps" : "returnStamps"]++;
    }
    // Simulates a committed write whose response was lost. GET can reconcile it.
    if (qa.mode === "commit-fail") throw new Error("Simulated response timeout after commit");
    return { schemaVersion: 1, stamp: structuredClone(found), alreadyStamped };
  }, []);
  const onChanged = useCallback(() => { qa.changed++; }, []);
  const onInitialLoanHandled = useCallback(() => { qa.handled = true; setInitialLoanId(undefined); }, []);
  return <main className={readerStyles.workspace} style={{ maxWidth: 1040, margin: "0 auto", padding: "20px 16px 80px" }}>
    <button id="outside" onClick={() => { qa.outside++; }} style={{ marginBottom: 20 }}>護照外的按鈕</button>
    <ReadingPassport load={load} stamp={stamp} onChanged={onChanged} revision={revision}
      initialLoanId={initialLoanId} onInitialLoanHandled={onInitialLoanHandled} preview={preview} />
  </main>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
