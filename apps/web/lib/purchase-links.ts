import type { PurchaseOrder } from "@herbal/types";

export function purchaseLink(order: PurchaseOrder) {
  const section = order.approvedAt ? "goods-receipts" : order.status === "ordered" ? "approvals" : "purchase-orders";
  const params = new URLSearchParams({ section, search: order.number });
  if (order.approvedAt) params.set("order", order.id);
  return "/purchasing?" + params;
}

export const qualityLink = (reference: string) => "/quality-control?" + new URLSearchParams({ search: reference });
export const batchLink = (batch: string, productId: string, trace = false) =>
  "/batch-expiry?" + new URLSearchParams({ section: trace ? "tracking" : "batch-list", search: batch, productId });
export const inboundLink = (search: string) =>
  "/logistics?" + new URLSearchParams({ section: "purchase-inbound", search });

export const warehouseLink = (order: string) =>
  "/inventory/warehouses?" + new URLSearchParams({ section: "received", search: order });
