import type {
  CustomerStatus,
  InventoryMovement,
  LeadStage,
  OrderStatus,
  PaymentStatus,
  StockHealth,
} from "@herbal/types";

export const currency = (value: number, compact = false): string => {
  if (compact) {
    if (Math.abs(value) >= 10_000_000) return `₹${(value / 10_000_000).toFixed(2)}Cr`;
    if (Math.abs(value) >= 100_000) return `₹${(value / 100_000).toFixed(2)}L`;
    if (Math.abs(value) >= 1_000) return `₹${(value / 1_000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
};

export const number = (value: number): string =>
  new Intl.NumberFormat("en-IN").format(value);

export const percent = (value: number, digits = 1): string =>
  `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;

export const formatDate = (value: string | Date, style: "short" | "long" = "short"): string => {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: style === "long" ? "long" : "short",
    year: "numeric",
  }).format(date);
};

export const formatDateTime = (value: string | Date): string => {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

export const timeAgo = (value: string | Date, now = new Date()): string => {
  const date = typeof value === "string" ? new Date(value) : value;
  const diff = now.getTime() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date);
};

export const initialsOf = (name: string): string =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

export const customerStatusStyles: Record<CustomerStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  vip: "bg-amber-50 text-amber-700 ring-amber-600/20",
  "at-risk": "bg-rose-50 text-rose-700 ring-rose-600/20",
  new: "bg-sky-50 text-sky-700 ring-sky-600/20",
  inactive: "bg-stone-100 text-stone-600 ring-stone-500/20",
};

export const orderStatusLabels: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const orderStatusStyles: Record<OrderStatus, string> = {
  pending: "bg-yellow-100 text-yellow-900 ring-yellow-500/30",
  confirmed: "bg-green-100 text-green-800 ring-green-600/25",
  packed: "bg-purple-100 text-purple-800 ring-purple-600/25",
  shipped: "bg-amber-50 text-amber-700 ring-amber-600/20",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

export const paymentStatusStyles: Record<PaymentStatus, string> = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  partial: "bg-amber-50 text-amber-700 ring-amber-600/20",
  pending: "bg-stone-100 text-stone-600 ring-stone-500/20",
  refunded: "bg-violet-50 text-violet-700 ring-violet-600/20",
  overdue: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

export const leadStageLabels: Record<LeadStage, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const stockHealthStyles: Record<StockHealth, string> = {
  healthy: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  low: "bg-amber-50 text-amber-700 ring-amber-600/20",
  critical: "bg-orange-50 text-orange-700 ring-orange-600/20",
  out: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

export const stockHealthOf = (onHand: number, reorderLevel: number): StockHealth => {
  if (onHand <= 0) return "out";
  if (onHand <= reorderLevel * 0.5) return "critical";
  if (onHand <= reorderLevel) return "low";
  return "healthy";
};

export const movementLabel = (type: InventoryMovement["type"]): string =>
  type === "in" ? "Stock in" : type === "out" ? "Stock out" : "Adjustment";

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const cx = (...values: Array<string | false | null | undefined>): string =>
  values.filter(Boolean).join(" ");

export const percentageChange = (current: number, previous: number): number => {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
};

export const taxRate = 0.05;
export const freeShippingThreshold = 2500;
export const standardShipping = 120;
