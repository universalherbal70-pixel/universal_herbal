import { Suspense } from "react";
import { SampleManagement } from "@/components/products/sample-management";

export default function SampleManagementPage() {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading sample dashboard...</p>}><SampleManagement /></Suspense>;
}
