"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, ChartNoAxesCombined, ClipboardCheck, FlaskConical, Pencil, Plus, Trash2, Truck, X } from "lucide-react";
import type { SampleRequest } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { SummaryCards } from "@/components/ui/summary-cards";
import { useToast } from "@/components/ui/toast";
import { deleteSampleRequest, listSampleAssignees, listSampleRequests } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { sampleDate as dateOnly, sampleErrorText as errorText, sampleNumber, sampleStatusStyles, sampleWorkflow } from "@/lib/sample-requests";
import { SampleRequestForm } from "./sample-request-form";

type Assignee = { id: string; name: string };
const views = [
  { id: "all", label: "All", title: "All requests" },
  { id: "requests", label: "Request", title: "Request details" },
  { id: "approvals", label: "Approve", title: "Awaiting approval" },
  { id: "dispatch", label: "Dispatch", title: "Dispatch queue" },
  { id: "tracking", label: "Tracking", title: "Shipment tracking" },
  { id: "feedback", label: "Feedback", title: "Customer feedback" },
  { id: "conversion", label: "Conversion", title: "Sample conversion" },
] as const;
type View = typeof views[number]["id"];
const columns = {
  all: ["Request", "Customer", "Product", "Status", "Follow-up", "Actions"],
  requests: ["Request", "Customer", "Product", "Quantity", "Application", "Assigned to", "Status", "Actions"],
  approvals: ["Request", "Customer", "Product", "Quantity", "Application", "Assigned to", "Status", "Actions"],
  dispatch: ["Request", "Customer", "Product", "Quantity", "Batch", "Status", "Tracking", "Actions"],
  tracking: ["Request", "Customer", "Product", "Dispatch date", "Tracking", "Follow-up", "Status", "Actions"],
  feedback: ["Request", "Customer", "Product", "Feedback", "Follow-up", "Status", "Actions"],
  conversion: ["Request", "Customer", "Product", "Status", "Actions"],
} satisfies Record<View, string[]>;
const percentage = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });
export function SampleManagement() {
  const params = useSearchParams();
  const section = params.get("view");
  const requestedView = views.find(({ id }) => id === section)?.id ?? "all";
  const productId = params.get("product");
  const { state, user, hydrated, error: catalogueError } = useCrm();
  const { toast } = useToast();
  const [data, setData] = useState<{ requests: SampleRequest[]; assignees: Assignee[] }>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const [assignee, setAssignee] = useState("");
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
    dispatch: [],
    tracking: [],
    feedback: [],
    conversion: [],
  };
  for (const item of requests) byView[sampleWorkflow(item).view].push(item);
  const emptyApprovalQueue = Boolean(data) && byView.approvals.length === 0;
  const view = requestedView === "approvals" && emptyApprovalQueue ? "requests" : requestedView;
  const availableViews = emptyApprovalQueue ? views.filter(({ id }) => id !== "approvals") : views;
  useEffect(() => {
    if (requestedView !== "approvals" || !emptyApprovalQueue) return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", "requests");
    window.history.replaceState(null, "", url);
  }, [emptyApprovalQueue, requestedView]);
  const converted = byView.conversion.filter(({ conversionStatus }) => conversionStatus === "Converted").length;
  const term = search.trim().toLowerCase();
  const matching = byView[view].filter((item) => (!productId || item.productId === productId)
    && (!assignee || item.assigneeId === assignee)
    && [sampleNumber(item.number), item.customerName, item.contactPerson, item.productName, item.productSku, item.assigneeName, item.application, item.batchNumber, item.trackingNumber, item.feedback]
      .some((value) => value?.toLowerCase().includes(term)));
  const viewTitle = views.find(({ id }) => id === view)?.title ?? "All requests";
  const isAdmin = user?.role === "admin";
  const headers = columns[view];

  const rows = matching.map((item) => ({ id: item.id, cells: requestCells(item) }));
  const pagination = usePagination(rows, JSON.stringify([view, term, assignee, productId]));

  function changeView(next: View) {
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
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

  function saved(request: SampleRequest) {
    replaceRequest(request);
    if (!form?.item) changeView("requests");
    setForm(undefined);
    toast({ title: `${sampleNumber(request.number)} saved` });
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
    if (view !== "all") query.set("view", view);
    if (productId) query.set("product", productId);
    const href = `/samples/${encodeURIComponent(item.id)}${query.size ? `?${query}` : ""}`;
    const base = [
      <><Link href={href} className="block font-semibold text-forest hover:underline">
        {sampleNumber(item.number)}
      </Link><span className="text-xs text-muted">{dateOnly(item.requestedOn)}</span></>,
      <><span className="block font-medium">{item.customerName}</span>{item.contactPerson && item.contactPerson !== item.customerName && <span className="text-xs text-muted">{item.contactPerson}</span>}</>,
      <><span className="block font-medium">{item.productName}</span><span className="text-xs text-muted">{item.productSku}</span></>,
    ];
    const { label } = sampleWorkflow(item);
    const status = <span className={cn("chip whitespace-nowrap", sampleStatusStyles[label])}>{label}</span>;
    const followUp = dateOnly(item.followUpOn);
    const tracking = item.trackingNumber || "—";
    const canEdit = isAdmin || (user?.role === "sales" && !["Requested", "Awaiting approval"].includes(item.trialStatus));
    const actions = <div className="flex flex-wrap items-center gap-2">
      <Link href={href} className="icon-btn size-9" aria-label={`Open ${sampleNumber(item.number)}`} title="Open sample details">
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
      {canEdit && <button type="button" className="icon-btn size-9" title="Edit sample details" disabled={!hydrated}
        aria-label={`Edit ${sampleNumber(item.number)}`} onClick={() => setForm({ item })}>
        <Pencil aria-hidden="true" className="size-4" />
      </button>}
      {isAdmin && <button type="button" className="icon-btn size-9 text-clay" title="Delete sample request" disabled={!hydrated}
        aria-label={`Delete ${sampleNumber(item.number)}`} onClick={() => { setDeleteError(""); setDeleteTarget(item); }}>
        <Trash2 aria-hidden="true" className="size-4" />
      </button>}
    </div>;
    switch (view) {
      case "all": return [...base, status, followUp, actions];
      case "approvals": return [...base, item.quantity, item.application, item.assigneeName, status, actions];
      case "dispatch": return [...base, item.quantity, item.batchNumber || "?", status, tracking, actions];
      case "tracking": return [...base, dateOnly(item.dispatchedOn), tracking, followUp, status, actions];
      case "feedback": return [...base, <span key="feedback" className="line-clamp-3 whitespace-pre-wrap" title={item.feedback ?? undefined}>{item.feedback || "?"}</span>, followUp, status, actions];
      case "conversion": return [...base, status, actions];
      default: return [...base, item.quantity, item.application, item.assigneeName, status, actions];
    }
  }

  return <div className="space-y-5">
    <Link href="/dashboard" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-muted hover:text-forest">
      <ArrowLeft aria-hidden="true" className="size-4" /> Overview
    </Link>
    <PageHeader eyebrow="ERP / Sample" title="Sample Dashboard"
      actions={<button type="button" className="btn-primary" disabled={!data || !hydrated} onClick={() => setForm({})}>
        <Plus className="size-4" /> New request
      </button>} />
    {data && <SummaryCards className="lg:grid-cols-4" stats={[
      { label: "Requests", value: String(requests.length), icon: <FlaskConical className="size-4" />, accent: "#176b8a" },
      { label: "Awaiting approval", value: String(byView.approvals.length), icon: <ClipboardCheck className="size-4" />, accent: "#a56428" },
      { label: "Ready to dispatch", value: String(byView.dispatch.length), icon: <Truck className="size-4" />, accent: "#4e7a8a" },
      { label: "Conversion rate", value: requests.length ? percentage.format(converted / requests.length) : "—", hint: `${converted} converted`, icon: <ChartNoAxesCombined className="size-4" />, accent: "#2f7a54" },
    ]} />}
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
          <Tabs items={availableViews.map(({ id, label }) => ({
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
        <div className="hidden overflow-x-auto lg:block">
          <table className="data-table min-w-[48rem]">
            <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map(({ id, cells }) => <tr key={id} className="hover:bg-paper">
              {cells.map((cell, index) => <td key={headers[index]} className="break-words">{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <ul className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">
          {pagination.items.map(({ id, cells }) => <li key={id} className="min-w-0 rounded-xl border border-line bg-surface p-3">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {cells.map((cell, index) => <div key={headers[index]} className={cn("min-w-0 break-words", (index === 0 || headers[index] === "Actions" || headers[index] === "Feedback") && "col-span-2")}>
                <dt className={cn("text-xs text-muted", headers[index] === "Actions" && "sr-only")}>{headers[index]}</dt>
                <dd>{cell}</dd>
              </div>)}
            </dl>
          </li>)}
        </ul>
      </> : <div className="p-4"><EmptyState title={term || assignee || productId
        ? "No matching requests" : view === "all" || view === "requests" ? "No requests yet" : "No requests at this stage"} /></div>}
      {data && !error && <Pagination label="Sample request pages" {...pagination}
        summary={pagination.total > 0
          ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} requests</>
          : "0 matching requests"} />}
    </section>
    {data && form && <SampleRequestForm key={form.item?.id ?? "new"} item={form.item} customers={state.customers} products={state.products}
      assignees={data.assignees} defaultAssignee={user?.id ?? ""} catalogueError={catalogueError}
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
