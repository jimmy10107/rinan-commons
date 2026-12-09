"use client";

import { useEffect, useState } from "react";
import type { Liff, LibraryTransport } from "./reader";
import styles from "./admin-monitor.module.css";

type AttemptStatus = "pending" | "accepted" | "failed" | "expired" | "unknown";
export type LibraryMonitorData = {
  schemaVersion: 1;
  generatedAt: string;
  summary: { totalLoans: number; openLoans: number; overdueLoans: number; dueSoonLoans: number; returnedLoans: number; borrowEvents: number; returnEvents: number; renewEvents: number; unlinkedOpenLoans: number; optedOutOpenLoans: number };
  notificationService: { enabled: boolean; messagingConfigured: boolean; accountConfigured: boolean; ready: boolean; officialAccountId: string | null; reportConfigured: boolean; latestAttemptAt: number | null; cronLastRunAt: null };
  notifications: { queued: number; pending: number; accepted: number; failed: number; expired: number; unknown: number; needsAttention: number };
  recentAttempts: { loanId: string; contactCode: string; title: string; dueAt: string; kind: "due" | "overdue"; status: AttemptStatus; firstAttemptAt: number; nextAttemptAt: number }[];
  recentAttemptsLimit: number;
  recentAttemptsTruncated: boolean;
};

const statuses: Record<AttemptStatus, string> = {
  pending: "等待重試", accepted: "LINE 已受理", failed: "發送失敗", expired: "重試期限已過", unknown: "狀態待確認",
};
function stamp(value: string | number | null) {
  if (value == null) return "尚無紀錄";
  const date = new Date(typeof value === "string" && !value.includes("T") ? value.replace(" ", "T") + "Z" : value);
  return Number.isNaN(date.getTime()) ? "時間待確認" : date.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
}

export function AdminMonitor({ sdk, api, revision, onRefresh }: { sdk: Liff; api: LibraryTransport; revision: number; onRefresh: () => void }) {
  const [data, setData] = useState<LibraryMonitorData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "attention" | "pending" | "accepted">("all");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void api<LibraryMonitorData>(sdk, "/api/admin/monitor", { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "暫時無法讀取監控資料。");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [sdk, api, revision]);

  const recent = data?.recentAttempts.filter(row => filter === "all" || (filter === "attention" ? ["failed", "expired", "unknown"].includes(row.status) : row.status === filter)) ?? [];
  return <section className={styles.panel} aria-labelledby="library-monitor-title">
    <div className={styles.heading}>
      <div><p className={styles.eyebrow}>系統自動記錄</p><h2 id="library-monitor-title">借閱與通知監控</h2></div>
      <button type="button" disabled={loading} onClick={onRefresh}>{loading ? "更新中…" : "更新監控"}</button>
    </div>
    <p className={styles.intro}>借出、點收與續借會直接記入後台。LINE 提醒依借閱紀錄、會員綁定與提醒意願處理。</p>
    {error && <p className={styles.error} role="alert">{error}{data && " 以下保留上次讀取的資料。"}</p>}
    {!data && !error && <p role="status">正在讀取借閱與通知紀錄…</p>}
    {data && <>
      <dl className={styles.metrics}>
        <div><dt>借閱中</dt><dd>{data.summary.openLoans}<small>本</small></dd></div>
        <div><dt>今天、明天到期</dt><dd>{data.summary.dueSoonLoans}<small>本</small></dd></div>
        <div data-alert={data.summary.overdueLoans > 0}><dt>逾期未還</dt><dd>{data.summary.overdueLoans}<small>本</small></dd></div>
        <div data-alert={data.notifications.needsAttention > 0}><dt>通知需確認</dt><dd>{data.notifications.needsAttention}<small>筆</small></dd></div>
      </dl>
      <div className={styles.service} data-ready={data.notificationService.ready}>
        <span className={styles.mark} aria-hidden="true">{data.notificationService.ready ? "✓" : "○"}</span>
        <div><strong>{data.notificationService.ready ? "LINE 提醒設定已開啟" : "LINE 自動提醒尚未就緒"}</strong>
          <p>{data.notificationService.ready ? "由借閱系統統一處理到期與逾期提醒，處理結果會記在下方。" : !data.notificationService.enabled ? "提醒開關目前未啟用。" : !data.notificationService.messagingConfigured ? "尚未設定 LINE 發送憑證。" : "尚未設定有效的 LINE 官方帳號。"}</p>
          <small>LINE 已受理代表平台接受請求，不能據此判定讀者已收到或已讀。</small>
        </div>
      </div>
      <div className={styles.counts} aria-label="通知處理統計">
        <span>等候處理 <b>{data.notifications.queued}</b></span><span>等待重試 <b>{data.notifications.pending}</b></span><span>LINE 已受理 <b>{data.notifications.accepted}</b></span><span>發送失敗 <b>{data.notifications.failed}</b></span><span>重試期限已過 <b>{data.notifications.expired}</b></span>
      </div>
      <details className={styles.details}>
        <summary>查看通知紀錄{data.notifications.needsAttention > 0 ? `・${data.notifications.needsAttention} 筆需確認` : ""}</summary>
        <p>顯示最近 {data.recentAttemptsLimit} 筆提醒嘗試。{data.recentAttemptsTruncated ? "較早紀錄仍保存在後台。" : ""}時間採臺灣時區。</p>
        <p>重試前會再次確認書籍尚未歸還、聊天室綁定與提醒意願；下方時間是最早可重試的時間。</p>
        <label className={styles.filter}>顯示狀態<select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">全部狀態</option><option value="attention">需要確認</option><option value="pending">等待重試</option><option value="accepted">LINE 已受理</option></select></label>
        {!recent.length ? <p className={styles.empty}>目前沒有符合條件的通知紀錄。</p> : <ol className={styles.attempts}>{recent.map(row => <li key={`${row.loanId}-${row.kind}`}>
          <div className={styles.attemptTop}><strong>{row.title}</strong><span className={styles.status} data-kind={row.status}>{statuses[row.status] ?? "狀態待確認"}</span></div>
          <p>{row.kind === "due" ? "到期提醒" : "逾期提醒"} · 借閱碼 <code>{row.contactCode}</code></p>
          <small>首次嘗試：{stamp(row.firstAttemptAt)}{row.status === "pending" ? ` · 下次可重試：${stamp(row.nextAttemptAt)}` : ""}</small>
        </li>)}</ol>}
      </details>
      <details className={styles.details}>
        <summary>管理紀錄與 Apps Script 串接</summary>
        <p>累計借出 {data.summary.totalLoans} 筆，已歸還 {data.summary.returnedLoans} 筆；異動日誌記錄借出 {data.summary.borrowEvents} 次、歸還 {data.summary.returnEvents} 次、自動續借 {data.summary.renewEvents} 次。</p>
        <p>目前未還的借閱中，尚未綁定聊天室 {data.summary.unlinkedOpenLoans} 筆，未開啟提醒 {data.summary.optedOutOpenLoans} 筆。</p>
        <p>最近新增的提醒嘗試：{stamp(data.notificationService.latestAttemptAt)}。排程最後執行時間目前未另行記錄。</p>
        <div className={styles.integration}><strong>Apps Script 報表同步</strong>
          <p>{data.notificationService.reportConfigured ? "後台讀取金鑰已設定。Google 專案的授權、試算表與排程，請在 Apps Script 確認。" : "串接介面已提供，專用讀取金鑰尚未設定。"}</p>
          <p>可同步書籍、借還日期及通知結果。借閱人姓名與聯絡資料在本管理頁查閱；LINE 提醒仍由借閱系統統一處理。</p>
          <a href="https://github.com/jimmy10107/rinan-commons/tree/main/docs/library-apps-script" target="_blank" rel="noopener noreferrer">查看 Apps Script 程式與設定步驟 ↗</a>
        </div>
      </details>
      <p className={styles.updated}>資料更新：{stamp(data.generatedAt)}。管理頁閒置時每分鐘更新，點收途中保留目前操作。</p>
    </>}
  </section>;
}
