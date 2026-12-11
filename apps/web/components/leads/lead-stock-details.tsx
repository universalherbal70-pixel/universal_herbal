"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LeadStockStatus } from "@herbal/types";
import { StatusBadge } from "@/components/ui/status-badge";
import { getLeadInventoryStatus } from "@/lib/api";

export function LeadStockDetails({ leadId, requestedItem, quantity }: { leadId: string; requestedItem: string; quantity?: number }) {
  const [result, setResult] = useState<{ status?: LeadStockStatus | null; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    getLeadInventoryStatus(leadId, controller.signal).then(
      (status) => { if (!controller.signal.aborted) setResult({ status }); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setResult({ error: cause instanceof Error ? cause.message : "Could not check inventory." });
      },
    );
    return () => controller.abort();
  }, [leadId, attempt]);
  const status = result?.status;
  const matched = status?.match === "matched" ? status : undefined;

  return <section className="card space-y-3 p-5" aria-labelledby="lead-inventory-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="lead-inventory-heading" className="section-title">Requested item</h2>
        <p className="mt-1 break-words text-sm font-semibold">{requestedItem}{quantity !== undefined ? ` · ${quantity.toLocaleString("en-IN")} requested` : ""}</p>
      </div>
      <button type="button" className="btn-secondary" disabled={!result} onClick={() => {
        setResult(undefined);
        setAttempt((value) => value + 1);
      }}>Refresh stock</button>
    </div>
    {!result ? <p role="status" className="text-sm text-muted">Checking inventory...</p>
      : result.error ? <p role="alert" className="text-sm text-clay">{result.error}</p>
        : matched ? <>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge kind="stock" value={matched.health} />
            <span className={`text-sm font-semibold ${matched.needsRestock ? "text-clay" : "text-forest"}`}>
              {matched.needsRestock ? "Needs restock" : "Stock available"}
            </span>
          </div>
          <p className="text-sm text-muted">
            {matched.onHand.toLocaleString("en-IN")} on hand at {matched.warehouse} · Reorder level {matched.reorderLevel.toLocaleString("en-IN")}
            {matched.shortfall > 0 && ` · ${matched.shortfall.toLocaleString("en-IN")} short for this request`}
          </p>
        </> : <p className="text-sm text-muted">{status?.match === "ambiguous"
          ? "Multiple inventory items match this request. Confirm the SKU before checking stock."
          : "No matching item in Inventory. Review the catalogue for this request."}</p>}
    <Link href={{ pathname: "/inventory", query: { search: matched?.sku ?? requestedItem } }}
      className="inline-block text-sm font-semibold text-forest hover:underline">View in Inventory</Link>
  </section>;
}
