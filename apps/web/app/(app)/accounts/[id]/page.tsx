import { Suspense } from "react";
import { AccountDetails } from "@/components/accounts/account-details";

type AccountParams = Promise<{ id: string }>;

async function AccountFromParams({ params }: { params: AccountParams }) {
  const { id } = await params;
  return <AccountDetails key={id} id={id} />;
}

export default function AccountPage({ params }: { params: AccountParams }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading account…</p>}>
      <AccountFromParams params={params} />
    </Suspense>
  );
}
