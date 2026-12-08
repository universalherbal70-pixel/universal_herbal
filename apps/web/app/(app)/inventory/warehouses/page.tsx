"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { warehouseLocations } from "@herbal/config";
import type { StockItem } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { listStockLevels } from "@/lib/api";
import { warehouseLocation } from "@/lib/warehouses";

function stockByLocation(stock: StockItem[]) {
  const locations = new Map<string, { skus: number; attention: number; reserved: number }>();
  for (const name of warehouseLocations) locations.set(name, { skus: 0, attention: 0, reserved: 0 });
  for (const item of stock) {
    const name = warehouseLocation(item.warehouse);
    const location = locations.get(name) ?? { skus: 0, attention: 0, reserved: 0 };
    location.skus += 1;
    if (item.health !== "healthy") location.attention += 1;
    if (item.reserved > 0) location.reserved += 1;
    locations.set(name, location);
  }
  return [...locations].sort(([a], [b]) => a.localeCompare(b));
}

export default function WarehouseStockPage() {
  const [stock, setStock] = useState<StockItem[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listStockLevels(controller.signal).then(
      ({ items }) => { if (!controller.signal.aborted) setStock(items); },
      (cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load warehouse stock.");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  return <div className="space-y-5">
    <PageHeader eyebrow="ERP / Warehouse" title="Warehouse Stock" description="Check stock assignments, reservations, and reorder alerts by warehouse." />
    <section className="card overflow-hidden" aria-label="Stock by warehouse">
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !stock ? <p role="status" className="p-4 text-sm text-muted">Loading warehouse stock...</p>
        : <div className="overflow-x-auto">
          <table className="data-table min-w-[550px]">
            <thead><tr>{["Warehouse", "Assigned SKUs", "Need Attention", "Reserved SKUs", "Action"].map((label) =>
              <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{stockByLocation(stock).map(([name, metrics]) => <tr key={name}>
              <td className="font-semibold text-ink">{name}</td>
              <td className="tabular">{metrics.skus}</td>
              <td className="tabular">{metrics.attention}</td>
              <td className="tabular">{metrics.reserved}</td>
              <td><Link className="btn-secondary whitespace-nowrap" href={`/inventory?warehouse=${encodeURIComponent(name)}`}>
                View stock <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link></td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
  </div>;
}
