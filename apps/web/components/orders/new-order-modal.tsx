"use client";

import { useState } from "react";
import Link from "next/link";
import type { Order, PaymentMethod } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { quoteMoney, quoteTotals, quotesPath, useQuotes } from "@/components/quotes/quotes";

const paymentMethods: Array<{ id: PaymentMethod; label: string }> = [
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "bank-transfer", label: "Bank transfer" },
  { id: "cash", label: "Cash" },
  { id: "cod", label: "Cash on delivery" },
];

export function NewOrderModal({ onClose, onCreated, initialCustomerId, customerIds, related }: {
  customerIds?: string[]; related?: import("@/components/ui/modal").RelatedRow[];
  onClose: () => void; onCreated: (order: Order) => void; initialCustomerId?: string;
}) {
  const { data, error, retry } = useQuotes();
  const { state, addOrder, hydrated } = useCrm();
  const { toast } = useToast();
  const [selected, setSelected] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const linked = new Set(state.orders.map(order => order.quoteId));
  const available = data?.rows.filter(row => row.customerId && (!customerIds || customerIds.includes(row.customerId)) && (!initialCustomerId || row.customerId === initialCustomerId)
    && !linked.has(row.id) && row.currency === "INR" && row.status !== "Rejected" && row.lines.length
    && row.lines.every(line => line.productId && Number(line.quantity) > 0 && line.unitPrice.trim())) ?? [];
  const quote = available.find(row => row.id === selected) ?? (related && available.length === 1 ? available[0] : undefined);
  const close = () => { if (!saving) onClose(); };

  async function submit() {
    if (!quote?.customerId || saving) return;
    setSaving(true);
    setFailure("");
    try {
      const order = await addOrder({
        quoteId: quote.id, customerId: quote.customerId, paymentMethod: method, note, status: "pending",
        discount: Math.round(quoteTotals(quote.lines).discount / 100),
        items: quote.lines.map(line => ({ productId: line.productId!, quantity: Number(line.quantity) })),
      });
      toast({ title: "Pending order created", description: order.number });
      onCreated(order);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not create the order.");
    } finally {
      setSaving(false);
    }
  }

  return <Modal open related={related} busy={saving} onClose={close} title="New Sales Order"
    description="Choose a quotation to reserve stock and create a pending order."
    footer={<>
      <button className="btn-secondary" disabled={saving} onClick={close}>Cancel</button>
      <button className="btn-primary" disabled={!hydrated || !quote || saving} onClick={submit}>{saving ? "Saving..." : "Create pending order"}</button>
    </>}>
    {error ? <p role="alert">{error} <button onClick={retry} className="btn-secondary">Retry</button></p>
      : !data || !hydrated ? <p role="status">Loading quotations...</p>
      : !available.length ? <div className="space-y-3">
        <p>No unused INR quotations available for this selection.</p>
        <Link className="btn-secondary" href={quotesPath}>View quotations</Link>
      </div> : <fieldset disabled={saving} className="grid gap-4 text-sm">
        <label>Quotation<select className="select mt-1 w-full" value={quote?.id ?? ""} onChange={e => { setSelected(e.target.value); setFailure(""); }}>
          <option value="">Select quotation</option>
          {available.map(row => <option key={row.id} value={row.id}>{row.number} / {row.customer} / {row.status}</option>)}
        </select></label>
        {quote && <div className="space-y-2 rounded-xl bg-paper p-4">
          <p className="font-semibold">{quote.customer}</p>
          {quote.lines.map(line => <p key={line.id}>{line.product} &times; {line.quantity}</p>)}
          <p className="font-semibold">Order total {quoteMoney(Math.round(quoteTotals(quote.lines).total / 100) * 100, quote.currency)}</p>
          <p className="text-xs text-muted">Includes quoted tax and discounts, rounded to whole rupees.</p>
        </div>}
        <label>Payment method<select className="select mt-1 w-full" value={method} onChange={e => setMethod(e.target.value as PaymentMethod)}>
          {paymentMethods.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        <label>Note<textarea className="textarea mt-1 w-full" value={note} onChange={e => setNote(e.target.value)} /></label>
      </fieldset>}
    {failure && <p role="alert" className="mt-2 text-sm text-clay">{failure}</p>}
  </Modal>;
}

export function AddRelatedOrder({ orders, customerIds }: { orders: Order[]; customerIds: string[] }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-label="Add sales order" className="text-sm font-semibold text-forest" onClick={() => setOpen(true)}>+ Add</button>
    {open && <NewOrderModal customerIds={customerIds} onClose={() => setOpen(false)} onCreated={() => setOpen(false)}
      related={orders.map(row => ({ id: row.id, name: row.number, detail: row.customerName + " \u00b7 " + row.status }))} />}
  </>;
}
