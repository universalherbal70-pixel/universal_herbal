"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ChartNoAxesCombined, ClipboardCheck, ClipboardList, FlaskConical, LayoutGrid, MapPin, MessageSquareText, Pencil, Plus, Search, Trash2, Truck, X } from "lucide-react";
import { formatDate } from "@herbal/shared";
import { sampleConversionStatuses, sampleTrialStatuses, type Customer, type Product, type SampleRequest, type SampleRequestInput } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SummaryCards } from "@/components/ui/summary-cards";
import { useToast } from "@/components/ui/toast";
import { approveSampleRequest, createSampleRequest, deleteSampleRequest, listSampleAssignees, listSampleRequests, updateSampleRequest } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { sampleConversionByProduct } from "@/lib/sample-conversion";

type Assignee = { id: string; name: string };
const sampleNumber = (number: number) => `SMP-${String(number).padStart(4, "0")}`;
const dateOnly = (value: string | null) => value ? formatDate(`${value}T00:00:00`) : "-";
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";
const conversionStyles = { Pending: "bg-amber-50 text-amber-800", Converted: "bg-mint text-forest", Rejected: "bg-red-50 text-red-700" };
const views = [
  { id: "all", label: "All", title: "All requests", icon: LayoutGrid },
  { id: "requests", label: "Request", title: "Request details", icon: ClipboardList },
  { id: "approvals", label: "Approve", title: "Awaiting approval", icon: ClipboardCheck },
  { id: "dispatch", label: "Dispatch", title: "Dispatch queue", icon: Truck },
  { id: "tracking", label: "Tracking", title: "Shipment tracking", icon: MapPin },
  { id: "feedback", label: "Feedback", title: "Customer feedback", icon: MessageSquareText },
  { id: "conversion", label: "Conversion", title: "Conversion by product", icon: ChartNoAxesCombined },
] as const;
type View = typeof views[number]["id"];
const columns = {
  all: ["Request", "Customer", "Product", "Trial status", "Follow-up", "Conversion", "Actions"],
  requests: ["Request", "Customer", "Product", "Quantity", "Application", "Assigned to", "Trial status", "Actions"],
  approvals: ["Request", "Customer", "Product", "Quantity", "Application", "Assigned to", "Actions"],
  dispatch: ["Request", "Customer", "Product", "Quantity", "Batch", "Dispatch status", "Tracking", "Actions"],
  tracking: ["Request", "Customer", "Product", "Dispatched", "Tracking", "Follow-up", "Actions"],
  feedback: ["Request", "Customer", "Product", "Feedback", "Follow-up", "Actions"],
  conversion: ["Product", "SKU", "Requests", "Pending", "Converted", "Rejected", "Conversion rate", "Actions"],
} satisfies Record<View, string[]>;
const percentage = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });
const canApproveSample = (item: SampleRequest) => item.trialStatus === "Requested" && !item.dispatchedOn;
const awaitsDispatch = (item: SampleRequest) => item.trialStatus === "Awaiting dispatch" && !item.dispatchedOn;
const hasDispatched = (item: SampleRequest) => Boolean(item.dispatchedOn) ||
  ["Dispatched", "Testing in progress", "Trial complete"].includes(item.trialStatus);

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
  const [conversion, setConversion] = useState("");
  const [form, setForm] = useState<{ item?: SampleRequest; readOnly?: boolean }>();
  const [deleteTarget, setDeleteTarget] = useState<SampleRequest>();
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const deletionPending = useRef(false);
  const [approving, setApproving] = useState<string | null>(null);
  const approvalPending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listSampleRequests(controller.signal), listSampleAssignees(controller.signal)]).then(
      ([requests, assignees]) => { if (!controller.signal.aborted) setData({ requests, assignees }); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const requests = data?.requests ?? [];
  const approvalQueue = requests.filter(canApproveSample);
  const dispatchQueue = requests.filter(awaitsDispatch);
  const converted = requests.filter(({ conversionStatus }) => conversionStatus === "Converted").length;
  const isDispatch = view === "dispatch";
  const isConversion = view === "conversion";
  const showConversionFilter = view === "all" || view === "requests";
  const viewItems = view === "approvals" ? approvalQueue
    : isDispatch ? [...dispatchQueue, ...requests.filter(hasDispatched)]
    : view === "tracking" ? requests.filter(hasDispatched)
    : view === "feedback" ? requests.filter((item) => hasDispatched(item) || Boolean(item.feedback)) : requests;
  const term = search.trim().toLowerCase();
  const matching = viewItems.filter((item) => (!productId || item.productId === productId)
    && (!showConversionFilter || !conversion || item.conversionStatus === conversion)
    && [sampleNumber(item.number), item.customerName, item.contactPerson, item.productName, item.productSku, item.assigneeName, item.application, item.batchNumber, item.trackingNumber, item.feedback]
      .some((value) => value?.toLowerCase().includes(term)));
  const conversionRows = isConversion ? sampleConversionByProduct(requests).filter(({ name, sku }) =>
    `${name} ${sku}`.toLowerCase().includes(term)) : [];
  const viewTitle = views.find(({ id }) => id === view)?.title ?? "All requests";
  const isAdmin = user?.role === "admin";
  const canApprove = isAdmin || user?.role === "sales";
  const showActions = view !== "requests" || isAdmin;
  const headers = columns[view].filter((label) => showActions || label !== "Actions");

  const rows = isConversion ? conversionRows.map((product) => ({ id: product.id, cells: [
    <span className="font-semibold">{product.name}</span>, product.sku, product.total, product.Pending, product.Converted,
    product.Rejected, percentage.format(product.Converted / product.total),
    <button type="button" className="btn-secondary" onClick={() => changeView("requests", product.id)}>
      {isAdmin ? "Manage requests" : "View requests"} <ArrowRight aria-hidden="true" className="size-3.5" />
    </button>,
  ] })) : matching.map((item) => ({ id: item.id, cells: requestCells(item) }));
  const pagination = usePagination(rows, JSON.stringify([view, term, conversion, productId]));

  function changeView(next: View, product?: string) {
    const url = new URL(window.location.href);
    if (next === "all") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    if (product) url.searchParams.set("product", product);
    else url.searchParams.delete("product");
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
    setSearch("");
    setConversion("");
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
    if (!form?.item) {
      changeView("requests");
    }
    setForm(undefined);
    toast({ title: `${sampleNumber(request.number)} saved` });
  }

  async function approve(item: SampleRequest) {
    if (approvalPending.current) return;
    approvalPending.current = true;
    setApproving(item.id);
    try {
      replaceRequest(await approveSampleRequest(item.id));
      toast({ title: `${sampleNumber(item.number)} approved` });
    } catch (cause) {
      toast({ title: "Could not approve request", description: errorText(cause), tone: "error" });
    } finally {
      approvalPending.current = false;
      setApproving(null);
    }
  }

  function approvalButton(item: SampleRequest) {
    if (!canApprove || !canApproveSample(item)) return null;
    return <button type="button" className="btn-primary whitespace-nowrap" disabled={approving !== null}
      aria-label={`Approve ${sampleNumber(item.number)}`} onClick={() => void approve(item)}>
      {approving === item.id ? "Approving..." : "Approve"}
    </button>;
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
    const base = [
      <><span className="block font-semibold">{sampleNumber(item.number)}</span><span className="text-xs text-muted">{dateOnly(item.requestedOn)}</span></>,
      <><span className="block font-medium">{item.customerName}</span>{item.contactPerson && item.contactPerson !== item.customerName && <span className="text-xs text-muted">{item.contactPerson}</span>}</>,
      <><span className="block font-medium">{item.productName}</span><span className="text-xs text-muted">{item.productSku}</span></>,
    ];
    const status = <span className="chip bg-paper text-ink ring-line">{item.trialStatus}</span>;
    const followUp = dateOnly(item.followUpOn);
    const tracking = item.trackingNumber || "—";
    const busy = !hydrated || approving === item.id;
    const actions = <div className="flex flex-wrap items-center gap-2">
      {view === "approvals" && approvalButton(item)}
      {isAdmin ? <>
        <button type="button" className="icon-btn size-9" title="Edit sample request" disabled={busy}
          aria-label={`Edit ${sampleNumber(item.number)}`} onClick={() => setForm({ item })}><Pencil aria-hidden="true" className="size-4" /></button>
        <button type="button" className="icon-btn size-9 text-clay" title="Delete sample request" disabled={busy}
          aria-label={`Delete ${sampleNumber(item.number)}`} onClick={() => { setDeleteError(""); setDeleteTarget(item); }}>
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </> : view !== "requests" && <button type="button" className="btn-secondary" disabled={busy}
        onClick={() => setForm({ item, readOnly: view === "all" || view === "approvals" })}>
        {view === "feedback" ? "Update feedback" : view === "tracking" ? "Update tracking"
          : isDispatch ? awaitsDispatch(item) ? "Record dispatch" : "Tracking and feedback" : "View"}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </button>}
    </div>;
    switch (view) {
      case "all": return [...base, status, followUp, <span className={`chip ${conversionStyles[item.conversionStatus]}`}>{item.conversionStatus}</span>, actions];
      case "approvals": return [...base, item.quantity, item.application, item.assigneeName, actions];
      case "dispatch": return [...base, item.quantity, item.batchNumber || "—", <>
        <span className="block font-medium">{awaitsDispatch(item) ? "Ready to dispatch" : item.trialStatus}</span>
        {item.dispatchedOn && <span className="text-xs text-muted">{dateOnly(item.dispatchedOn)}</span>}
      </>, tracking, actions];
      case "tracking": return [...base, dateOnly(item.dispatchedOn), tracking, followUp, actions];
      case "feedback": return [...base, <span className="line-clamp-3 whitespace-pre-wrap" title={item.feedback ?? undefined}>{item.feedback || "—"}</span>, followUp, actions];
      default: return [...base, item.quantity, item.application, item.assigneeName, status, ...(showActions ? [actions] : [])];
    }
  }

  return <div className="space-y-5">
    <section className="chemical-catalogue-hero rounded-[26px] border border-line px-4 py-5 shadow-card sm:px-6">
      <PageHeader eyebrow="ERP / Sample" title="Sample Dashboard"
      actions={<button type="button" className="btn-primary" disabled={!data || !hydrated} onClick={() => setForm({})}>
        <Plus className="size-4" /> New request
      </button>} />
    </section>
    {data && <SummaryCards className="lg:grid-cols-4" stats={[
      { label: "Requests", value: String(requests.length), icon: <FlaskConical className="size-4" />, accent: "#176b8a" },
      { label: "Awaiting approval", value: String(approvalQueue.length), icon: <ClipboardCheck className="size-4" />, accent: "#a56428" },
      { label: "Ready to dispatch", value: String(dispatchQueue.length), icon: <Truck className="size-4" />, accent: "#4e7a8a" },
      { label: "Conversion rate", value: requests.length ? percentage.format(converted / requests.length) : "—", hint: `${converted} converted`, icon: <ChartNoAxesCombined className="size-4" />, accent: "#2f7a54" },
    ]} />}
    <nav aria-label="Chemical Samples workflow" className="flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-1.5 shadow-card sm:gap-1.5">
      {views.map(({ id, label, icon: Icon }) => {
        const selected = view === id;
        const queued = id === "approvals" ? approvalQueue.length : id === "dispatch" ? dispatchQueue.length : 0;
        return <button key={id} type="button" aria-pressed={selected} onClick={() => changeView(id)} className={cn(
          "relative flex min-h-11 min-w-[6rem] flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition focus-visible:outline-forest sm:min-w-fit sm:px-3",
          selected ? "bg-mint text-forest ring-1 ring-inset ring-emerald/20" : "text-muted hover:bg-paper hover:text-forest",
        )}>
          <Icon aria-hidden="true" className={cn("size-4 shrink-0", selected && "text-emerald")} />
          {label}
          {queued > 0 && <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] text-forest ring-1 ring-line tabular-nums">
            {queued}<span className="sr-only"> queued</span>
          </span>}
        </button>;
      })}
    </nav>
    <section className="card overflow-hidden" aria-label={viewTitle}>
      <div className="grid items-center gap-3 border-b border-line p-4 sm:flex sm:flex-wrap">
        <h2 className="section-title mr-auto">{viewTitle}</h2>
        {productId && !isConversion && <button type="button" className="btn-secondary w-fit"
          onClick={() => changeView(view)} aria-label="Clear product filter">
          {requests.find((item) => item.productId === productId)?.productName ?? "Selected product"}
          <X aria-hidden="true" className="size-3.5" />
        </button>}
        <label className="relative min-w-0 flex-1 sm:min-w-40 sm:max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" aria-label={isConversion ? "Search products" : "Search sample requests"} placeholder={isConversion ? "Search products or SKUs" : "Search requests"} value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>
        {showConversionFilter && <select className="select w-full sm:w-auto" value={conversion} onChange={(event) => setConversion(event.target.value)} aria-label="Filter by conversion status">
          <option value="">All conversion statuses</option>
          {sampleConversionStatuses.map((status) => <option key={status}>{status}</option>)}
        </select>}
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
      </> : <div className="p-4"><EmptyState title={term || conversion ? isConversion ? "No matching products" : "No matching requests" : view === "approvals" ? "No requests awaiting approval" : isDispatch ? "No dispatch records yet" : "No requests yet"} /></div>}
    </section>
    {!error && pagination.total > 0 && <Pagination label={isConversion ? "Conversion report pages" : "Request pages"} {...pagination}
      summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total} ${isConversion ? "products" : "requests"}`} />}
    {data && form && <SampleRequestForm item={form.item} readOnly={form.readOnly} customers={state.customers} products={state.products}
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

function SampleRequestForm({ item, readOnly = false, customers, products, assignees, defaultAssignee, catalogueError, onClose, onSaved }: {
  item?: SampleRequest;
  readOnly?: boolean;
  customers: Customer[];
  products: Product[];
  assignees: Assignee[];
  defaultAssignee: string;
  catalogueError: string | null;
  onClose: () => void;
  onSaved: (request: SampleRequest) => void;
}) {
  const [customerId, setCustomer] = useState(item?.customerId ?? "");
  const [contact, setContact] = useState(item?.contactPerson ?? "");
  const [productId, setProduct] = useState(item?.productId ?? "");
  const [batch, setBatch] = useState(item?.batchNumber ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const requestId = useRef<string | null>(null);
  const catalogueProduct = products.find(({ id }) => id === productId);
  const selectedLots = new Set<string>();
  if (catalogueProduct?.lotNumber) selectedLots.add(catalogueProduct.lotNumber);
  if (item?.productId === productId && item.batchNumber) selectedLots.add(item.batchNumber);
  const productChoices = products.filter((product) => product.status !== "archived" || product.id === item?.productId);
  const today = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || active.current) return;
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    const optional = (name: string) => read(name) || null;
    const input: SampleRequestInput = {
      customerId, productId, contactPerson: contact.trim(), quantity: read("quantity"), application: read("application"),
      requestedOn: read("requestedOn"), assigneeId: read("assigneeId"), batchNumber: batch || null,
      dispatchedOn: optional("dispatchedOn"), trackingNumber: optional("trackingNumber"), feedback: optional("feedback"),
      followUpOn: optional("followUpOn"), trialStatus: read("trialStatus") as SampleRequestInput["trialStatus"],
      conversionStatus: read("conversionStatus") as SampleRequestInput["conversionStatus"],
    };
    active.current = true;
    setBusy(true);
    setError("");
    try {
      if (item) onSaved(await updateSampleRequest(item.id, input));
      else {
        requestId.current ??= crypto.randomUUID();
        onSaved(await createSampleRequest({ ...input, requestId: requestId.current }));
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return <Modal open size="lg" title={item ? sampleNumber(item.number) : "New sample request"}
    description={item ? `${item.customerName} | ${item.productName}` : undefined}
    onClose={() => { if (!active.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      {!item && !customers.length && <p className="text-sm text-muted">{catalogueError || "Add a customer before creating a sample request."}</p>}
      {!item && !productChoices.length && <p className="text-sm text-muted">{catalogueError || "Add a product before creating a sample request."}</p>}
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy || readOnly}>
        <label className="grid gap-1 text-xs font-semibold">Customer
          <select className="select min-w-0" required value={customerId} onChange={(event) => {
            const id = event.target.value;
            setCustomer(id);
            setContact(customers.find((customer) => customer.id === id)?.name ?? "");
          }}>
            <option value="">Select customer</option>
            {item && !customers.some(({ id }) => id === item.customerId) && <option value={item.customerId}>{item.customerName}</option>}
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.company || customer.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Contact Person
          <input className="input" required maxLength={160} value={contact} onChange={(event) => setContact(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Product
          <select className="select min-w-0" required value={productId} onChange={(event) => {
            const id = event.target.value;
            setProduct(id);
            setBatch(id === item?.productId ? item?.batchNumber ?? "" : "");
          }}>
            <option value="">Select product</option>
            {item && !productChoices.some(({ id }) => id === item.productId) && <option value={item.productId}>{item.productName}</option>}
            {productChoices.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Sample Quantity
          <input className="input" name="quantity" required maxLength={80} defaultValue={item?.quantity} placeholder="e.g. 100 g" />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Application
          <input className="input" name="application" required maxLength={200} defaultValue={item?.application} placeholder="e.g. Face serum" />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Request Date
          <input className="input" name="requestedOn" type="date" required defaultValue={item?.requestedOn ?? today} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Assigned Employee
          <select className="select" name="assigneeId" required defaultValue={item?.assigneeId ?? defaultAssignee}>
            <option value="">Select employee</option>
            {item && !assignees.some(({ id }) => id === item.assigneeId) && <option value={item.assigneeId}>{item.assigneeName}</option>}
            {assignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Batch Number
          <select className="select" value={batch} disabled={!selectedLots.size} onChange={(event) => setBatch(event.target.value)}>
            <option value="">{!productId ? "Select a product first" : selectedLots.size ? "Select batch" : "No batch on file"}</option>
            {[...selectedLots].map((lot) => <option key={lot}>{lot}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Dispatch Date
          <input className="input" name="dispatchedOn" type="date" defaultValue={item?.dispatchedOn ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Courier Tracking
          <input className="input" name="trackingNumber" maxLength={160} defaultValue={item?.trackingNumber ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Trial Status
          <select className="select" name="trialStatus" defaultValue={item?.trialStatus ?? "Requested"}>
            {sampleTrialStatuses.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Follow-up Date
          <input className="input" name="followUpOn" type="date" defaultValue={item?.followUpOn ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Conversion Status
          <select className="select" name="conversionStatus" defaultValue={item?.conversionStatus ?? "Pending"}>
            {sampleConversionStatuses.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Customer Feedback
          <textarea className="input" name="feedback" rows={3} maxLength={4000} defaultValue={item?.feedback ?? ""} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{readOnly ? "Close" : "Cancel"}</button>
        {!readOnly && <button type="submit" className="btn-primary" disabled={busy || (!item && (!customers.length || !productChoices.length))}>
          {busy ? "Saving..." : item ? "Save changes" : "Create request"}
        </button>}
      </div>
    </form>
  </Modal>;
}
