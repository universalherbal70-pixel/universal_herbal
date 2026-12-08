import { orderInvoicesNavItem } from "@herbal/config";
import { redirect } from "next/navigation";

export default function FinancePage() {
  redirect(orderInvoicesNavItem.href);
}
