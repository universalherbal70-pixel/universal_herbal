"use client";

import { useState } from "react";
import { Check, Loader2, PackagePlus } from "lucide-react";
import { restockSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { warehouseLocation } from "@/lib/warehouses";

interface RestockModalProps {
  open: boolean;
  onClose: () => void;
  productId?: string;
  productIds?: ReadonlySet<string>;
  warehouse?: string;
}

export function RestockModal({ open, onClose, productId, productIds, warehouse }: RestockModalProps) {
  const { state, restock } = useCrm();
  const { toast } = useToast();
  const products = state.products.filter((item) => (!productIds || productIds.has(item.id)) && (!warehouse || warehouseLocation(item.warehouse) === warehouse));
  const [selectedId, setSelectedId] = useState(productId ?? products[0]?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const product = products.find((item) => item.id === selectedId);
  const nextStock = (product?.stock ?? 0) + (Number(quantity) || 0);

  const submit = async () => {
    if (saving) return;
    const parsed = restockSchema.safeParse({
      productId: selectedId,
      quantity: Number(quantity),
      warehouse: product?.warehouse ?? "",
      reference,
    });
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    if (!product) return;

    setSaving(true);
    try {
      await restock(product.id, parsed.data.quantity, parsed.data.reference);
      setErrors({});
      toast({
        title: "Stock received",
        description: `${parsed.data.quantity} × ${product.name} added to ${product.warehouse}.`,
      });
      onClose();
    } catch (caught) {
      setErrors({ form: caught instanceof Error ? caught.message : "Could not record stock." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Receive stock"
      description={warehouse ? `Record incoming stock for ${warehouse}.` : "Record incoming stock at the product’s assigned warehouse."}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={() => void submit()} disabled={saving || !product} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Recording…" : "Record stock"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <label className="block">
          <span className="label">Product</span>
          <select
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            className="select"
          >
            {products.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.stock} on hand
              </option>
            ))}
          </select>
          {errors.productId ? <span className="mt-1 block text-[10.5px] text-clay">{errors.productId}</span> : null}
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Quantity</span>
            <input
              value={quantity}
              onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              className="input"
              placeholder="Quantity"
            />
            {errors.quantity ? <span className="mt-1 block text-[10.5px] text-clay">{errors.quantity}</span> : null}
            <div className="mt-1.5 flex gap-1.5">
              {[25, 50, 100, 250].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setQuantity(String(amount))}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[9.5px] font-bold transition",
                    quantity === String(amount)
                      ? "border-forest bg-forest text-cream"
                      : "border-line text-muted hover:border-emerald/30",
                  )}
                >
                  +{amount}
                </button>
              ))}
            </div>
          </label>
          <label className="block">
            <span className="label">Reference</span>
            <input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              className="input"
              placeholder="Purchase order reference"
            />
            {errors.reference ? <span className="mt-1 block text-[10.5px] text-clay">{errors.reference}</span> : null}
            <span className="mt-1.5 block text-[10px] text-muted">
              Use the purchase order or supplier invoice number.
            </span>
          </label>
        </div>

        <div className="rounded-2xl border border-emerald/15 bg-mint/25 p-3.5">
          <div className="flex items-center gap-2 text-forest">
            <PackagePlus className="size-4" />
            <p className="text-[11.5px] font-bold">Stock after receiving</p>
          </div>
          <div className="mt-2 flex items-end justify-between">
            <div>
              <p className="text-[10.5px] text-forest/60">{product?.name ?? "Select a product"}</p>
              <p className="mt-0.5 text-[11px] text-forest/70">
                {product?.stock ?? 0} on hand → <span className="font-bold text-forest">{nextStock} units</span>
              </p>
            </div>
            <span className="display text-[26px] leading-none text-forest tabular">{nextStock}</span>
          </div>
          {product && nextStock <= product.reorderLevel ? (
            <p className="mt-2 text-[10px] font-medium text-amber-700">
              Still at or below the reorder level of {product.reorderLevel}. Consider a larger batch.
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
