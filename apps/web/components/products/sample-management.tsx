"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";
import { formatDate } from "@herbal/shared";
import { sampleConversionStatuses, sampleTrialStatuses, type Customer, type Product, type SampleRequest, type SampleRequestInput } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { createSampleRequest, listSampleAssignees, listSampleRequests, updateSampleRequest } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

type Assignee = { id: string; name: string };
const sampleNumber = (number: number) => `SMP-${String(number).padStart(4, "0")}`;
const dateOnly = (value: string | null) => value ? formatDate(`${value}T00:00:00`) : "-";
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "The request could not be completed.";
const conversionStyles = { Pending: "bg-amber-50 text-amber-800", Converted: "bg-mint text-forest", Rejected: "bg-red-50 text-red-700" };

export function SampleManagement() {
  const { state, user, hydrated, error: catalogueError } = useCrm();
  const { toast } = useToast();
  const [data, setData] = useState<{ requests: SampleRequest[]; assignees: Assignee[] }>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const [conversion, setConversion] = useState("");
  const [form, setForm] = useState<{ item?: SampleRequest }>();

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listSampleRequests(controller.signal), listSampleAssignees(controller.signal)]).then(
      ([requests, assignees]) => { if (!controller.signal.aborted) setData({ requests, assignees }); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const term = search.trim().toLowerCase();
  const matching = (data?.requests ?? []).filter((item) => (!conversion || item.conversionStatus === conversion)
    && [sampleNumber(item.number), item.customerName, item.productName, item.productSku, item.assigneeName, item.application, item.trackingNumber]
      .some((value) => value?.toLowerCase().includes(term)));
  const pagination = usePagination(matching, `${term}:${conversion}`);

  function saved(request: SampleRequest) {
    setData((current) => current && {
      ...current,
      requests: [request, ...current.requests.filter((item) => item.id !== request.id)]
        .sort((a, b) => b.requestedOn.localeCompare(a.requestedOn) || b.number - a.number),
    });
    if (!form?.item) {
      setSearch("");
      setConversion("");
    }
    setForm(undefined);
    toast({ title: `${sampleNumber(request.number)} saved` });
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Samples" title="Sample Management"
      description="Track sample requests, dispatches, customer trials, and conversion to bulk orders."
      actions={<button type="button" className="btn-primary" disabled={!data || !hydrated} onClick={() => setForm({})}>
        <Plus className="size-4" /> New sample request
      </button>} />
    <section className="card overflow-hidden" aria-label="Sample requests">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <label className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" aria-label="Search sample requests" placeholder="Search requests" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </label>
        <select className="select w-auto" value={conversion} onChange={(event) => setConversion(event.target.value)} aria-label="Filter by conversion status">
          <option value="">All conversion statuses</option>
          {sampleConversionStatuses.map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !data ? <p className="p-4 text-sm text-muted" role="status">Loading sample requests...</p> : matching.length ? <>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[940px]">
            <thead><tr>{["Request ID", "Request Date", "Customer", "Product", "Quantity", "Assigned Employee", "Trial Status", "Follow-up", "Conversion", "Action"]
              .map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map((item) => <tr key={item.id} className="hover:bg-paper">
              <td className="whitespace-nowrap font-semibold">{sampleNumber(item.number)}</td>
              <td className="whitespace-nowrap">{dateOnly(item.requestedOn)}</td>
              <td>{item.customerName}</td>
              <td><span className="block font-medium">{item.productName}</span><span className="text-xs text-muted">{item.productSku}</span></td>
              <td className="whitespace-nowrap">{item.quantity}</td>
              <td>{item.assigneeName}</td>
              <td>{item.trialStatus}</td>
              <td className="whitespace-nowrap">{dateOnly(item.followUpOn)}</td>
              <td><span className={`chip ${conversionStyles[item.conversionStatus]}`}>{item.conversionStatus}</span></td>
              <td><button type="button" className="btn-secondary whitespace-nowrap" disabled={!hydrated}
                aria-label={`View ${sampleNumber(item.number)}`} onClick={() => setForm({ item })}>
                View <ArrowRight className="size-3.5" />
              </button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <Pagination label="Sample request pages" {...pagination} />
      </> : <div className="p-4"><EmptyState title={data.requests.length ? "No matching sample requests" : "No sample requests yet"} /></div>}
    </section>
    {data && form && <SampleRequestForm item={form.item} customers={state.customers} products={state.products}
      assignees={data.assignees} defaultAssignee={user?.id ?? ""} catalogueError={catalogueError}
      onClose={() => setForm(undefined)} onSaved={saved} />}
  </div>;
}

function SampleRequestForm({ item, customers, products, assignees, defaultAssignee, catalogueError, onClose, onSaved }: {
  item?: SampleRequest;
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
    if (active.current) return;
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
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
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
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy || (!item && (!customers.length || !productChoices.length))}>
          {busy ? "Saving..." : item ? "Save changes" : "Create request"}
        </button>
      </div>
    </form>
  </Modal>;
}
