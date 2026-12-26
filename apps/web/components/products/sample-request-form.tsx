"use client";

import { useRef, useState, type FormEvent } from "react";
import type { Customer, Product, SampleRequest } from "@herbal/types";
import { SampleRequestDrawer } from "./sample-request-drawer";
import { Modal } from "@/components/ui/modal";
import { createSampleRequest, updateSampleRequest } from "@/lib/api";
import { sampleErrorText as errorText, sampleNumber, type ProductCustomer } from "@/lib/sample-requests";

type Assignee = { id: string; name: string };

export function SampleRequestForm({ item, customers, products, assignees, companyName, defaultAssignee, defaultCustomerId, productCustomers, catalogueError, onClose, onSaved, allowAnother }: {
  allowAnother?: boolean;
  item?: SampleRequest;
  customers: Customer[];
  companyName?: string;
  products: Product[];
  assignees: Assignee[];
  defaultAssignee: string;
  defaultCustomerId?: string;
  productCustomers?: Record<string, ProductCustomer>;
  catalogueError: string | null;
  onClose: () => void;
  onSaved: (request: SampleRequest, another?: boolean) => void;
}) {
  const [customerId, setCustomer] = useState(item?.customerId ?? defaultCustomerId ?? "");
  const [contact, setContact] = useState(item?.contactPerson ?? customers.find((customer) => customer.id === defaultCustomerId)?.name ?? "");
  const [autoCustomer, setAutoCustomer] = useState(false);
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
    const form = event.currentTarget;
    const another = allowAnother && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
    const fields = new FormData(form);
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
        const saved = await createSampleRequest({
          ...input, requestId: requestId.current, trialStatus: "Requested", conversionStatus: "Pending", dispatchedOn: null,
        });
        requestId.current = null;
        onSaved(saved, another);
        if (another) {
          form.reset();
          setCustomer(defaultCustomerId ?? "");
          setContact(customers.find(row => row.id === defaultCustomerId)?.name ?? "");
          setAutoCustomer(false);
          setProduct("");
          setBatch("");
          requestAnimationFrame(() => form.querySelector("select")?.focus());
        }
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const fields = <>
      {!item && !customers.length && <p className="text-sm text-muted">{catalogueError || "Add a customer before creating a sample request."}</p>}
      {!item && !productChoices.length && <p className="text-sm text-muted">{catalogueError || "Add a product before creating a sample request."}</p>}
      {!item && <h3 className="text-lg font-semibold">Associate sample request with</h3>}
      <fieldset className={item ? "grid gap-3 sm:grid-cols-2" : "grid gap-4"} disabled={busy}>
        <label className="grid gap-1 text-xs font-semibold">
          <span>{companyName ? "Company contact" : "Contact"}
            {autoCustomer && <span className="ml-2 font-normal text-muted">Auto-selected from this product&apos;s last sample</span>}
          </span>
          <select className="select min-w-0" required disabled={!!item?.groupId} value={customerId} onChange={(event) => {
            const id = event.target.value;
            setCustomer(id);
            setAutoCustomer(false);
            setContact(customers.find((customer) => customer.id === id)?.name ?? "");
          }}>
            <option value="">{companyName ? "Select contact" : "Select customer"}</option>
            {item && !customers.some(({ id }) => id === item.customerId) && <option value={item.customerId}>{item.customerName}</option>}
            {customerId && !customers.some(({ id }) => id === customerId) && <option value={customerId}>{contact || selectedCustomer?.company || "Selected customer"}</option>}
            {customers.map((customer) => <option key={customer.id} value={customer.id}>{companyName ? customer.name : customer.company ? `${customer.company} - ${customer.name}` : customer.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Contact Person
          <input className="input" required maxLength={160} value={contact} onChange={(event) => setContact(event.target.value)} />
        </label>
        {!item && <h3 className="border-t border-line pt-5 text-lg font-semibold">Sample details</h3>}
        <label className="grid gap-1 text-xs font-semibold">Product
          <select className="select min-w-0" required value={productId} onChange={(event) => {
            const id = event.target.value;
            setProduct(id);
            setBatch(id === item?.productId ? item?.batchNumber ?? "" : "");
            if (!item && !customerId && !companyName) {
              const match = productCustomers?.[id];
              if (match) {
                const name = customers.find((customer) => customer.id === match.customerId)?.name ?? match.contactPerson;
                setCustomer(match.customerId);
                setContact(name);
                setAutoCustomer(true);
              }
            }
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
        <label className={item ? "grid gap-1 text-xs font-semibold sm:col-span-2" : "grid gap-1"}>Customer Feedback
          <textarea className="input" name="feedback" rows={3} maxLength={4000} defaultValue={item?.feedback ?? ""} />
        </label>
      </fieldset>
  </>;
  if (!item) return <SampleRequestDrawer onSubmit={submit} busy={busy} error={error} onClose={onClose}
    allowAnother={allowAnother} disabled={!customers.length || !productChoices.length || !customerId || !productId || !contact.trim()}>
    {(companyName || selectedCustomer?.company) && <p className="text-sm text-muted">{companyName || selectedCustomer?.company}</p>}
    {fields}
  </SampleRequestDrawer>;
  return <Modal open size="lg" title={sampleNumber(item.number)}
    description={item.customerName + " | " + item.productName} onClose={() => { if (!active.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      {fields}
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Saving..." : "Save changes"}
        </button>
      </div>
    </form>
  </Modal>;
}
