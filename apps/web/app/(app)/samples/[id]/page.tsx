import { SampleRequestDetail } from "@/components/products/sample-request-detail";

export const instant = false;

export default async function SampleRequestPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string | string[]; product?: string | string[] }>;
}) {
  const [{ id }, { view, product }] = await Promise.all([params, searchParams]);
  const query = new URLSearchParams();
  if (typeof view === "string" && view) query.set("view", view);
  if (typeof product === "string" && product) query.set("product", product);
  return <SampleRequestDetail key={id} id={id} backHref={query.size ? `/samples?${query}` : "/samples"} />;
}
