import type { Order } from "@herbal/types";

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
