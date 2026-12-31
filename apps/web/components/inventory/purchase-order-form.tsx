"use client";

import { ApiSelect, ApiOptions } from "@/components/ui/api-options";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { currency } from "@herbal/shared";
import type { Product, PurchaseOrder, PurchaseOrderAddress, PurchaseOrderStatus } from "@herbal/types";
import { createPurchaseOrder, updatePurchaseOrder } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";

interface Line {
  id: number;
  productId: string;
  quantity: string;
  unitCost: string;
  description: string;
}

const newLine = (id: number): Line => ({ id, productId: "", quantity: "1", unitCost: "", description: "" });
const addressFields = [
  ["country", "Country / Region"], ["building", "Building / Flat"], ["street", "Street address"],
  ["city", "City"], ["region", "State / Province"], ["postalCode", "Postal code"],
] as const;
const input = "input min-w-0 rounded-lg";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid items-center gap-1.5 text-sm font-medium text-ink-soft sm:grid-cols-[minmax(7rem,0.6fr)_minmax(0,1fr)] sm:gap-4 sm:[&>span]:text-right">
    <span>{label}</span>{children}
  </label>;
}

function AddressFields({ prefix, address }: { prefix: string; address?: PurchaseOrderAddress }) {
  const [values, setValues] = useState<PurchaseOrderAddress>(address ?? {});
  return <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-4">
    <legend className="px-2 text-sm font-semibold text-ink">{prefix === "billing" ? "Billing address" : "Shipping address"}</legend>
    {addressFields.map(([key, label]) => (
      <Field key={key} label={label}>
        <input name={prefix + key} className={input} maxLength={200} value={values[key] ?? ""} onChange={(event) => setValues({ ...values, [key]: event.target.value })} />
      </Field>
    ))}
    <div className="grid items-center gap-1.5 text-sm text-ink-soft sm:grid-cols-[minmax(7rem,0.6fr)_minmax(0,1fr)] sm:gap-4">
      <span className="sm:text-right">Coordinates</span>
      <div className="grid min-w-0 grid-cols-2 gap-2">
        {(["latitude", "longitude"] as const).map((key) => (
          <input key={key} type="number" step="any" min={key === "latitude" ? -90 : -180} max={key === "latitude" ? 90 : 180}
            name={prefix + key} aria-label={prefix + " " + key} placeholder={key === "latitude" ? "Latitude" : "Longitude"}
            className={input} value={values[key] ?? ""} onChange={(event) => {
              const { valueAsNumber } = event.target;
              setValues({ ...values, [key]: Number.isNaN(valueAsNumber) ? undefined : valueAsNumber });
            }} />
        ))}
      </div>
    </div>
    <div className="text-right">
      <button type="button" className="text-sm font-semibold text-forest hover:underline" onClick={() => setValues({})}>Clear address</button>
    </div>
  </fieldset>;
}

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function PurchaseOrderForm({ products, order, owner, embedded = false, workflow = false, onClose, onSaved }: {
  products: Product[];
  order?: PurchaseOrder;
  owner?: string;
  embedded?: boolean;
  workflow?: boolean;
  onClose: () => void;
  onSaved: (order: PurchaseOrder) => void;
}) {
  const nextLine = useRef(order?.items.length || 1);
  const saving = useRef(false);
  const [lines, setLines] = useState(() => order?.items.length ? order.items.map((item, id) => ({
    id, productId: item.productId, quantity: String(item.quantity), unitCost: String(item.unitCost), description: item.description ?? "",
  })) : [newLine(0)]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const details = order?.details;
  const [adjustment, setAdjustment] = useState(details?.adjustment?.toString() ?? "");
  const subtotal = lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unitCost), 0);
  const total = subtotal + Number(adjustment);

  function changeLine(id: number, changes: Partial<Line>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...changes } : line));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    const read = (name: string) => String(data.get(name) ?? "").trim() || undefined;
    const number = (name: string) => read(name) === undefined ? undefined : Number(read(name));
    function address(prefix: string): PurchaseOrderAddress {
      return {
        country: read(prefix + "country"), building: read(prefix + "building"), street: read(prefix + "street"),
        city: read(prefix + "city"), region: read(prefix + "region"), postalCode: read(prefix + "postalCode"),
        latitude: number(prefix + "latitude"), longitude: number(prefix + "longitude"),
      };
    }
    const supplier = read("supplier");
    const subject = read("subject");
    if (!supplier || !subject) {
      setError("Enter a subject and vendor name.");
      return;
    }
    if (total < 0 || total > 2_147_483_647) {
      setError("Enter an adjustment that keeps the grand total within the allowed range.");
      return;
    }
    saving.current = true;
    setPending(true);
    setError("");
    try {
      const draft = {
        supplier,
        status: (read("status") ?? order?.status ?? "draft") as PurchaseOrderStatus,
        expectedOn: read("expectedOn"),
        notes: read("notes"),
        details: {
          owner: read("owner"), subject, requisitionNumber: read("requisitionNumber"), trackingNumber: read("trackingNumber"),
          contact: read("contact"), orderDate: read("orderDate"), carrier: read("carrier"), exciseDuty: number("exciseDuty"),
          salesCommission: number("salesCommission"), adjustment: number("adjustment"),
          billingAddress: address("billing"), shippingAddress: address("shipping"),
        },
        items: lines.map(({ productId, quantity, unitCost, description }) => ({
          productId, quantity: Number(quantity), unitCost: Number(unitCost), description: description.trim() || undefined,
        })),
      };
      const saved = order ? await updatePurchaseOrder(order.id, draft) : await createPurchaseOrder(draft);
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the purchase order.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-start gap-3">
        <button type="button" aria-label="Back to Purchase Orders" className="icon-btn mt-0.5 shrink-0" onClick={onClose} disabled={pending}>
          <ArrowLeft aria-hidden="true" className="size-4" />
        </button>
        <PageHeader eyebrow="Inventory / Orders" title={order ? "Edit Purchase Order" : "Create Purchase Order"} titleAs={embedded ? "h2" : "h1"} />
      </div>
      {order?.sourceQuotation && <p className="rounded-xl border border-line bg-surface p-3 text-sm text-ink-soft">
        Source quotation SQ-{String(order.sourceQuotation.number).padStart(4, "0")}
        {order.quotedAmountCents != null && <> · Quoted {currency(order.quotedAmountCents / 100)}</>}
        {!order.items.length && <> · Add the agreed products, quantities, and unit costs before ordering.</>}
      </p>}
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
          <h2 className="section-title mb-5">Purchase Order Information</h2>
          <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
            <Field label="Purchase order owner"><input name="owner" className={input} maxLength={200} defaultValue={details?.owner ?? owner} /></Field>
            <Field label="PO number"><input className={input} readOnly value={order?.number ?? ""} placeholder="Assigned on save" /></Field>
            <Field label="Subject"><input name="subject" className={input} required maxLength={200} defaultValue={details?.subject ?? (order ? order.number : "")} /></Field>
            <Field label="Vendor name"><input name="supplier" className={input} required maxLength={200} defaultValue={order?.supplier} readOnly={Boolean(order?.sourceQuotation)} /></Field>
            <Field label="Requisition number"><input name="requisitionNumber" className={input} maxLength={200} defaultValue={details?.requisitionNumber} /></Field>
            <Field label="Tracking number"><input name="trackingNumber" className={input} maxLength={200} defaultValue={details?.trackingNumber} /></Field>
            <Field label="Contact name"><input name="contact" className={input} maxLength={200} defaultValue={details?.contact} /></Field>
            <Field label="PO date"><input name="orderDate" type="date" max="9999-12-31" className={input} defaultValue={details?.orderDate ?? order?.createdAt.slice(0, 10) ?? localDate()} /></Field>
            <Field label="Due date"><input name="expectedOn" type="date" max="9999-12-31" className={input} defaultValue={order?.expectedOn ?? ""} /></Field>
            <Field label="Carrier"><input name="carrier" className={input} maxLength={200} defaultValue={details?.carrier} /></Field>
            <Field label="Excise duty (INR)"><input name="exciseDuty" type="number" min={0} max={2_147_483_647} step="0.01" className={input} defaultValue={details?.exciseDuty} /></Field>
            <Field label="Sales commission (INR)"><input name="salesCommission" type="number" min={0} max={2_147_483_647} step="0.01" className={input} defaultValue={details?.salesCommission} /></Field>
            {!workflow && <Field label="Status">
              <ApiSelect name="status" className="select rounded-lg" defaultValue={order?.status ?? "draft"}>
                <ApiOptions group="purchaseStatus" />
              </ApiSelect>
            </Field>}
          </div>
        </section>

        <section className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-6 xl:grid-cols-2">
          <AddressFields prefix="billing" address={details?.billingAddress} />
          <AddressFields prefix="shipping" address={details?.shippingAddress} />
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
          <h2 className="section-title">Products</h2>
          {products.length === 0 && <p className="text-sm text-muted">Add an active product to the catalogue to create a purchase order.</p>}
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="data-table min-w-[780px]">
              <thead><tr><th>No.</th><th className="w-[38%]">Product name</th><th>Quantity</th><th>Unit cost (INR)</th><th>Amount</th><th>Discount</th><th>Tax</th><th>Actions</th></tr></thead>
              <tbody>{lines.map((line, index) => (
                <tr key={line.id} className="align-top">
                  <td>{index + 1}</td>
                  <td>
                    <select required aria-label={`Product for row ${index + 1}`} value={line.productId} className="select rounded-lg" onChange={(event) => {
                      const product = products.find((item) => item.id === event.target.value);
                      changeLine(line.id, { productId: event.target.value, unitCost: product ? String(product.cost) : "" });
                    }}>
                      <option value="">Select product</option>
                      {line.productId && !products.some(({ id }) => id === line.productId) && <option value={line.productId}>Previously selected product</option>}
                      {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
                    </select>
                    <textarea className={input + " mt-2"} rows={2} maxLength={1000} value={line.description} placeholder="Description" aria-label={`Description for row ${index + 1}`}
                      onChange={(event) => changeLine(line.id, { description: event.target.value })} />
                  </td>
                  <td><input type="number" required min={1} max={1_000_000} step={1} className={input} value={line.quantity}
                    aria-label={`Quantity for row ${index + 1}`} onChange={(event) => changeLine(line.id, { quantity: event.target.value })} /></td>
                  <td><input type="number" required min={0} max={2_147_483_647} step={1} className={input} value={line.unitCost}
                    aria-label={`Unit cost for row ${index + 1}`} onChange={(event) => changeLine(line.id, { unitCost: event.target.value })} /></td>
                  <td className="tabular-nums">{currency(Number(line.quantity) * Number(line.unitCost))}</td>
                  <td>{currency(0)}</td><td>{currency(0)}</td>
                  <td><button type="button" aria-label={`Remove item ${index + 1}`} className="icon-btn" disabled={lines.length === 1}
                    onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))}><Trash2 className="size-4" /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-[1fr_minmax(16rem,22rem)]">
            <div><button type="button" className="btn-secondary" disabled={lines.length >= 50 || !products.length} onClick={() => {
              const line = newLine(nextLine.current++);
              setLines((current) => [...current, line]);
            }}><Plus className="size-4" /> Add row</button></div>
            <div className="divide-y divide-line rounded-xl border border-line bg-paper/40 text-sm">
              {[["Subtotal", subtotal], ["Discount", 0], ["Tax", 0]].map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-3 px-4 py-3"><span>{label}</span><span className="tabular-nums">{currency(Number(amount))}</span></div>
              ))}
              <label className="flex items-center justify-between gap-3 px-4 py-2">
                <span>Adjustment (INR)</span>
                <input name="adjustment" type="number" step={1} min={-2_147_483_647} max={2_147_483_647}
                  className={input + " max-w-32 text-right"} value={adjustment} onChange={(event) => setAdjustment(event.target.value)} />
              </label>
              <div className="flex justify-between gap-3 px-4 py-3 font-bold"><span>Grand total</span><output className="tabular-nums">{currency(total)}</output></div>
            </div>
          </div>
          <label className="block text-sm font-medium">Notes
            <textarea name="notes" className={input + " mt-1"} rows={3} maxLength={2000} defaultValue={order?.notes ?? ""} />
          </label>
        </section>
      </fieldset>
      {error && <p role="alert" className="rounded-xl border border-line bg-surface p-3 text-sm font-semibold text-clay">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="submit" className={workflow ? "btn-secondary" : "btn-primary"} disabled={pending || !products.length}>
          {pending ? "Saving..." : order ? "Save Changes" : "Create Purchase Order"}
        </button>
        {workflow && <button type="submit" name="status" value="ordered" className="btn-primary" disabled={pending || !products.length}>
          Send for approval
        </button>}
      </div>
    </form>
  );
}
