"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { SampleProductAddModal } from "@/components/products/sample-product-add-modal";
import { getBusinessAccount, listSampleAssignees } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

function NewCompanySample({ companyId }: { companyId: string }) {
  const router = useRouter();
  const { state, user, hydrated, error } = useCrm();
  const [data, setData] = useState<{ name: string; assignees: { id: string; name: string }[] }>();
  const [failed, setFailed] = useState(false);
  const back = `/accounts/${encodeURIComponent(companyId)}`;

  useEffect(() => {
    let current = true;
    Promise.all([getBusinessAccount(companyId), listSampleAssignees()]).then(
      ([account, assignees]) => { if (current) setData({ name: account.name, assignees }); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [companyId]);

  if (failed || error) return <p role="alert">Could not load sample options. <Link className="underline" href={back}>Back to company</Link></p>;
  if (!data || !hydrated) return <p role="status">Loading sample form...</p>;
  const customers = state.customers.filter((row) => row.contactDetails?.linkedCompanyIds?.length ? row.contactDetails.linkedCompanyIds.includes(companyId) : row.company?.trim().toLowerCase() === data.name.trim().toLowerCase());
  if (!customers.length) return (
    <section className="card space-y-4 p-5">
      <h1 className="section-title">{data.name}</h1>
      <p>Add a contact to this company before requesting a sample.</p>
      <div className="flex gap-2">
        <Link className="btn-secondary" href={back}>Back to company</Link>
        <Link className="btn-primary" href={{ pathname: "/customers/new", query: { companyId } }}>Add contact</Link>
      </div>
    </section>
  );
  return <SampleProductAddModal companyId={companyId} customers={customers} products={state.products}
    assignees={data.assignees} defaultAssignee={user?.id ?? ""} catalogueError={error}
    onClose={() => router.replace(back)} onSaved={() => router.replace(`${back}?samples=all`)} />;
}

function SampleFromCompany() {
  const companyId = useSearchParams().get("companyId");
  return companyId ? <NewCompanySample key={companyId} companyId={companyId} /> : <Link href="/samples">Go to sample requests</Link>;
}

export default function NewSamplePage() {
  return <Suspense fallback={<p role="status">Loading sample form...</p>}><SampleFromCompany /></Suspense>;
}
