"use client";

import Link from "next/link";
import { leadStages } from "@herbal/config";
import { currency } from "@herbal/shared";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";

export default function DealsPage() {
  const { state } = useCrm();
  const deals = state.leads.filter(({ stage }) => stage !== "new" && stage !== "contacted");

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Sales"
        title="Deals"
        description="Qualified opportunities and closed deals from the lead pipeline."
        actions={<Link href="/leads" className="btn-secondary">Open lead pipeline</Link>}
      />
      {deals.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
          {deals.map((deal) => (
            <li key={deal.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{deal.name}</p>
                {deal.company ? <p className="truncate text-muted">{deal.company}</p> : null}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-paper px-2.5 py-1 text-ink-soft">
                  {leadStages.find(({ id }) => id === deal.stage)?.label ?? "Lost"}
                </span>
                <span className="font-semibold text-ink">{currency(deal.value)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No qualified or closed deals yet" />}
    </div>
  );
}
