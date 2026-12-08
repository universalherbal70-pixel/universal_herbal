import { notFound } from "next/navigation";
import { productManagementNavigation } from "@herbal/config";
import { ProductManagement } from "@/components/products/product-management";

export function generateStaticParams() {
  return productManagementNavigation.items
    .filter(({ href }) => href.startsWith("/product-management/"))
    .map(({ href }) => ({ section: href.slice("/product-management/".length) }));
}

export default async function ProductManagementPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = productManagementNavigation.items.find(({ href }) => href === `/product-management/${section}`);
  if (!item) notFound();
  return <ProductManagement key={section} section={section} title={item.label} />;
}
