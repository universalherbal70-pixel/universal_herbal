"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3, Mail, Megaphone, Target, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { useCrm } from "@/lib/crm-store";
import { marketingMenu, type MarketingSectionId, marketingSectionMeta as sectionMeta } from "@/lib/marketing-navigation";

export function MarketingWorkspace({
  section,
  children,
}: {
  section: MarketingSectionId;
  children: ReactNode;
}) {
  const router = useRouter();
  const { state, hydrated } = useCrm();
  const tabs = marketingMenu.items
    .filter((item) => item.href.startsWith("/marketing/"))
    .map((item) => {
      const id = item.href.slice("/marketing/".length) as MarketingSectionId;
      const count =
        id === "website-inquiries" ? state.leads.filter((lead) => lead.source === "website").length
          : id === "trade-shows" ? state.leads.filter((lead) => lead.source === "expo").length
            : id === "customer-segments" ? state.customers.length
              : id === "reports" ? state.leads.length
                : undefined;
      return { id, label: sectionMeta[id]?.label ?? item.label, count: hydrated ? count : undefined };
    });

  const meta = sectionMeta[section];
  const websiteLeads = state.leads.filter((lead) => lead.source === "website").length;
  const tradeShowLeads = state.leads.filter((lead) => lead.source === "expo").length;
  const wonLeads = state.leads.filter((lead) => lead.stage === "won").length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Marketing"
        title="Marketing"
        description="Manage campaigns, inquiries, segments, and marketing performance."
        actions={
          <Link href="/sales/campaigns/campaign-builder" className="btn-primary">
            <Megaphone aria-hidden="true" className="size-4" /> New Campaign
          </Link>
        }
      />

      <SummaryCards
        className="sm:grid-cols-2 xl:grid-cols-4"
        stats={[
          { label: "Total leads", value: hydrated ? String(state.leads.length) : "-", icon: <Target className="size-4" />, accent: "#155ca8" },
          { label: "Won leads", value: hydrated ? String(wonLeads) : "-", icon: <BarChart3 className="size-4" />, accent: "#1f6a45" },
          { label: "Website inquiries", value: hydrated ? String(websiteLeads) : "-", icon: <Mail className="size-4" />, accent: "#4e7a8a" },
          { label: "Trade show leads", value: hydrated ? String(tradeShowLeads) : "-", icon: <Users className="size-4" />, accent: "#a56428" },
        ]}
      />

      <section className="card overflow-hidden" aria-label={meta.label}>
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <div>
            <h2 className="text-base font-semibold text-ink">{meta.label}</h2>
            <p className="mt-1 text-sm text-muted">{meta.description}</p>
          </div>
          <nav aria-label="Marketing sections">
            <Tabs
              items={tabs}
              value={section}
              layoutId="marketing-tabs"
              onChange={(id) => {
                if (id === section) return;
                router.push(`/marketing/${id}`, { scroll: false });
              }}
            />
          </nav>
        </div>
        <div className="p-4">{children}</div>
      </section>
    </div>
  );
}
