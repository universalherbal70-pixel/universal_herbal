import { isChemicalCategory, type Order, type OrderStatus, type Product } from "@herbal/types";

export type SalesOrderTab = "all" | Exclude<OrderStatus, "packed">;

export function salesOrdersHref(tab: SalesOrderTab) {
  const params = new URLSearchParams();
  if (tab !== "all") params.set("tab", tab);
  return params.size ? `/orders?${params}` : "/orders";
}

export function orderIsAwaitingDispatch(order: Pick<Order, "status" | "courierPartner">) {
  return order.status === "packed" && Boolean(order.courierPartner);
}

export function orderMatchesTab(order: Pick<Order, "status">, tab: SalesOrderTab) {
  return tab === "all" || order.status === tab || (tab === "confirmed" && order.status === "packed");
}

/**
 * The Overview surfaces a snapshot of the latest orders, so links out of
 * Overview need an explicit snapshot limit.
 */
export const OVERVIEW_ORDER_LIMIT = 18;

export function latestOrders(orders: Order[], limit = OVERVIEW_ORDER_LIMIT) {
  return [...orders]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export const orderCatalogues = {
  chemical: "Chemical",
  legacy: "Legacy",
  mixed: "Mixed",
  unknown: "Unclassified",
} as const;

export function orderCatalogue(order: Order, products: ReadonlyMap<string, Product>): keyof typeof orderCatalogues {
  let chemical = false;
  let legacy = false;
  let unknown = false;

  for (const { productId } of order.items) {
    const product = products.get(productId);
    if (!product) unknown = true;
    else if (isChemicalCategory(product.category)) chemical = true;
    else legacy = true;
  }

  if (chemical && legacy) return "mixed";
  if (unknown) return "unknown";
  if (chemical) return "chemical";
  return legacy ? "legacy" : "unknown";
}

export function orderChemicalIdentifiers(product?: Product) {
  if (!product || !isChemicalCategory(product.category)) return "";
  return [product.casNumber && `CAS ${product.casNumber}`, product.grade, product.lotNumber && `Lot ${product.lotNumber}`]
    .filter(Boolean)
    .join(" ? ");
}
