"use client";

import { currency } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import type { AddOrderInput } from "@/lib/crm-store-types";

type Lines = AddOrderInput["items"];

export function OrderItemFields({ items, setItems, existing = [] }: {
  items: Lines;
  setItems: (items: Lines) => void;
  existing?: Lines;
}) {
  const { state } = useCrm();
  return <>
    {items.map((item, index) => <div key={index} className="grid gap-3 rounded-xl bg-paper p-4">
      <label className="grid gap-1.5">Product *
        <select className="select w-full" required value={item.productId}
          onChange={e => setItems(items.map((row, i) => i === index ? { productId: e.target.value, quantity: 1 } : row))}>
          <option value="">Select product</option>
          {state.products.filter(p => p.status !== "archived" && !existing.some(row => row.productId === p.id)).map(p =>
            <option key={p.id} value={p.id} disabled={p.stock < 1 || items.some((row, i) => i !== index && row.productId === p.id)}>
              {p.name} / {p.sku} / {currency(p.price)} / {p.stock} available
            </option>)}
        </select>
      </label>
      <label className="grid gap-1.5">Quantity *
        <input type="number" min={1} step={1} required className="input w-full" value={item.quantity || ""}
          onChange={e => setItems(items.map((row, i) => i === index ? { ...row, quantity: Number(e.target.value) } : row))} />
      </label>
      {items.length > 1 && <button type="button" className="justify-self-end text-clay"
        onClick={() => setItems(items.filter((_, i) => i !== index))}>Remove product</button>}
    </div>)}
    <button type="button" className="justify-self-start font-semibold text-forest" onClick={() => setItems([...items, { productId: "", quantity: 1 }])}>+ Add product</button>
  </>;
}
