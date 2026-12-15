"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Megaphone, Plus, TrendingUp, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import type { CampaignOverviewData } from "@herbal/types";
import { listCampaigns } from "@/lib/api";
import { campaignPath, useCampaignDrafts } from "./campaign-drafts";
import { CampaignTable, type CampaignRow } from "./campaign-table";

const metrics = [
  { key: "active", label: "Active", icon: Megaphone, color: "bg-mint text-forest" },
  { key: "spend", label: "Spend (30d)", icon: Wallet, color: "bg-gold-soft text-forest-deep" },
  { key: "leads", label: "Leads generated", icon: Users, color: "bg-sky/15 text-sky" },
  { key: "pipeline", label: "Pipeline influenced", icon: TrendingUp, color: "bg-emerald/15 text-forest" },
] as const;

export function CampaignOverview({ channel, title = "Campaigns", embedded = false }: { channel?: string; title?: string; embedded?: boolean }) {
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

  const rows: CampaignRow[] = [
    ...drafts.map(({ id, name, channel }) => ({ id, name, channel, status: "Draft" as const, reach: "—", leads: "—", pipeline: "—", roas: "—" })),
    ...(data?.rows ?? []),
  ].filter((row) => !channel || row.channel.toLowerCase() === channel.toLowerCase());

  return (
    <div className={embedded ? "space-y-4" : "space-y-7"}>
      {!embedded && <PageHeader
        eyebrow={channel ? "Marketing" : "Sales / Campaigns"}
        title={title}
        titleBadge={(data || drafts.length > 0) && <span className="chip ml-3 align-middle font-sans tracking-normal bg-mint text-forest ring-emerald/20">{channel ? rows.length : (data?.total ?? 0) + drafts.length}</span>}
        description={channel ? "Review WhatsApp campaigns and plan new drafts." : "View email, SMS, paid ads, and other campaigns."}
        actions={<Link href={`${campaignPath}/campaign-builder`} className="btn-primary"><Plus aria-hidden="true" className="size-4" />New Campaign</Link>}
      />}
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
      ) : !data ? <p role="status" className="text-sm text-muted">Loading campaigns…</p> : (
        <CampaignTable rows={rows} emptyMessage={channel ? `No ${channel} campaigns yet.` : "No campaigns yet."} />
      )}
    </div>
  );
}
