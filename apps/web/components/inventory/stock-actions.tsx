"use client";

import { hasAdminAccess } from "@herbal/types";
import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2 } from "lucide-react";
import type { Product } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

type StockProduct = Pick<Product, "id" | "name" | "stock" | "warehouse">;

export function StockActions({ product }: { product: StockProduct }) {
  const { user } = useCrm();
  const [action, setAction] = useState<"edit" | "clear">();
  if (!hasAdminAccess(user?.role)) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className="icon-btn size-8" title="Edit stock" aria-label={`Edit stock for ${product.name}`} onClick={() => setAction("edit")}>
        <Pencil aria-hidden="true" className="size-3.5" />
      </button>
      <button type="button" className="icon-btn size-8 text-clay" title="Clear on-hand stock" aria-label={`Clear on-hand stock for ${product.name}`}
        disabled={product.stock === 0} onClick={() => setAction("clear")}>
        <Trash2 aria-hidden="true" className="size-3.5" />
      </button>
      {action && createPortal(
        <StockAdjustmentDialog product={product} clearing={action === "clear"} onClose={() => setAction(undefined)} />,
        document.body,
      )}
    </div>
  );
}

export function StockAdjustmentDialog({ product, clearing = false, onClose }: {
  product: StockProduct; clearing?: boolean; onClose: () => void;
}) {
  const { setStock } = useCrm();
  const { toast } = useToast();
  const [snapshot] = useState(() => ({ quantity: product.stock, warehouse: product.warehouse }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const fields = new FormData(event.currentTarget);
    const quantity = clearing ? 0 : Number(fields.get("quantity"));
    const reference = String(fields.get("reference") ?? "").trim();
    if (reference.length < 2) {
      setError("Enter a reason or reference for the change.");
      return;
    }

    pending.current = true;
    setSaving(true);
    setError("");
    try {
      await setStock(product.id, {
        quantity,
        expectedQuantity: snapshot.quantity,
        expectedWarehouse: snapshot.warehouse,
        reference,
      });
      toast({ title: "Stock updated", description: product.name });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update stock.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <Modal open size="sm" title={clearing ? "Clear on-hand stock?" : "Adjust on-hand stock"}
    description={`${product.name} | ${snapshot.warehouse}`} onClose={() => { if (!pending.current) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset disabled={saving} className="space-y-4">
        {clearing ? <p className="text-sm text-muted">Set the on-hand quantity to zero and record an inventory adjustment.</p>
          : <label className="block text-xs font-semibold">
            On-hand quantity
            <input name="quantity" className="input mt-1 w-full" type="number" min={0} max={2_147_483_647}
              step={1} required defaultValue={snapshot.quantity} />
          </label>}
        <label className="block text-xs font-semibold">
          Reason or reference
          <input name="reference" className="input mt-1 w-full" required minLength={2} maxLength={200} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving..." : clearing ? "Clear stock" : "Save stock"}
        </button>
      </div>
    </form>
  </Modal>;
}
