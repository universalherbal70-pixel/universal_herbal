import { Suspense } from "react";
import { AccountEditor } from "@/components/accounts/account-editor";

type AccountParams = Promise<{ id: string }>;

async function EditAccountFromParams({ params }: { params: AccountParams }) {
  const { id } = await params;
  return <AccountEditor key={id} id={id} />;
}

export default function EditAccountPage({ params }: { params: AccountParams }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading account…</p>}>
      <EditAccountFromParams params={params} />
    </Suspense>
  );
}
