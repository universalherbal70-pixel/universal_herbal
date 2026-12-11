import { redirect } from "next/navigation";

export default function PurchaseApprovalsPage() {
  return redirect("/purchasing?section=approvals");
}
