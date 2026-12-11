"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftRight, ArrowRight, Boxes, MapPin, Package, Plus, Search, Thermometer, TriangleAlert, Warehouse } from "lucide-react";
import { warehouseLocations, warehouseSections } from "@herbal/config";
import type { StockItem } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { SummaryCards } from "@/components/ui/summary-cards";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { WarehouseOperations } from "@/components/inventory/warehouse-operations";
import { RecordRowActions } from "@/components/ui/record-row-actions";
import { archiveWarehouseEntry, createWarehouse, listStockLevels, listWarehouseDirectory, renameWarehouseEntry, type WarehouseDirectoryEntry } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useCrm } from "@/lib/crm-store";
import { warehouseLocation } from "@/lib/warehouses";

function stockByLocation(stock: StockItem[], registered: Iterable<string>) {
  const locations = new Map<string, { skus: number; attention: number; reserved: number }>();
  for (const name of [...warehouseLocations, ...registered]) locations.set(name, { skus: 0, attention: 0, reserved: 0 });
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

const sections = [
  { id: "all", label: "All Warehouses", icon: Warehouse },
  { id: "locations", label: warehouseSections.locations, icon: MapPin },
  { id: "transfers", label: warehouseSections.transfers, icon: ArrowLeftRight },
  { id: "conditions", label: warehouseSections.conditions, icon: Thermometer },
] as const;
const units = new Intl.NumberFormat("en-IN");

export default function WarehouseStockPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Warehouse Dashboard" />}><WarehouseDashboard /></Suspense>;
}

function WarehouseDashboard() {
  const { user } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const section = useSearchParams().get("section");
  const active = sections.find(({ id }) => id === section)?.id ?? "all";
  const [adding, setAdding] = useState(false);
  const [overviewVersion, setOverviewVersion] = useState(0);
  const isAdmin = user?.role === "admin";

  return <div className="min-w-0 space-y-5">
    <section className="chemical-catalogue-hero space-y-5 rounded-[26px] border border-line px-4 py-5 shadow-card sm:px-6">
      <PageHeader eyebrow="ERP" title="Warehouse Dashboard" actions={isAdmin && <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
        <Plus aria-hidden="true" className="size-4" /> Add Warehouse
      </button>} />
      <nav aria-label="Warehouse dashboard sections" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {sections.map(({ id, label, icon: Icon }) => <Link key={id}
          href={id === "all" ? "/inventory/warehouses" : `/inventory/warehouses?section=${id}`}
          scroll={false} aria-current={active === id ? "page" : undefined}
          className={cn("flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition sm:px-3",
            active === id ? "border-forest bg-forest text-white shadow-sm" : "border-line bg-surface/90 text-ink-soft hover:border-emerald/40 hover:bg-mint/60")}>
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", active === id ? "bg-white/15" : "bg-mint text-forest")}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          {label}
        </Link>)}
      </nav>
    </section>
    {active === "all" ? <WarehouseOverview key={overviewVersion} /> : <WarehouseOperations key={active} section={active} />}
    {isAdmin && adding && <AddWarehouseModal onClose={() => setAdding(false)} onSaved={(saved) => {
      setAdding(false);
      setOverviewVersion((version) => version + 1);
      if (active !== "all") router.replace("/inventory/warehouses", { scroll: false });
      toast({ title: "Warehouse added", description: saved.label });
    }} />}
  </div>;
}

function AddWarehouseModal({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (entry: WarehouseDirectoryEntry) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const name = String(new FormData(event.currentTarget).get("label") ?? "").trim();
    if (!name) {
      setError("Enter a warehouse name.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      onSaved(await createWarehouse(name));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add the warehouse.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal open size="sm" title="Add Warehouse" onClose={() => { if (!pending.current) onClose(); }}>
    <form className="space-y-4" onSubmit={save}>
      <label className="grid gap-1 text-sm font-semibold">Warehouse name
        <input className="input" name="label" required maxLength={160} autoFocus disabled={busy} />
      </label>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Adding..." : "Add Warehouse"}</button>
      </div>
    </form>
  </Modal>;
}

function WarehouseOverview() {
  const [stock, setStock] = useState<StockItem[]>();
  const [directory, setDirectory] = useState<WarehouseDirectoryEntry[]>([]);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const warehouses = new Map(directory.filter((entry) => entry.scope === "warehouse").map((entry) => [entry.name, entry]));
  const locations = (stock ? stockByLocation(stock, warehouses.keys()) : []).filter(([name, metrics]) => !warehouses.get(name)?.archived || metrics.skus > 0);
  const query = search.trim().toLowerCase();
  const visible = locations.filter(([name]) => `${name} ${warehouses.get(name)?.label ?? ""}`.toLowerCase().includes(query));
  const summaryValue = (value: number) => stock ? units.format(value) : "—";

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listStockLevels(controller.signal), listWarehouseDirectory(controller.signal)]).then(
      ([{ items }, entries]) => {
        if (controller.signal.aborted) return;
        setStock(items);
        setDirectory(entries);
      },
      (cause) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load warehouse stock.");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  function updateEntry(saved: WarehouseDirectoryEntry) {
    setDirectory((items) => [...items.filter(({ scope, name }) => scope !== saved.scope || name !== saved.name), saved]);
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Warehouse" title="All Warehouses" titleAs="h2" />
    <SummaryCards className="xl:grid-cols-4" stats={[
      { label: "Warehouses", value: summaryValue(locations.length), icon: <Warehouse className="size-4" />, accent: "#155ca8" },
      { label: "Assigned SKUs", value: summaryValue(stock?.length ?? 0), icon: <Boxes className="size-4" />, accent: "#4e7a8a" },
      { label: "Reserved SKUs", value: summaryValue(stock?.filter((item) => item.reserved > 0).length ?? 0), icon: <Package className="size-4" />, accent: "#8665aa" },
      { label: "Need attention", value: summaryValue(stock?.filter((item) => item.health !== "healthy").length ?? 0), icon: <TriangleAlert className="size-4" />, accent: "#a56428" },
    ]} />
    <section aria-label="Stock by warehouse" className="space-y-4">
      <div className="relative max-w-sm">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input type="search" className="input pl-9" aria-label="Search warehouses" placeholder="Search warehouses" value={search}
          onChange={(event) => setSearch(event.target.value)} />
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !stock ? <p role="status" className="p-4 text-sm text-muted">Loading warehouse stock...</p>
        : !visible.length ? <EmptyState title="No matching warehouses" />
        : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map(([name, metrics]) => <li key={name} className="card min-w-0 space-y-4 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mint text-forest"><Warehouse aria-hidden="true" className="size-4" /></span>
              <h3 className="min-w-0 flex-1 break-words font-bold text-ink">{warehouses.get(name)?.label ?? name}</h3>
              <RecordRowActions title={warehouses.get(name)?.label ?? name} deleteLabel="Archive warehouse"
                deleteDescription="Hide this empty warehouse from the directory. Assigned stock and storage requirements must be moved or removed first."
                fields={[{ name: "label", label: "Warehouse display name", value: warehouses.get(name)?.label ?? name, maxLength: 160 }]}
                onEdit={async (data) => updateEntry(await renameWarehouseEntry("warehouse", name, String(data.get("label") ?? "").trim()))}
                onDelete={async () => updateEntry(await archiveWarehouseEntry("warehouse", name))} />
            </div>
            <dl className="grid grid-cols-3 gap-2 rounded-xl bg-paper p-3 text-xs">
              <div><dt className="text-muted">Assigned</dt><dd className="font-semibold tabular-nums">{units.format(metrics.skus)}</dd></div>
              <div><dt className="text-muted">Reserved</dt><dd className="font-semibold tabular-nums">{units.format(metrics.reserved)}</dd></div>
              <div><dt className="text-muted">Need attention</dt><dd className="font-semibold tabular-nums">{units.format(metrics.attention)}</dd></div>
            </dl>
            <Link className="btn-secondary" href={`/inventory?warehouse=${encodeURIComponent(name)}`}>
              View stock <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </li>)}
        </ul>}
    </section>
  </div>;
}
