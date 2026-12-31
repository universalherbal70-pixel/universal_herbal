"use client";
import { SampleDelete } from "./sample-actions";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Pencil, Plus, Search } from "lucide-react";
import type { SampleRequest } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { listSampleAssignees, listSampleRequests } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn, downloadCsv } from "@/lib/utils";
import { latestCustomerByProduct, sampleDate, sampleErrorText, sampleNumber, sampleStatusStyles, sampleWorkflow } from "@/lib/sample-requests";
import { SampleDescriptionModal } from "./sample-description-modal";
import { SampleProductAddModal } from "./sample-product-add-modal";
import { SampleRequestForm } from "./sample-request-form";

type Assignee = { id: string; name: string };
type Group = {
  customerId: string;
  company: string;
  contact: string;
  city?: string;
  items: SampleRequest[];
};

function customerInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

export function SampleProducts() {
  const { state, user, hydrated, error: catalogueError } = useCrm();
  const { toast } = useToast();
  const [requests, setRequests] = useState<SampleRequest[]>();
  const [assignees, setAssignees] = useState<Assignee[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [term, setTerm] = useState("");
  const [sentOnly, setSentOnly] = useState(false);
  const [addTarget, setAddTarget] = useState<{ customerId?: string; contact?: string } | null>(null);
  const [description, setDescription] = useState<SampleRequest>();
  const [editing, setEditing] = useState<SampleRequest>();
  const isAdmin = hasAdminAccess(user?.role);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listSampleRequests(controller.signal), listSampleAssignees(controller.signal)]).then(
      ([rows, people]) => {
        if (!controller.signal.aborted) { setRequests(rows); setAssignees(people); }
      },
      (cause) => { if (!controller.signal.aborted) setError(sampleErrorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const all = requests ?? [];
  const groups = (() => {
    const byCustomer = new Map<string, Group>();
    for (const item of all) {
      if (sentOnly && !item.dispatchedOn) continue;
      const key = `${item.customerId}|${item.customerName.trim().toLowerCase()}`;
      let group = byCustomer.get(key);
      if (!group) {
        const contact = state.customers.find((row) => row.id === item.customerId);
        group = {
          customerId: item.customerId,
          company: contact?.company?.trim() || item.customerName,
          contact: item.contactPerson,
          city: contact?.city,
          items: [],
        };
        byCustomer.set(key, group);
      }
      group.items.push(item);
    }
    for (const group of byCustomer.values()) {
      group.items.sort((a, b) => b.requestedOn.localeCompare(a.requestedOn) || b.number - a.number);
    }
    const query = term.trim().toLowerCase();
    return [...byCustomer.values()]
      .filter((group) => !query || [group.company, group.contact,
        ...group.items.flatMap((item) => [item.productName, item.productSku, sampleNumber(item.number),
          item.batchNumber, item.application, item.discussion, item.samplingNotes, item.feedback, item.followUpNotes, item.followUpOn])]
        .some((value) => value?.toLowerCase().includes(query)))
      .sort((a, b) => a.company.localeCompare(b.company) || a.contact.localeCompare(b.contact));
  })();
  const pagination = usePagination(groups, JSON.stringify([term, sentOnly]), 10);
  const productCustomers = latestCustomerByProduct(all);

  function replaceRequests(saved: SampleRequest[]) {
    setRequests((current) => {
      const ids = new Set(saved.map((item) => item.id));
      return [...saved, ...(current ?? []).filter((item) => !ids.has(item.id))]
        .sort((a, b) => b.requestedOn.localeCompare(a.requestedOn) || b.number - a.number);
    });
  }

  function exportCsv() {
    const rows = groups.flatMap((group) => group.items.map((item) => [
      group.company, group.contact, sampleNumber(item.number), item.productName, item.productSku,
      item.quantity, item.application, item.batchNumber, sampleDate(item.dispatchedOn),
      sampleWorkflow(item).label, item.discussion, item.samplingNotes, item.feedback, item.followUpNotes, item.followUpOn,
    ]));
    downloadCsv("customer-sample-products.csv",
      ["Customer", "Contact", "Order", "Product", "SKU", "Quantity", "Application", "Batch", "Sent on", "Status", "Discussed", "Sampling", "Feedback", "Follow-up", "Follow-up date"],
      rows.map((row) => row.map((value) => value && /^[=+@\\-]/.test(value) ? "'" + value : value)));
    toast({ title: "Sample products exported", description: rows.length + " rows saved as CSV." });
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Sales / Samples" title="Sample Product"
      description="Products sent to each customer, with what was discussed for each product."
      actions={<>
        <button type="button" className="btn-secondary text-xs" disabled={!groups.length} onClick={exportCsv}>
          <Download className="size-3.5" /> Export summary
        </button>
        {isAdmin && <button type="button" className="btn-primary text-xs" disabled={!assignees || !hydrated}
          onClick={() => setAddTarget({})}>
          <Plus className="size-3.5" /> Add sample product
        </button>}
      </>} />

    <section className="card overflow-hidden" aria-label="Customer-wise sample products">
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <div>
          <h2 className="section-title">Sample products by customer</h2>
          <p className="mt-1 text-xs text-muted">
            Products sent to each customer (two, three, or more per customer) with what was discussed for each product.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input type="search" className="input pl-9" placeholder="Search customer, product or discussion"
              aria-label="Search customer sample products" value={term} onChange={(event) => setTerm(event.target.value)} />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-soft">
            <input type="checkbox" className="size-4 accent-forest" checked={sentOnly} onChange={(event) => setSentOnly(event.target.checked)} />
            Sent samples only
          </label>
        </div>
      </div>

      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !requests ? <p className="p-4 text-sm text-muted" role="status">Loading sample products...</p>
      : groups.length ? (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[960px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3">
            <thead>
              <tr>
                <th scope="col">Customer / Company</th>
                <th scope="col">Sample product</th>
                <th scope="col">Description</th>
                <th scope="col">Order</th>
                <th scope="col">Quantity</th>
                <th scope="col">Application</th>
                <th scope="col">Batch</th>
                <th scope="col">Sent on</th>
                <th scope="col">Status</th>
                {isAdmin && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {pagination.items.map((group) => group.items.map((item, index) => {
                const { label } = sampleWorkflow(item);
                const last = index === group.items.length - 1;
                return (
                  <tr key={item.id} className={cn("hover:bg-paper", !last && "border-b border-line/50")}>
                    {index === 0 && <th scope="rowgroup" rowSpan={group.items.length} className="px-3 py-3 align-top font-normal">
                      <div className="flex items-start gap-2.5">
                        <Avatar initials={customerInitials(group.contact || group.company)} name={group.contact || group.company} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="min-w-0 break-words text-[12px] font-bold text-ink">{group.company}</p>
                            {isAdmin && <button type="button" className="icon-btn size-7 shrink-0 text-forest"
                              aria-label={"Add products for " + group.company} title="Add sample products"
                              disabled={!assignees || !hydrated}
                              onClick={() => setAddTarget({ customerId: group.customerId, contact: group.contact })}>
                              <Plus aria-hidden="true" className="size-4" />
                            </button>}
                          </div>
                          <p className="text-xs text-ink-soft">{group.contact}</p>
                          {group.city && <p className="text-[10px] text-muted">{group.city}</p>}
                        </div>
                      </div>
                    </th>}
                    <td>
                      <p className="max-w-52 break-words font-semibold text-ink" title={item.productName}>{item.productName}</p>
                      <p className="text-[10px] text-muted">{item.productSku}</p>
                    </td>
                    <td className="max-w-72 whitespace-pre-wrap break-words text-xs text-ink-soft">
                      <button type="button" className="grid max-w-60 gap-1 text-left hover:underline"
                        aria-label={"View description for " + item.productName + " " + sampleNumber(item.number)}
                        onClick={() => setDescription(item)}>
                        <span className="font-semibold text-forest">View description</span>
                        <span className="line-clamp-2">{item.discussion || item.samplingNotes || item.feedback || item.followUpNotes}</span>
                      </button>
                    </td>
                    <td>
                      <Link href={`/samples/${encodeURIComponent(item.id)}`} className="whitespace-nowrap font-semibold text-forest hover:underline">
                        {sampleNumber(item.number)}
                      </Link>
                      <span className="mt-0.5 block text-[10px] text-muted">{sampleDate(item.requestedOn)}</span>
                    </td>
                    <td><span className="chip bg-mint text-forest ring-emerald/20">{item.quantity}</span></td>
                    <td className="max-w-48 break-words text-xs text-ink-soft">{item.application || "—"}</td>
                    <td className="text-xs text-ink-soft">{item.batchNumber || "—"}</td>
                    <td className="whitespace-nowrap text-xs">{sampleDate(item.dispatchedOn)}</td>
                    <td><span className={cn("chip whitespace-nowrap", sampleStatusStyles[label])}>{label}</span></td>
                    {isAdmin && <td>
                      <div className="flex items-center gap-1.5">
                      <button type="button" className="icon-btn size-8" title="Edit sample product"
                        aria-label={`Edit ${sampleNumber(item.number)}`} onClick={() => setEditing(item)}>
                        <Pencil aria-hidden="true" className="size-3.5" />
                      </button>
                      <SampleDelete row={item} onDeleted={() => setRequests(rows => rows?.filter(row => row.id !== item.id))} />
                      </div>
                    </td>}
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4">
          <EmptyState title={term || sentOnly ? "No matching sample products" : "No sample products yet"} />
        </div>
      )}
      {requests && !error && <Pagination label="Sample product pages" {...pagination} />}
    </section>

    {description && <SampleDescriptionModal key={description.id} item={description} editable={isAdmin}
      close={() => setDescription(undefined)} saved={row => {
        replaceRequests([row]);
        setDescription(undefined);
        toast({ title: row.productName + " description saved" });
      }} />}
    {assignees && addTarget !== null && <SampleProductAddModal allowAnother
      customers={state.customers} products={state.products} assignees={assignees}
      defaultCustomerId={addTarget.customerId} defaultContact={addTarget.contact} defaultAssignee={user?.id ?? ""}
      productCustomers={productCustomers} catalogueError={catalogueError}
      onClose={() => setAddTarget(null)}
      onSaved={(saved, another) => { replaceRequests(saved); if (!another) setAddTarget(null);
        toast({ title: saved.length > 1 ? `${saved.length} sample products added` : `${sampleNumber(saved[0].number)} added` }); }} />}
    {assignees && editing && <SampleRequestForm key={editing.id} item={editing}
      customers={state.customers} products={state.products}
      assignees={assignees} defaultAssignee={user?.id ?? ""} catalogueError={catalogueError}
      onClose={() => setEditing(undefined)}
      onSaved={(saved) => { replaceRequests([saved]); setEditing(undefined); toast({ title: `${sampleNumber(saved.number)} updated` }); }} />}
  </div>;
}
