import { CustomerDetail } from "@/components/customers/customer-detail";

export const instant = false;

// IDs are resolved from the API at request time; no static id list is bundled.
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerDetail key={id} id={id} />;
}
