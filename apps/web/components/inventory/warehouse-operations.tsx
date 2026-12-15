"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { warehouseLocations, warehouseSections } from "@herbal/config";
import { formatDate } from "@herbal/shared";
import type { StockItem } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { archiveWarehouseEntry, deleteWarehouseCondition, editWarehouseTransfer, listStockLevels, listWarehouseConditions, listWarehouseDirectory,
  listWarehouseTransfers, renameWarehouseEntry, saveWarehouseCondition, transferWarehouseStock, voidWarehouseTransfer,
  type WarehouseCondition, type WarehouseDirectoryEntry, type WarehouseTransfer } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { warehouseLocation } from "@/lib/warehouses";
import { RecordRowActions } from "@/components/ui/record-row-actions";

export type WarehouseSection = keyof typeof warehouseSections;
const units = new Intl.NumberFormat("en-IN");
const problem = (reason: unknown) => reason instanceof Error ? reason.message : "The warehouse operation could not be completed.";

export function WarehouseOperations({ section, sectionTabs }: { section: WarehouseSection; sectionTabs: ReactNode }) {
  const { state, user, reloadWorkspace } = useCrm();
  const [stock, setStock] = useState<StockItem[]>();
  const [transfers, setTransfers] = useState<WarehouseTransfer[]>([]);
  const [conditions, setConditions] = useState<WarehouseCondition[]>([]);
  const [directory, setDirectory] = useState<WarehouseDirectoryEntry[]>([]);
  const [productId, setProductId] = useState("");
  const [location, setLocation] = useState("");
  const [search, setSearch] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      listStockLevels(signal),
      section === "transfers" ? listWarehouseTransfers(signal) : Promise.resolve([]),
      section !== "transfers" ? listWarehouseConditions(signal) : Promise.resolve([]),
      listWarehouseDirectory(signal),
    ]).then(([overview, history, rules, entries]) => {
      if (signal.aborted) return;
      setStock(overview.items);
      setTransfers(history);
      setConditions(rules);
      setDirectory(entries);
      setLoadError("");
    }, (reason) => { if (!signal.aborted) setLoadError(problem(reason)); });
    return () => controller.abort();
  }, [section, attempt, state.products]);

  const archived = new Set(state.products.filter(({ status }) => status === "archived").map(({ id }) => id));
  const locations = new Map<string, { skus: number; onHand: number; reserved: number }>();
  for (const name of warehouseLocations) locations.set(name, { skus: 0, onHand: 0, reserved: 0 });
  const currentStock = (stock ?? []).filter(({ productId }) => !archived.has(productId));
  const locationSettings = new Map(directory.filter(({ scope }) => scope === "location").map((entry) => [entry.name, entry]));
  const warehouseSettings = new Map(directory.filter(({ scope }) => scope === "warehouse").map((entry) => [entry.name, entry]));
  const label = (name: string) => locationSettings.get(name)?.label ?? name;
  for (const item of currentStock) {
    const totals = locations.get(item.warehouse) ?? { skus: 0, onHand: 0, reserved: 0 };
    totals.skus++;
    totals.onHand += item.onHand;
    totals.reserved += item.reserved;
    locations.set(item.warehouse, totals);
  }
  const warehouseNames = [...warehouseSettings.values()].filter(({ archived }) => !archived).map(({ name }) => name);
  const locationNames = [...new Set([...locations.keys(), ...conditions.map((item) => item.location), ...locationSettings.keys(), ...warehouseNames])]
    .filter((name) => !locationSettings.get(name)?.archived || Boolean(locations.get(name)?.skus) || conditions.some((item) => item.location === name))
    .sort((a, b) => label(a).localeCompare(label(b)));
  const product = currentStock.find((item) => item.productId === productId);
  const condition = conditions.find((item) => item.location === location);
  const tableRows = section === "locations" ? locationNames.map((name) => {
    const { skus, onHand, reserved } = locations.get(name) ?? { skus: 0, onHand: 0, reserved: 0 };
    const warehouse = warehouseLocation(name);
    return { key: name, warehouses: [warehouse], cells: [label(name), warehouseSettings.get(warehouse)?.label ?? warehouse, units.format(skus), units.format(onHand), units.format(reserved)] };
  }) : section === "transfers" ? transfers.map((item) => ({
    key: item.id,
    warehouses: [warehouseLocation(item.origin), warehouseLocation(item.destination)],
    cells: [formatDate(item.createdAt), `${item.productName} (${item.sku})`, item.origin, item.destination, units.format(item.quantity), item.reference, item.createdBy, item.voidedAt ? "Voided" : "Completed"],
  })) : conditions.map((item) => ({
    key: item.location,
    warehouses: [warehouseLocation(item.location)],
    cells: [label(item.location), item.requirement, item.notes || "—", formatDate(item.updatedAt), item.updatedBy],
  }));
  const query = search.trim().toLowerCase();
  const warehouseOptions = [...new Set(tableRows.flatMap((row) => row.warehouses).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const matching = tableRows.filter(({ cells, warehouses }) => (!warehouse || warehouses.includes(warehouse))
    && cells.some((cell) => cell.toLowerCase().includes(query)));
  const pagination = usePagination(matching, JSON.stringify([query, warehouse]));
  const headers = section === "locations" ? ["Storage location", "Warehouse", "SKUs", "On hand", "Reserved"]
    : section === "transfers" ? ["Date", "Product", "From", "To", "Units", "Reference", "Recorded by", "Status"]
      : ["Location", "Storage requirements", "Notes", "Updated", "Updated by"];

  function updateDirectory(saved: WarehouseDirectoryEntry) {
    setDirectory((items) => [...items.filter(({ name, scope }) => name !== saved.name || scope !== saved.scope), saved]);
  }

  function rowActions(key: string) {
    if (section === "locations") return <RecordRowActions title={label(key)} deleteLabel="Archive location"
      deleteDescription="Hide this empty location. Assigned products and storage requirements must be moved or removed first."
      fields={[{ name: "label", label: "Location display name", value: label(key), maxLength: 160 }]}
      onEdit={async (data) => updateDirectory(await renameWarehouseEntry("location", key, String(data.get("label") ?? "").trim()))}
      onDelete={async () => updateDirectory(await archiveWarehouseEntry("location", key))} />;
    if (section === "transfers") {
      const entry = transfers.find(({ id }) => id === key);
      if (!entry || entry.voidedAt) return null;
      const replace = (saved: WarehouseTransfer) => setTransfers((items) => items.map((item) => item.id === key ? saved : item));
      return <RecordRowActions title={entry.productName} deleteLabel="Void transfer"
        deleteDescription="Return the stock to its original location and keep this transfer marked as voided."
        fields={[{ name: "reference", label: "Transfer reference", value: entry.reference, minLength: 2, maxLength: 200 }]}
        onEdit={async (data) => replace(await editWarehouseTransfer(key, String(data.get("reference") ?? "").trim()))}
        onDelete={async () => {
          const saved = await voidWarehouseTransfer(key);
          replace(saved);
          setStock((items) => items?.map((item) => item.productId === saved.productId ? { ...item, warehouse: saved.origin } : item));
          void reloadWorkspace().catch(() => undefined);
        }} />;
    }
    const entry = conditions.find(({ location }) => location === key);
    if (!entry) return null;
    return <RecordRowActions title={label(key)} deleteLabel="Delete storage condition"
      deleteDescription="Remove the saved storage requirements and notes for this location."
      fields={[
        { name: "requirement", label: "Storage requirements", value: entry.requirement, maxLength: 200 },
        { name: "notes", label: "Notes", value: entry.notes ?? "", maxLength: 2000, multiline: true },
      ]}
      onEdit={async (data) => {
        const saved = await saveWarehouseCondition({ location: key, requirement: String(data.get("requirement") ?? "").trim(), notes: String(data.get("notes") ?? "").trim() });
        setConditions((items) => items.map((item) => item.location === key ? saved : item));
      }}
      onDelete={async () => {
        await deleteWarehouseCondition(key);
        setConditions((items) => items.filter((item) => item.location !== key));
        if (location === key) setLocation("");
      }} />;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    pending.current = true;
    setSaving(true);
    setSaveError("");
    setNotice("");
    try {
      if (section === "transfers" && product) {
        const saved = await transferWarehouseStock({ productId, origin: product.warehouse, destination: read("destination"), reference: read("reference") });
        setTransfers((history) => [saved, ...history]);
        setStock((items) => items?.map((item) => item.productId === saved.productId ? { ...item, warehouse: saved.destination } : item));
        setProductId("");
        form.reset();
        setNotice(`Transferred ${units.format(saved.quantity)} units to ${saved.destination}.`);
        void reloadWorkspace().catch(() => undefined);
      } else if (section === "conditions" && location) {
        const saved = await saveWarehouseCondition({ location, requirement: read("requirement"), notes: read("notes") });
        setConditions((rules) => [...rules.filter((item) => item.location !== saved.location), saved].sort((a, b) => a.location.localeCompare(b.location)));
        setNotice("Storage conditions saved.");
      }
    } catch (reason) {
      setSaveError(problem(reason));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Warehouse" title={warehouseSections[section]} titleAs="h2"
      description={section === "transfers" ? "Move all on-hand units of a product to another location." : undefined} />
    {stock && isAdmin && section !== "locations" && <form className="card space-y-4 p-5" onSubmit={save}>
      <h2 className="section-title">{section === "transfers" ? "Record a stock transfer" : "Set storage requirements"}</h2>
      <fieldset disabled={saving} className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {section === "transfers" ? <>
          <label className="grid gap-1 text-sm">Product
            <select className="select" value={productId} required onChange={(event) => setProductId(event.target.value)}>
              <option value="">Select a product</option>
              {currentStock.filter(({ onHand }) => onHand > 0).map((item) => <option key={item.productId} value={item.productId}>{item.productName} ({item.sku})</option>)}
            </select>
            {product && <span className="text-xs text-muted">{units.format(product.onHand)} units at {product.warehouse}</span>}
          </label>
          <label className="grid gap-1 text-sm">Destination
            <input name="destination" className="input" list="warehouse-destinations" required maxLength={160} />
            <datalist id="warehouse-destinations">{locationNames.filter((name) => name !== product?.warehouse).map((name) => <option key={name} value={name} />)}</datalist>
          </label>
          <label className="grid gap-1 text-sm">Reference<input name="reference" className="input" required minLength={2} maxLength={200} /></label>
        </> : <>
          <label className="grid gap-1 text-sm">Location
            <select className="select" value={location} required onChange={(event) => setLocation(event.target.value)}>
              <option value="">Select a location</option>
              {locationNames.map((name) => <option key={name} value={name}>{label(name)}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Storage requirements
            <input key={`${location}:requirement`} name="requirement" className="input" required maxLength={200} defaultValue={condition?.requirement ?? ""} />
          </label>
          <label className="grid gap-1 text-sm">Notes
            <textarea key={`${location}:notes`} name="notes" className="input" maxLength={2000} defaultValue={condition?.notes ?? ""} />
          </label>
        </>}
      </fieldset>
      {saveError && <p role="alert" className="text-sm text-clay">{saveError}</p>}
      {notice && <p role="status" className="text-sm text-forest">{notice}</p>}
      <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving..." : section === "transfers" ? "Transfer stock" : "Save conditions"}</button>
    </form>}
    <section className="card overflow-hidden" aria-label={warehouseSections[section]}>
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch} label={`Search ${warehouseSections[section].toLowerCase()}`}
          placeholder={`Search ${warehouseSections[section].toLowerCase()}`}>
          <select aria-label="Warehouse" className="select w-auto max-w-full py-2 text-[11.5px]"
            value={warehouse} onChange={(event) => setWarehouse(event.target.value)}>
            <option value="">All warehouses</option>
            {warehouseOptions.map((name) => <option key={name} value={name}>{warehouseSettings.get(name)?.label ?? name}</option>)}
          </select>
        </SearchFilters>
        {sectionTabs}
      </div>
      {loadError ? <div className="flex items-center gap-3 p-4"><p role="alert" className="text-sm text-clay">{loadError}</p>
        <button type="button" className="btn-secondary" onClick={() => { setLoadError(""); setAttempt((n) => n + 1); }}>Retry</button></div>
        : !stock ? <p role="status" className="p-4 text-sm text-muted">Loading warehouse records...</p>
          : !matching.length ? <div className="p-4"><EmptyState title={query || warehouse ? "No matching records"
            : section === "transfers" ? "No stock transfers recorded" : section === "conditions" ? "No storage conditions recorded" : "No storage locations"} /></div>
            : <>
              <div className="hidden overflow-x-auto lg:block"><table className="data-table min-w-[42rem]">
                <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}{isAdmin && <th scope="col">Actions</th>}</tr></thead>
                <tbody>{pagination.items.map(({ key, cells }) => <tr key={key}>
                  {cells.map((cell, index) => <td key={headers[index]}>{cell}</td>)}
                  {isAdmin && <td>{rowActions(key)}</td>}
                </tr>)}</tbody>
              </table></div>
              <ul className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">
                {pagination.items.map(({ key, cells }) => <li key={key} className="min-w-0 rounded-xl border border-line p-3">
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    {cells.map((cell, index) => <div key={headers[index]} className={index === 0 || headers[index] === "Notes" ? "col-span-2 min-w-0" : "min-w-0"}>
                      <dt className="text-xs text-muted">{headers[index]}</dt><dd className="break-words">{cell}</dd>
                    </div>)}
                  </dl>
                  {isAdmin && <div className="mt-2">{rowActions(key)}</div>}
                </li>)}
              </ul>
            </>}
      {stock && !loadError && <Pagination label="Warehouse record pages" {...pagination}
        summary={pagination.total ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching records</> : "0 matching records"} />}
    </section>
  </div>;
}
