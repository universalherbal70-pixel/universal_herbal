"use client";

import { useEffect, useRef, useState } from "react";
import { PackageSearch } from "lucide-react";
import type { Product, StockItem } from "@herbal/types";
import { Field } from "@/components/ui/address-fields";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/status-badge";
import { listStockLevels } from "@/lib/api";

export function LeadInventoryLookup({ products, errors }: { products: Product[]; errors: Record<string, string> }) {
  const [item, setItem] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ items?: StockItem[]; error?: string }>();
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    listStockLevels(controller.signal).then(
      ({ items }) => { if (!controller.signal.aborted) setResult({ items }); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setResult({ error: cause instanceof Error ? cause.message : "Could not check Inventory." });
      },
    );
    return () => controller.abort();
  }, [open, attempt]);

  function checkStock() {
    setQuery(item.trim());
    setResult(undefined);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(name: string, id = "") {
    setItem(name.slice(0, 240));
    setProductId(id);
    close();
  }

  const catalogue = new Map(products.map((product) => [product.id, product]));
  const term = query.trim().toLowerCase();
  const matches = term ? (result?.items ?? []).filter((stock) => {
    const product = catalogue.get(stock.productId);
    return product?.status !== "archived" && [stock.productName, stock.sku, product?.chemicalName, product?.casNumber]
      .some((value) => value?.toLowerCase().includes(term));
  }) : [];

  return <>
    <div className="grid items-start gap-3 rounded-xl border border-line bg-paper/40 p-4 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
      <Field label="Requested item" error={errors.requestedItem}>
        <input name="requestedItem" className="input" maxLength={240} value={item} placeholder="Item name, SKU or CAS number"
          onChange={(event) => { setItem(event.target.value); setProductId(""); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); checkStock(); } }} />
      </Field>
      <input type="hidden" name="requestedProductId" value={productId} />
      <Field label="Requested quantity" error={errors.requestedQuantity}>
        <input name="requestedQuantity" className="input" type="number" min={1} max={2147483647} step={1}
          value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </Field>
      <button ref={trigger} type="button" className="btn-secondary sm:mt-5" onClick={checkStock}>
        <PackageSearch aria-hidden="true" className="size-4" /> Check inventory
      </button>
    </div>
    {open && <Modal open size="lg" title="Check inventory" onClose={close}>
      <div className="space-y-3">
        <Field label="Search inventory">
          <input className="input" autoFocus maxLength={240} value={query} placeholder="Item name, SKU or CAS number"
            onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
        </Field>
        {result?.error ? <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-clay">{result.error}</p>
          <button type="button" className="btn-secondary" onClick={() => { setResult(undefined); setAttempt((value) => value + 1); }}>Retry</button>
        </div> : !result?.items ? <p role="status" className="text-sm text-muted">Checking stock...</p>
          : !term ? <p className="text-sm text-muted">Enter the item the customer asked for.</p>
            : !matches.length ? <div className="flex flex-wrap items-center gap-3">
              <p role="status" className="text-sm text-muted">No matching item in Inventory.</p>
              <button type="button" className="btn-secondary" onClick={() => choose(query.trim())}>Keep as requested item</button>
            </div> : <ul className="divide-y divide-line rounded-xl border border-line">
              {matches.slice(0, 12).map((stock) => <li key={stock.productId} className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div>
                  <p className="font-semibold">{stock.productName}</p>
                  <p className="text-xs text-muted">{stock.sku} · {stock.warehouse} · {stock.onHand.toLocaleString("en-IN")} on hand</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge kind="stock" value={stock.health} />
                  {(stock.health !== "healthy" || stock.onHand < Number(quantity)) && <span className="text-xs font-semibold text-clay">Needs restock</span>}
                  <button type="button" className="btn-secondary" onClick={() => choose(stock.productName, stock.productId)}>Use item</button>
                </div>
              </li>)}
            </ul>}
        {matches.length > 12 && <p className="text-xs text-muted">Search by SKU to narrow the list.</p>}
      </div>
    </Modal>}
  </>;
}
