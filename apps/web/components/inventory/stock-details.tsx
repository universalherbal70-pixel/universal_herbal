"use client";

import { hasAdminAccess } from "@herbal/types";
import { useState } from "react";
import { formatDate } from "@herbal/shared";
import type { InventoryMovement, Product, StockItem } from "@herbal/types";
import { AddProductModal } from "@/components/products/add-product-modal";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/status-badge";
import { useCrm } from "@/lib/crm-store";
import { canEditMovement, MovementChangeDialog } from "./movement-actions";
import { RestockModal } from "./restock-modal";
import { StockAdjustmentDialog } from "./stock-actions";

type StockProduct = Product & Pick<StockItem, "reserved" | "health">;
const units = new Intl.NumberFormat("en-IN");
const movementLabels = { in: "Stock received", out: "Stock issued", adjustment: "Adjustment" };

export function StockDetails({ product, onClose }: { product: StockProduct; onClose: () => void }) {
  const { user, state } = useCrm();
  const [action, setAction] = useState<"receive" | "adjust" | "product">();
  const [movementAction, setMovementAction] = useState<{ item: InventoryMovement; action: "edit" | "void" }>();
  const backToDetails = () => setAction(undefined);
  const movements = state.movements.filter((item) => item.productId === product.id).slice(0, 5);

  if (hasAdminAccess(user?.role)) {
    if (action === "receive") return <RestockModal open productId={product.id} productIds={new Set([product.id])} onClose={backToDetails} />;
    if (action === "adjust") return <StockAdjustmentDialog product={product} onClose={backToDetails} />;
    if (action === "product") return <AddProductModal open product={product} onClose={backToDetails} />;
    if (movementAction) return <MovementChangeDialog {...movementAction} onClose={() => setMovementAction(undefined)} />;
  }

  return <Modal open size="lg" title={product.name} description={product.sku} onClose={onClose}>
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ["Warehouse", product.warehouse],
          ["On hand", units.format(product.stock)],
          ["Reserved", units.format(product.reserved)],
          ["Reorder level", units.format(product.reorderLevel)],
          ["Health", <StatusBadge key="health" kind="stock" value={product.health} />],
        ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-line p-3">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
        </div>)}
      </dl>
      {hasAdminAccess(user?.role) && <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={() => setAction("product")}>Edit product</button>
        <button type="button" className="btn-secondary" onClick={() => setAction("receive")}>Receive stock</button>
        <button type="button" className="btn-secondary" onClick={() => setAction("adjust")}>Adjust stock</button>
      </div>}
      <section aria-label="Recent product movements" className="space-y-2 border-t border-line pt-4">
        <h3 className="text-sm font-semibold">Recent movements</h3>
        {movements.length ? <ul className="divide-y divide-line">
          {movements.map((item) => <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-xs">
            <div>
              <span className="font-semibold">{movementLabels[item.type]} · {units.format(item.quantity)}</span>
              {item.reference && <span className="ml-2 text-muted">{item.reference}</span>}
              {item.voidedAt && <span className="ml-2 text-clay">Voided</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <time dateTime={item.createdAt} className="text-muted">{formatDate(item.createdAt)}</time>
              {hasAdminAccess(user?.role) && canEditMovement(item) && <>
                <button type="button" className="btn-ghost text-xs" onClick={() => setMovementAction({ item, action: "edit" })}>Edit reference</button>
                <button type="button" className="btn-ghost text-xs text-clay" onClick={() => setMovementAction({ item, action: "void" })}>Void</button>
              </>}
            </div>
          </li>)}
        </ul> : <p className="text-xs text-muted">No recent movements for this product.</p>}
      </section>
    </div>
  </Modal>;
}
