"use client";

import { Suspense, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  Boxes,
  Download,
  FlaskConical,
  FileSpreadsheet,
  Beaker,
  Package,
  Pencil,
  Plus,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import { isChemicalCategory, type Product } from "@herbal/types";
import { currency, stockHealthOf } from "@herbal/shared";
import { productCategories, productManagementNavigation } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { useProductCategorySettings } from "@/lib/use-product-category-settings";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { SearchFilters } from "@/components/ui/search-filters";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AddProductModal } from "@/components/products/add-product-modal";
import { ProductArt } from "@/components/products/product-art";
import { ProductManagement } from "@/components/products/product-management";
import { useToast } from "@/components/ui/toast";
import { cn, downloadCsv } from "@/lib/utils";

type SortKey = "bestselling" | "price" | "stock" | "name";

const productSections = productManagementNavigation.items.map((item) => ({
  label: item.label,
  id: item.href === "/products" ? "all" : item.href.slice("/product-management/".length),
}));
const dashboardTabs = productSections.filter(({ id }) => ["all", "categories", "details"].includes(id));

export default function ProductsPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Product Dashboard" />}><ProductCatalogue /></Suspense>;
}

function ProductCatalogue() {
  const router = useRouter();
  const params = useSearchParams();
  const initialSearch = params.get("search") ?? "";
  const initialAdd = params.get("new") === "1";
  const initialCategory = params.get("category") ?? undefined;
  const orderMode = params.get("orderDraft") === "1";
  const active = productSections.find(({ id }) => id === params.get("section")) ?? productSections[0];
  const sectionTabs = !orderMode && <nav aria-label="Product dashboard sections">
    <Tabs items={dashboardTabs} value={dashboardTabs.some(({ id }) => id === active.id) ? active.id : "details"} onChange={(id) => {
      router.push(id === "all" ? "/products" : `/products?section=${encodeURIComponent(id)}`, { scroll: false });
    }} layoutId="product-dashboard-tabs" />
  </nav>;
  const catalogue = <ProductsContent key={JSON.stringify([initialSearch, initialAdd, initialCategory])}
    initialSearch={initialSearch} initialAdd={initialAdd} initialCategory={initialCategory} orderMode={orderMode} sectionTabs={sectionTabs} />;
  if (orderMode) return catalogue;

  return <div className="space-y-5">
    <PageHeader eyebrow="ERP" title="Product Dashboard" />
    {active.id === "all" ? catalogue : <ProductManagement key={active.id} section={active.id} title={active.label} sectionTabs={sectionTabs} />}
  </div>;
}

function ProductsContent({ initialSearch, initialAdd, initialCategory, orderMode, sectionTabs }: {
  initialSearch: string; initialAdd: boolean; initialCategory?: string; orderMode: boolean; sectionTabs?: ReactNode;
}) {
  const { state, user, hydrated, deleteProduct, orderDraft, setOrderDraft } = useCrm();
  const picking = orderMode ? orderDraft : null;
  const orderQuantity = picking?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const addToOrder = (product: Product) => {
    setOrderDraft((current) => {
      if (!current || product.status === "archived" || product.stock <= 0) return current;
      const line = current.items.find((item) => item.productId === product.id);
      if ((line?.quantity ?? 0) >= product.stock) return current;
      const items = line
        ? current.items.map((item) => item === line ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current.items, { productId: product.id, quantity: 1 }];
      return { ...current, items };
    });
  };
  const isAdmin = user?.role === "admin";
  const canAddSamples = isAdmin || user?.role === "sales";
  const { toast } = useToast();
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setCategory] = useState(initialCategory);
  const [sort, setSort] = useState<SortKey>("bestselling");
  const [addOpen, setAddOpen] = useState(initialAdd);
  const [selected, setSelected] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const catalogueProducts = useMemo(() => state.products.filter(({ status }) => status !== "archived"), [state.products]);
  const categoryCounts = new Map<string, number>();
  for (const product of catalogueProducts) {
    categoryCounts.set(product.category, (categoryCounts.get(product.category) ?? 0) + 1);
  }
  const { settings: categorySettings, availableCategories } = useProductCategorySettings();
  const activeCategory = availableCategories.find(({ id }) => id === selectedCategory);
  const legacyCategory = selectedCategory && categoryCounts.has(selectedCategory) && !isChemicalCategory(selectedCategory)
    ? selectedCategory : undefined;
  const category = activeCategory?.id ?? legacyCategory ?? "all";

  const handleProductCreated = () => {
    // Make sure a product created from the order picker is visible even if the
    // current search or category filter would otherwise hide it.
    setSearch("");
    setCategory("all");
  };

  const stats = useMemo(() => {
    const active = state.products.filter((product) => product.status === "active");
    const retailValue = active.reduce((sum, product) => sum + product.price * product.stock, 0);
    const priced = active.filter(({ price }) => price > 0);
    const margin = priced.length
      ? priced.reduce((sum, product) => sum + (product.price - product.cost) / product.price, 0) /
        priced.length
      : null;
    const low = active.filter((product) => product.stock <= product.reorderLevel).length;
    const maxSold = catalogueProducts.reduce((max, product) => Math.max(max, product.soldThisMonth), 0);
    return { total: active.length, retailValue, margin, low, maxSold };
  }, [catalogueProducts, state.products]);

  const categoryMix = useMemo(() => {
    const sorted = state.insights.categories.filter(({ category }) => category !== "Legacy Catalogue").sort((a, b) => b.revenue - a.revenue);
    const totalRevenue = sorted.reduce((sum, item) => sum + item.revenue, 0);
    const top = sorted.slice(0, 2);
    const share = totalRevenue > 0
      ? Math.round((top.reduce((sum, item) => sum + item.revenue, 0) / totalRevenue) * 100)
      : 0;
    const label = (id: string) => productCategories.find((item) => item.id === id)?.label ?? id;
    return { top, share, label };
  }, [state.insights.categories]);

  const products = useMemo(() => {
    const term = search.trim().toLowerCase();
    return catalogueProducts
      .filter((product) => {
        const matchesSearch =
          !term ||
          [product.name, product.chemicalName, product.casNumber, product.grade, product.lotNumber, product.botanicalName, product.sku, ...product.benefits].filter(Boolean).join(" ")
            .toLowerCase()
            .includes(term);
        const matchesCategory = category === "all" || product.category === category;
        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => {
        if (sort === "price") return b.price - a.price;
        if (sort === "stock") return a.stock - b.stock;
        if (sort === "name") return a.name.localeCompare(b.name);
        return b.soldThisMonth - a.soldThisMonth;
      });
  }, [catalogueProducts, search, category, sort]);
  const pagination = usePagination(products, JSON.stringify([category, search.trim().toLowerCase(), sort]));

  const selectedLive = selected ? state.products.find((product) => product.id === selected.id) : null;
  const categoryTitle = activeCategory?.label ?? (legacyCategory
    ? categorySettings.find(({ id }) => id === legacyCategory)?.label ?? legacyCategory.replaceAll("-", " ")
    : "All products");

  const closeDetails = () => {
    if (deleting) return;
    setSelected(null);
    setConfirmDelete(false);
    setDeleteError("");
  };

  const removeSelected = async () => {
    if (!isAdmin || !selectedLive || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const result = await deleteProduct(selectedLive.id);
      toast({
        title: "archived" in result ? "Product archived" : "Product deleted",
        description: selectedLive.name,
      });
      setSelected(null);
      setConfirmDelete(false);
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : "Could not delete this product.");
    } finally {
      setDeleting(false);
    }
  };

  const exportCsv = () => {
    const header = [
      "name",
      "sku",
      "chemicalName",
      "casNumber",
      "grade",
      "lotNumber",
      "sdsUrl",
      "botanicalName",
      "Category",
      "Form",
      "Status",
      "Price",
      "Cost",
      "Stock",
      "Reorder level",
      "Sold this month",
      "Warehouse",
      "Unit",
      "Description",
    ];
    const rows = products.map((product) => [
      product.name,
      product.sku,
      product.chemicalName,
      product.casNumber,
      product.grade,
      product.lotNumber,
      product.sdsUrl,
      product.chemicalName ? "" : product.botanicalName,
      product.category,
      product.form,
      product.status,
      product.price,
      product.cost,
      product.stock,
      product.reorderLevel,
      product.soldThisMonth,
      product.warehouse,
      product.unit,
      product.description,
    ]);
    downloadCsv("chemical-samples.csv", header, rows);
    toast({ title: "Catalogue exported", description: `${products.length} products saved as CSV.`, tone: "info" });
  };

  const downloadImportTemplate = () => downloadCsv("chemical-sample-import-template.csv",
    ["sku", "name", "chemicalName", "casNumber", "grade", "lotNumber", "sdsUrl", "category", "form", "unit", "price", "cost", "stock", "reorderLevel", "warehouse", "description"],
    [["EXAMPLE-001", "Sodium chloride sample", "Sodium chloride", "7647-14-5", "", "", "", "inorganics", "solid", "100 g", 0, 0, 0, 0, "Sample store", "Example row. Replace it with your own sample details before importing."]],
  );

  return (
    <div className="space-y-5">
      <section className={orderMode ? "chemical-catalogue-hero rounded-[26px] border border-line px-5 py-5 shadow-card sm:px-7 sm:py-6" : "card px-4 py-4 sm:px-5"}>
        <PageHeader
          eyebrow="Catalogue"
          title={picking ? "Choose order items" : "All Products"}
          titleAs={orderMode ? "h1" : "h2"}
          description={picking ? "Add items to your order, then return to review it." : "Manage chemical samples, CAS numbers, lot details, safety data sheets, and stock."}
          actions={
            picking ? <>
              {canAddSamples ? <button type="button" onClick={() => setAddOpen(true)} className="btn-secondary">
                <Plus className="size-3.5" /> Add sample
              </button> : null}
              <Link href="/orders?new=1&resume=1" className="btn-primary">Review order ({orderQuantity}) <ArrowUpRight className="size-3.5" /></Link>
            </> :
            <>
              {canAddSamples && <>
                <Link href="/settings?tab=data&import=products" className="btn-secondary">
                  <FileSpreadsheet aria-hidden="true" className="size-3.5" /> Import
                </Link>
                <button type="button" className="btn-secondary" onClick={downloadImportTemplate}>Import template</button>
              </>}
              <button
                type="button"
                className="btn-secondary"
                onClick={exportCsv}
              >
                <Download className="size-3.5" /> Export
              </button>
              {canAddSamples ? <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
                <Plus className="size-3.5" /> Add Product
              </button> : null}
            </>
          }
        />
      </section>

      {!picking ? <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          { label: "Catalogue SKUs", value: String(catalogueProducts.length), hint: `${stats.total} active`, icon: <Package className="size-4" />, accent: "#155ca8" },
          { label: "Catalogue value", value: stats.total > 0 ? currency(stats.retailValue, true) : "—", hint: "Retail value of stock on hand", icon: <Boxes className="size-4" />, accent: "#3978a6" },
          { label: "Average margin", value: stats.margin === null ? "—" : `${Math.round(stats.margin * 100)}%`, hint: "Across active products", icon: <TrendingUp className="size-4" />, accent: "#c9a24b" },
          { label: "Need restocking", value: String(stats.low), hint: "At or below reorder level", icon: <FlaskConical className="size-4" />, accent: "#b06a7a" },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: index * 0.05 }}
            className="card p-4"
          >
            <div className="flex items-center justify-between">
              <p className="eyebrow">{stat.label}</p>
              <span className="flex size-7 items-center justify-center rounded-full" style={{ background: `${stat.accent}18`, color: stat.accent }}>
                {stat.icon}
              </span>
            </div>
            <p className="display mt-2 text-[25px] leading-none text-ink tabular">{stat.value}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </motion.div>
        ))}
      </section> : null}

      <section className="card overflow-hidden" aria-label="Product catalogue">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters search={search} onSearch={setSearch} label="Search products" placeholder="Search sample, CAS number, lot or SKU">
            {!orderMode && <select aria-label="Product category" className="select w-auto max-w-full py-2 text-[11.5px]"
              value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All categories ({catalogueProducts.length})</option>
              {availableCategories.map(({ id, label }) => (
                <option key={id} value={id}>{label} ({categoryCounts.get(id) ?? 0})</option>
              ))}
              {legacyCategory && !availableCategories.some(({ id }) => id === legacyCategory) && (
                <option value={legacyCategory}>{categoryTitle} ({categoryCounts.get(legacyCategory) ?? 0})</option>
              )}
            </select>}
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="select w-auto max-w-full py-2 text-[11.5px]"
              aria-label="Sort products"
            >
              <option value="bestselling">Bestselling</option>
              <option value="price">Highest price</option>
              <option value="stock">Lowest stock</option>
              <option value="name">Name A–Z</option>
            </select>
            {search && <button type="button" className="btn-secondary" onClick={() => setSearch("")}>Clear search</button>}
          </SearchFilters>
          {sectionTabs}
          {orderMode && <Tabs
            items={[
              { id: "all", label: "All", count: catalogueProducts.length },
              ...availableCategories.map((item) => ({
                id: item.id,
                label: item.label,
                count: categoryCounts.get(item.id) ?? 0,
              })),
            ]}
            value={category}
            onChange={setCategory}
            layoutId="product-category-tabs"
            className="w-full"
          />}
        </div>

        <h2 className="px-4 pt-4 text-[16px] font-bold text-ink">{categoryTitle}</h2>

        {!hydrated ? (
          <p role="status" className="p-4 text-sm text-muted">Loading catalogue…</p>
        ) : products.length === 0 ? (
          <EmptyState
            title="No products found"
            description="Try a different search or add a chemical sample to the catalogue."
            action={canAddSamples ? (
              <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
                <Plus className="size-3.5" /> {picking ? "Add sample" : "Add Product"}
              </button>
            ) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <AnimatePresence initial={false}>
              {pagination.items.map((product, index) => {
                const health = stockHealthOf(product.stock, product.reorderLevel);
                const margin = product.price > 0 ? Math.round(((product.price - product.cost) / product.price) * 100) : null;
                const quantity = picking?.items.find((item) => item.productId === product.id)?.quantity ?? 0;
                return (
                  <motion.article
                    layout
                    key={product.id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.35, delay: Math.min(index * 0.03, 0.3) }}
                    className="card card-hover group min-w-0 overflow-hidden"
                  >
                    <button type="button" onClick={() => setSelected(product)} className="block w-full text-left">
                      <ProductArt name={product.name} className="h-24" />
                      <div className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-bold text-ink group-hover:text-forest">{product.name}</p>
                            <p className="mt-0.5 truncate text-[10.5px] italic text-muted">{product.chemicalName || product.botanicalName}{product.casNumber ? ` / CAS ${product.casNumber}` : ""}</p>
                          </div>
                          <StatusBadge kind="stock" value={health} className="shrink-0" />
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                          <span className="chip bg-paper text-muted ring-line capitalize">{product.form}</span>
                          <span className="flex items-center gap-0.5">
                            <Star className="size-3 fill-gold text-gold" /> {product.rating || "New"}
                          </span>
                          <span className="ml-auto">{product.unit}</span>
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl border border-line/60 bg-paper/35 p-2">
                          <div className="min-w-0">
                            <p className="text-[8.5px] font-bold uppercase tracking-[0.1em] text-muted">Price</p>
                            <p className="mt-0.5 truncate text-[12px] font-bold text-ink tabular">{currency(product.price)}</p>
                          </div>
                          <div className="min-w-0 border-l border-line/60 pl-1.5">
                            <p className="text-[8.5px] font-bold uppercase tracking-[0.1em] text-muted">In stock</p>
                            <p className={cn("mt-0.5 truncate text-[12px] font-bold tabular", health === "out" ? "text-rose" : health === "healthy" ? "text-emerald" : "text-amber-600")}>
                              {product.stock} units
                            </p>
                          </div>
                          <div className="min-w-0 border-l border-line/60 pl-1.5">
                            <p className="text-[8.5px] font-bold uppercase tracking-[0.1em] text-muted">Margin</p>
                            <p className="mt-0.5 truncate text-[12px] font-bold text-ink tabular">{margin === null ? "—" : `${margin}%`}</p>
                          </div>
                        </div>

                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[9.5px] text-muted">
                            <span>Sold this month</span>
                            <span className="font-bold text-ink-soft tabular">{product.soldThisMonth}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-deep">
                            <div
                              className="h-full rounded-full bg-emerald/70"
                              style={{ width: `${stats.maxSold > 0 ? Math.min((product.soldThisMonth / stats.maxSold) * 100, 100) : 0}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line/60 px-3 py-2">
                      <span className="text-[9.5px] font-semibold text-muted">{product.sku} · {product.warehouse}</span>
                      {picking ? (
                        <button type="button" className="btn-secondary text-xs" onClick={() => addToOrder(product)}
                          disabled={product.status === "archived" || quantity >= product.stock}>
                          <Plus className="size-3.5" /> {quantity ? `Add another (${quantity})` : "Add to order"}
                        </button>
                      ) : <button
                        type="button"
                        onClick={() => setSelected(product)}
                        className="flex items-center gap-1 text-[10.5px] font-bold text-forest hover:underline"
                      >
                        Details <ArrowUpRight className="size-3" />
                      </button>}
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        )}
        {hydrated && pagination.total > 0 && (
          <Pagination label="Product pages" {...pagination} summary={<>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} products</>} />
        )}
      </section>

      <div className="card flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
            <Sparkles className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {categoryMix.top.length > 0 ? "Leading categories" : "No category revenue recorded"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {categoryMix.top.length > 0
                ? `${categoryMix.top.map((item) => categoryMix.label(item.category)).join(" and ")} account for ${categoryMix.share}% of recorded category revenue.`
                : "Category revenue will appear here once sales are recorded."}
            </p>
          </div>
        </div>
        <Link href="/reports" className="btn-secondary shrink-0 text-[11px]">
          See category report
        </Link>
      </div>

      {((canAddSamples && addOpen) || (isAdmin && editingProduct)) ? (
        <AddProductModal open product={editingProduct ?? undefined} onCreated={handleProductCreated} onClose={() => {
          setAddOpen(false);
          setEditingProduct(null);
        }} />
      ) : null}

      <Modal
        open={Boolean(selected)}
        onClose={closeDetails}
        title={confirmDelete ? "Delete product?" : selected?.name ?? "Product"}
        description={confirmDelete ? selected?.name : (selected?.chemicalName || selected?.botanicalName)}
        size={confirmDelete ? "sm" : "lg"}
        footer={
          confirmDelete && isAdmin ? (
            <>
              <button type="button" disabled={deleting} className="btn-secondary" onClick={() => {
                setConfirmDelete(false);
                setDeleteError("");
              }}>Cancel</button>
              <button type="button" disabled={deleting} className="btn-secondary text-clay" onClick={() => void removeSelected()}>
                {deleting ? "Removing…" : "Delete product"}
              </button>
            </>
          ) : selectedLive ? (
            <div className="flex w-full flex-wrap justify-end gap-2">
              <Link href={{ pathname: "/inventory", query: { search: selectedLive.sku } }} className="btn-secondary text-[11.5px]">
                <Boxes className="size-3.5" /> Open inventory
              </Link>
              {isAdmin ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      setEditingProduct(selectedLive);
                    }}
                    className="btn-primary text-[11.5px]"
                  >
                    <Pencil className="size-3.5" /> Edit product
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(true)} className="btn-secondary text-[11.5px] text-clay">
                    Delete product
                  </button>
                </div>
              ) : null}
            </div>
          ) : null
        }
      >
        {confirmDelete && isAdmin ? (
          <div className="space-y-3 text-sm text-muted">
            <p>This removes the product from the catalogue. Products linked to orders are archived to preserve order history.</p>
            {deleteError ? <p role="alert" className="text-clay">{deleteError}</p> : null}
          </div>
        ) : selectedLive ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
              <ProductArt name={selectedLive.name} className="h-[180px] rounded-2xl" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge kind="stock" value={stockHealthOf(selectedLive.stock, selectedLive.reorderLevel)} />
                  <span className="chip bg-paper text-muted ring-line capitalize">{selectedLive.form}</span>
                  <span className="chip bg-paper text-muted ring-line">{selectedLive.sku}</span>
                </div>
                {isChemicalCategory(selectedLive.category) && (
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    {[
                      ["CAS number", selectedLive.casNumber],
                      ["Grade", selectedLive.grade],
                      ["Lot / batch", selectedLive.lotNumber],
                      ["Unit", selectedLive.unit],
                    ].map(([label, value]) => <div key={label}><dt className="text-muted">{label}</dt><dd className="break-words font-semibold text-ink">{value || "\u2014"}</dd></div>)}
                    {selectedLive.sdsUrl && /^https?:\/\//i.test(selectedLive.sdsUrl) && (
                      <div><dt className="text-muted">Safety data sheet</dt><dd><a href={selectedLive.sdsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-forest underline">Open SDS</a></dd></div>
                    )}
                  </dl>
                )}
                <p className="mt-3 text-[12.5px] leading-relaxed text-ink-soft">{selectedLive.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {selectedLive.benefits.map((benefit) => (
                    <span key={benefit} className="chip bg-mint/50 text-forest ring-emerald/10">
                      <Beaker className="size-2.5" /> {benefit}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { label: "Selling price", value: currency(selectedLive.price) },
                { label: "Cost price", value: currency(selectedLive.cost) },
                { label: "Units on hand", value: String(selectedLive.stock) },
                { label: "Reorder level", value: String(selectedLive.reorderLevel) },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-line/70 bg-paper/30 p-3">
                  <p className="eyebrow">{stat.label}</p>
                  <p className="mt-1 text-[14px] font-bold text-ink tabular">{stat.value}</p>
                </div>
              ))}
            </div>

          </div>
        ) : null}
      </Modal>
    </div>
  );
}
