import { OrderDetail } from "@/components/orders/order-detail";

export const instant = false;

// IDs are resolved from the API at request time; no static id list is bundled.
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderDetail id={id} />;
}
