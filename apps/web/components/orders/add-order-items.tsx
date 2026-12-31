"use client";

import { hasAdminAccess } from "@herbal/types";
import { useState } from "react";
import { currency } from "@herbal/shared";
import type { Order } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { RecordFormDrawer } from "@/components/ui/record-form-drawer";
import { useToast } from "@/components/ui/toast";
import { OrderItemFields } from "./order-item-fields";

export function AddOrderItems({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-label="Add line items" aria-haspopup="dialog"
      className="text-sm font-semibold text-forest hover:underline" onClick={() => setOpen(true)}>+ Add</button>
    {open && <LineItemDrawer order={order} close={() => setOpen(false)} />}
  </>;
}

function LineItemDrawer({ order, close }: { order: Order; close: () => void }) {
  const { user, state, editOrder } = useCrm();
  const { toast } = useToast();
  const [items, setItems] = useState([{ productId: "", quantity: 1 }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = !hasAdminAccess(user?.role) ? "Only administrators can change order items."
    : order.quoteId ? "The items on this order are fixed by its quotation."
    : !["pending", "confirmed"].includes(order.status) ? "Items can only be added before packing."
    : !["pending", "overdue"].includes(order.paymentStatus) ? "Items cannot be added after payment."
    : "";
  const products = state.products.filter(p => p.status !== "archived" && !order.items.some(row => row.productId === p.id));
  const selected = items.map(row => products.find(p => p.id === row.productId));
  const valid = !locked && items.every((row, i) => selected[i] && Number.isInteger(row.quantity) &&
    row.quantity > 0 && row.quantity <= selected[i]!.stock);
  const subtotal = items.reduce((sum, row, i) => sum + row.quantity * (selected[i]?.price ?? 0), 0);

  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      await editOrder(order.id, { addItems: items });
      toast({ title: "Line items added", description: order.number });
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add line items.");
      setBusy(false);
    }
  }

  return <RecordFormDrawer titleText="Add Line Items" existingText="Existing Line Items"
    related={order.items.map((item, i) => ({
      id: item.productId + "-" + i, name: item.name,
      detail: item.sku + " · " + item.quantity + " × " + currency(item.unitPrice) + " · " + currency(item.quantity * item.unitPrice),
    }))}
    busy={busy} disabled={!valid} error={error} submitLabel="Add items" onClose={close}
    onSubmit={event => { event.preventDefault(); void save(); }}>
    <div className="rounded-xl bg-mint p-4">
      <strong>{order.name || order.number}</strong>
      <p className="text-sm">{order.customerName} · {order.number}</p>
    </div>
    {locked ? <p>{locked}</p> : !products.some(p => p.stock > 0) ? <p>No additional products are in stock.</p> :
      <fieldset disabled={busy} className="grid gap-4">
        <OrderItemFields items={items} existing={order.items} setItems={rows => { setItems(rows); setError(""); }} />
        {items.some((row, i) => row.quantity > (selected[i]?.stock ?? Infinity)) &&
          <p role="alert" className="text-clay">Quantity exceeds available stock.</p>}
        <div className="flex justify-between gap-3 font-semibold">
          <span>New items subtotal</span><span>{currency(subtotal)}</span>
        </div>
        <p className="text-sm text-muted">Tax and shipping will be recalculated for the entire order.</p>
      </fieldset>}
  </RecordFormDrawer>;
}
