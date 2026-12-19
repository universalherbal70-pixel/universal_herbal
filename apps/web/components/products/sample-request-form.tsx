"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Customer, Product, SampleRequest } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { createSampleRequest, updateSampleRequest } from "@/lib/api";
import { sampleErrorText as errorText, sampleNumber } from "@/lib/sample-requests";

type Assignee = { id: string; name: string };

export function SampleRequestForm({ item, customers, products, assignees, companyName, defaultAssignee, catalogueError, onClose, onSaved }: {
  item?: SampleRequest;
  customers: Customer[];
  companyName?: string;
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
    const input = {
      customerId, productId, contactPerson: contact.trim(), quantity: read("quantity"), application: read("application"),
      requestedOn: read("requestedOn"), assigneeId: read("assigneeId"), batchNumber: batch || null,
      dispatchedOn: item?.dispatchedOn ? optional("dispatchedOn") : undefined,
      trackingNumber: optional("trackingNumber"), feedback: optional("feedback"), followUpOn: optional("followUpOn"),
    };
    active.current = true;
    setBusy(true);
    setError("");
    try {
      if (item) onSaved(await updateSampleRequest(item.id, input));
      else {
        requestId.current ??= crypto.randomUUID();
        onSaved(await createSampleRequest({
          ...input, requestId: requestId.current, trialStatus: "Requested", conversionStatus: "Pending", dispatchedOn: null,
        }));
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return <Modal open size="lg" title={item ? sampleNumber(item.number) : "New sample request"}
    description={item ? `${item.customerName} | ${item.productName}` : companyName}
    onClose={() => { if (!active.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      {!item && !customers.length && <p className="text-sm text-muted">{catalogueError || "Add a customer before creating a sample request."}</p>}
      {!item && !productChoices.length && <p className="text-sm text-muted">{catalogueError || "Add a product before creating a sample request."}</p>}
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
        <label className="grid gap-1 text-xs font-semibold">{companyName ? "Company contact" : "Customer"}
          <select className="select min-w-0" required value={customerId} onChange={(event) => {
            const id = event.target.value;
            setCustomer(id);
            setContact(customers.find((customer) => customer.id === id)?.name ?? "");
          }}>
            <option value="">{companyName ? "Select contact" : "Select customer"}</option>
            {item && !customers.some(({ id }) => id === item.customerId) && <option value={item.customerId}>{item.customerName}</option>}
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{companyName ? customer.name : customer.company ? `${customer.company} - ${customer.name}` : customer.name}</option>)}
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
        {item?.dispatchedOn && <label className="grid gap-1 text-xs font-semibold">Dispatch Date
          <input className="input" name="dispatchedOn" type="date" required defaultValue={item.dispatchedOn} />
        </label>}
        <label className="grid gap-1 text-xs font-semibold">Courier Tracking
          <input className="input" name="trackingNumber" maxLength={160} defaultValue={item?.trackingNumber ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Follow-up Date
          <input className="input" name="followUpOn" type="date" defaultValue={item?.followUpOn ?? ""} />
        </label>
        <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Customer Feedback
          <textarea className="input" name="feedback" rows={3} maxLength={4000} defaultValue={item?.feedback ?? ""} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy || (!item && (!customers.length || !productChoices.length))}>
          {busy ? "Saving..." : item ? "Save changes" : "Create request"}
        </button>
      </div>
    </form>
  </Modal>;
}
