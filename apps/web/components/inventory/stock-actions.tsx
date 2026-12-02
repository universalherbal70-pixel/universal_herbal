"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Product } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

type StockProduct = Pick<Product, "id" | "name" | "stock" | "warehouse">;

export function StockActions({ product }: { product: StockProduct }) {
  const { user, setStock } = useCrm();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<{ quantity: number; warehouse: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (user?.role !== "admin") return null;

  const open = () => {
    setError("");
    setDialog({ quantity: product.stock, warehouse: product.warehouse });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!dialog || saving) return;
    const fields = new FormData(event.currentTarget);
    const quantity = Number(fields.get("quantity"));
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
      <button type="button" className="btn-secondary text-[10.5px]" onClick={open}>Edit stock</button>
      {dialog && createPortal(
        <Modal open size="sm" title="Edit stock"
          description={`${product.name} · ${dialog.warehouse}`} onClose={() => { if (!saving) setDialog(null); }}>
          <form className="space-y-4" onSubmit={(event) => void submit(event)}>
            <label className="block text-xs font-semibold">
              On-hand quantity
              <input name="quantity" className="input mt-1 w-full" type="number" min={0} max={2_147_483_647}
                step={1} required defaultValue={dialog.quantity} />
            </label>
            <label className="block text-xs font-semibold">
              Reason or reference
              <input name="reference" className="input mt-1 w-full" required minLength={2} maxLength={200} />
            </label>
            {error ? <p role="alert" className="text-sm text-clay">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => setDialog(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save stock"}
              </button>
            </div>
          </form>
        </Modal>,
        document.body,
      )}
    </div>
  );
}
