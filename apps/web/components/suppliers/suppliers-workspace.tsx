"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, Building2, FileText, Package, Pencil, Plus } from "lucide-react";
import { productCategories, suppliersNavigation, suppliersSections, suppliersTitles } from "@herbal/config";
import { currency, formatDate } from "@herbal/shared";
import type { Product, PurchaseOrder, PurchasingRecord, SupplierDirectoryEntry, Vendor } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { RecordRowActions } from "@/components/ui/record-row-actions";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { AddProductModal } from "@/components/products/add-product-modal";
import { useToast } from "@/components/ui/toast";
import { createVendor, deleteVendor, listPurchaseOrders, listPurchasingRecords, listSupplierDirectory, updateVendor } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export type SupplierSection = keyof typeof suppliersSections;

const units = new Intl.NumberFormat("en-IN");
const categoryLabels = new Map<string, string>(productCategories.map(({ id, label }) => [id, label]));
const categoryLabel = (category: string) => categoryLabels.get(category) ?? category.replaceAll("-", " ");
const text = (value: string | null | undefined) => value?.trim() || "-";
const dateText = (value: string | null | undefined) => (value ? formatDate(value.includes("T") ? value : `${value}T00:00:00`) : "-");
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : "Could not load supplier records.");

const descriptions: Record<SupplierSection, string> = {
  list: "Supplier profiles and suppliers already named on CRM purchasing records.",
  products: "Catalogue products, manufacturers, principals, and prices.",
  documents: "Supplier quotations and purchase orders on record.",
};

type Row = { key: string; cells: ReactNode[] };

export function SuppliersWorkspace({ section, initialSearch }: { section: SupplierSection; initialSearch: string }) {
  const router = useRouter();
  const { state, user, hydrated, error: catalogueError, deleteProduct } = useCrm();
  const { toast } = useToast();
  const [directory, setDirectory] = useState<SupplierDirectoryEntry[]>();
  const [orders, setOrders] = useState<PurchaseOrder[]>();
  const [records, setRecords] = useState<PurchasingRecord[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState(initialSearch);
  const [supplierStatus, setSupplierStatus] = useState("all");
  const [form, setForm] = useState<{ vendor?: Vendor; readOnly?: boolean; initialName?: string }>();
  const [editingProduct, setEditingProduct] = useState<Product>();
  const pending = useRef(false);
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    if (section === "products") return;
    Promise.all([
      section === "list" ? listSupplierDirectory(signal) : Promise.resolve([]),
      section === "documents" ? listPurchaseOrders(signal) : Promise.resolve([]),
      section === "documents" ? listPurchasingRecords(signal) : Promise.resolve([]),
    ]).then(
      ([supplierList, purchaseOrders, purchasingRecords]) => {
        if (signal.aborted) return;
        setDirectory(supplierList);
        setOrders(purchaseOrders);
        setRecords(purchasingRecords);
        setError("");
      },
      (cause) => {
        if (!signal.aborted) setError(errorText(cause));
      },
    );
    return () => controller.abort();
  }, [attempt, section]);

  const products = state.products.filter((product) => product.status !== "archived");
  const quotations = (records ?? []).filter((record) => record.kind === "supplier-quotations");
  const term = search.trim().toLowerCase();
  const matches = (...fields: Array<string | null | undefined>) => !term || fields.some((field) => field?.toLowerCase().includes(term));
  const loading = section === "products" ? !hydrated : section === "list" ? !directory : !orders || !records;
  const loadError = section === "products" && !products.length ? catalogueError : error;

  let headers: string[] = [];
  let rows: Row[] = [];
  let placeholder = "Search suppliers";
  let empty = "No supplier records yet";

  if (section === "list") {
    const visible = (directory ?? []).filter((entry) => {
      const vendor = entry.vendor;
      const status = vendor ? (vendor.active === false ? "inactive" : "active") : "activity";
      return (supplierStatus === "all" || supplierStatus === status)
        && matches(entry.name, vendor?.contactName, vendor?.email, vendor?.phone, vendor?.gstin, vendor?.paymentTerms);
    });
    placeholder = "Search suppliers, contacts, or GSTIN";
    empty = directory?.length ? "No suppliers match your filters" : "No suppliers in the CRM yet";
    headers = ["Supplier", "Contact", "Status", "Purchase orders", "Other records", ...(isAdmin ? ["Actions"] : [])];
    rows = visible.map((entry) => {
      const { vendor } = entry;
      return {
        key: vendor?.id ?? entry.name.toLowerCase(),
        cells: [
          <div key="supplier">
            {vendor ? (
              <button type="button" className="text-left font-semibold text-forest hover:underline" onClick={() => setForm({ vendor, readOnly: true })}>
                {entry.name}
              </button>
            ) : (
              <span className="font-semibold text-ink">{entry.name}</span>
            )}
            {entry.demo && <p className="text-xs text-muted">Demo CRM activity</p>}
          </div>,
          vendor ? (
            <div key="contact" className="space-y-0.5">
              <p>{text(vendor.contactName)}</p>
              <p className="break-all text-xs text-muted">{vendor.email || vendor.phone || "-"}</p>
            </div>
          ) : (
            "-"
          ),
          <span key="status" className={`chip ${vendor && vendor.active !== false ? "bg-mint text-forest" : "bg-paper text-muted"}`}>
            {vendor ? (vendor.active === false ? "Inactive" : "Active") : "No profile"}
          </span>,
          entry.purchaseOrders ? (
            <Link key="orders" className="font-semibold text-forest hover:underline" href={`/purchasing?section=purchase-orders&search=${encodeURIComponent(entry.name)}`}>
              {units.format(entry.purchaseOrders)}
            </Link>
          ) : (
            "0"
          ),
          units.format(entry.purchasingRecords + entry.returns + entry.bills),
          ...(isAdmin
            ? [
                vendor ? (
                  <div key="actions" className="flex items-center gap-1">
                    <button type="button" className="icon-btn size-8" aria-label={`Edit ${vendor.name}`} title="Edit supplier" onClick={() => setForm({ vendor })}>
                      <Pencil aria-hidden="true" className="size-3.5" />
                    </button>
                    <RecordRowActions
                      title={vendor.name}
                      deleteLabel="Delete supplier"
                      deleteDescription="Remove this supplier from the directory. Suppliers with purchasing or finance history can be set to Inactive."
                      onDelete={async () => {
                        await deleteVendor(vendor.id);
                        setDirectory((items) => items?.filter((item) => item.vendor?.id !== vendor.id));
                      }}
                    />
                  </div>
                ) : (
                  <button key="actions" type="button" className="btn-secondary" onClick={() => setForm({ initialName: entry.name })}>
                    <Plus aria-hidden="true" className="size-3.5" /> Add profile
                  </button>
                ),
              ]
            : []),
        ],
      };
    });
  } else if (section === "products") {
    const visible = products.filter((product) => matches(product.name, product.sku, product.brand, product.principal, product.category));
    placeholder = "Search products, SKUs, manufacturers or principals";
    empty = products.length ? "No products match your search" : "No products in the catalogue yet";
    headers = ["Product", "SKU", "Manufacturer", "Principal", "Category", "Unit cost", "Selling price", ...(isAdmin ? ["Actions"] : [])];
    rows = visible.map((product) => ({
      key: product.id,
      cells: [
        <span key="name" className="font-semibold text-ink">{product.name}</span>,
        product.sku,
        text(product.brand),
        text(product.principal),
        categoryLabel(product.category),
        currency(product.cost),
        currency(product.price),
        ...(isAdmin
          ? [
              <div key="actions" className="flex items-center gap-1">
                <button type="button" className="icon-btn size-8" aria-label={`Edit ${product.name}`} title="Edit product" onClick={() => setEditingProduct(product)}>
                  <Pencil aria-hidden="true" className="size-3.5" />
                </button>
                <RecordRowActions
                  title={product.name}
                  deleteLabel="Remove product"
                  deleteDescription="This removes the product from the active catalogue. Linked records may require the product to be archived."
                  onDelete={async () => {
                    await deleteProduct(product.id);
                  }}
                />
              </div>,
            ]
          : []),
      ],
    }));
  } else {
    const allDocuments = [
      ...quotations.map((record) => ({
        key: `quotation-${record.id}`,
        section: "supplier-quotations",
        number: `SQ-${String(record.number).padStart(4, "0")}`,
        type: "Supplier quotation",
        supplier: record.supplier ?? "",
        details: record.subject,
        date: record.dueOn,
        amount: record.amountCents == null ? "-" : currency(record.amountCents / 100),
        status: record.status,
      })),
      ...(orders ?? []).map((order) => ({
        key: `order-${order.id}`,
        section: "purchase-orders",
        number: order.number,
        type: "Purchase order",
        supplier: order.supplier,
        details: order.items.length ? `${order.items[0]?.name ?? "Order items"}${order.items.length > 1 ? ` +${order.items.length - 1}` : ""}` : "-",
        date: order.createdAt,
        amount: currency(order.total),
        status: order.status,
      })),
    ];
    const documentRows = allDocuments.filter((document) => matches(document.number, document.type, document.supplier, document.details));
    placeholder = "Search documents or suppliers";
    empty = allDocuments.length ? "No documents match your search" : "No supplier documents yet";
    headers = ["Document", "Type", "Supplier", "Details", "Date", "Amount", "Status", "Open"];
    rows = documentRows.map((document) => ({
      key: document.key,
      cells: [
        <span key="number" className="whitespace-nowrap font-semibold text-ink">{document.number}</span>,
        document.type,
        text(document.supplier),
        document.details,
        dateText(document.date),
        document.amount,
        <span key="status" className="chip bg-paper text-ink">{document.status}</span>,
        <Link key="open" className="btn-secondary" href={`/purchasing?section=${document.section}&search=${encodeURIComponent(document.number)}`}>
          {isAdmin ? "Manage" : "View"} <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>,
      ],
    }));
  }

  const pagination = usePagination(rows, JSON.stringify([section, term, supplierStatus]));
  const title = suppliersTitles[section];
  const tabs = suppliersNavigation.items.map(({ href, label }) => {
    const id = href.slice("/suppliers/".length) as SupplierSection;
    const count =
      id === "list" ? directory?.length
        : id === "products" ? (hydrated ? products.length : undefined)
          : orders && records ? quotations.length + orders.length : undefined;
    return { id, label, count };
  });
  const activeSuppliers = (directory ?? []).filter((entry) => entry.vendor?.active !== false).length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="ERP"
        title="Suppliers"
        description={descriptions[section]}
        actions={
          isAdmin && (
            <button type="button" className="btn-primary" onClick={() => setForm({})}>
              <Plus aria-hidden="true" className="size-4" /> Add Supplier
            </button>
          )
        }
      />

      <SummaryCards
        className="sm:grid-cols-3"
        stats={[
          { label: "Suppliers", value: directory ? String(directory.length) : "-", icon: <Building2 className="size-4" />, accent: "#155ca8" },
          { label: "Active suppliers", value: directory ? String(activeSuppliers) : "-", icon: <Package className="size-4" />, accent: "#4e7a8a" },
          { label: "Supplier documents", value: orders && records ? String(quotations.length + orders.length) : "-", icon: <FileText className="size-4" />, accent: "#a56428" },
        ]}
      />

      <section className="card overflow-hidden" aria-label={title}>
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters search={search} onSearch={setSearch} label={`Search ${title}`} placeholder={placeholder}>
            {section === "list" && (
              <select
                aria-label="Supplier status"
                className="select w-auto py-2 text-[11.5px]"
                value={supplierStatus}
                onChange={(event) => setSupplierStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="activity">No profile</option>
              </select>
            )}
          </SearchFilters>
          <nav aria-label="Supplier sections">
            <Tabs
              items={tabs}
              value={section}
              layoutId="suppliers-tabs"
              onChange={(id) => {
                if (id === section) return;
                router.push(id === "list" ? "/suppliers" : `/suppliers?section=${id}`, { scroll: false });
              }}
            />
          </nav>
        </div>

        {loadError ? (
          <div className="flex flex-wrap items-center gap-3 p-4">
            <p role="alert" className="text-sm text-clay">{loadError}</p>
            {section !== "products" && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setError("");
                  setAttempt((value) => value + 1);
                }}
              >
                Retry
              </button>
            )}
          </div>
        ) : loading ? (
          <p role="status" className="p-4 text-sm text-muted">Loading supplier records...</p>
        ) : !rows.length ? (
          <div className="p-4"><EmptyState title={empty} /></div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="data-table min-w-[46rem]">
                <thead>
                  <tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr>
                </thead>
                <tbody>
                  {pagination.items.map((row) => (
                    <tr key={row.key}>
                      {row.cells.map((cell, index) => <td key={headers[index]}>{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="grid gap-3 p-3 sm:grid-cols-2 lg:hidden">
              {pagination.items.map((row) => (
                <li key={row.key} className="min-w-0 rounded-xl border border-line p-3">
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    {row.cells.map((cell, index) => (
                      <div key={headers[index]} className={`min-w-0 break-words ${index === 0 || ["Actions", "Open", "Purchase orders", "Other records"].includes(headers[index]) ? "col-span-2" : ""}`}>
                        <dt className={headers[index] === "Actions" ? "sr-only" : "text-xs text-muted"}>{headers[index]}</dt>
                        <dd>{cell}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <Pagination label={`${title} pages`} {...pagination} summary={`Showing ${pagination.start}-${pagination.end} of ${pagination.total}`} />
          </>
        )}
      </section>

      {form && (form.readOnly || isAdmin) && (
        <SupplierForm
          {...form}
          pendingRef={pending}
          onClose={() => {
            if (!pending.current) setForm(undefined);
          }}
          onSaved={(vendor) => {
            setAttempt((value) => value + 1);
            if (!form.vendor) {
              setSearch("");
              setSupplierStatus("all");
              pagination.onPageChange(1);
            }
            setForm(undefined);
            toast({ title: form.vendor ? "Supplier updated" : "Supplier added", description: vendor.name });
          }}
        />
      )}
      {isAdmin && editingProduct && <AddProductModal open product={editingProduct} onClose={() => setEditingProduct(undefined)} />}
    </div>
  );
}

function SupplierForm({ vendor, initialName, readOnly = false, pendingRef, onClose, onSaved }: {
  vendor?: Vendor;
  initialName?: string;
  readOnly?: boolean;
  pendingRef: { current: boolean };
  onClose: () => void;
  onSaved: (vendor: Vendor) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current || readOnly) return;
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? "").trim() || undefined;
    const name = value("name");
    if (!name) {
      setError("Enter a supplier name.");
      return;
    }
    pendingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const leadTime = value("leadTimeDays");
      const input = {
        name,
        contactName: value("contactName"),
        email: value("email"),
        phone: value("phone"),
        address: value("address"),
        gstin: value("gstin")?.toUpperCase(),
        paymentTerms: value("paymentTerms"),
        notes: value("notes"),
        leadTimeDays: leadTime === undefined ? undefined : Number(leadTime),
        active: value("status") === "active",
      };
      onSaved(vendor ? await updateVendor(vendor.id, input) : await createVendor(input));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the supplier.");
    } finally {
      pendingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title={readOnly ? vendor?.name ?? "Supplier profile" : vendor ? "Edit Supplier" : "Add Supplier"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>
            {readOnly ? "Close" : "Cancel"}
          </button>
          {!readOnly && (
            <button type="submit" form="supplier-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : vendor ? "Save Changes" : "Add Supplier"}
            </button>
          )}
        </>
      }
    >
      <form id="supplier-form" onSubmit={submit}>
        <fieldset disabled={saving || readOnly} className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Supplier name
            <input className="input mt-1" name="name" required maxLength={200} autoFocus={!readOnly} defaultValue={vendor?.name ?? initialName} />
          </label>
          <label className="text-xs font-semibold">
            Status
            <select className="select mt-1" name="status" defaultValue={vendor?.active === false ? "inactive" : "active"}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="text-xs font-semibold">
            Contact name
            <input className="input mt-1" name="contactName" maxLength={200} defaultValue={vendor?.contactName ?? ""} />
          </label>
          <label className="text-xs font-semibold">
            Email
            <input className="input mt-1" name="email" type="email" maxLength={254} defaultValue={vendor?.email ?? ""} />
          </label>
          <label className="text-xs font-semibold">
            Phone
            <input className="input mt-1" name="phone" type="tel" maxLength={40} defaultValue={vendor?.phone ?? ""} />
          </label>
          <label className="text-xs font-semibold">
            GSTIN
            <input className="input mt-1 uppercase" name="gstin" maxLength={15} defaultValue={vendor?.gstin ?? ""} />
          </label>
          <label className="text-xs font-semibold">
            Payment terms
            <input className="input mt-1" name="paymentTerms" maxLength={160} defaultValue={vendor?.paymentTerms ?? ""} placeholder="e.g. Net 30" />
          </label>
          <label className="text-xs font-semibold">
            Lead time (days)
            <input className="input mt-1" name="leadTimeDays" type="number" min={0} max={3650} step={1} defaultValue={vendor?.leadTimeDays ?? ""} />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Address
            <textarea className="input mt-1" name="address" rows={2} maxLength={1000} defaultValue={vendor?.address ?? ""} />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Notes
            <textarea className="input mt-1" name="notes" rows={2} maxLength={2000} defaultValue={vendor?.notes ?? ""} />
          </label>
          {error && <p role="alert" className="text-sm text-clay sm:col-span-2">{error}</p>}
        </fieldset>
      </form>
    </Modal>
  );
}

