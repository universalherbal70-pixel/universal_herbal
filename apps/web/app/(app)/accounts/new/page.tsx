"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";

function NewAccountForm() {
  const dealIds = useSearchParams().getAll("dealId");
  const router = useRouter();
  const dealId = dealIds.length === 1 ? dealIds[0] : undefined;
  return <DealRecordDrawer kind="company" dealId={dealId} onCompany={() => undefined}
    close={() => router.replace(dealId ? "/deals/" + encodeURIComponent(dealId) : "/accounts")} />;
}

export default function NewAccountPage() {
  return (
    <Suspense fallback={<p role="status">Loading company form...</p>}>
      <NewAccountForm />
    </Suspense>
  );
}
