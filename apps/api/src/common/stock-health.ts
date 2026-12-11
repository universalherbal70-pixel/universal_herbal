import type { StockHealth } from "@herbal/types";

export function stockHealth(onHand: number, reorderLevel: number): StockHealth {
  if (onHand <= 0) return "out";
  if (onHand <= reorderLevel * 0.5) return "critical";
  if (onHand <= reorderLevel) return "low";
  return "healthy";
}
