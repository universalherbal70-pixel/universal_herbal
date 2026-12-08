"use client";

import { useRef, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { currency } from "@herbal/shared";
import type { Product, PurchaseOrder, PurchaseOrderStatus } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { createPurchaseOrder } from "@/lib/api";

interface Line {
  id: number;
  productId: string;
  quantity: string;
  unitCost: string;
}

const newLine = (id: number): Line => ({ id, productId: "", quantity: "1", unitCost: "" });

export function PurchaseOrderForm({ products, onClose, onCreated }: {
  products: Product[];
  onClose: () => void;
  onCreated: (order: PurchaseOrder) => void;
}) {
  const nextLine = useRef(1);
  const saving = useRef(false);
  const [lines, setLines] = useState([newLine(0)]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const total = lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unitCost), 0);

  function changeLine(id: number, changes: Partial<Line>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...changes } : line));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget);
    const supplier = String(data.get("supplier") ?? "").trim();
    if (!supplier) {
      setError("Enter a supplier name.");
      return;
    }
    saving.current = true;
    setPending(true);
    setError("");
    try {
      const order = await createPurchaseOrder({
        supplier,
        status: data.get("status") as PurchaseOrderStatus,
        expectedOn: String(data.get("expectedOn") ?? "") || undefined,
        notes: String(data.get("notes") ?? "").trim() || undefined,
        items: lines.map(({ productId, quantity, unitCost }) => ({
          productId, quantity: Number(quantity), unitCost: Number(unitCost),
        })),
      });
      onCreated(order);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the purchase order.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!saving.current) onClose(); }} title="New Purchase Order"
      description="Enter the supplier and products you want to purchase." size="lg"
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancel</button>
        <button type="submit" form="purchase-order-form" className="btn-primary" disabled={pending || products.length === 0}>
          {pending ? "Saving…" : "Create Purchase Order"}
        </button>
      </>}>
      <form id="purchase-order-form" onSubmit={submit}>
        <fieldset disabled={pending} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold">Supplier
              <input name="supplier" className="input mt-1" required maxLength={200} autoFocus />
            </label>
            <label className="text-xs font-semibold">Expected delivery
              <input name="expectedOn" type="date" max="9999-12-31" className="input mt-1" />
            </label>
            <label className="text-xs font-semibold">Status
              <select name="status" className="select mt-1" defaultValue="draft">
                <option value="draft">Draft</option>
                <option value="ordered">Ordered</option>
              </select>
            </label>
          </div>
          <div className="space-y-2">
            <h3 className="section-title">Order items</h3>
            {products.length === 0 && <p className="text-sm text-muted">Add an active product to the catalogue to create a purchase order.</p>}
            {lines.map((line, index) => (
              <div key={line.id} className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
                <label className="col-span-3 min-w-0 text-xs font-semibold sm:col-span-1">Product
                  <select required value={line.productId} className="select mt-1" onChange={(event) => {
                    const product = products.find((item) => item.id === event.target.value);
                    changeLine(line.id, { productId: event.target.value, unitCost: product ? String(product.cost) : "" });
                  }}>
                    <option value="">Select product</option>
                    {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold">Quantity
                  <input type="number" required min={1} max={1_000_000} step={1} className="input mt-1" value={line.quantity}
                    onChange={(event) => changeLine(line.id, { quantity: event.target.value })} />
                </label>
                <label className="text-xs font-semibold">Unit cost (₹)
                  <input type="number" required min={0} max={2_147_483_647} step={1} className="input mt-1" value={line.unitCost}
                    onChange={(event) => changeLine(line.id, { unitCost: event.target.value })} />
                </label>
                <button type="button" aria-label={`Remove item ${index + 1}`} className="icon-btn self-end"
                  disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((item) => item.id !== line.id))}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            <button type="button" className="btn-secondary" disabled={lines.length >= 50 || products.length === 0} onClick={() => {
              const line = newLine(nextLine.current++);
              setLines((current) => [...current, line]);
            }}>
              <Plus className="size-3.5" /> Add item
            </button>
          </div>
          <label className="block text-xs font-semibold">Notes
            <textarea name="notes" className="input mt-1" rows={3} maxLength={2000} />
          </label>
          <p className="text-right text-sm font-bold">Order total {currency(total)}</p>
          {error && <p role="alert" className="text-sm text-rose">{error}</p>}
        </fieldset>
      </form>
    </Modal>
  );
}
