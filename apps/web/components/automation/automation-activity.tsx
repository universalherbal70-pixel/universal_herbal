"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { listAutomationRuns, listBulkMail, listExports, listImports } from "@/lib/api";
import { formatOptionalDateTime } from "@/lib/utils";

type Mode = "scheduled-actions" | "execution-history" | "failed-jobs";
const titles = { "scheduled-actions": "Scheduled Actions", "execution-history": "Execution History", "failed-jobs": "Failed Jobs" };

interface ActivityRow {
  id: string;
  name: string;
  type: string;
  status: string;
  timestamp: string;
  detail?: string;
  href?: string;
  failed?: boolean;
}

async function loadActivity(scheduled: boolean) {
  const rows: ActivityRow[] = [];
  const unavailable: string[] = [];
  const record = <T,>(result: PromiseSettledResult<T>, label: string, append: (value: T) => void) => {
    if (result.status === "fulfilled") append(result.value);
    else unavailable.push(label);
  };
  const [mail, runs, imports, exports] = await Promise.allSettled([
    listBulkMail(),
    scheduled ? Promise.resolve([]) : listAutomationRuns(),
    scheduled ? Promise.resolve(null) : listImports({ pageSize: 100 }),
    scheduled ? Promise.resolve(null) : listExports({ pageSize: 100 }),
  ]);
  record(mail, "email campaigns", ({ campaigns }) => {
    for (const item of campaigns) {
      if (scheduled ? item.status !== "queued" || !item.scheduledAt : item.status === "draft") continue;
      rows.push({ id: `mail:${item.id}`, name: item.subject, type: "Email campaign",
        status: scheduled ? "scheduled" : item.status, timestamp: scheduled ? item.scheduledAt ?? item.updatedAt : item.updatedAt,
        href: "/activity/email/compose", failed: item.status === "attention" || item.failed > 0,
        detail: item.failed ? `${item.failed} recipient${item.failed === 1 ? "" : "s"} failed` : undefined });
    }
  });
  record(runs, "workflow runs", (items) => {
    for (const item of items) rows.push({ id: `workflow:${item.id}`, name: item.workflowName, type: "Workflow",
      status: item.status, timestamp: item.createdAt, detail: item.detail, href: `/leads/${item.leadId}`, failed: item.status === "failed" });
  });
  record(imports, "imports", (result) => {
    for (const item of result?.data ?? []) rows.push({ id: `import:${item.id}`, name: item.fileName, type: "Import",
      status: item.status, timestamp: item.completedAt ?? item.createdAt, detail: item.error,
      href: "/settings?tab=data", failed: item.status === "failed" });
  });
  record(exports, "exports", (result) => {
    for (const item of result?.data ?? []) rows.push({ id: `export:${item.id}`, name: item.fileName, type: "Export",
      status: item.status, timestamp: item.completedAt ?? item.createdAt, detail: item.error,
      href: "/settings?tab=data", failed: item.status === "failed" });
  });
  return { rows: rows.sort((a, b) => scheduled ? a.timestamp.localeCompare(b.timestamp) : b.timestamp.localeCompare(a.timestamp)), unavailable };
}

export function AutomationActivity({ mode }: { mode: Mode }) {
  const [data, setData] = useState<{ rows: ActivityRow[]; unavailable: string[] }>();
  const [attempt, retry] = useState(0);
  const scheduled = mode === "scheduled-actions";
  useEffect(() => {
    let active = true;
    void loadActivity(scheduled).then((result) => { if (active) setData(result); });
    return () => { active = false; };
  }, [attempt, scheduled]);

  const rows = (data?.rows ?? []).filter((item) => mode !== "failed-jobs" || item.failed);
  const pagination = usePagination(rows, mode);
  return <div className="space-y-5">
    <PageHeader eyebrow="Automation" title={titles[mode]}
      description={scheduled ? "Upcoming email campaigns that are queued for delivery." : undefined}
      actions={scheduled && <Link href="/activity/email/compose" className="btn-secondary">Open email campaigns</Link>} />
    {data && !!data.unavailable.length && <div className="card flex flex-wrap items-center gap-3 p-4">
      <p role="alert" className="text-sm text-clay">Could not load {data.unavailable.join(", ")}.</p>
      <button type="button" className="btn-secondary" onClick={() => retry((value) => value + 1)}>Retry</button>
    </div>}
    <section className="card overflow-hidden" aria-label={titles[mode]}>
      {!data ? <p role="status" className="p-4 text-sm text-muted">Loading activity...</p> : !rows.length
        ? <div className="p-4"><EmptyState title={scheduled ? "No scheduled actions" : mode === "failed-jobs" ? "No failed jobs" : "No execution history yet"} /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[640px]">
              <thead><tr>{["Action", "Type", "Status", scheduled ? "Scheduled for" : "Time", "Details"].map((label) =>
                <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((row) => <tr key={row.id}>
                <td>{row.href ? <Link className="font-semibold text-forest hover:underline" href={row.href}>{row.name}</Link> : row.name}</td>
                <td>{row.type}</td><td><span className={`chip capitalize ${row.failed ? "bg-red-50 text-red-700" : "bg-paper text-ink"}`}>{row.status}</span></td>
                <td className="whitespace-nowrap">{formatOptionalDateTime(row.timestamp)}</td><td>{row.detail ?? "-"}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <Pagination label={`${titles[mode]} pages`} {...pagination} />
        </>}
    </section>
  </div>;
}
