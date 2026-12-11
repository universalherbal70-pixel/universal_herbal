import { redirect } from "next/navigation";

export default function PurchaseReturnsPage() {
  return redirect("/purchasing?section=purchase-returns");
}
