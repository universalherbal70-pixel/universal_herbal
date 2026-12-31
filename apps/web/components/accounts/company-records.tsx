"use client";

import { RecordList } from "@/components/ui/record-list";
import { createContext, type ReactNode, useContext, useId, useState } from "react";
import Link from "next/link";
import { ArrowDownAZ, ArrowUpZA, ChevronRight, Plus, Search } from "lucide-react";

export const CollapsibleRecords = createContext<boolean | "deal">(false);

const sections = {
  companies: { title: "Companies", pathname: "/accounts/new" },
  contacts: { title: "Contacts", pathname: "/customers/new" },
  quotes: { title: "Quotes", pathname: "/inventory/quotes/new" },
  payments: { title: "Payments", pathname: "/finance/order-payments" },
  tasks: { title: "Tasks", pathname: "/activity/tasks" },
  tickets: { title: "Tickets", pathname: "/support/cases" },
  deals: { title: "Deals", pathname: "/deals/new" },
  products: { title: "Products", pathname: "/products/new" },
  samples: { title: "Sample requests", pathname: "/samples/new" },
  orders: { title: "Sales Orders", pathname: "/orders" },
};

export function CompanyRecords<T extends { id: string }>({ companyId, kind, rows, fields, children, addAction, emptyText, heading, sampleCustomerId }: {
  sampleCustomerId?: string;
  companyId?: string;
  addAction?: ReactNode;
  emptyText?: ReactNode;
  heading?: string;
  kind: keyof typeof sections;
  rows: T[];
  fields: (row: T) => [string, ...(string | undefined)[]];
  children: (row: T) => ReactNode;
}) {
  const { title, pathname } = sections[kind];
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
  const [beforeAdd, setBeforeAdd] = useState<Set<string>>();
  const [addedId, setAddedId] = useState<string>();
  const added = beforeAdd && rows.find(row => !beforeAdd.has(row.id));
  if (added) {
    setBeforeAdd(undefined);
    setAddedId(added.id);
    setSearch("");
    setOpen(true);
  }
  const query = search.trim().toLowerCase();
  const matches = rows.filter((row) => fields(row).some((value) => value?.toLowerCase().includes(query)))
    .sort((a, b) => Number(b.id === addedId) - Number(a.id === addedId) ||
      (reverse ? -1 : 1) * fields(a)[0].localeCompare(fields(b)[0]));
  const SortIcon = reverse ? ArrowUpZA : ArrowDownAZ;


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
        {headerSearch && <button type="button" className="record-header-search icon-btn size-8 shrink-0" aria-label={`Search ${label}`}
          aria-expanded={open && searching} aria-controls={contentId}
          onClick={() => { setOpen(true); setSearching(!open || !searching); setSearch(""); }}>
          <Search className="size-4" />
        </button>}
        {addAction !== undefined ? <div className="contents" onClickCapture={() => setBeforeAdd(new Set(rows.map(row => row.id)))}>{addAction}</div> : <Link href={{ pathname, query: addQuery }} aria-label={sampleCustomerId ? `Add ${label}` : undefined}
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
            <button type="button" className="btn-secondary text-xs" onClick={() => { setAddedId(undefined); setReverse(!reverse); }}
              title={reverse ? "Sort A to Z" : "Sort Z to A"}>
              <SortIcon className="size-4" /> Sort
            </button>
          </div>
        )}
        {searching && <input autoFocus type="search" className="input mt-2" aria-label={`Search associated ${label}`}
          placeholder={`Search ${label}`} value={search} onChange={(event) => setSearch(event.target.value)} />}
        {!matches.length && <p className="mt-3 text-sm text-muted">{query ? `No matching ${label}.` : emptyText ?? `No associated ${label}.`}</p>}
        <RecordList label={heading ?? title} className="mt-3 space-y-3">
          {matches.map((row) => (
            <li key={row.id} className="space-y-1 rounded-2xl border border-line bg-surface p-3 text-sm text-ink-soft shadow-sm [overflow-wrap:anywhere]">
              {children(row)}
            </li>
          ))}
        </RecordList>
      </div>
    </section>
  );
}
