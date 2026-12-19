"use client";

import { Pagination, usePagination } from "@/components/ui/pagination";
import Link from "next/link";
import type { QuoteRecord } from "@herbal/types";
import { useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Clock3, Pencil, Plus, Send, Trash2, TrendingUp } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { SearchFilters } from "@/components/ui/search-filters";
import { deleteQuote } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { formatOptionalDate } from "@/lib/utils";
import { clearLocalQuoteDraft, quoteMoney, quoteStatusStyles, quoteTotals, quotesPath, useQuoteDrafts, useQuotes } from "./quotes";

const day = 86_400_000;

function quoteVolume(rows: QuoteRecord[]) {
  const amounts = new Map<string, number>();
  for (const { currency, lines } of rows) {
    amounts.set(currency, (amounts.get(currency) ?? 0) + quoteTotals(lines).total);
  }
  return [...amounts].map(([currency, amount]) => quoteMoney(amount, currency)).join(" ? ");
}

export function QuoteList() {
  const { user } = useCrm();
  const drafts = useQuoteDrafts();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [owner, setOwner] = useState("");
  const { data, error, retry, removeFromList } = useQuotes();
  const [deleteTarget, setDeleteTarget] = useState<QuoteRecord>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const pending = useRef(false);
  const isAdmin = user?.role === "admin";
  const records = data?.rows ?? [];
  const persistedIds = new Set(records.map(({ id }) => id));
  const local = drafts.filter(({ id }) => !persistedIds.has(id));
  const rows: QuoteRecord[] = [
    ...local.map((draft) => ({
      ...draft, status: "Draft" as const, owner: user?.name ?? "You",
      editable: true, opens: 0, sentAt: null, signedAt: null, acceptedAt: null,
    })),
    ...records,
  ];
  const now = Date.parse(data?.now ?? "");
  const sent = records.filter(({ sentAt }) => {
    const sentTime = sentAt ? Date.parse(sentAt) : NaN;
    return sentTime >= now - 30 * day && sentTime <= now;
  });
  const accepted = sent.filter((row) => row.status === "Signed" || row.status === "Accepted");
  const completed = accepted.filter((row) => row.signedAt && row.sentAt);
  const elapsed = completed.reduce((sum, row) => sum + Date.parse(row.signedAt!) - Date.parse(row.sentAt!), 0);
  const stats = [
    { label: "Sent (30d)", value: data ? String(sent.length) : "?", hint: quoteVolume(sent), icon: Send, tone: "bg-mint text-forest" },
    { label: "Accepted", value: data ? String(accepted.length) : "?", hint: quoteVolume(accepted), icon: CheckCircle2, tone: "bg-mint text-forest" },
    { label: "Acceptance rate", value: sent.length ? `${(accepted.length / sent.length * 100).toFixed(1)}%` : "?", hint: "", icon: TrendingUp, tone: "bg-sky/15 text-sky" },
    { label: "Avg time-to-sign", value: completed.length ? `${(elapsed / completed.length / day).toFixed(1)}d` : "?", hint: "", icon: Clock3, tone: "bg-gold-soft text-forest" },
  ];
  const owners = [...new Set(rows.map((row) => row.owner))];
  const query = search.trim().toLowerCase();
  const visible = rows.filter((row) => (!status || row.status === status) && (!owner || row.owner === owner)
    && (!query || [row.number, row.title, row.customer].some((field) => field.toLowerCase().includes(query))));

  async function removeDraft() {
    if (!isAdmin || !deleteTarget || pending.current) return;
    pending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      if (persistedIds.has(deleteTarget.id)) {
        await deleteQuote(deleteTarget.id);
        removeFromList(deleteTarget.id);
      }
      clearLocalQuoteDraft(deleteTarget.id);
      setDeleteTarget(undefined);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not delete the draft quotation.");
    } finally {
      pending.current = false;
      setDeleting(false);
    }
  }

  const pagination = usePagination(visible, JSON.stringify([status, owner, query]));
  return (
    <div className="space-y-7">
      <PageHeader eyebrow="Quotes / All Quotes" title="All Quotes" description="Manage proposals across draft, sent, accepted, and rejected."
        titleBadge={<span className="chip ml-3 align-middle font-sans tracking-normal bg-mint text-forest ring-emerald/20">{rows.length}</span>}
        actions={<Link href={quotesPath + "/new"} className="btn-primary"><Plus aria-hidden="true" className="size-4" /> New Quote</Link>}
      />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        {stats.map(({ label, value, hint, icon: Icon, tone }) => (
          <div key={label} className="card min-w-0 p-4 sm:p-5">
            <dt className="flex items-center justify-between gap-2">
              <span className="eyebrow">{label}</span>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full ${tone}`}><Icon aria-hidden="true" className="size-4" /></span>
            </dt>
            <dd className="display mt-2 text-3xl tabular text-ink">{value}</dd>
            {hint && <dd className="mt-1 text-xs text-muted">{hint}</dd>}
          </div>
        ))}
      </dl>
      {error && <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <p className="text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={retry}>Retry</button>
      </div>}
      {!data && !error && <p role="status" className="text-sm text-muted">Loading quotes?</p>}
      <section aria-label="Quotes" className="card min-w-0 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters search={search} onSearch={setSearch} label="Search quotes" placeholder="Search quote number, title or customer">
            <select aria-label="Quote owner" className="select w-auto py-2 text-[11.5px]" value={owner} onChange={(event) => setOwner(event.target.value)}>
              <option value="">All owners</option>
              {owners.map((value) => <option key={value}>{value}</option>)}
            </select>
          </SearchFilters>
          <Tabs items={[
            { id: "", label: "All", count: rows.length },
            ...Object.keys(quoteStatusStyles).map((value) => ({
              id: value, label: value, count: rows.filter((row) => row.status === value).length,
            })),
          ]} value={status} onChange={setStatus} layoutId="quote-status-tabs" />
        </div>
        <div role="region" aria-label="Quote records" tabIndex={0} className="overflow-x-auto focus-visible:outline-emerald">
          <table className="w-full min-w-[54rem] text-left text-sm text-ink">
            <thead className="bg-paper/60">
              <tr>{["Quote #", "Title", "Customer", "Status", "Amount", "Created", "Owner", "Actions"].map((label) => (
                <th key={label} scope="col" className="eyebrow px-4 py-3">{label}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pagination.items.map((row) => {
                const id = encodeURIComponent(row.id);
                const href = persistedIds.has(row.id) ? `${quotesPath}/${id}` : `${quotesPath}/new?draft=${id}`;
                return (
                  <tr key={row.id} className="hover:bg-mint/15">
                    <th scope="row" className="whitespace-nowrap px-4 py-4 font-semibold">{row.number}</th>
                    <td className="px-4 py-4"><Link className="font-semibold text-forest hover:underline" href={href}>{row.title}</Link></td>
                    <td className="px-4 py-4">{row.customer}</td>
                    <td className="px-4 py-4"><span className={`chip whitespace-nowrap ${quoteStatusStyles[row.status]}`}>{row.status}{row.opens > 0 && ` ? ${row.opens} opens`}</span></td>
                    <td className="whitespace-nowrap px-4 py-4 font-semibold">{quoteMoney(quoteTotals(row.lines).total, row.currency)}</td>
                    <td className="whitespace-nowrap px-4 py-4 text-muted">{formatOptionalDate(row.createdAt)}</td>
                    <td className="px-4 py-4"><Avatar name={row.owner} initials={row.owner.split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase()} size="xs" /></td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-1">
                        <Link href={href} aria-label={`Open ${row.number}`} className="icon-btn size-8"><ArrowRight aria-hidden="true" className="size-3.5" /></Link>
                        {isAdmin && row.editable && <Link href={`${quotesPath}/new?draft=${id}`} className="icon-btn size-8" title="Edit quotation"
                          aria-label={`Edit ${row.number}`}><Pencil aria-hidden="true" className="size-3.5" /></Link>}
                        {isAdmin && data && row.status === "Draft" && <button type="button" className="icon-btn size-8 text-clay" title="Delete draft quotation"
                          aria-label={`Delete ${row.number}`} onClick={() => { setDeleteError(""); setDeleteTarget(row); }}>
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {data && !visible.length && <tr><td colSpan={8} className="px-4 py-6 text-muted">No quotes match your filters.</td></tr>}
            </tbody>
          </table>
        </div>
        {data && <Pagination label="Quote pages" {...pagination} />}
      </section>
      {local.length > 0 && <p className="text-xs text-muted">Open and save a browser draft to copy it to the workspace.</p>}
      {isAdmin && deleteTarget && <Modal open size="sm" title={`Delete draft ${deleteTarget.number}?`}
        description={deleteTarget.title} onClose={() => { if (!pending.current) setDeleteTarget(undefined); }}
        footer={<>
          <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
          <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeDraft()}>
            {deleting ? "Deleting..." : "Delete draft"}
          </button>
        </>}>
        <p className="text-sm text-muted">This permanently removes the draft quotation and its line items.</p>
        {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
      </Modal>}
    </div>
  );
}
