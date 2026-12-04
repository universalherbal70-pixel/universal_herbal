"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { currency } from "@herbal/shared";
import { customerTypeLabels, type BusinessAccount, type BusinessAddress } from "@herbal/types";
import { AccountActions } from "@/components/accounts/account-actions";
import { RecordDocumentTabs } from "@/components/documents/record-document-tabs";
import { PageHeader } from "@/components/ui/page-header";
import { getBusinessAccount } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

function AddressDetails({ title, address }: { title: string; address?: BusinessAddress }) {
  const entries = [address?.building, address?.line1, address?.city, address?.state, address?.postalCode, address?.country].filter(Boolean);
  const coordinates = [address?.latitude, address?.longitude].filter((value) => value !== undefined);
  return (
    <section className="card min-w-0 p-5">
      <h2 className="section-title">{title}</h2>
      <p className="mt-3 break-words text-sm text-ink-soft">{entries.join(", ") || "No address entered."}</p>
      {coordinates.length ? <p className="mt-1 text-sm text-muted">{coordinates.join(", ")}</p> : null}
    </section>
  );
}

export function AccountDetails({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useCrm();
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

  const back = <Link href="/accounts" className="btn-secondary">Back to Accounts</Link>;
  if (error) return <div className="space-y-4"><PageHeader eyebrow="Sales / Accounts" title="Account" actions={back} /><p role="alert" className="text-sm text-clay">{error}</p></div>;
  if (!account || account.id !== id) return <p role="status" className="text-sm text-muted">Loading account…</p>;
  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {user?.role === "admin" ? <AccountActions account={account} onDeleted={() => router.push("/accounts")} /> : null}
      {back}
    </div>
  );

  const fields = [
    ["Account owner", account.ownerName],
    ["Rating", account.rating],
    ["Account site", account.site],
    ["Phone", account.phone],
    ["Parent account", account.parentId ? <Link className="text-forest hover:underline" href={`/accounts/${account.parentId}`}>{account.parentName ?? "View account"}</Link> : undefined],
    ["Fax", account.fax],
    ["Account number", account.number],
    ["Website", account.website && /^https?:\/\//i.test(account.website) ? <a className="text-forest hover:underline" href={account.website} target="_blank" rel="noreferrer">{account.website}</a> : account.website],
    ["Account type", account.type ? customerTypeLabels[account.type] : undefined],
    ["Ticker symbol", account.ticker],
    ["Industry", account.industry],
    ["Ownership", account.ownership],
    ["Annual revenue", account.annualRevenue === undefined ? undefined : currency(account.annualRevenue)],
    ["Employees", account.employees?.toLocaleString("en-IN")],
    ["SIC code", account.sicCode],
    ["Email", account.email],
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales / Accounts" title={account.name} actions={actions} />
      <RecordDocumentTabs record={{ kind: "company", id: account.id, name: account.name }}>
        <section className="card p-5 sm:p-6">
          <h2 className="section-title">Account information</h2>
          <dl className="mt-3 grid gap-x-6 md:grid-cols-2">
            {fields.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-line/70 py-3 text-sm">
                <dt className="text-muted">{label}</dt>
                <dd className="break-words text-ink">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="grid gap-4 md:grid-cols-2">
          <AddressDetails title="Billing address" address={account.billingAddress} />
          <AddressDetails title="Shipping address" address={account.shippingAddress} />
        </div>
      </RecordDocumentTabs>
    </div>
  );
}
