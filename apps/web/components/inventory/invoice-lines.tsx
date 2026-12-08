"use client";

import { ArrowUp, Plus, Trash2 } from "lucide-react";
import type { InvoiceLineInput, InvoiceOptions } from "@herbal/types";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const maxAmount = 2_147_483_647;
const cents = (value: number) => Math.round(value * 100);

export type InvoiceRowDraft = {
  id: number;
  productId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  tax: string;
};

export const emptyInvoiceRow = (id: number): InvoiceRowDraft =>
  ({ id, productId: "", description: "", quantity: "", unitPrice: "", discount: "", tax: "" });

export function invoiceRowInput(row: InvoiceRowDraft): InvoiceLineInput {
  return {
    productId: row.productId,
    description: row.description.trim() || undefined,
    quantity: Number(row.quantity),
    unitPrice: Number(row.unitPrice),
    discount: Number(row.discount),
    tax: Number(row.tax),
  };
}

export function hasInvoiceRowData(row: InvoiceRowDraft) {
  return Boolean(row.productId || row.description.trim() || row.quantity || row.unitPrice || row.discount || row.tax);
}

export function InvoiceTotals({ lines, adjustment = 0, onAdjustment }: {
  lines: InvoiceLineInput[];
  adjustment?: number | string;
  onAdjustment?: (value: string) => void;
}) {
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * cents(line.unitPrice), 0);
  const discount = lines.reduce((sum, line) => sum + cents(line.discount), 0);
  const tax = lines.reduce((sum, line) => sum + cents(line.tax), 0);
  const delta = cents(Number(adjustment));
  return (
    <dl className="w-full max-w-sm divide-y divide-line overflow-hidden rounded-xl border border-line">
      {([
        ["Subtotal", subtotal],
        ["Discount", discount],
        ["Tax", tax],
        ["Adjustment", delta],
        ["Grand total", subtotal - discount + tax + delta],
      ] as const).map(([label, value]) => (
        <div key={label} className="grid grid-cols-2 items-center gap-3 px-4 py-3 text-sm last:bg-mint/30 last:font-bold">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="text-right tabular">
            {label === "Adjustment" && onAdjustment ? (
              <input aria-label="Adjustment in rupees" type="number" step="0.01" min={-maxAmount} max={maxAmount}
                className="input text-right" value={adjustment} onChange={(event) => onAdjustment(event.target.value)} />
            ) : money.format(value / 100)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function InvoiceLines({ products, rows, onChange, onAdd, adjustment, onAdjustment }: {
  products: InvoiceOptions["products"];
  rows: InvoiceRowDraft[];
  onChange: (rows: InvoiceRowDraft[]) => void;
  onAdd: () => void;
  adjustment: string;
  onAdjustment: (value: string) => void;
}) {
  const patch = (id: number, update: Partial<InvoiceRowDraft>) =>
    onChange(rows.map((row) => row.id === id ? { ...row, ...update } : row));

  return (
    <section className="card min-w-0 p-4 sm:p-6" aria-labelledby="invoice-products">
      <h2 id="invoice-products" className="section-title mb-4 scroll-mt-24">Products</h2>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="data-table min-w-[920px] [&_td]:align-top">
          <thead><tr>
            <th scope="col">S. No.</th><th scope="col" className="w-1/3">Product name</th>
            <th scope="col">Quantity</th><th scope="col">List price (₹)</th><th scope="col">Amount (₹)</th>
            <th scope="col">Discount (₹)</th><th scope="col">Tax (₹)</th><th scope="col"><span className="sr-only">Row actions</span></th>
          </tr></thead>
          <tbody>{rows.map((row, index) => {
            const required = hasInvoiceRowData(row);
            const amount = Number(row.quantity) * cents(Number(row.unitPrice));
            const rowLabel = `row ${index + 1}`;
            return <tr key={row.id}>
              <td className="tabular">{index + 1}</td>
              <td className="space-y-2">
                <select aria-label={`Product in ${rowLabel}`} required={required} className="select" value={row.productId}
                  onChange={(event) => {
                    const product = products.find(({ id }) => id === event.target.value);
                    patch(row.id, product
                      ? { productId: product.id, unitPrice: String(product.price), quantity: row.quantity || "1" }
                      : { productId: "" });
                  }}>
                  <option value="">Select product</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
                </select>
                <textarea aria-label={`Description in ${rowLabel}`} placeholder="Description" className="input" rows={2} maxLength={1000}
                  value={row.description} onChange={(event) => patch(row.id, { description: event.target.value })} />
              </td>
              <td><input aria-label={`Quantity in ${rowLabel}`} className="input min-w-20" type="number" min={1} max={1_000_000} step={1}
                required={required} value={row.quantity} onChange={(event) => patch(row.id, { quantity: event.target.value })} /></td>
              <td><input aria-label={`List price in ${rowLabel}`} className="input min-w-24" type="number" min={0} max={maxAmount} step="0.01"
                required={required} value={row.unitPrice} onChange={(event) => patch(row.id, { unitPrice: event.target.value })} /></td>
              <td className="whitespace-nowrap font-semibold tabular">{money.format(amount / 100)}</td>
              <td><input aria-label={`Discount in ${rowLabel}`} className="input min-w-24" type="number" min={0} max={Math.min(amount / 100, maxAmount)} step="0.01"
                placeholder="0" value={row.discount} onChange={(event) => patch(row.id, { discount: event.target.value })} /></td>
              <td><input aria-label={`Tax in ${rowLabel}`} className="input min-w-24" type="number" min={0} max={maxAmount} step="0.01"
                placeholder="0" value={row.tax} onChange={(event) => patch(row.id, { tax: event.target.value })} /></td>
              <td><button type="button" className="icon-btn" aria-label={`Remove ${rowLabel}`}
                onClick={() => onChange(rows.length === 1 ? [emptyInvoiceRow(row.id)] : rows.filter((item) => item.id !== row.id))}>
                <Trash2 className="size-4" />
              </button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-secondary" onClick={onAdd} disabled={rows.length >= 50}><Plus className="size-3.5" /> Add row</button>
          {rows.length > 1 && <a href="#invoice-products" className="inline-flex items-center gap-1 text-xs font-semibold text-forest hover:underline">
            <ArrowUp className="size-3.5" /> Go to top of the list
          </a>}
        </div>
        <InvoiceTotals lines={rows.map(invoiceRowInput)} adjustment={adjustment} onAdjustment={onAdjustment} />
      </div>
    </section>
  );
}
