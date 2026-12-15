"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Boxes, Package, Plus, TriangleAlert, Warehouse } from "lucide-react";
import { warehouseLocations, warehouseSections } from "@herbal/config";
import type { StockItem } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { SummaryCards } from "@/components/ui/summary-cards";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { WarehouseArrivals } from "@/components/inventory/warehouse-arrivals";
import { WarehouseOperations } from "@/components/inventory/warehouse-operations";
import { RecordRowActions } from "@/components/ui/record-row-actions";
import { archiveWarehouseEntry, createWarehouse, listStockLevels, listWarehouseDirectory, renameWarehouseEntry, type WarehouseDirectoryEntry } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { warehouseLocation } from "@/lib/warehouses";

function stockByLocation(stock: StockItem[], registered: Iterable<string>) {
  const locations = new Map<string, { skus: number; attention: number; reserved: number; held: number }>();
  for (const name of [...warehouseLocations, ...registered]) locations.set(name, { skus: 0, attention: 0, reserved: 0, held: 0 });
  for (const item of stock) {
    const name = warehouseLocation(item.warehouse);
    const location = locations.get(name) ?? { skus: 0, attention: 0, reserved: 0, held: 0 };
    location.skus += 1;
    location.held += item.receivedOnHold ?? 0;
    if (item.health !== "healthy") location.attention += 1;
    if (item.reserved > 0) location.reserved += 1;
    locations.set(name, location);
  }
  return [...locations].sort(([a], [b]) => a.localeCompare(b));
}

const sections = [
  { id: "all", label: "All Warehouses" },
  { id: "received", label: "Received Stock" },
  { id: "locations", label: warehouseSections.locations },
  { id: "transfers", label: warehouseSections.transfers },
  { id: "conditions", label: warehouseSections.conditions },
] satisfies { id: "all" | "received" | keyof typeof warehouseSections; label: string }[];
const units = new Intl.NumberFormat("en-IN");

export default function WarehouseStockPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Warehouse Dashboard" />}><WarehouseDashboard /></Suspense>;
}

function WarehouseDashboard() {
  const { user } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const section = params.get("section");
  const active = sections.find(({ id }) => id === section)?.id ?? "all";
  const [adding, setAdding] = useState(false);
  const [overviewVersion, setOverviewVersion] = useState(0);
  const isAdmin = user?.role === "admin";

  const sectionTabs = <nav aria-label="Warehouse dashboard sections">
    <Tabs items={sections} value={active} layoutId="warehouse-dashboard-tabs" onChange={(id) => {
      router.push(id === "all" ? "/inventory/warehouses" : `/inventory/warehouses?section=${encodeURIComponent(id)}`, { scroll: false });
    }} />
  </nav>;

  return <div className="min-w-0 space-y-5">
    <PageHeader eyebrow="ERP" title="Warehouse Dashboard" actions={<><Link className="btn-secondary" href="/inventory/warehouses?section=received">Received Stock</Link>{isAdmin && <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
      <Plus aria-hidden="true" className="size-4" /> Add Warehouse
    </button>}</>} />
    {active === "received" ? <><div className="card p-4">{sectionTabs}</div><WarehouseArrivals key={params.toString()} /></> : active === "all" ? <WarehouseOverview key={overviewVersion} sectionTabs={sectionTabs} />
      : <WarehouseOperations key={active} section={active} sectionTabs={sectionTabs} />}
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

function WarehouseOverview({ sectionTabs }: { sectionTabs: ReactNode }) {
  const [stock, setStock] = useState<StockItem[]>();
  const [directory, setDirectory] = useState<WarehouseDirectoryEntry[]>([]);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const warehouses = new Map(directory.filter((entry) => entry.scope === "warehouse").map((entry) => [entry.name, entry]));
  const locations = (stock ? stockByLocation(stock, warehouses.keys()) : []).filter(([name, metrics]) => !warehouses.get(name)?.archived || metrics.skus > 0);
  const query = search.trim().toLowerCase();
  const visible = locations.filter(([name, metrics]) =>
    (filter === "all" || (filter === "assigned" ? metrics.skus > 0 : metrics.attention > 0)) &&
    `${name} ${warehouses.get(name)?.label ?? ""}`.toLowerCase().includes(query));
  const pagination = usePagination(visible, JSON.stringify([query, filter]));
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

  function warehouseActions(name: string) {
    const displayName = warehouses.get(name)?.label ?? name;
    return <div className="flex flex-wrap items-center gap-2">
      <Link className="btn-secondary" href={`/inventory?warehouse=${encodeURIComponent(name)}`}>
        View stock <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
      <RecordRowActions title={displayName} deleteLabel="Archive warehouse"
        deleteDescription="Hide this empty warehouse from the directory. Assigned stock and storage requirements must be moved or removed first."
        fields={[{ name: "label", label: "Warehouse display name", value: displayName, maxLength: 160 }]}
        onEdit={async (data) => updateEntry(await renameWarehouseEntry("warehouse", name, String(data.get("label") ?? "").trim()))}
        onDelete={async () => updateEntry(await archiveWarehouseEntry("warehouse", name))} />
    </div>;
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Warehouse" title="All Warehouses" titleAs="h2" />
    <SummaryCards className="xl:grid-cols-4" stats={[
      { label: "Warehouses", value: summaryValue(locations.length), icon: <Warehouse className="size-4" />, accent: "#155ca8" },
      { label: "Assigned SKUs", value: summaryValue(stock?.length ?? 0), icon: <Boxes className="size-4" />, accent: "#4e7a8a" },
      { label: "Reserved SKUs", value: summaryValue(stock?.filter((item) => item.reserved > 0).length ?? 0), icon: <Package className="size-4" />, accent: "#8665aa" },
      { label: "Need attention", value: summaryValue(stock?.filter((item) => item.health !== "healthy").length ?? 0), icon: <TriangleAlert className="size-4" />, accent: "#a56428" },
    ]} />
    <section aria-label="Stock by warehouse" className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label="Search warehouses" placeholder="Search warehouse names">
          <select aria-label="Warehouse stock filter" className="select w-auto max-w-full py-2 text-[11.5px]"
            value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All stock levels</option>
            <option value="assigned">With assigned stock</option>
            <option value="attention">Need attention</option>
          </select>
        </SearchFilters>
        {sectionTabs}
      </div>
      {error ? <div className="flex flex-wrap items-center gap-3 p-4">
        <p role="alert" className="text-sm text-clay">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
      </div> : !stock ? <p role="status" className="p-4 text-sm text-muted">Loading warehouse stock...</p>
        : !visible.length ? <div className="p-4"><EmptyState title="No matching warehouses" /></div>
        : <>
          <div className="hidden overflow-x-auto md:block">
            <table className="data-table min-w-[42rem]">
              <thead><tr>{["Warehouse", "Assigned SKUs", "Received on hold", "Reserved SKUs", "Need attention", "Actions"].map((label) =>
                <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map(([name, metrics]) => <tr key={name}>
                <td className="font-semibold">{warehouses.get(name)?.label ?? name}</td>
                <td className="tabular">{units.format(metrics.skus)}</td>
                <td><Link className="font-semibold text-forest underline" href={"/inventory/warehouses?section=received&held=1&location=" + encodeURIComponent(name)}>{units.format(metrics.held)}</Link></td>
                <td className="tabular">{units.format(metrics.reserved)}</td>
                <td className="tabular">{units.format(metrics.attention)}</td>
                <td>{warehouseActions(name)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <ul className="grid gap-3 p-4 sm:grid-cols-2 md:hidden">
            {pagination.items.map(([name, metrics]) => <li key={name} className="space-y-3 rounded-xl border border-line p-4">
              <h3 className="font-semibold">{warehouses.get(name)?.label ?? name}</h3>
              <Link className="text-xs font-semibold text-forest underline" href={"/inventory/warehouses?section=received&held=1&location=" + encodeURIComponent(name)}>Received on hold ({units.format(metrics.held)})</Link>
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div><dt className="text-muted">Assigned</dt><dd className="font-semibold tabular">{units.format(metrics.skus)}</dd></div>
                <div><dt className="text-muted">Reserved</dt><dd className="font-semibold tabular">{units.format(metrics.reserved)}</dd></div>
                <div><dt className="text-muted">Need attention</dt><dd className="font-semibold tabular">{units.format(metrics.attention)}</dd></div>
              </dl>
              {warehouseActions(name)}
            </li>)}
          </ul>
        </>}
      {stock && !error && <Pagination label="Warehouse pages" {...pagination}
        summary={pagination.total ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching warehouses</> : "0 matching warehouses"} />}
    </section>
  </div>;
}
