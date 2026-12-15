import { Suspense } from "react";
import { LogisticsWorkspace } from "@/components/logistics/logistics-workspace";
import { PageHeader } from "@/components/ui/page-header";

export default function LogisticsPage() {
  return <Suspense fallback={<PageHeader eyebrow="ERP" title="Logistics" />}><LogisticsWorkspace /></Suspense>;
}
