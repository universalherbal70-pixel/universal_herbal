"use client";

import { createContext, type ReactNode, useContext, useId, useState } from "react";
import Link from "next/link";
import { ArrowDownAZ, ArrowUpZA, ChevronRight, Plus, Search } from "lucide-react";

export const CollapsibleRecords = createContext<boolean | "deal">(false);

const sections = {
  companies: { title: "Companies", pathname: "/accounts/new", list: "/accounts" },
  contacts: { title: "Contacts", pathname: "/customers/new", list: "/customers" },
  quotes: { title: "Quotes", pathname: "/inventory/quotes/new", list: "/inventory/quotes" },
  payments: { title: "Payments", pathname: "/finance/order-payments", list: "/finance/order-payments" },
  tasks: { title: "Tasks", pathname: "/activity/tasks", list: "/activity/tasks" },
  tickets: { title: "Tickets", pathname: "/support/cases", list: "/support/cases" },
  deals: { title: "Deals", pathname: "/deals/new", list: "/deals" },
  samples: { title: "Sample orders", pathname: "/samples/new", list: "/samples" },
  orders: { title: "Sales Orders", pathname: "/orders", list: "/orders" },
};

export function CompanyRecords<T extends { id: string }>({ companyId, kind, rows, fields, children, addAction, emptyText, heading, sampleCustomerId }: {
  sampleCustomerId?: string;
  companyId?: string;
  addAction?: ReactNode;
  emptyText?: string;
  heading?: string;
  kind: keyof typeof sections;
  rows: T[];
  fields: (row: T) => [string, ...(string | undefined)[]];
  children: (row: T) => ReactNode;
}) {
  const { title, pathname, list } = sections[kind];
  const addQuery = { ...(companyId && kind !== "orders" ? { companyId } : {}),
    ...(sampleCustomerId && kind !== "contacts" ? { customerId: sampleCustomerId } : {}),
    ...(kind === "tickets" || kind === "orders" ? { new: "1" } : {}) };
  const label = title.toLowerCase();
  const collapsible = useContext(CollapsibleRecords);
  const headerSearch = collapsible === "deal" || Boolean(sampleCustomerId);
  const [open, setOpen] = useState(collapsible !== "deal");
  const contentId = useId();
  const cardTitle = `${heading ?? title} (${rows.length})`;
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [reverse, setReverse] = useState(false);
  const query = search.trim().toLowerCase();
  const matches = rows.filter((row) => fields(row).some((value) => value?.toLowerCase().includes(query)))
    .sort((a, b) => (reverse ? -1 : 1) * fields(a)[0].localeCompare(fields(b)[0]));
  const SortIcon = reverse ? ArrowUpZA : ArrowDownAZ;
  const visibleRows = query ? matches : matches.slice(0, 2);

  return (
    <section className="card min-w-0 p-4" aria-label={`Associated ${label}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="section-title min-w-0 flex-1">
          {collapsible ? (
            <button type="button" aria-expanded={open} aria-controls={contentId}
              onClick={() => { setOpen(value => !value); if (headerSearch) { setSearching(false); setSearch(""); } }}
              className="flex min-h-10 w-full cursor-pointer items-center gap-2 text-left hover:text-forest">
              <ChevronRight aria-hidden="true" className={`size-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{cardTitle}</span>
            </button>
          ) : cardTitle}
        </h2>
        {headerSearch && <button type="button" className="icon-btn size-8 shrink-0" aria-label={`Search ${label}`}
          aria-expanded={open && searching} aria-controls={contentId}
          onClick={() => { setOpen(true); setSearching(!open || !searching); setSearch(""); }}>
          <Search className="size-4" />
        </button>}
        {addAction !== undefined ? addAction : <Link href={{ pathname, query: addQuery }} aria-label={sampleCustomerId ? `Add ${label}` : undefined}
          className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline">
          <Plus className="size-4" /> Add
        </Link>}
      </div>
      <div id={contentId} hidden={collapsible && !open}>
        {kind === "payments" && <p className="mt-2 text-xs text-muted">Orders for linked contacts</p>}
        {rows.length > 1 && (
          <div className="mt-4 flex items-center justify-between gap-2">
            {!headerSearch && <button type="button" className="icon-btn size-8" aria-label={`Search ${label}`} aria-expanded={searching}
              onClick={() => { setSearching(!searching); setSearch(""); }}>
              <Search className="size-4" />
            </button>}
            <button type="button" className="btn-secondary text-xs" onClick={() => setReverse(!reverse)}
              title={reverse ? "Sort A to Z" : "Sort Z to A"}>
              <SortIcon className="size-4" /> Sort
            </button>
          </div>
        )}
        {searching && <input autoFocus type="search" className="input mt-2" aria-label={`Search associated ${label}`}
          placeholder={`Search ${label}`} value={search} onChange={(event) => setSearch(event.target.value)} />}
        {!matches.length && <p className="mt-3 text-sm text-muted">{query ? `No matching ${label}.` : emptyText ?? `No associated ${label}.`}</p>}
        <ul className="mt-3 space-y-3">
          {visibleRows.map((row) => (
            <li key={row.id} className="space-y-1 rounded-2xl border border-line bg-surface p-3 text-sm text-ink-soft shadow-sm [overflow-wrap:anywhere]">
              {children(row)}
            </li>
          ))}
        </ul>
        {matches.length > visibleRows.length && (
          <Link href={list} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline">
            View all {title}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
    </section>
  );
}
