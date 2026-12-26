"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2, Truck } from "lucide-react";
import type { Order } from "@herbal/types";
import { orderStatuses } from "@herbal/config";
import { orderStatusLabels } from "@herbal/shared";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";
import type { OrderChanges } from "@/lib/api";
import { CourierDrawer } from "./courier-drawer";

export function AdminOrderActions({ order, onDeleted, onAssignCourier, onDispatched, compact = false }: {
  order: Order; onDeleted?: () => void; onAssignCourier?: () => void; onDispatched?: () => void; compact?: boolean;
}) {
  const { user, editOrder, deleteOrder } = useCrm();
  const { toast } = useToast();
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [assigning, setAssigning] = useState(false);
  if (user?.role !== "admin") return null;
  const openCourier = onAssignCourier ?? (() => setAssigning(true));

  const paymentEditable = ["pending", "overdue"].includes(order.paymentStatus);
  const deleteRestriction = !paymentEditable
    ? "This order has payment history and must be kept."
    : !["pending", "cancelled"].includes(order.status)
      ? "Only pending or cancelled orders can be deleted."
      : null;

  const open = (nextMode: "edit" | "delete") => {
    setError("");
    setMode(nextMode);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || (mode === "delete" && deleteRestriction)) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      if (mode === "delete") {
        await deleteOrder(order.id);
        onDeleted?.();
      } else {
        const status = fields.get("status") as Order["status"];
        const paymentMethod = (fields.get("paymentMethod") ?? order.paymentMethod) as Order["paymentMethod"];
        const discount = Number(fields.get("discount"));
        const expectedDate = String(fields.get("expectedDate"));
        const note = String(fields.get("note")).trim();
        const needsCourier = status === "shipped" && order.status === "packed";
        const patch: OrderChanges = {
          ...(needsCourier || status === order.status ? {} : { status }),
          ...(paymentMethod === order.paymentMethod ? {} : { paymentMethod }),
          ...(discount === order.discount ? {} : { discount }),
          ...(expectedDate === order.expectedAt.slice(0, 10) ? {} : { expectedAt: new Date(expectedDate).toISOString() }),
          ...(note === (order.note ?? "") ? {} : { note }),
        };
        if (Object.keys(patch).length) await editOrder(order.id, patch);
        if (needsCourier) {
          setMode(null);
          openCourier();
          return;
        }
        if (status === "shipped" && order.status !== "shipped") onDispatched?.();
      }
      toast({ title: mode === "delete" ? "Order deleted" : "Order saved", description: order.number });
      setMode(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the order.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={compact ? "flex w-max items-center gap-1.5" : "flex flex-wrap gap-2"}>
      {order.status === "packed" && <button type="button" className={compact ? "icon-btn size-8" : "btn-secondary"}
        aria-label={`Assign courier for ${order.number}`} title={order.courierPartner ?? "Assign courier"} onClick={openCourier}>
        <Truck aria-hidden="true" className="size-4" /> {!compact && (order.courierPartner ? "Change courier" : "Assign courier")}
      </button>}
      <button type="button" onClick={() => open("edit")} className={compact ? "icon-btn size-8" : "btn-secondary"}
        aria-label={`Edit ${order.number}`} title={compact ? "Edit order" : undefined}>
        <Pencil className="size-3.5" /> {compact ? null : "Edit"}
      </button>
      <button type="button" onClick={() => open("delete")} className={compact ? "icon-btn size-8 text-clay" : "btn-ghost text-clay"}
        aria-label={`Delete ${order.number}`} title={compact ? "Delete order" : undefined}>
        <Trash2 className="size-3.5" /> {compact ? null : "Delete"}
      </button>
      {mode ? createPortal(
        <Modal open size="sm" title={mode === "delete" ? (deleteRestriction ? "Order cannot be deleted" : "Delete order?") : "Edit order"}
          description={order.number} onClose={() => { if (!saving) setMode(null); }}>
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            {mode === "delete" ? (
              <p className="text-sm text-muted">
                {deleteRestriction ?? (order.status === "pending"
                  ? "This removes the order and returns its items to inventory."
                  : "This permanently removes the cancelled order.")}
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold">
                    Status
                    <select name="status" className="select mt-1 w-full capitalize" defaultValue={order.status}>
                      {orderStatuses.map((status) => (
                        <option key={status} value={status} disabled={
                          status !== order.status && orderStatuses[orderStatuses.findIndex(value => value === order.status) + 1] !== status
                        }>{orderStatusLabels[status]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Payment method
                    <select name="paymentMethod" className="select mt-1 w-full" defaultValue={order.paymentMethod} disabled={!paymentEditable}>
                      <option value="upi">UPI</option><option value="card">Card</option>
                      <option value="bank-transfer">Bank transfer</option><option value="cash">Cash</option>
                      <option value="cod">Cash on delivery</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Expected date
                    <input name="expectedDate" type="date" required className="input mt-1 w-full" defaultValue={order.expectedAt.slice(0, 10)} />
                  </label>
                  <label className="block text-xs font-semibold">
                    Discount (₹)
                    <input name="discount" type="number" min={0} max={order.subtotal + order.tax + order.shipping}
                      required readOnly={!paymentEditable || !!order.quoteId} className="input mt-1 w-full" defaultValue={order.discount} />
                  </label>
                </div>
                <label className="block text-xs font-semibold">
                  Note
                  <textarea name="note" className="textarea mt-1 w-full" defaultValue={order.note} />
                </label>
              </>
            )}
            {error ? <p role="alert" className="text-sm text-clay">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => setMode(null)}>
                {mode === "delete" && deleteRestriction ? "Close" : "Cancel"}
              </button>
              {mode !== "delete" || !deleteRestriction ? (
                <button type="submit" className={mode === "delete" ? "btn-secondary text-clay" : "btn-primary"} disabled={saving}>
                  {saving ? (mode === "delete" ? "Deleting…" : "Saving…") : mode === "delete" ? "Delete order" : "Save changes"}
                </button>
              ) : null}
            </div>
          </form>
        </Modal>,
        document.body,
      ) : null}
      {assigning && <CourierDrawer order={order} onClose={() => setAssigning(false)} />}
    </div>
  );
}
