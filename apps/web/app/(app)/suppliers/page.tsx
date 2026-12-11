"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { suppliersSections } from "@herbal/config";
import { SuppliersWorkspace, type SupplierSection } from "@/components/suppliers/suppliers-workspace";
import { PageHeader } from "@/components/ui/page-header";

export default function SuppliersPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Suppliers Dashboard" />}><SuppliersDashboard /></Suspense>;
}

function SuppliersDashboard() {
  const params = useSearchParams();
  const requested = params.get("section");
  const section = requested && Object.hasOwn(suppliersSections, requested) ? requested as SupplierSection
    : requested === "manufacturers" || requested === "principals" || requested === "price-lists" ? "products" : "list";
  const search = params.get("search") ?? "";
  return <SuppliersWorkspace key={JSON.stringify([section, search])} section={section} initialSearch={search} />;
}
