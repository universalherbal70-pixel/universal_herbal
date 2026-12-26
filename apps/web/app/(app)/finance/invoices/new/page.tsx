"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Copy } from "lucide-react";
import { Suspense, useRef, useState, type FormEvent } from "react";
import type { BusinessAddress, InvoiceStatus } from "@herbal/types";
import { emptyInvoiceRow, hasInvoiceRowData, InvoiceLines, invoiceRowInput } from "@/components/inventory/invoice-lines";
import { useToast } from "@/components/ui/toast";
import { createInvoice } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const invoicesPath = "/finance/invoices/saved";
const addressFields = [
  { key: "country", label: "Country / Region", maxLength: 100 },
  { key: "building", label: "Flat / House / Building", maxLength: 160 },
  { key: "line1", label: "Street address", maxLength: 240 },
  { key: "city", label: "City", maxLength: 100 },
  { key: "state", label: "State / Province", maxLength: 100 },
  { key: "postalCode", label: "ZIP / Postal code", maxLength: 24 },
] as const;
type AddressFields = Partial<Record<keyof BusinessAddress, string>>;

function toAddress(fields: AddressFields): BusinessAddress {
  const address: BusinessAddress = {};
  for (const { key } of addressFields) {
    const value = fields[key]?.trim();
    if (value) address[key] = value;
  }
  if (fields.latitude) address.latitude = Number(fields.latitude);
  if (fields.longitude) address.longitude = Number(fields.longitude);
  return address;
}

function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function CreateInvoicePage() {
  return <Suspense><InvoiceSource /></Suspense>;
}

function InvoiceSource() {
  const id = useSearchParams().get("orderId");
  const { state, hydrated } = useCrm();
  if (id && !hydrated) return <p>Loading order...</p>;
  const order = state.orders.find(row => row.id === id);
  if (id && !order) return <p>Order unavailable. Return to Sales Orders and try again.</p>;
  return <InvoiceForm key={id} order={order} />;
}

function InvoiceForm({ order }: { order?: import("@herbal/types").Order }) {

  const { state, user, hydrated } = useCrm();
  const router = useRouter();
  const { toast } = useToast();
  const active = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [billing, setBilling] = useState<AddressFields>({});
  const [shipping, setShipping] = useState<AddressFields>({});
  const [invoiceDate, setInvoiceDate] = useState(today);
  const customer = state.customers.find(row => row.id === order?.customerId);
  const inactiveItems = order?.items.filter(item => !state.products.some(product => product.id === item.productId && product.status === "active"));
  const [rows, setRows] = useState(() => order?.items.length ? order.items.map((item, id) => ({
    ...emptyInvoiceRow(id), productId: inactiveItems?.includes(item) ? "" : item.productId, description: item.name,
    quantity: String(item.quantity), unitPrice: String(item.unitPrice),
  })) : [emptyInvoiceRow(0)]);
  const nextRow = useRef(rows.length);
  const [adjustment, setAdjustment] = useState(() => order ? String(order.total - order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)) : "");
  const accountNames = [...new Set(state.customers.map((customer) => customer.company || customer.name))];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !hydrated || active.current) return;
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const amount = (name: string) => field(name) === "" ? undefined : Number(field(name));
    if (!field("subject") || !field("accountName")) {
      setError("Enter a subject and account name.");
      return;
    }
    active.current = true;
    setPending(true);
    setError("");
    try {
      const invoice = await createInvoice({
        subject: field("subject"),
        accountName: field("accountName"),
        invoiceDate,
        dueDate: field("dueDate") || undefined,
        contactName: field("contactName") || undefined,
        dealName: field("dealName") || undefined,
        orderId: field("orderId") || undefined,
        purchaseOrder: field("purchaseOrder") || undefined,
        status: field("status") as InvoiceStatus,
        salesCommission: amount("salesCommission"),
        exciseDuty: amount("exciseDuty"),
        billingAddress: toAddress(billing),
        shippingAddress: toAddress(shipping),
        lines: rows.filter(hasInvoiceRowData).map(invoiceRowInput),
        adjustment: adjustment === "" ? undefined : Number(adjustment),
        terms: field("terms") || undefined,
        description: field("description") || undefined,
      });
      toast({ title: "Invoice saved", description: invoice.number });
      router.replace(invoicesPath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the invoice.");
      active.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <Link href={invoicesPath} className="icon-btn shrink-0" aria-label="Back to Invoices" title="Back to Invoices">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="display text-[30px] leading-tight text-ink sm:text-[36px]">Create Invoice</h1>
      </header>
      {!hydrated && <p role="status" className="text-sm text-muted">Loading invoice details...</p>}
      <form id="create-invoice" onSubmit={save}>
        <fieldset disabled={pending || !hydrated} className="min-w-0 space-y-5">
          <section className="card p-4 sm:p-6" aria-labelledby="invoice-information">
            <h2 id="invoice-information" className="section-title mb-5">Invoice Information</h2>
            <div className="grid gap-x-10 gap-y-4 lg:grid-cols-2">
              <div className="space-y-4">
                <label className="block text-xs font-semibold">Invoice owner
                  <input className="input mt-1" value={user?.name ?? ""} readOnly />
                </label>
                <label className="block text-xs font-semibold">Subject
                  <input className="input mt-1" name="subject" defaultValue={order && "Sales order " + order.number} required maxLength={200} />
                </label>
                <label className="block text-xs font-semibold">Invoice date
                  <input className="input mt-1" type="date" required max="9999-12-31" value={invoiceDate} onChange={(event) => setInvoiceDate(event.target.value)} />
                </label>
                <label className="block text-xs font-semibold">Due date
                  <input className="input mt-1" type="date" name="dueDate" min={invoiceDate || undefined} max="9999-12-31" />
                </label>
                <label className="block text-xs font-semibold">Sales commission (₹)
                  <input className="input mt-1" type="number" min={0} max={2_147_483_647} step="0.01" name="salesCommission" />
                </label>
                <label className="block text-xs font-semibold">Account name
                  <input className="input mt-1" name="accountName" defaultValue={customer?.company || order?.customerName} list="invoice-accounts" required maxLength={200} />
                </label>
                <label className="block text-xs font-semibold">Contact name
                  <input className="input mt-1" name="contactName" defaultValue={order?.customerName} list="invoice-contacts" maxLength={200} />
                </label>
                <label className="block text-xs font-semibold">Deal name
                  <input className="input mt-1" name="dealName" maxLength={200} />
                </label>
                <datalist id="invoice-accounts">{accountNames.map((name) => <option key={name} value={name} />)}</datalist>
                <datalist id="invoice-contacts">{state.customers.map((customer) => <option key={customer.id} value={customer.name} />)}</datalist>
              </div>
              <div className="space-y-4">
                <label className="block text-xs font-semibold">Sales order
                  <select className="select mt-1" name="orderId" defaultValue={order?.id ?? ""}>
                    <option value="">Select a sales order</option>
                    {state.orders.map((order) => <option key={order.id} value={order.id}>{order.number} · {order.customerName}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold">Purchase order
                  <input className="input mt-1" name="purchaseOrder" maxLength={200} />
                </label>
                <label className="block text-xs font-semibold">Excise duty (₹)
                  <input className="input mt-1" type="number" min={0} max={2_147_483_647} step="0.01" name="exciseDuty" />
                </label>
                <label className="block text-xs font-semibold">Status
                  <select className="select mt-1" name="status" defaultValue="created">
                    <option value="created">Created</option><option value="draft">Draft</option>
                    <option value="sent">Sent</option><option value="paid">Paid</option><option value="cancelled">Cancelled</option>
                  </select>
                </label>
              </div>
            </div>
          </section>
          <section className="card p-4 sm:p-6" aria-labelledby="invoice-addresses">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="invoice-addresses" className="section-title">Address Information</h2>
              <button type="button" className="btn-secondary" onClick={() => setShipping({ ...billing })}>
                <Copy className="size-3.5" /> Copy billing to shipping
              </button>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <AddressSection label="Billing Address" fields={billing} onChange={setBilling} />
              <AddressSection label="Shipping Address" fields={shipping} onChange={setShipping} />
            </div>
          </section>
          {!!inactiveItems?.length && <p className="text-sm text-amber-800">
            Only active products can be invoiced. Check the product selection for {inactiveItems.map(item => item.name).join(", ")} before saving.
          </p>}
          <InvoiceLines products={state.products.filter((product) => product.status === "active")} rows={rows} onChange={setRows}
            onAdd={() => {
              const row = emptyInvoiceRow(nextRow.current++);
              setRows((current) => [...current, row]);
            }}
            adjustment={adjustment} onAdjustment={setAdjustment} />
          <section className="card space-y-5 p-4 sm:p-6" aria-label="Invoice terms and description">
            <label className="block">
              <span className="section-title">Terms and Conditions</span>
              <textarea className="input mt-2" name="terms" rows={3} maxLength={5000} />
            </label>
            <label className="block">
              <span className="section-title">Description</span>
              <textarea className="input mt-2" name="description" rows={3} maxLength={5000} />
            </label>
          </section>
        </fieldset>
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          {error && <p role="alert" className="mr-auto text-sm text-rose">{error}</p>}
          <button type="submit" className="btn-primary" disabled={pending || !user || !hydrated}>
            {pending ? "Creating…" : "Create Invoice"}
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}

function AddressSection({ label, fields, onChange }: {
  label: string;
  fields: AddressFields;
  onChange: (fields: AddressFields) => void;
}) {
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-4">
      <legend className="px-2 text-sm font-bold text-forest">{label}</legend>
      {addressFields.map(({ key, label: fieldLabel, maxLength }) => (
        <label key={key} className="block text-xs font-semibold">{fieldLabel}
          <input className="input mt-1" value={fields[key] ?? ""} maxLength={maxLength}
            onChange={(event) => onChange({ ...fields, [key]: event.target.value })} />
        </label>
      ))}
      <div className="grid grid-cols-2 gap-3">
        {([{ key: "latitude", label: "Latitude", limit: 90 }, { key: "longitude", label: "Longitude", limit: 180 }] as const).map(({ key, label: fieldLabel, limit }) => (
          <label key={key} className="text-xs font-semibold">{fieldLabel}
            <input className="input mt-1" type="number" step="any" min={-limit} max={limit} value={fields[key] ?? ""}
              onChange={(event) => onChange({ ...fields, [key]: event.target.value })} />
          </label>
        ))}
      </div>
      <div className="flex justify-end">
        <button type="button" className="btn-secondary" onClick={() => onChange({})}>Clear all</button>
      </div>
    </fieldset>
  );
}
