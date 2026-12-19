import { Suspense } from "react";
import { CreateCustomerForm } from "@/components/customers/create-customer-form";

export default function NewCustomerPage() {
  return <Suspense fallback={<p role="status">Loading contact form...</p>}><CreateCustomerForm /></Suspense>;
}
