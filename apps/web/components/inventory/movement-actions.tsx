"use client";

import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2 } from "lucide-react";
import type { InventoryMovement } from "@herbal/types";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { editStockMovement, voidStockMovement } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export function MovementActions({ item, onChanged }: { item: InventoryMovement; onChanged?: () => void }) {
  const { state, user, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const [action, setAction] = useState<"edit" | "void">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  if (user?.role !== "admin") return null;
  if (item.type === "out") {
    const order = state.orders.find(({ number }) => number === item.reference);
    return order ? <AdminOrderActions order={order} compact onDeleted={onChanged} /> : <span className="text-xs text-muted">Order unavailable</span>;
  }
  if (item.voidedAt || item.createdBy === "API" || item.reference.startsWith("Reversal of movement ")) return null;

  function open(value: "edit" | "void") {
    setError("");
    setAction(value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !action) return;
    const reference = String(new FormData(event.currentTarget).get("reference") ?? "").trim();
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "void") await voidStockMovement(item.id);
      else await editStockMovement(item.id, reference);
      setAction(undefined);
      onChanged?.();
      void reloadWorkspace().catch(() => undefined);
      toast({ title: action === "void" ? "Stock movement voided" : "Movement reference updated" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this stock movement.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="flex items-center gap-1">
    <button type="button" className="icon-btn size-8" title="Edit movement reference" aria-label={`Edit movement ${item.reference}`} onClick={() => open("edit")}>
      <Pencil aria-hidden="true" className="size-3.5" />
    </button>
    <button type="button" className="icon-btn size-8 text-clay" title="Void movement" aria-label={`Void movement ${item.reference}`} onClick={() => open("void")}>
      <Trash2 aria-hidden="true" className="size-3.5" />
    </button>
    {action && createPortal(<Modal open size="sm" title={action === "void" ? "Void stock movement?" : "Edit movement reference"}
      description={item.reference} onClose={() => { if (!pending.current) setAction(undefined); }}>
      <form className="space-y-3" onSubmit={submit}>
        {action === "void" ? <p className="text-sm text-muted">This reverses the quantity and keeps the original movement in the history.</p>
          : <label className="grid gap-1 text-sm font-semibold">Reference
            <input className="input" name="reference" required minLength={2} maxLength={200} defaultValue={item.reference} disabled={busy} />
          </label>}
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAction(undefined)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : action === "void" ? "Void movement" : "Save reference"}</button>
        </div>
      </form>
    </Modal>, document.body)}
  </div>;
}
