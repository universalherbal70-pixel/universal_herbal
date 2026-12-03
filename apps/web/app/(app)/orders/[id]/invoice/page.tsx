import { OrderInvoice } from "@/components/orders/order-invoice";

export const instant = false;

// IDs are resolved from the API at request time; no static id list is bundled.
export default async function OrderInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderInvoice id={id} />;
}
