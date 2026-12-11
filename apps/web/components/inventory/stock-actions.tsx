"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2 } from "lucide-react";
import type { Product } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

type StockProduct = Pick<Product, "id" | "name" | "stock" | "warehouse">;

export function StockActions({ product }: { product: StockProduct }) {
  const { user, setStock } = useCrm();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<{ quantity: number; warehouse: string; clearing: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (user?.role !== "admin") return null;

  const open = (clearing: boolean) => {
    setError("");
    setDialog({ quantity: product.stock, warehouse: product.warehouse, clearing });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dialog || saving) return;
    const fields = new FormData(event.currentTarget);
    const quantity = dialog.clearing ? 0 : Number(fields.get("quantity"));
    const reference = String(fields.get("reference") ?? "").trim();
    if (reference.length < 2) {
      setError("Enter a reason or reference for the change.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await setStock(product.id, {
        quantity,
        expectedQuantity: dialog.quantity,
        expectedWarehouse: dialog.warehouse,
        reference,
      });
      toast({ title: "Stock updated", description: product.name });
      setDialog(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update stock.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      <button type="button" className="icon-btn size-8" title="Edit stock" aria-label={`Edit stock for ${product.name}`} onClick={() => open(false)}>
        <Pencil aria-hidden="true" className="size-3.5" />
      </button>
      <button type="button" className="icon-btn size-8 text-clay" title="Clear on-hand stock" aria-label={`Clear on-hand stock for ${product.name}`}
        disabled={product.stock === 0} onClick={() => open(true)}>
        <Trash2 aria-hidden="true" className="size-3.5" />
      </button>
      {dialog && createPortal(
        <Modal open size="sm" title={dialog.clearing ? "Clear on-hand stock?" : "Edit stock"}
          description={`${product.name} · ${dialog.warehouse}`} onClose={() => { if (!saving) setDialog(null); }}>
          <form className="space-y-4" onSubmit={(event) => void submit(event)}>
            {dialog.clearing ? <p className="text-sm text-muted">Set the on-hand quantity to zero and record an inventory adjustment.</p> : <label className="block text-xs font-semibold">
              On-hand quantity
              <input name="quantity" className="input mt-1 w-full" type="number" min={0} max={2_147_483_647}
                step={1} required defaultValue={dialog.quantity} />
            </label>}
            <label className="block text-xs font-semibold">
              Reason or reference
              <input name="reference" className="input mt-1 w-full" required minLength={2} maxLength={200} />
            </label>
            {error ? <p role="alert" className="text-sm text-clay">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => setDialog(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Saving..." : dialog.clearing ? "Clear stock" : "Save stock"}
              </button>
            </div>
          </form>
        </Modal>,
        document.body,
      )}
    </div>
  );
}
