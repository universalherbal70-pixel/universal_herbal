import { hasAdminAccess } from "@herbal/types";
import { useState } from "react";
import { PipelineBoard } from "@/components/ui/pipeline-board";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import Link from "next/link";
import { GripVertical, CalendarDays, CalendarPlus, Wallet } from "lucide-react";
import { currency, formatDate, orderStatusLabels } from "@herbal/shared";
import type { Order, OrderStatus } from "@herbal/types";

const lanes = [
  { id: "pending", label: "Open", accent: "#2563eb" },
  { id: "confirmed", label: "Processed", accent: "#0f766e" },
  { id: "packed", label: "Packed", accent: "#d97706" },
  { id: "shipped", label: "Shipped", accent: "#be185d" },
  { id: "delivered", label: "Delivered", accent: "#15803d" },
  { id: "cancelled", label: "Cancelled", accent: "#9f1239" },
] as const;

const next: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: "confirmed", confirmed: "packed", packed: "shipped", shipped: "delivered",
};

export function OrderPipeline({ orders, onShip, onMoved }: {
  orders: Order[];
  onShip: (id: string) => void;
  onMoved: (stage: OrderStatus) => void;
}) {
  const { user, updateOrderStatus } = useCrm();
  const { toast } = useToast();
  const [moving, setMoving] = useState("");
  const canMove = (order: Order) => !moving && !!next[order.status] && (order.status !== "packed" || hasAdminAccess(user?.role));

  async function move(order: Order, stage: OrderStatus) {
    if (!canMove(order) || next[order.status] !== stage) return;
    if (stage === "shipped") return onShip(order.id);
    setMoving(order.id);
    try {
      if (await updateOrderStatus(order.id, stage)) {
        toast({ title: "Order marked " + orderStatusLabels[stage], description: order.number });
        onMoved(stage);
      } else toast({ title: "Could not move order", description: "Refresh the order and try again." });
    } finally {
      setMoving("");
    }
  }

  return <PipelineBoard label="Order Pipeline" itemLabel="order" stages={lanes}
    items={orders.map(order => ({ ...order, stage: order.status, value: order.total }))}
    canMove={canMove} canDrop={(order, stage) => next[order.status] === stage} onMove={move}
    renderCard={(order, draggable) => {
      const target = next[order.status];
      return <div className="rounded-2xl border border-line bg-white p-4 text-sm shadow-sm transition hover:border-emerald hover:shadow-md">
          {draggable && <GripVertical className="float-right ml-1 text-muted" size={18} aria-hidden="true" />}
          <Link draggable={false} href={"/orders/" + order.id} className="block space-y-2">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 font-semibold text-blue-700 [overflow-wrap:anywhere]">{order.name || order.customerName}</span>
              {order.status === "confirmed" && <span className="rounded-md bg-teal-50 px-2 py-1 text-xs text-teal-800">{orderStatusLabels[order.status]}</span>}
            </div>
            <p className="break-words text-xs text-muted">{order.number}{order.name && " · " + order.customerName}</p>
            <p className="flex items-center gap-2"><CalendarPlus size={15} aria-hidden="true" />Created {formatDate(order.createdAt)}</p>
            <p className="flex items-center gap-2"><CalendarDays size={15} aria-hidden="true" />Expected {formatDate(order.expectedAt)}</p>
            <p className="flex items-center gap-2 font-semibold"><Wallet size={15} aria-hidden="true" />{currency(order.total)}</p>
          </Link>
          {moving === order.id ? <p role="status" className="mt-3 text-xs text-muted">Updating...</p> :
            draggable && target && <button type="button" className="mt-3 w-full rounded-lg bg-mint px-2 py-2 text-xs font-semibold text-forest hover:bg-emerald-100"
              onClick={() => void move(order, target)}>
              {target === "shipped" ? "Assign courier" : "Move to " + lanes.find(lane => lane.id === target)?.label}
            </button>}
      </div>;
    }} />;
}
