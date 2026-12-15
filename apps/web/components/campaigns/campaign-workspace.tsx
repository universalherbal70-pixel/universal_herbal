"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Megaphone, TrendingUp, Users, Wallet } from "lucide-react";
import type { CampaignOverviewData } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { listCampaigns } from "@/lib/api";
import { campaignSectionMeta, campaignSections, type CampaignSectionId } from "@/lib/campaign-navigation";
import { campaignPath, useCampaignDrafts } from "./campaign-drafts";
import { CampaignTable, type CampaignRow } from "./campaign-table";

export function CampaignWorkspace({ section, children }: { section: CampaignSectionId; children?: ReactNode }) {
  const router = useRouter();
  const meta = campaignSectionMeta[section];
  const isAll = section === "all-campaigns";
  const drafts = useCampaignDrafts();
  const [data, setData] = useState<CampaignOverviewData>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("all");

  useEffect(() => {
    const controller = new AbortController();
    listCampaigns(controller.signal).then(
      (campaigns) => { if (!controller.signal.aborted) setData(campaigns); },
      () => { if (!controller.signal.aborted) setError(true); },
    );
    return () => controller.abort();
  }, [attempt]);

  const rows: CampaignRow[] = [
    ...drafts.map(({ id, name, channel }) => ({ id, name, channel, status: "Draft" as const, reach: "—", leads: "—", pipeline: "—", roas: "—" })),
    ...(data?.rows ?? []),
  ];
  const channels = [...new Set(rows.map((row) => row.channel))];
  const term = search.trim().toLowerCase();
  const visible = rows.filter((row) => {
    if (channel !== "all" && row.channel !== channel) return false;
    return !term || [row.name, row.channel, row.status].some((value) => value.toLowerCase().includes(term));
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Marketing"
        title="Campaigns"
        description="Plan, launch, and track email, SMS, WhatsApp, and paid campaigns."
        actions={
          <Link href={`${campaignPath}/campaign-builder`} className="btn-primary">
            <Megaphone aria-hidden="true" className="size-4" /> New Campaign
          </Link>
        }
      />

      <SummaryCards
        className="sm:grid-cols-2 xl:grid-cols-4"
        stats={[
          { label: "Active campaigns", value: data?.metrics.active ?? "-", icon: <Megaphone aria-hidden="true" className="size-4" />, accent: "#1f6a45" },
          { label: "Spend (30d)", value: data?.metrics.spend ?? "-", icon: <Wallet aria-hidden="true" className="size-4" />, accent: "#a56428" },
          { label: "Leads generated", value: data?.metrics.leads ?? "-", icon: <Users aria-hidden="true" className="size-4" />, accent: "#155ca8" },
          { label: "Pipeline influenced", value: data?.metrics.pipeline ?? "-", icon: <TrendingUp aria-hidden="true" className="size-4" />, accent: "#4e7a8a" },
        ]}
      />

      <section className="card overflow-hidden" aria-label={meta.label}>
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <div>
            <h2 className="text-base font-semibold text-ink">{meta.label}</h2>
            <p className="mt-1 text-sm text-muted">{meta.description}</p>
          </div>
          <nav aria-label="Campaign sections">
            <Tabs
              items={campaignSections.map((id) => ({ id, label: campaignSectionMeta[id].label }))}
              value={section}
              layoutId="campaign-tabs"
              onChange={(id) => {
                if (id === section) return;
                router.push(id === "all-campaigns" ? campaignPath : `${campaignPath}/${id}`, { scroll: false });
              }}
            />
          </nav>
        </div>

        {isAll && (
          <div className="border-b border-line/70 p-4">
            <SearchFilters search={search} onSearch={setSearch} placeholder="Search campaigns" label="Search campaigns">
              <select
                aria-label="Filter by channel"
                className="select w-auto py-2 text-[11.5px]"
                value={channel}
                onChange={(event) => setChannel(event.target.value)}
              >
                <option value="all">All channels</option>
                {channels.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </SearchFilters>
          </div>
        )}

        <div className="p-4">
          {!isAll ? children : error ? (
            <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <p className="text-clay">Could not load campaigns.</p>
              <button className="btn-secondary" type="button" onClick={() => { setError(false); setAttempt((current) => current + 1); }}>Retry</button>
            </div>
          ) : !data ? (
            <p role="status" className="text-sm text-muted">Loading campaigns…</p>
          ) : (
            <CampaignTable
              rows={visible}
              emptyMessage={channel !== "all" || term ? "No campaigns match your filters." : "No campaigns yet."}
            />
          )}
        </div>
      </section>
    </div>
  );
}
