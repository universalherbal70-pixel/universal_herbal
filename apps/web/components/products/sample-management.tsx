"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, Truck, ClipboardCheck, FlaskConical, Pencil, Plus, Trash2, PackageCheck, X } from "lucide-react";
import type { SampleRequest } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { OverviewCards } from "@/components/ui/overview-cards";
import { Avatar } from "@/components/ui/avatar";
import { SampleCourierDrawer } from "./sample-courier-drawer";
import { SampleQuotationButton } from "./sample-quotation-button";
import { useToast } from "@/components/ui/toast";
import { deleteSampleRequest, listSampleAssignees, listSampleRequests } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn, downloadCsv } from "@/lib/utils";
import { latestCustomerByProduct, sampleDate as dateOnly, sampleErrorText as errorText, sampleNumber, sampleStages, sampleStatusStyles, sampleWorkflow } from "@/lib/sample-requests";
import { SampleRequestForm } from "./sample-request-form";

type Assignee = { id: string; name: string };
const views = sampleStages;
type View = typeof views[number]["id"];
const columns = ["Order", "Customer / Company", "Order items", "Status", "Assigned to", "Follow-up"];
export function SampleManagement() {
  const params = useSearchParams();
  const section = params.get("view");
  const view = views.find(({ id }) => id === section)?.id ?? "all";
  const productId = params.get("product");
  const { state, user, hydrated, error: catalogueError } = useCrm();
  const { toast } = useToast();
  const [data, setData] = useState<{ requests: SampleRequest[]; assignees: Assignee[] }>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const [assignee, setAssignee] = useState("");
  const [courier, setCourier] = useState<SampleRequest>();
  const [form, setForm] = useState<{ item?: SampleRequest }>();
  const [deleteTarget, setDeleteTarget] = useState<SampleRequest>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletionPending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listSampleRequests(controller.signal), listSampleAssignees(controller.signal)]).then(
      ([requests, assignees]) => { if (!controller.signal.aborted) setData({ requests, assignees }); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const requests = data?.requests ?? [];
  const byView: Record<View, SampleRequest[]> = {
    all: requests,
    requests: [],
    approvals: [],
    packed: [],
    shipped: [],
    delivered: [],
  };
  for (const item of requests) {
    const stage = sampleWorkflow(item).view;
    if (stage) byView[stage].push(item);
  }
  const term = search.trim().toLowerCase();
  const matching = byView[view].filter((item) => (!productId || item.productId === productId)
    && (!assignee || item.assigneeId === assignee)
    && [sampleNumber(item.number), item.customerName, item.contactPerson, item.productName, item.productSku, item.assigneeName, item.application, item.batchNumber, item.courierPartner, item.trackingNumber, item.feedback]
      .some((value) => value?.toLowerCase().includes(term)));
  const viewTitle = views.find(({ id }) => id === view)?.title ?? "Request details";
  const isAdmin = user?.role === "admin";
  const showActions = isAdmin || (user?.role === "sales" && (view === "all" || view === "delivered"));
  const headers = showActions ? [...columns, "Actions"] : columns;
  const customers = new Map(state.customers.map(customer => [customer.id, customer]));
  const pagination = usePagination(matching, JSON.stringify([view, term, assignee, productId]));

  function changeView(next: View) {
    const url = new URL(window.location.href);
    url.searchParams.set("view", next);
    url.searchParams.delete("product");
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
    setSearch("");
    setAssignee("");
  }

  function replaceRequest(request: SampleRequest) {
    setData((current) => current && {
      ...current,
      requests: [request, ...current.requests.filter((item) => item.id !== request.id)]
        .sort((a, b) => b.requestedOn.localeCompare(a.requestedOn) || b.number - a.number),
    });
  }

  function saved(request: SampleRequest, another = false) {
    replaceRequest(request);
    if (!form?.item) changeView("requests");
    if (!another) setForm(undefined);
    toast({ title: `${sampleNumber(request.number)} saved` });
  }

  function exportCsv() {
    const header = ["Order", "Requested", "Customer", "Contact", "Product", "SKU", "Quantity", "Batch", "Application", "Status", "Assigned to", "Follow-up"];
    downloadCsv("sample-requests-" + view + ".csv", header, matching.map(item => [
      sampleNumber(item.number), item.requestedOn, item.customerName, item.contactPerson, item.productName,
      item.productSku, item.quantity, item.batchNumber, item.application, sampleWorkflow(item).label,
      item.assigneeName, item.followUpOn,
    ].map(value => value && /^[=+@\\-]/.test(value) ? "'" + value : value)));
    toast({ title: "Sample requests exported", description: matching.length + " records saved as CSV." });
  }

  async function removeRequest() {
    if (!isAdmin || !deleteTarget || deletionPending.current) return;
    deletionPending.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      const { id } = await deleteSampleRequest(deleteTarget.id);
      setData((current) => current && { ...current, requests: current.requests.filter((item) => item.id !== id) });
      toast({ title: `${sampleNumber(deleteTarget.number)} deleted` });
      setDeleteTarget(undefined);
    } catch (cause) {
      setDeleteError(errorText(cause));
    } finally {
      deletionPending.current = false;
      setDeleting(false);
    }
  }

  function requestCells(item: SampleRequest) {
    const query = new URLSearchParams();
    query.set("view", view);
    if (productId) query.set("product", productId);
    const href = `/samples/${encodeURIComponent(item.id)}${query.size ? `?${query}` : ""}`;
    const customer = customers.get(item.customerId);
    const { label } = sampleWorkflow(item);
    const actions = <div className="flex flex-wrap items-center gap-1.5 md:w-max">
      {item.trialStatus === "Delivered" && <SampleQuotationButton sample={item} />}
      {isAdmin && item.trialStatus === "Packed" && <button type="button" className="btn-secondary"
        onClick={() => setCourier(item)}><Truck className="size-4" /> Assign courier</button>}
      {isAdmin && <button type="button" className="icon-btn size-8" title="Edit sample details" disabled={!hydrated}
        aria-label={`Edit ${sampleNumber(item.number)}`} onClick={() => setForm({ item })}>
        <Pencil aria-hidden="true" className="size-4" />
      </button>}
      {isAdmin && <button type="button" className="icon-btn size-8 text-clay" title="Delete sample request" disabled={!hydrated}
        aria-label={`Delete ${sampleNumber(item.number)}`} onClick={() => { setDeleteError(""); setDeleteTarget(item); }}>
        <Trash2 aria-hidden="true" className="size-4" />
      </button>}
    </div>;
    return [
      <Link key="number" href={href} className="block whitespace-nowrap font-bold text-ink hover:text-emerald">
        {sampleNumber(item.number)}<span className="mt-0.5 block text-[10px] font-normal text-muted">{dateOnly(item.requestedOn)}</span>
      </Link>,
      <Link key="customer" href={href} className="group flex items-center gap-2">
        <Avatar initials={customer?.initials || item.contactPerson.slice(0, 2).toUpperCase()} name={item.contactPerson} size="sm" />
        <span className="min-w-0">
          <span className="block max-w-[170px] truncate text-[12px] font-semibold text-emerald group-hover:underline">{item.contactPerson || item.customerName}</span>
          {item.contactPerson && item.customerName !== item.contactPerson && <span className="block text-xs text-ink-soft">{item.customerName}</span>}
          <span className="block text-[10px] text-muted">{customer?.city}</span>
        </span>
      </Link>,
      <div key="product">
        <span className="chip bg-mint text-forest ring-emerald/20">{item.quantity}</span>
        <p className="mt-1 max-w-52 truncate text-xs text-ink-soft" title={item.productName}>{item.productName}</p>
        <p className="mt-0.5 text-[10px] text-muted">{[item.productSku, item.batchNumber, item.application].filter(Boolean).join(" / ")}</p>
      </div>,
      <div key="status" className="flex flex-col items-start gap-1">
        <span className={cn("chip whitespace-nowrap", sampleStatusStyles[label])}>{label}</span>
        {item.courierPartner && <span className="text-xs text-muted">{item.courierPartner}</span>}
      </div>,
      item.assigneeName, dateOnly(item.followUpOn), ...(showActions ? [actions] : []),
    ];
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Sales / Samples" title="Sample Requests"
      description="Review requests, confirm packing and assign couriers."
      actions={<>
        <button type="button" onClick={exportCsv} className="btn-secondary hidden sm:inline-flex" disabled={!matching.length}>
          <Download className="size-3.5" /> Export
        </button>
        <button type="button" className="btn-primary" disabled={!data || !hydrated}
          onClick={() => setForm({})}><Plus className="size-4" /> New request</button>
      </>} />
    <OverviewCards hydrated={!!data} items={[
      { label: "Total samples", value: String(byView.all.length), hint: "Including shipped and delivered samples", icon: FlaskConical, color: "bg-mint text-forest" },
      { label: "Requests", value: String(byView.requests.length), hint: "New sample requests", icon: ClipboardCheck, color: "bg-sky/15 text-sky" },
      { label: "Approvals", value: String(byView.approvals.length), hint: "Pending review or packing", icon: PackageCheck, color: "bg-clay/10 text-clay" },
      { label: "Packed", value: String(byView.packed.length), hint: "Ready for courier assignment", icon: Truck, color: "bg-purple-100 text-purple-800" },
    ]} />
    <section className="card overflow-hidden" aria-label={viewTitle}>
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label="Search sample requests"
          placeholder="Search requests, customers or products">
          <select aria-label="Sample assignee" className="select w-auto max-w-full py-2 text-[11.5px]"
            value={assignee} onChange={(event) => setAssignee(event.target.value)}>
            <option value="">All assignees</option>
            {data?.assignees.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          {productId && <button type="button" className="btn-secondary"
            onClick={() => changeView(view)} aria-label="Clear product filter">
            {requests.find((item) => item.productId === productId)?.productName ?? "Selected product"}
            <X aria-hidden="true" className="size-3.5" />
          </button>}
          {(search || assignee) && <button type="button" className="btn-ghost text-xs" onClick={() => {
            setSearch(""); setAssignee("");
          }}>Clear filters</button>}
        </SearchFilters>
        <nav aria-label="Chemical Samples workflow">
          <Tabs
            items={views.map(({ id, label }) => ({
            id,
            label,
            count: data ? byView[id].length : undefined,
          }))} value={view} onChange={(value) => changeView(value as View)} layoutId="sample-workflow-tabs" />
        </nav>
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !data ? <p className="p-4 text-sm text-muted" role="status">Loading sample requests...</p>
      : pagination.items.length ? <>
        <div className="hidden overflow-x-auto md:block">
          <table className="data-table min-w-[800px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3">
            <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map(item => <tr key={item.id} className="hover:bg-paper">
              {requestCells(item).map((cell, index) => <td key={headers[index]} className="break-words">{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <ul className="grid gap-2.5 p-3 md:hidden">
          {pagination.items.map(item => <li key={item.id} className="min-w-0 rounded-xl border border-line bg-surface p-3">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {requestCells(item).map((cell, index) => <div key={headers[index]} className={cn("min-w-0 break-words", (index === 0 || headers[index] === "Actions" || headers[index] === "Feedback") && "col-span-2")}>
                <dt className={cn("text-xs text-muted", headers[index] === "Actions" && "sr-only")}>{headers[index]}</dt>
                <dd>{cell}</dd>
              </div>)}
            </dl>
          </li>)}
        </ul>
      </> : <div className="p-4"><EmptyState title={term || assignee || productId
        ? "No matching requests" : view === "requests" ? "No requests yet" : "No requests at this stage"} /></div>}
      {data && !error && <Pagination label="Sample request pages" {...pagination} />}
    </section>
    {isAdmin && courier && <SampleCourierDrawer sample={courier} onClose={() => setCourier(undefined)} onDispatched={saved => {
      replaceRequest(saved);
      changeView("shipped");
    }} />}
    {data && form && <SampleRequestForm allowAnother key={form.item?.id ?? "new"} item={form.item} customers={state.customers} products={state.products}
      assignees={data.assignees} defaultAssignee={user?.id ?? ""} productCustomers={latestCustomerByProduct(requests)}
      catalogueError={catalogueError}
      onClose={() => setForm(undefined)} onSaved={saved} />}
    {isAdmin && deleteTarget && <Modal open size="sm" title={`Delete ${sampleNumber(deleteTarget.number)}?`}
      description={`${deleteTarget.customerName} | ${deleteTarget.productName}`}
      onClose={() => { if (!deletionPending.current) setDeleteTarget(undefined); }}
      footer={<>
        <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteTarget(undefined)}>Cancel</button>
        <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void removeRequest()}>
          {deleting ? "Deleting..." : "Delete request"}
        </button>
      </>}>
      <p className="text-sm text-muted">This permanently removes the request and its saved tracking and feedback details.</p>
      {deleteError && <p role="alert" className="mt-2 text-sm text-clay">{deleteError}</p>}
    </Modal>}
  </div>;
}
