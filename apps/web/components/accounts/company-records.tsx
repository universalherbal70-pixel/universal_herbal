"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowDownAZ, ArrowUpZA, ExternalLink, Plus, Search } from "lucide-react";

const sections = {
  contacts: { title: "Contacts", pathname: "/customers/new", list: "/customers" },
  tickets: { title: "Tickets", pathname: "/support/cases", list: "/support/cases" },
  deals: { title: "Deals", pathname: "/deals/new", list: "/deals" },
  samples: { title: "Sample orders", pathname: "/samples/new", list: null },
  orders: { title: "Sales Orders", pathname: "/orders", list: "/orders" },
};

export function CompanyRecords<T extends { id: string }>({ companyId, kind, rows, fields, children }: {
  companyId: string;
  kind: keyof typeof sections;
  rows: T[];
  fields: (row: T) => [string, ...(string | undefined)[]];
  children: (row: T) => ReactNode;
}) {
  const { title, pathname, list } = sections[kind];
  const label = title.toLowerCase();
  const full = useSearchParams().get("associated") === kind;
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [reverse, setReverse] = useState(false);
  const query = search.trim().toLowerCase();
  const matches = rows.filter((row) => fields(row).some((value) => value?.toLowerCase().includes(query)))
    .sort((a, b) => (reverse ? -1 : 1) * fields(a)[0].localeCompare(fields(b)[0]));
  const SortIcon = reverse ? ArrowUpZA : ArrowDownAZ;

  return (
    <section className="card min-w-0 p-4" aria-label={`Associated ${label}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="section-title">{title} ({rows.length})</h2>
        <Link href={{ pathname, query: kind === "tickets" ? { new: "1", companyId } : kind === "orders" ? { new: "1" } : { companyId } }}
          className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline">
          <Plus className="size-4" /> Add
        </Link>
      </div>
      {rows.length > 1 && (
        <div className="mt-4 flex items-center justify-between gap-2">
          <button type="button" className="icon-btn size-8" aria-label={`Search ${label}`} aria-expanded={searching}
            onClick={() => { setSearching(!searching); setSearch(""); }}>
            <Search className="size-4" />
          </button>
          <button type="button" className="btn-secondary text-xs" onClick={() => setReverse(!reverse)}
            title={reverse ? "Sort A to Z" : "Sort Z to A"}>
            <SortIcon className="size-4" /> Sort
          </button>
        </div>
      )}
      {searching && <input autoFocus type="search" className="input mt-2" aria-label={`Search associated ${label}`}
        placeholder={`Search ${label}`} value={search} onChange={(event) => setSearch(event.target.value)} />}
      {!matches.length && <p className="mt-3 text-sm text-muted">{query ? `No matching ${label}.` : `No associated ${label}.`}</p>}
      <ul className={full ? "mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3" : "mt-3 space-y-3"}>
        {(full ? matches : matches.slice(0, 2)).map((row) => (
          <li key={row.id} className="space-y-1 rounded-2xl border border-line bg-surface p-3 text-sm text-ink-soft shadow-sm [overflow-wrap:anywhere]">
            {children(row)}
          </li>
        ))}
      </ul>
      {!full && (rows.length > 0 || kind === "orders") && (
        <Link href={list ?? { pathname: `/accounts/${encodeURIComponent(companyId)}`, query: { associated: kind } }}
          target="_blank" rel="noopener" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline">
          {kind === "samples" ? `View all associated ${title}` : `View all ${title}`}
          <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only"> (opens in a new tab)</span>
        </Link>
      )}
    </section>
  );
}
