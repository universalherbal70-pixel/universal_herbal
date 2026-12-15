import type { PurchaseOrder, PurchasingRecord, PurchasingRecordKind } from "@herbal/types";

export const isOpenPurchaseRequest = (record: PurchasingRecord) =>
  record.kind === "requests" && !["Approved", "Converted to RFQ / PO", "Closed"].includes(record.status);

export const isOpenSupplierQuotation = (record: PurchasingRecord) =>
  record.kind === "supplier-quotations" && !record.purchaseOrder && record.status !== "Declined";

export const isPurchaseOrderDraft = (order: PurchaseOrder) => order.status === "draft";
export const isPurchaseOrderAwaitingApproval = (order: PurchaseOrder) => order.status === "ordered" && !order.approvedAt;
export const isPurchaseOrderApproved = (order: PurchaseOrder) => Boolean(order.approvedAt);

export function unlinkedPurchasingSources(sources: PurchasingRecord[], records: PurchasingRecord[], kind: PurchasingRecordKind) {
  const linked = new Set(records.filter((record) => record.kind === kind && record.status !== "Declined").map((record) => record.sourceId));
  return sources.filter((record) => !linked.has(record.id));
}
