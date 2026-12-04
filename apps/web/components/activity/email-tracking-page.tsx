"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, MousePointer2, RefreshCw, Reply, Send } from "lucide-react";
import type { MailTrackingSummary } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SummaryCards } from "@/components/ui/summary-cards";
import { getMailTracking } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { formatOptionalDateTime, timeAgoWithReference } from "@/lib/utils";

const eventStyles = {
  open: { label: "opened", icon: Eye, style: "bg-gold-soft text-amber-900" },
  click: { label: "clicked a link in", icon: MousePointer2, style: "bg-sky/15 text-sky" },
  reply: { label: "replied to", icon: Reply, style: "bg-mint text-forest" },
};

const rates = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

function rate(total: number, base: number | undefined) {
  return base ? `${rates.format(total / base)} rate` : undefined;
}

export function EmailTrackingPage() {
  const { user } = useCrm();
  const [data, setData] = useState<MailTrackingSummary>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [now, setNow] = useState<string>();

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const summary = await getMailTracking();
        if (active) {
          setData(summary);
          setNow(new Date().toISOString());
          setError("");
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load email tracking.");
      } finally {
        busy = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => { if (!window.document.hidden) void refresh(); }, 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user?.id, attempt]);

  const count = (value?: number) => value?.toLocaleString("en-IN") ?? "\u2014";
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Email / Tracking" title="Email Tracking" description="Opens, clicks, and logged replies for the past 30 days."
        actions={<><Link href="/activity/email" className="btn-secondary"><ArrowLeft aria-hidden="true" className="size-4" /> Inbox</Link><Link href="/activity/email/compose" className="btn-primary">Compose</Link></>} />
      <SummaryCards className="xl:grid-cols-4" stats={[
        { label: "Sent (30d)", value: count(data?.sent), icon: <Send className="size-4" />, accent: "#2f7a54" },
        { label: "Opens", value: count(data?.opens), hint: rate(data?.opens ?? 0, data?.trackedSent), icon: <Eye className="size-4" />, accent: "#3978ae", valueClassName: "text-sky" },
        { label: "Clicks", value: count(data?.clicks), hint: rate(data?.clicks ?? 0, data?.trackedSent), icon: <MousePointer2 className="size-4" />, accent: "#ad7d27", valueClassName: "text-amber-800" },
        { label: "Replies", value: count(data?.replies), hint: rate(data?.replies ?? 0, data?.bulkSent), icon: <Reply className="size-4" />, accent: "#2f7a54", valueClassName: "text-emerald" },
      ]} />
      {data && !data.trackingAvailable && <p className="rounded-xl border border-line bg-paper/60 px-4 py-3 text-sm text-muted">Open and click tracking needs a public HTTPS tracking URL.</p>}
      <section className="card" aria-label="Recent email engagement">
        <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
          <h2 className="section-title">Recent engagement</h2>
          <button type="button" className="icon-btn" title="Refresh tracking" aria-label="Refresh tracking" onClick={() => retry(attempt + 1)}><RefreshCw aria-hidden="true" className="size-4" /></button>
        </header>
        {error && <p role="alert" className="p-4 text-sm text-clay">{error}</p>}
        {!data && !error ? <p role="status" className="p-5 text-sm text-muted">Loading tracking data...</p>
          : data && !data.events.length ? (
            <div className="p-4"><EmptyState icon={<Eye aria-hidden="true" className="size-5" />} title="No engagement recorded yet" description="Tracked opens and clicks, and matching replies logged in Inbox, appear here." /></div>
          ) : data && (
            <ol className="space-y-4 px-4 py-4 sm:px-6" aria-label="Latest recorded events">
              {data.events.map((entry) => {
                const style = eventStyles[entry.kind];
                const Icon = style.icon;
                return (
                  <li key={entry.id} className="flex items-start gap-3">
                    <span className={`mt-2 grid size-8 shrink-0 place-items-center rounded-full ${style.style}`}><Icon aria-hidden="true" className="size-4" /></span>
                    <div className="min-w-0 flex-1 rounded-xl border border-line px-4 py-3">
                      <p className="break-words text-sm font-semibold text-ink">{entry.recipient} {style.label} &ldquo;{entry.subject}&rdquo;</p>
                      <p className="mt-1 text-xs text-muted"><time dateTime={entry.createdAt} title={formatOptionalDateTime(entry.createdAt)}>{timeAgoWithReference(entry.createdAt, now)}</time>
                        {entry.linkHost && <> &middot; {entry.linkHost}</>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
      </section>
    </div>
  );
}
