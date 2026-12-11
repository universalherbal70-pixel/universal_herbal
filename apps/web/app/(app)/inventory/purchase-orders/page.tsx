import { redirect } from "next/navigation";

export default function PurchaseOrdersPage() {
  return redirect("/purchasing?section=purchase-orders");
}
