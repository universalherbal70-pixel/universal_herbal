import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { productManagementNavigation } from "@herbal/config";

export function generateStaticParams() {
  return productManagementNavigation.items
    .filter(({ href }) => href.startsWith("/product-management/"))
    .map(({ href }) => ({ section: href.slice("/product-management/".length) }));
}

type ProductManagementPageProps = { params: Promise<{ section: string }> };

export default function ProductManagementPage({ params }: ProductManagementPageProps) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading product management...</p>}>
      <ProductManagementSection params={params} />
    </Suspense>
  );
}

async function ProductManagementSection({ params }: ProductManagementPageProps) {
  const { section } = await params;
  const item = productManagementNavigation.items.find(({ href }) => href === `/product-management/${section}`);
  if (!item) notFound();
  return redirect(`/products?section=${encodeURIComponent(section)}`);
}
