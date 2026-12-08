"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ExternalLink, Plus, Search } from "lucide-react";
import { productCategories } from "@herbal/config";
import { currency } from "@herbal/shared";
import type { Product } from "@herbal/types";
import { AddProductModal } from "@/components/products/add-product-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useCrm } from "@/lib/crm-store";

const unknown = "-";
const categoryLabels = new Map<string, string>(productCategories.map(({ id, label }) => [id, label]));
const categoryLabel = (category: string) => categoryLabels.get(category) ?? category.replaceAll("-", " ");
const text = (value?: string) => value || unknown;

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
}

export function ProductManagement({ section, title }: { section: string; title: string }) {
  const { state, user, hydrated, error } = useCrm();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Product>();
  const term = search.trim().toLowerCase();
  const products = state.products.filter((product) => product.status !== "archived");
  const isCategories = section === "categories";
  const isAdmin = user?.role === "admin";
  const canAdd = isAdmin || user?.role === "sales";
  const columns = productColumns[section] ?? [];
  const headers = isCategories ? ["Category", "Products", "Active"] : [
    "Product", "SKU", ...columns.map(({ label }) => label), ...(isAdmin ? ["Action"] : []),
  ];

  const rows: Row[] = [];
  if (isCategories) {
    const totals = new Map(productCategories.map(({ id }) => [id as string, { total: 0, active: 0 }]));
    for (const product of products) {
      const group = totals.get(product.category) ?? { total: 0, active: 0 };
      group.total += 1;
      if (product.status === "active") group.active += 1;
      totals.set(product.category, group);
    }
    for (const [id, metrics] of totals) {
      const label = categoryLabel(id);
      if (!label.toLowerCase().includes(term)) continue;
      rows.push({ id, cells: [
        <Link key={id} href={`/products?category=${encodeURIComponent(id)}`} className="font-semibold capitalize text-forest hover:underline">{label}</Link>,
        metrics.total, metrics.active,
      ] });
    }
  } else {
    for (const product of products) {
      if (term && ![product.name, product.sku, product.brand, product.principal, product.inciName, product.chemicalName,
        product.casNumber, product.grade, product.lotNumber, product.packaging, product.form, product.unit, ...product.benefits]
        .some((value) => value?.toLowerCase().includes(term))) continue;
      rows.push({ id: product.id, cells: [
        <Link key={product.id} href={`/products?search=${encodeURIComponent(product.sku)}`} className="font-semibold text-forest hover:underline">{product.name}</Link>,
        product.sku,
        ...columns.map(({ render }) => render(product)),
        ...(isAdmin ? [<button key="edit" type="button" className="btn-secondary" onClick={() => setEditing(product)}>Edit</button>] : []),
      ] });
    }
  }

  const pagination = usePagination(rows, term);
  return <div className="space-y-5">
    <PageHeader eyebrow="Product Management" title={title}
      actions={canAdd && <Link href="/products?new=1" className="btn-primary"><Plus className="size-4" /> Add sample</Link>} />
    <section className="card overflow-hidden" aria-label={title}>
      <div className="border-b border-line p-4">
        <label className="relative block max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" aria-label={isCategories ? "Search categories" : "Search products"}
            placeholder={isCategories ? "Search categories" : "Search products"} value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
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
          <Pagination label={`${title} pages`} {...pagination} />
        </>}
    </section>
    {isAdmin && editing && <AddProductModal open product={editing} onClose={() => setEditing(undefined)} />}
  </div>;
}
