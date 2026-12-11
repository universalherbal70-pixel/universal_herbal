import { redirect } from "next/navigation";

export default function AdjustmentsAndReturnsPage() {
  return redirect("/inventory?section=adjustments-returns");
}
