import { StrictMode, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { ReadingPassport, type PassportData, type PassportLoan, type PassportStamp, type StampRequest, type StampResult } from "../../library/reading-passport";
import readerStyles from "../../library/reader.module.css";

// All records are synthetic. This transport never calls a real service.
const existing = (loanId: string, design: "rice" | "river" | "rail", recipe?: PassportStamp["recipe"]): PassportStamp => ({
  id: loanId + ":borrow", loanId, kind: "borrow", design,
  eventAt: "2026-12-01T02:00:00.000Z", stampedAt: "2026-12-01T02:00:30.000Z", ...(recipe ? { recipe } : {}),
});
const titleSheet: PassportStamp = { ...existing("loan-2", "rice"), paper: 4 };
const custom = existing("loan-3", "rice", { version: 1, plant: 5, palette: 1, layout: 4, pattern: 2 });
const historical = existing("loan-4", "river");
const defaults = { author: "測試作者", cover: "", contactCode: "LOCAL001", renewal: "none" as const, overdue: false,
  dueAt: "2026-12-24T02:00:00.000Z", effectiveDueAt: "2026-12-24T02:00:00.000Z" };
const loans: PassportLoan[] = [
  { ...defaults, id: "loan-1", bookId: "book-1", title: "綠色生活的第一步", borrowedAt: "2026-12-10T02:00:00.000Z",
    returnedAt: null, receivedAt: null, eligibleKinds: ["borrow"], stamps: { borrow: null, return: null } },
  { ...defaults, id: "loan-2", bookId: "book-2", title: "沿著鐵道，找回日常風景：一本名稱很長很長的書，看看小螢幕是否依然容易閱讀",
    borrowedAt: titleSheet.eventAt, returnedAt: "2026-12-08T02:00:00.000Z", receivedAt: "2026-12-08T02:00:00.000Z",
    eligibleKinds: ["return"], stamps: { borrow: titleSheet, return: null } },
  { ...defaults, id: "loan-3", bookId: "book-3", title: "海風裡的閱讀", borrowedAt: custom.eventAt,
    returnedAt: null, receivedAt: null, eligibleKinds: [], stamps: { borrow: custom, return: null } },
  { ...defaults, id: "loan-4", bookId: "book-4", title: "尚未完成點收的舊紀錄", borrowedAt: historical.eventAt,
    returnedAt: "2026-12-08T02:00:00.000Z", receivedAt: null, eligibleKinds: [], stamps: { borrow: historical, return: null } },
  { ...defaults, id: "loan-5", bookId: "book-5", title: "已還書，慢慢補上紀念", borrowedAt: "2026-12-01T02:00:00.000Z",
    returnedAt: "2026-12-08T02:00:00.000Z", receivedAt: "2026-12-08T02:00:00.000Z", eligibleKinds: ["borrow"], stamps: { borrow: null, return: null } },
];
const initial: PassportData = {
  schemaVersion: 1, generatedAt: "2026-12-10T03:00:00.000Z",
  summary: { borrowedBooks: 5, borrowCount: 5, openLoans: 2, returnedLoans: 3, receivedReturns: 2,
    stampCount: 3, borrowStamps: 3, returnStamps: 0, claimableStamps: 3 },
  loans, stamps: [titleSheet, custom, historical],
};
type Mode = "ok" | "slow" | "fail" | "commit-fail" | "race-existing-recipe" | "race-existing-legacy" | "race-existing-paper";
type QA = {
  data: PassportData;
  calls: ({ method: "GET"; path: "/api/me/passport" } | ({ method: "POST"; path: "/api/me/stamps" } & StampRequest))[];
  mode: Mode; loadFail: boolean; release: (() => void) | null; bump: () => void; receive: (loanId: string) => void;
  changed: number; handled: boolean; outside: number;
};
declare global { interface Window { __botanicalQa: QA } }
const qa = window.__botanicalQa = { data: structuredClone(initial), calls: [], mode: "ok" as Mode,
  loadFail: false, release: null, bump: () => {}, receive: () => {}, changed: 0, handled: false, outside: 0 } as QA;

function recalculate() {
  for (const loan of qa.data.loans) {
    loan.eligibleKinds = [];
    if (!loan.stamps.borrow) loan.eligibleKinds.push("borrow");
    if (loan.returnedAt && loan.receivedAt && loan.stamps.borrow && !loan.stamps.return) loan.eligibleKinds.push("return");
  }
  qa.data.summary = {
    borrowedBooks: new Set(qa.data.loans.map(loan => loan.bookId)).size, borrowCount: qa.data.loans.length,
    openLoans: qa.data.loans.filter(loan => !loan.returnedAt).length,
    returnedLoans: qa.data.loans.filter(loan => loan.returnedAt).length,
    receivedReturns: qa.data.loans.filter(loan => loan.returnedAt && loan.receivedAt).length,
    stampCount: qa.data.stamps.length, borrowStamps: qa.data.stamps.filter(stamp => stamp.kind === "borrow").length,
    returnStamps: qa.data.stamps.filter(stamp => stamp.kind === "return").length,
    claimableStamps: qa.data.loans.reduce((count, loan) => count + loan.eligibleKinds.length, 0),
  };
}

function App() {
  const [revision, setRevision] = useState(0);
  const [initialLoanId, setInitialLoanId] = useState(new URLSearchParams(location.search).get("initial") ?? undefined);
  qa.bump = () => setRevision(value => value + 1);
  qa.receive = loanId => {
    const loan = qa.data.loans.find(item => item.id === loanId);
    if (!loan) throw Error("Unknown synthetic staff receipt");
    loan.returnedAt = loan.receivedAt = "2026-12-10T04:00:00.000Z";
    recalculate(); qa.bump();
  };
  const load = useCallback(async (signal: AbortSignal): Promise<PassportData> => {
    qa.calls.push({ method: "GET", path: "/api/me/passport" });
    if (qa.loadFail) throw Error("Synthetic offline read");
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return structuredClone(qa.data);
  }, []);
  const stamp = useCallback(async (request: StampRequest): Promise<StampResult> => {
    qa.calls.push({ method: "POST", path: "/api/me/stamps", ...structuredClone(request) });
    if (qa.mode === "slow") await new Promise<void>(resolve => { qa.release = resolve; });
    if (qa.mode === "fail") throw Error("Synthetic request failed before persistence");
    let found = qa.data.stamps.find(item => item.loanId === request.loanId && item.kind === request.kind);
    const alreadyStamped = !!found || qa.mode.startsWith("race-existing");
    if (!found) {
      const loan = qa.data.loans.find(item => item.id === request.loanId);
      if (!loan?.eligibleKinds.includes(request.kind)) throw Error("Synthetic loan does not permit this stamp");
      if (request.kind === "return" && (request.paper !== undefined || !loan.stamps.borrow || !loan.receivedAt)) throw Error("Return must inherit the already-stamped paper after staff receipt");
      if (request.paper !== undefined && (request.kind !== "borrow" || request.recipe)) throw Error("Paper choice is for the borrow event only");
      const persisted = qa.mode === "race-existing-recipe"
        ? { design: "rice" as const, recipe: { version: 1 as const, plant: 1, palette: 5, layout: 2, pattern: 4 }, paper: loan.stamps.borrow?.paper ?? 0 }
        : qa.mode === "race-existing-legacy" ? { design: "rail" as const }
        : qa.mode === "race-existing-paper" ? { design: "rice" as const, paper: 5 }
        : { design: request.design, ...(request.recipe ? { recipe: request.recipe, paper: loan.stamps.borrow?.paper ?? 0 } : {}),
          ...(request.paper !== undefined ? { paper: request.paper } : {}) };
      found = { id: `${request.loanId}:${request.kind}`, loanId: request.loanId, kind: request.kind, ...persisted,
        eventAt: request.kind === "return" ? loan.receivedAt! : loan.borrowedAt, stampedAt: "2026-12-10T03:00:00.000Z" };
      qa.data.stamps.push(found); loan.stamps[request.kind] = found;
      recalculate();
    }
    if (qa.mode === "commit-fail") throw Error("Synthetic response lost after commit");
    return { schemaVersion: 1, stamp: structuredClone(found), alreadyStamped };
  }, []);
  const changed = useCallback(() => { qa.changed++; }, []);
  const handled = useCallback(() => { qa.handled = true; setInitialLoanId(undefined); }, []);
  return <main className={readerStyles.workspace} style={{ maxWidth: 1040, margin: "0 auto", padding: "20px 16px 80px" }}>
    <button id="outside" onClick={() => { qa.outside++; }} style={{ marginBottom: 20 }}>護照外的按鈕</button>
    <ReadingPassport load={load} stamp={stamp} revision={revision} onChanged={changed}
      initialLoanId={initialLoanId} onInitialLoanHandled={handled} />
  </main>;
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
