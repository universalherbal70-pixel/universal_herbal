"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { BusinessAccount } from "@herbal/types";
import { useRouter } from "next/navigation";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { PageHeader } from "@/components/ui/page-header";
import { getBusinessAccount } from "@/lib/api";

export function AccountEditor({ id }: { id: string }) {
  const router = useRouter();
  const [account, setAccount] = useState<BusinessAccount>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    getBusinessAccount(id).then((data) => {
      if (current) setAccount(data);
    }).catch((caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : "Could not load the account.");
    });
    return () => { current = false; };
  }, [id]);

  const back = (
    <Link href={account ? `/accounts/${account.id}` : "/accounts"} className="btn-secondary">
      <ArrowLeft aria-hidden="true" className="size-4" /> Back to {account ? "Account" : "Accounts"}
    </Link>
  );

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Sales / Accounts" title="Edit Account" actions={back} />
        <p role="alert" className="text-sm text-clay">{error}</p>
      </div>
    );
  }
  if (!account || account.id !== id) return <p role="status" className="text-sm text-muted">Loading account…</p>;

  return <DealRecordDrawer kind="company" editAccount={account} onCompany={setAccount}
    close={() => router.replace("/accounts/" + encodeURIComponent(id))} />;
}
