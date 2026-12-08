import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { financeNavigation, orderInvoicesNavItem } from "@herbal/config";
import type { SessionUser } from "@herbal/types";
import { FinanceWorkspace } from "@/components/finance/finance-workspace";
import { callApi } from "@/lib/server/api";

export default function FinanceSectionPage({ params }: { params: Promise<{ section: string }> }) {
  return <Suspense fallback={<p role="status" className="text-sm text-muted">Loading Finance…</p>}>
    <AuthorizedSection params={params} />
  </Suspense>;
}

async function AuthorizedSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "sales-orders" || section === "invoices") redirect(orderInvoicesNavItem.href);
  if (section === "purchase-orders") redirect("/finance/bills");
  if (section === "payments") redirect("/finance/payments-received");
  const item = financeNavigation.items.find(({ href }) => href === `/finance/${section}`);
  if (!item) notFound();
  const response = await callApi("auth/me", {}, { retry: false });
  if (response.status === 401) redirect("/login");
  if (!response.ok) return <p role="alert" className="text-sm text-rose">Could not verify access to Finance.</p>;
  const user = await response.json() as SessionUser;
  return <FinanceWorkspace key={section} section={section} title={item.label} canManage={user.role === "admin"} />;
}
