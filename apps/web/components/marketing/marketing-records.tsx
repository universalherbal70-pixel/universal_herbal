"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDate, leadStageLabels } from "@herbal/shared";
import { customerTypes, customerTypeLabels, type LeadSource } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useCrm } from "@/lib/crm-store";

export function SourceInquiries({ title, source, embedded = false }: { title: string; source: LeadSource; embedded?: boolean }) {
  const { state, hydrated, error } = useCrm();
  const leads = state.leads.filter((lead) => lead.source === source)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  const pagination = usePagination(leads, source);

  return <div className="space-y-5">
    {embedded
      ? <div className="flex justify-end"><Link className="btn-secondary" href={`/leads?source=${source}`}>Open in Leads <ArrowRight className="size-4" /></Link></div>
      : <PageHeader eyebrow="Marketing" title={title}
        actions={<Link className="btn-secondary" href={`/leads?source=${source}`}>Open in Leads <ArrowRight className="size-4" /></Link>} />}
    <section className="card overflow-hidden" aria-label={title}>
      {!hydrated ? <p className="p-4 text-sm text-muted" role="status">Loading leads...</p>
        : error && !leads.length ? <p className="p-4 text-sm text-clay" role="alert">{error}</p>
        : !leads.length ? <div className="p-4"><EmptyState title="No leads recorded for this source" /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[620px]">
              <thead><tr>{["Lead", "Company", "Stage", "Owner", "Created"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((lead) => <tr key={lead.id}>
                <td><Link href={`/leads/${lead.id}`} className="font-semibold text-forest hover:underline">{lead.name}</Link></td>
                <td>{lead.company || "-"}</td><td>{leadStageLabels[lead.stage]}</td>
                <td>{lead.ownerName || "-"}</td><td className="whitespace-nowrap">{formatDate(lead.createdAt)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <Pagination label={`${title} pages`} {...pagination} />
        </>}
    </section>
  </div>;
}

export function CustomerSegments({ embedded = false }: { embedded?: boolean } = {}) {
  const { state, hydrated, error } = useCrm();
  const counts = new Map<string, number>();
  for (const customer of state.customers) counts.set(customer.type, (counts.get(customer.type) ?? 0) + 1);

  return <div className="space-y-5">
    {!embedded && <PageHeader eyebrow="Marketing" title="Customer Segments" />}
    {!hydrated ? <p className="text-sm text-muted" role="status">Loading customer segments...</p>
      : error && !state.customers.length ? <p className="card p-4 text-sm text-clay" role="alert">{error}</p>
      : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {customerTypes.map((type) => <Link href={`/customers?type=${type}`} key={type} className="card block p-4 hover:border-forest/40">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-ink">{customerTypeLabels[type]}</h2><ArrowRight aria-hidden="true" className="size-4 text-muted" />
          </div>
          <p className="mt-2 text-sm text-muted">{counts.get(type) ?? 0} customers</p>
        </Link>)}
      </div>}
  </div>;
}

