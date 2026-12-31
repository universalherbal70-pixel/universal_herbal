"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Customer, Product, SampleRequest, SampleRequestInput } from "@herbal/types";
import { SampleRequestDrawer } from "./sample-request-drawer";
import { addSampleProducts, createSampleGroup } from "@/lib/api";
import { sampleErrorText, type ProductCustomer } from "@/lib/sample-requests";

type Assignee = { id: string; name: string; availableForNew?: boolean };
type Line = {
  key: string;
  productId: string;
  quantity: string;
  application: string;
  batchNumber: string;
  discussion: string;
};

const newLine = (): Line => ({
  key: crypto.randomUUID(),
  productId: "",
  quantity: "",
  application: "",
  batchNumber: "",
  discussion: "",
});

export function SampleProductAddModal({ onAddContact, customers, products, assignees, defaultCustomerId, defaultContact, defaultAssignee,
  productCustomers, catalogueError, onClose, companyId, companyName, existing, onSaved, related, allowAnother }: {
  allowAnother?: boolean;
  related?: import("@/components/ui/modal").RelatedRow[];
  companyName?: string;
  onAddContact?: () => void;
  customers: Customer[];
  products: Product[];
  assignees: Assignee[];
  defaultCustomerId?: string;
  defaultContact?: string;
  defaultAssignee: string;
  productCustomers?: Record<string, ProductCustomer>;
  catalogueError: string | null;
  onClose: () => void;
  companyId?: string;
  existing?: SampleRequest;
  onSaved: (saved: SampleRequest[], another?: boolean) => void;
}) {
  const autoCustomerId = defaultCustomerId
    || Object.values(productCustomers ?? {})[0]?.customerId
    || (companyId && customers.length > 1 ? "" : customers[0]?.id)
    || "";
  const [chosenCustomer, setCustomer] = useState(autoCustomerId);
  const customerId = onAddContact && customers.length === 1 ? customers[0].id : chosenCustomer;
  const [requestedOn, setRequestedOn] = useState(existing?.requestedOn ?? new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata",
  }).format(new Date()));
  const choices = existing ? assignees : assignees.filter(person => person.availableForNew !== false);
  const [assigneeId, setAssignee] = useState(choices.some(person => person.id === defaultAssignee) ? defaultAssignee : "");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const productChoices = products.filter((product) => product.status !== "archived");
  const selectedCustomer = customers.find((customer) => customer.id === customerId);

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const another = !existing && allowAnother && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
    const filled = lines.filter((line) => line.productId);
    if (!customerId || !assigneeId || !filled.length) {
      setError("Choose a customer, an assigned employee, and at least one product.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const items = filled.map((line): SampleRequestInput & { requestId: string } => ({
          requestId: line.key,
          customerId,
          contactPerson: (customerId === defaultCustomerId && defaultContact) || selectedCustomer?.name || "",
          productId: line.productId,
          quantity: line.quantity.trim(),
          application: line.application.trim(),
          requestedOn,
          assigneeId,
          batchNumber: line.batchNumber || null,
          dispatchedOn: null,
          trackingNumber: null,
          discussion: line.discussion.trim() || null,
          feedback: null,
          followUpOn: null,
          trialStatus: "Requested",
          conversionStatus: "Pending",
      }));
      const saved = existing ? await addSampleProducts(existing.id, items) : await createSampleGroup(items, companyId);
      onSaved(saved, another);
      if (another) {
        setLines([newLine()]);
        requestAnimationFrame(() => form.querySelector("select")?.focus());
      }
    } catch (cause) {
      setError(sampleErrorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const addProduct = <button type="button" className="btn-secondary text-xs" disabled={busy || lines.length >= productChoices.length}
    onClick={() => setLines(current => [...current, newLine()])}>
    <Plus aria-hidden="true" className="size-3.5" /> Add another product
  </button>;
  const fields = <>
      {onAddContact && !customers.length && <button type="button" className="btn-secondary" onClick={onAddContact}>
        <Plus className="size-4" /> Add contact
      </button>}
      {((!existing && !customers.length && !onAddContact) || !productChoices.length) && <p className="text-sm text-muted">
        {catalogueError || (existing ? "No other catalogue products are available." : "Add a customer and catalogue products before adding sample products.")}
      </p>}
      <fieldset hidden={!!existing} className={existing ? "hidden" : "grid gap-4"} disabled={busy || !!existing}>
        <label className="grid gap-1 text-xs font-semibold">
          Contact
          <select className="select min-w-0" required disabled={!!onAddContact && !customers.length} value={customerId} onChange={(event) => setCustomer(event.target.value)}>
            <option value="">Select customer</option>
            {customerId && !customers.some((customer) => customer.id === customerId)
              && <option value={customerId}>{selectedCustomer?.company || "Selected customer"}</option>}
            {customers.map((customer) => <option key={customer.id} value={customer.id}>
              {!companyName && customer.company ? `${customer.company} - ${customer.name}` : customer.name}
            </option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Request date
          <input className="input" type="date" required value={requestedOn} onChange={(event) => setRequestedOn(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">
          Assigned employee
          <select className="select min-w-0" required value={assigneeId} onChange={(event) => setAssignee(event.target.value)}>
            <option value="">Select employee</option>
            {choices.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}</option>)}
          </select>
        </label>
      </fieldset>

      <div className="space-y-3">
        {lines.map((line, index) => {
          const lot = productChoices.find((product) => product.id === line.productId)?.lotNumber;
          return <fieldset key={line.key} className="rounded-xl border border-line bg-paper/40 p-3" disabled={busy}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-ink">Product {index + 1}</span>
              {lines.length > 1 && <button type="button" className="icon-btn size-7 text-clay"
                aria-label={`Remove product ${index + 1}`} onClick={() => setLines((current) => current.filter((row) => row.key !== line.key))}>
                <Trash2 aria-hidden="true" className="size-3.5" />
              </button>}
            </div>
            <div className={existing ? "grid gap-2.5 sm:grid-cols-2" : "grid gap-4"}>
              <label className="grid gap-1 text-xs font-semibold">
                Sample product
                <select autoFocus={index > 0} className="select min-w-0" required value={line.productId}
                  onChange={(event) => updateLine(line.key, { productId: event.target.value, batchNumber: "" })}>
                  <option value="">Select product</option>
                  {productChoices.map((product) => <option key={product.id} value={product.id} disabled={lines.some(other => other.key !== line.key && other.productId === product.id)}>{product.name} ({product.sku})</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Quantity
                <input className="input" required maxLength={80} value={line.quantity}
                  placeholder="e.g. 100 g" onChange={(event) => updateLine(line.key, { quantity: event.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Application
                <input className="input" required maxLength={200} value={line.application}
                  placeholder="e.g. Face serum" onChange={(event) => updateLine(line.key, { application: event.target.value })} />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Batch
                <select className="select min-w-0" value={line.batchNumber}
                  disabled={!lot} onChange={(event) => updateLine(line.key, { batchNumber: event.target.value })}>
                  <option value="">{!line.productId ? "Select a product first" : lot ? "Select batch" : "No batch on file"}</option>
                  {lot && <option value={lot}>{lot}</option>}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold sm:col-span-full">
                What we discussed about this product
                <textarea className="textarea" rows={2} maxLength={4000} value={line.discussion}
                  placeholder="Notes from the customer discussion for this product"
                  onChange={(event) => updateLine(line.key, { discussion: event.target.value })} />
              </label>
            </div>
          </fieldset>;
        })}
      </div>

  </>;
  return <SampleRequestDrawer related={related} busy={busy} error={error} onSubmit={submit}
    disabled={(!existing && !customers.length) || !productChoices.length || !customerId || !assigneeId || !lines.some(line => line.productId)}
    addingProducts={!!existing} allowAnother={!existing && allowAnother} onClose={onClose}>
    {existing ? <div className="space-y-1">
      <h3 className="text-lg font-semibold">{existing.customerName}</h3>
      <p className="text-sm text-muted">{existing.contactPerson} / {existing.assigneeName} / {existing.requestedOn}</p>
    </div> : <>
      <h3 className="text-lg font-semibold">Associate sample request with</h3>
      {companyName && <p className="text-sm text-muted">{companyName}</p>}
    </>}
    {fields}
    {addProduct}
  </SampleRequestDrawer>;
}
