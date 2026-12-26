"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { BusinessAccount } from "@herbal/types";
import { getBusinessAccount } from "@/lib/api";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";

export function CreateCustomerForm() {
  const router = useRouter();
  const params = useSearchParams();
  const dealId = params.get("dealId") || undefined;
  const companyId = params.get("companyId");
  const [company, setCompany] = useState<BusinessAccount>();
  const [failedId, setFailedId] = useState<string>();

  useEffect(() => {
    if (!companyId) return;
    let current = true;
    getBusinessAccount(companyId).then(
      (account) => { if (current) setCompany(account); },
      () => { if (current) setFailedId(companyId); },
    );
    return () => { current = false; };
  }, [companyId]);


  if (companyId && failedId === companyId) return <p role="alert">Could not load the selected company. <Link href="/accounts">Back to Companies</Link></p>;
  if (companyId && company?.id !== companyId) return <p role="status">Loading company...</p>;
  const back = dealId ? "/deals/" + encodeURIComponent(dealId) : companyId ? "/accounts/" + encodeURIComponent(companyId) + "?contacts=all" : "/customers";
  return <DealRecordDrawer kind="contact" company={companyId ? company : undefined} dealId={dealId} close={() => router.replace(back)} />;
}
