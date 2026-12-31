import { AddOrderItems } from "./add-order-items";
import { currency, formatDateTime } from "@herbal/shared";
import type { Order } from "@herbal/types";
import { CircleX, Package, Tag } from "lucide-react";
import { ShipmentTimeline, SummaryCard } from "@/components/ui/shipment-timeline";

const stages = { pending: 0, confirmed: 1, packed: 2, shipped: 3, delivered: 4 };

export function OrderSummary({ order }: { order: Order }) {
  const totals = [
    ["Subtotal amount", currency(order.subtotal)],
    ["Discount", order.discount ? "−" + currency(order.discount) : currency(0)],
    ["Tax", currency(order.tax)],
    ["Shipping", order.shipping ? currency(order.shipping) : "Free"],
  ];
  return <>
    <SummaryCard title={<>Line items <span className="rounded-full bg-mint px-2.5 py-1 text-xs text-forest">{order.items.length}</span></>} action={<AddOrderItems order={order} />}>
      {order.items.length ? <ul className="max-h-80 divide-y divide-line overflow-y-auto">
        {order.items.map((item, index) => <li key={item.productId + "-" + index} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <span className="rounded-xl bg-indigo-50 p-2 text-indigo-700"><Package size={18} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{item.name}</p>
            <p className="text-xs text-muted">{item.sku}</p>
            <div className="mt-2 flex flex-wrap justify-between gap-1 tabular-nums">
              <span className="text-muted">{item.quantity} × {currency(item.unitPrice)}</span>
              <strong>{currency(item.quantity * item.unitPrice)}</strong>
            </div>
          </div>
        </li>)}
      </ul> : <p className="text-muted">No line items on this order.</p>}
    </SummaryCard>
    <SummaryCard title="Order total">
      <dl className="space-y-3 tabular-nums">
        {totals.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2">
          <dt className="text-muted">{label}</dt><dd className="font-medium">{value}</dd>
        </div>)}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mint p-3 font-semibold text-forest">
          <dt>Total amount</dt><dd className="text-lg">{currency(order.total)}</dd>
        </div>
      </dl>
    </SummaryCard>
    <SummaryCard title="Discount codes">
      <div className="flex items-center gap-3">
        <span className="rounded-xl bg-violet-50 p-2 text-violet-700"><Tag size={18} aria-hidden="true" /></span>
        {order.discount > 0 ? <div>
          <p className="font-semibold text-forest">{currency(order.discount)} saved</p>
          <p className="text-xs text-muted">No discount code recorded</p>
        </div> : <p className="text-muted">No discount applied</p>}
      </div>
    </SummaryCard>
    <SummaryCard title="Shipment details">
      {order.status === "cancelled" ?
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 font-semibold text-rose-800">
          <CircleX size={18} aria-hidden="true" /> Order cancelled
        </p> :
        <ShipmentTimeline current={stages[order.status]} firstLabel="Order placed"
          received="Sales order received" confirmed="Order confirmed for packing"
          courier={order.courierPartner} createdAt={order.createdAt} formatDate={formatDateTime} />}
    </SummaryCard>
  </>;
}
