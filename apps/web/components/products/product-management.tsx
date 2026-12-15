"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { productCategories } from "@herbal/config";
import { currency } from "@herbal/shared";
import { chemicalProductForms, isChemicalCategory, legacyProductForms, type Product, type ProductForm } from "@herbal/types";
import { AddProductModal } from "@/components/products/add-product-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Modal } from "@/components/ui/modal";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SearchFilters } from "@/components/ui/search-filters";
import { useCrm } from "@/lib/crm-store";
import { archiveProductCategory, createProductCategory, renameProductCategory } from "@/lib/api";
import { useProductCategorySettings } from "@/lib/use-product-category-settings";

const unknown = "-";
const categoryLabels = new Map<string, string>(productCategories.map(({ id, label }) => [id, label]));
const categoryLabel = (category: string) => categoryLabels.get(category) ?? category.replaceAll("-", " ");
const text = (value?: string) => value || unknown;
const optionalSpecifications = [
  { key: "casNumber", label: "CAS number", maxLength: 13, pattern: "[0-9]{2,7}-[0-9]{2}-[0-9]" },
  { key: "grade", label: "Grade", maxLength: 100 },
  { key: "lotNumber", label: "Lot / batch", maxLength: 100 },
  { key: "sdsUrl", label: "Safety data sheet URL", maxLength: 2000, type: "url" },
] as const;

type ProductColumn = { label: string; render: (product: Product) => ReactNode };

const productColumns: Record<string, ProductColumn[]> = {
  "brands-principals": [
    { label: "Brand", render: (product) => text(product.brand) },
    { label: "Principal", render: (product) => text(product.principal) },
  ],
  "inci-names": [
    { label: "INCI name", render: (product) => text(product.inciName) },
    { label: "Chemical name", render: (product) => text(product.chemicalName) },
    { label: "CAS number", render: (product) => text(product.casNumber) },
  ],
  specifications: [
    { label: "Chemical name", render: (product) => text(product.chemicalName) },
    { label: "CAS number", render: (product) => text(product.casNumber) },
    { label: "Grade", render: (product) => text(product.grade) },
    { label: "Lot / batch", render: (product) => text(product.lotNumber) },
    { label: "Form", render: (product) => product.form },
    { label: "Safety data sheet", render: (product) => product.sdsUrl && /^https?:[/][/]/i.test(product.sdsUrl)
      ? <a href={product.sdsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-forest hover:underline">
          Open SDS <ExternalLink aria-hidden="true" className="size-3" />
        </a>
      : unknown },
  ],
  applications: [{ label: "Applications", render: (product) => text(product.benefits.join(", ")) }],
  pricing: [
    { label: "Selling price", render: (product) => currency(product.price) },
    { label: "Cost price", render: (product) => currency(product.cost) },
    { label: "Unit", render: (product) => product.unit },
  ],
  "packaging-units": [
    { label: "Packaging", render: (product) => text(product.packaging) },
    { label: "Unit", render: (product) => product.unit },
    { label: "Form", render: (product) => product.form },
  ],
};

interface Row {
  id: string;
  cells: ReactNode[];
  name: string;
}

export function ProductManagement({ section, title, sectionTabs }: { section: string; title: string; sectionTabs?: ReactNode }) {
  const { state, user, hydrated, error, updateProduct } = useCrm();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("default");
  const [editing, setEditing] = useState<Product>();
  const [adding, setAdding] = useState(false);
  const [categoryAction, setCategoryAction] = useState<{ id?: string; label: string; remove: boolean }>();
  const [categoryError, setCategoryError] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [detailsAction, setDetailsAction] = useState<{ product: Product; remove: boolean }>();
  const [detailsError, setDetailsError] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);
  const pending = useRef(false);
  const term = search.trim().toLowerCase();
  const products = state.products.filter((product) => product.status !== "archived");
  const isCategories = section === "categories";
  const isDetails = section === "details";
  const isBrands = section === "brands-principals";
  const isPackaging = section === "packaging-units";
  const isPricing = section === "pricing";
  const isApplications = section === "applications";
  const isSpecifications = section === "specifications";
  const isInci = section === "inci-names";
  const editLabel = isInci ? "INCI name" : isSpecifications ? "specifications" : isApplications ? "applications" : isPricing ? "pricing" : isPackaging ? "packaging and unit" : "brand and principal";
  const deleteLabel = isPackaging ? "packaging" : editLabel;
  const detailFields = isInci ? [["inciName", "INCI name"]] as const
    : isPricing ? [["price", "Selling price (INR)"], ["cost", "Cost price (INR)"]] as const
    : isPackaging ? [["packaging", "Packaging"], ["unit", "Unit"]] as const
      : [["brand", "Brand"], ["principal", "Principal"]] as const;
  const isAdmin = user?.role === "admin";
  const { settings, error: settingsError, retry, saved } = useProductCategorySettings();
  const categorySettings = new Map(settings.map((setting) => [setting.id, setting]));
  const canAdd = isAdmin || user?.role === "sales";
  const columns = productColumns[section] ?? [];
  const headers = isCategories ? ["Category", "Products", "Active", ...(isAdmin ? ["Actions"] : [])] : [
    "Product", ...(isDetails ? ["Details"] : ["SKU", ...columns.map(({ label }) => label)]), ...(isAdmin ? ["Actions"] : []),
  ];

  function openCategoryAction(id: string | undefined, label: string, remove: boolean) {
    setCategoryError("");
    setCategoryAction({ id, label, remove });
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin || !categoryAction || pending.current) return;
    const label = String(new FormData(event.currentTarget).get("label") ?? "").trim();
    pending.current = true;
    setSavingCategory(true);
    setCategoryError("");
    try {
      const { id, remove } = categoryAction;
      saved(id ? remove ? await archiveProductCategory(id) : await renameProductCategory(id, label) : await createProductCategory(label));
      if (!id) setSearch("");
      setCategoryAction(undefined);
    } catch (cause) {
      setCategoryError(cause instanceof Error ? cause.message : "Could not save the category.");
    } finally {
      pending.current = false;
      setSavingCategory(false);
    }
  }

  function openDetailsAction(product: Product, remove: boolean) {
    setDetailsError("");
    setDetailsAction({ product, remove });
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin || !detailsAction || pending.current) return;
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => detailsAction.remove ? "" : String(fields.get(name) ?? "").trim();
    if (isPackaging && !detailsAction.remove && !read("unit")) {
      setDetailsError("Enter a unit.");
      return;
    }
    const specifications = {
      casNumber: read("casNumber") || null,
      grade: read("grade") || null,
      lotNumber: read("lotNumber") || null,
      sdsUrl: read("sdsUrl") || null,
    };
    const patch = isInci ? { inciName: read("inciName") || null } : isSpecifications ? {
      ...specifications,
      ...(!detailsAction.remove && {
        chemicalName: read("chemicalName") || undefined,
        form: read("form") as ProductForm,
      }),
    } : isApplications ? { benefits: read("applications").split(/\r?\n/).map((value) => value.trim()).filter(Boolean) }
      : isPricing ? { price: Number(read("price")), cost: Number(read("cost")) }
      : isPackaging ? { packaging: read("packaging"), ...(!detailsAction.remove && { unit: read("unit") }) }
        : { brand: read("brand"), principal: read("principal") };
    pending.current = true;
    setSavingDetails(true);
    setDetailsError("");
    try {
      await updateProduct(detailsAction.product.id, patch);
      setDetailsAction(undefined);
    } catch (cause) {
      setDetailsError(cause instanceof Error ? cause.message : `Could not update ${editLabel}.`);
    } finally {
      pending.current = false;
      setSavingDetails(false);
    }
  }

  const rows: Row[] = [];
  if (isCategories) {
    const totals = new Map(productCategories.map(({ id }) => [id as string, { total: 0, active: 0 }]));
    for (const { id, archived } of settings) {
      if (!archived && !totals.has(id)) totals.set(id, { total: 0, active: 0 });
    }
    for (const product of products) {
      const group = totals.get(product.category) ?? { total: 0, active: 0 };
      group.total += 1;
      if (product.status === "active") group.active += 1;
      totals.set(product.category, group);
    }
    for (const [id, metrics] of totals) {
      const setting = categorySettings.get(id);
      if (setting?.archived) continue;
      const label = setting?.label ?? categoryLabel(id);
      if (!label.toLowerCase().includes(term)) continue;
      rows.push({ id, name: label, cells: [
        <Link key={id} href={`/products?category=${encodeURIComponent(id)}`} className="font-semibold capitalize text-forest hover:underline">{label}</Link>,
        metrics.total, metrics.active,
        ...(isAdmin ? [<div key="category-actions" className="flex gap-1">
          <button type="button" className="icon-btn size-8" title="Edit category" aria-label={`Edit ${label}`}
            onClick={() => openCategoryAction(id, label, false)}><Pencil aria-hidden="true" className="size-3.5" /></button>
          <button type="button" className="icon-btn size-8 text-clay" title="Delete category" aria-label={`Delete ${label}`}
            onClick={() => openCategoryAction(id, label, true)}><Trash2 aria-hidden="true" className="size-3.5" /></button>
        </div>] : []),
      ] });
    }
  } else {
    for (const product of products) {
      if (term && ![product.name, product.sku, product.brand, product.principal, product.inciName, product.chemicalName,
        product.casNumber, product.grade, product.lotNumber, product.packaging, product.form, product.unit, ...product.benefits]
        .some((value) => value?.toLowerCase().includes(term))) continue;
      rows.push({ id: product.id, name: product.name, cells: [
        <div key={product.id}>
          <Link href={`/products?search=${encodeURIComponent(product.sku)}`} className="font-semibold text-forest hover:underline">{product.name}</Link>
          {isDetails && <p className="text-xs text-muted">{product.sku}</p>}
        </div>,
        isDetails ? <div key="overview">
          <p>{categorySettings.get(product.category)?.label ?? categoryLabel(product.category)}</p>
          <p className="text-xs text-muted">{currency(product.price)} / {product.unit}</p>
        </div> : product.sku,
        ...columns.map(({ render }) => render(product)),
        ...(isAdmin ? [isBrands || isPackaging || isPricing || isApplications || isSpecifications || isInci ? <div key="details-actions" className="flex gap-1">
          <button type="button" className="icon-btn size-8" title={`Edit ${editLabel}`}
            aria-label={`Edit ${editLabel} for ${product.name}`} onClick={() => openDetailsAction(product, false)}>
            <Pencil aria-hidden="true" className="size-3.5" />
          </button>
          <button type="button" className="icon-btn size-8 text-clay" title={`Delete ${deleteLabel}`}
            disabled={isInci ? !product.inciName : isSpecifications ? !optionalSpecifications.some(({ key }) => product[key])
              : isApplications ? !product.benefits.length : isPricing ? product.price === 0 && product.cost === 0 : isPackaging ? !product.packaging : !product.brand && !product.principal}
            aria-label={`Delete ${deleteLabel} for ${product.name}`} onClick={() => openDetailsAction(product, true)}>
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div> : <button key="edit" type="button" className="btn-secondary" aria-label={`Edit ${product.name}`} onClick={() => setEditing(product)}>Edit</button>] : []),
      ] });
    }
  }

  if (sort !== "default") {
    rows.sort((a, b) => sort === "ascending" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name));
  }
  const pagination = usePagination(rows, JSON.stringify([term, sort]));
  return <div className="space-y-5">
    <PageHeader eyebrow="Catalogue" title={title} titleAs="h2"
      actions={isCategories ? isAdmin && <button type="button" className="btn-primary" onClick={() => openCategoryAction(undefined, "", false)}>
        <Plus className="size-4" /> Add category
      </button> : !isBrands && canAdd && <button type="button" className="btn-primary" onClick={() => setAdding(true)}><Plus className="size-4" /> Add Product</button>} />
    <section className="card overflow-hidden" aria-label={title}>
      {isCategories && settingsError && <div className="flex items-center gap-3 border-b border-line p-4">
        <p role="alert" className="text-sm text-clay">{settingsError}</p>
        <button type="button" className="btn-secondary" onClick={retry}>Retry</button>
      </div>}
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters search={search} onSearch={setSearch}
          label={isCategories ? "Search categories" : "Search products"}
          placeholder={isCategories ? "Search categories" : "Search products or SKU"}>
          <select aria-label={isCategories ? "Sort categories" : "Sort products"} className="select w-auto py-2 text-[11.5px]"
            value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="default">Default order</option>
            <option value="ascending">Name A to Z</option>
            <option value="descending">Name Z to A</option>
          </select>
          {search && <button type="button" className="btn-secondary" onClick={() => setSearch("")}>Clear search</button>}
        </SearchFilters>
        {sectionTabs}
      </div>
      {!hydrated ? <p role="status" className="p-4 text-sm text-muted">Loading catalogue...</p>
        : error && !products.length ? <p role="alert" className="p-4 text-sm text-clay">{error}</p>
        : !rows.length ? <div className="p-4"><EmptyState title={term ? "No matching results" : "No products yet"} /></div>
        : <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[470px]">
              <thead><tr>{headers.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{pagination.items.map((row) => <tr key={row.id}>
                {row.cells.map((cell, index) => <td key={headers[index]}>{cell}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </>}
      {hydrated && pagination.total > 0 && (
        <Pagination label={`${title} pages`} {...pagination}
          summary={<>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} {isCategories ? "categories" : "products"}</>} />
      )}
    </section>
    {canAdd && adding && <AddProductModal open onClose={() => setAdding(false)} onCreated={() => setSearch("")} />}
    {isAdmin && editing && <AddProductModal open product={editing} onClose={() => setEditing(undefined)} />}
    {isAdmin && detailsAction && <Modal open size="sm"
      title={detailsAction.remove ? `Delete ${deleteLabel}?` : `Edit ${editLabel}`}
      description={detailsAction.product.name} onClose={() => { if (!pending.current) setDetailsAction(undefined); }}>
      <form onSubmit={(event) => void saveDetails(event)} className="space-y-4">
        {detailsAction.remove ? <p className="text-sm text-muted">{isPricing
          ? "This sets the selling price and cost price to ₹0 for this product."
          : isSpecifications ? "This clears the CAS number, grade, lot or batch, and safety data sheet URL. The chemical name and form are kept."
            : `This clears ${deleteLabel} for this product.`}</p>
          : <fieldset disabled={savingDetails} className="space-y-3">
            {isSpecifications ? <>
              <label className="grid gap-1 text-sm font-semibold">Chemical name
                <input className="input" name="chemicalName" minLength={2} maxLength={180}
                  required={isChemicalCategory(detailsAction.product.category) || Boolean(detailsAction.product.chemicalName)} defaultValue={detailsAction.product.chemicalName} />
              </label>
              <label className="grid gap-1 text-sm font-semibold">Form
                <select className="select" name="form" defaultValue={detailsAction.product.form}>
                  {(isChemicalCategory(detailsAction.product.category) ? chemicalProductForms : [...chemicalProductForms, ...legacyProductForms])
                    .map((form) => <option key={form} value={form}>{form}</option>)}
                </select>
              </label>
              {optionalSpecifications.map(({ key, label, ...attributes }) => <label key={key} className="grid gap-1 text-sm font-semibold">{label}
                <input className="input" name={key} defaultValue={detailsAction.product[key]} {...attributes} />
              </label>)}
            </> : isApplications ? <label className="grid gap-1 text-sm font-semibold">Applications
              <span className="text-xs font-normal text-muted">Enter one application per line.</span>
              <textarea className="input" name="applications" rows={5} defaultValue={detailsAction.product.benefits.join("\n")} />
            </label> : detailFields.map(([field, label]) => <label key={field} className="grid gap-1 text-sm font-semibold">{label}
                <input className="input" name={field} required={isPricing || field === "unit"} defaultValue={detailsAction.product[field]}
                  {...(isPricing ? { type: "number", min: 0, max: 2147483647, step: 1 } : { maxLength: 180 })} />
              </label>)}
          </fieldset>}
        {detailsError && <p role="alert" className="text-sm text-clay">{detailsError}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={savingDetails} onClick={() => setDetailsAction(undefined)}>Cancel</button>
          <button type="submit" className={detailsAction.remove ? "btn-secondary text-clay" : "btn-primary"} disabled={savingDetails}>
            {savingDetails ? "Saving..." : detailsAction.remove ? "Delete" : "Save"}
          </button>
        </div>
      </form>
    </Modal>}
    {isAdmin && categoryAction && <Modal open size="sm" title={categoryAction.remove ? "Delete category?" : categoryAction.id ? "Edit category" : "Add category"}
      description={categoryAction.label} onClose={() => { if (!pending.current) setCategoryAction(undefined); }}>
      <form onSubmit={(event) => void saveCategory(event)} className="space-y-4">
        {categoryAction.remove ? <p className="text-sm text-muted">Move any products in this category to another category before deleting it.</p>
          : <label className="grid gap-1 text-sm font-semibold">Category name
            <input className="input" name="label" maxLength={80} required defaultValue={categoryAction.label} />
          </label>}
        {categoryError && <p role="alert" className="text-sm text-clay">{categoryError}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={savingCategory} onClick={() => setCategoryAction(undefined)}>Cancel</button>
          <button type="submit" className={categoryAction.remove ? "btn-secondary text-clay" : "btn-primary"} disabled={savingCategory}>
            {savingCategory ? "Saving..." : categoryAction.remove ? "Delete category" : categoryAction.id ? "Save category" : "Add category"}
          </button>
        </div>
      </form>
    </Modal>}
  </div>;
}
