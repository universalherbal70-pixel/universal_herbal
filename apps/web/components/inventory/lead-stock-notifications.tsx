"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import type { Notification, Paginated } from "@herbal/types";
import { formatDate } from "@herbal/shared";
import { Pagination } from "@/components/ui/pagination";
import { listNotifications, markNotificationRead, notificationsChanged } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export function LeadStockNotifications() {
  const { user } = useCrm();
  return user?.role === "admin" ? <LeadStockInbox key={user.id} /> : null;
}

function LeadStockInbox() {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ page: number; data?: Paginated<Notification>; error?: string }>();
  const [readError, setReadError] = useState("");
  const [marking, setMarking] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    listNotifications({ page, type: "lead-stock-request", unread: true }, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
        if (page > lastPage) setPage(lastPage);
        else setResult({ page, data });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setResult({ page, error: cause instanceof Error ? cause.message : "Could not load lead stock requests." });
      },
    );
    return () => controller.abort();
  }, [page, version]);

  useEffect(() => {
    const refresh = () => setVersion((value) => value + 1);
    window.addEventListener(notificationsChanged, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(notificationsChanged, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  async function review(id: string) {
    setMarking(id);
    setReadError("");
    try {
      await markNotificationRead(id);
    } catch (cause) {
      setReadError(cause instanceof Error ? cause.message : "Could not mark the request as reviewed.");
    } finally {
      setMarking(undefined);
    }
  }

  const current = result?.page === page ? result : undefined;
  const data = current?.data;
  if (data?.total === 0) return null;
  const start = data ? (page - 1) * data.pageSize + 1 : 0;
  const end = data ? Math.min(page * data.pageSize, data.total) : 0;
  return <section id="lead-stock-requests" aria-labelledby="lead-stock-requests-title" className="card scroll-mt-24 overflow-hidden">
    <header className="flex items-center justify-between gap-3 border-b border-line p-4">
      <h2 id="lead-stock-requests-title" className="section-title flex items-center gap-2"><Bell aria-hidden="true" className="size-4" /> Lead stock requests</h2>
      <button type="button" className="btn-secondary" onClick={() => setVersion((value) => value + 1)}>Refresh</button>
    </header>
    {current?.error ? <p role="alert" className="p-4 text-sm text-clay">{current.error}</p>
      : !data ? <p role="status" className="p-4 text-sm text-muted">Loading lead stock requests...</p>
        : <>
            <ul className="divide-y divide-line">
              {data.data.map((item) => {
                const leadId = typeof item.data?.leadId === "string" ? item.data.leadId : undefined;
                const sku = typeof item.data?.sku === "string" ? item.data.sku : undefined;
                return <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {item.title}{!item.readAt && <span className="chip bg-mint text-forest">New</span>}
                    </p>
                    <p className="mt-1 break-words text-sm text-muted">{item.body}</p>
                    <p className="mt-1 text-xs text-muted">{formatDate(item.createdAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {leadId && <Link className="btn-secondary" href={`/leads/${encodeURIComponent(leadId)}`}>View lead</Link>}
                    {sku && <Link className="btn-secondary" href={{ pathname: "/inventory", query: { search: sku } }}>Check stock</Link>}
                    {!item.readAt && <button type="button" className="btn-secondary" disabled={Boolean(marking)} onClick={() => void review(item.id)}>
                      {marking === item.id ? "Saving..." : "Mark reviewed"}
                    </button>}
                  </div>
                </li>;
              })}
            </ul>
            <Pagination label="Lead stock request pages" page={page} pageCount={Math.ceil(data.total / data.pageSize)}
              onPageChange={setPage} start={start} end={end} total={data.total}
              summary={`Showing ${start}–${end} of ${data.total} notifications`} />
          </>}
    {readError && <p role="alert" className="p-4 text-sm text-clay">{readError}</p>}
  </section>;
}
