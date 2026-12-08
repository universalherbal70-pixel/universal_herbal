"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Megaphone, Plus, TrendingUp, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import type { CampaignOverviewData } from "@herbal/types";
import { listCampaigns } from "@/lib/api";
import { campaignPath, useCampaignDrafts } from "./campaign-drafts";

const metrics = [
  { key: "active", label: "Active", icon: Megaphone, color: "bg-mint text-forest" },
  { key: "spend", label: "Spend (30d)", icon: Wallet, color: "bg-gold-soft text-forest-deep" },
  { key: "leads", label: "Leads generated", icon: Users, color: "bg-sky/15 text-sky" },
  { key: "pipeline", label: "Pipeline influenced", icon: TrendingUp, color: "bg-emerald/15 text-forest" },
] as const;

const statusStyles = {
  Active: "bg-mint text-forest ring-emerald/20",
  Scheduled: "bg-gold-soft text-ink ring-gold/30",
  Completed: "bg-paper-deep text-ink-soft ring-line",
  Draft: "bg-paper-deep text-ink-soft ring-line",
};

const columns = ["Campaign", "Channel", "Status", "Sent / Reach", "Leads", "Pipeline", "ROAS"];

export function CampaignOverview({ channel, title = "Campaigns" }: { channel?: string; title?: string }) {
  const drafts = useCampaignDrafts();
  const [data, setData] = useState<CampaignOverviewData>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCampaigns() {
      try {
        const campaigns = await listCampaigns(controller.signal);
        if (!controller.signal.aborted) setData(campaigns);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void loadCampaigns();
    return () => controller.abort();
  }, [attempt]);

  const rows = [
    ...drafts.map(({ id, name, channel }) => ({ id, name, channel, status: "Draft" as const, reach: "—", leads: "—", pipeline: "—", roas: "—" })),
    ...(data?.rows ?? []),
  ].filter((row) => !channel || row.channel.toLowerCase() === channel.toLowerCase());

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow={channel ? "Marketing" : "Sales / Campaigns"}
        title={title}
        titleBadge={(data || drafts.length > 0) && <span className="chip ml-3 align-middle font-sans tracking-normal bg-mint text-forest ring-emerald/20">{channel ? rows.length : (data?.total ?? 0) + drafts.length}</span>}
        description={channel ? "Review WhatsApp campaigns and plan new drafts." : "View email, SMS, paid ads, and other campaigns."}
        actions={<Link href={`${campaignPath}/campaign-builder`} className="btn-primary"><Plus aria-hidden="true" className="size-4" />New Campaign</Link>}
      />
      {!channel && <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        {metrics.map(({ key, label, icon: Icon, color }) => (
          <div key={key} className="card min-w-0 p-4 sm:p-6">
            <dt className="flex items-center justify-between gap-2">
              <span className="eyebrow">{label}</span>
              <span className={`grid size-9 shrink-0 place-items-center rounded-full ${color}`}>
                <Icon aria-hidden="true" className="size-4" />
              </span>
            </dt>
            <dd className="display mt-2 break-words text-3xl tabular text-ink">{data?.metrics[key] ?? "—"}</dd>
          </div>
        ))}
      </dl>}
      {error ? (
        <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-clay">Could not load campaigns.</p>
          <button className="btn-secondary" type="button" onClick={() => { setError(false); setAttempt((current) => current + 1); }}>Retry</button>
        </div>
      ) : !data && <p role="status" className="text-sm text-muted">Loading campaigns…</p>}
      {data && rows.length === 0 && <p className="card p-5 text-sm text-muted">{channel ? `No ${channel} campaigns yet.` : "No campaigns yet."}</p>}
      {rows.length > 0 && <div>
        <div role="region" aria-label="Campaign performance" tabIndex={0} className="card overflow-x-auto">
          <table aria-describedby="campaign-data-note" className="w-full min-w-[48rem] text-left text-sm text-ink">
            <thead className="border-b border-line bg-paper-deep">
              <tr>{columns.map((label) => <th scope="col" key={label} className="eyebrow px-5 py-4">{label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, channel, status, reach, leads, pipeline, roas }) => (
                <tr key={id} className="border-b border-line last:border-b-0">
                  <th scope="row" className="px-5 py-5 font-semibold">{name}</th>
                  <td className="px-5 py-5"><span className="chip bg-paper text-ink-soft ring-line">{channel}</span></td>
                  <td className="px-5 py-5"><span className={`chip ${statusStyles[status]}`}>{status}</span></td>
                  <td className="px-5 py-5">{reach}</td>
                  <td className="px-5 py-5">{leads}</td>
                  <td className="px-5 py-5">{pipeline}</td>
                  <td className="px-5 py-5 text-forest">{roas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p id="campaign-data-note" className="mt-3 text-xs text-muted">Campaign records are stored in PostgreSQL. Drafts are saved in this browser tab.</p>
      </div>}
    </div>
  );
}
