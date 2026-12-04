"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { customerTypeLabels, type BusinessAccount } from "@herbal/types";
import { Building2, Globe, Plus } from "lucide-react";
import { AccountActions } from "@/components/accounts/account-actions";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";
import { listBusinessAccounts } from "@/lib/api";

export default function AccountsPage() {
  const { user } = useCrm();
  const isAdmin = user?.role === "admin";
  const [businessAccounts, setBusinessAccounts] = useState<BusinessAccount[]>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listBusinessAccounts().then(({ data }) => {
      if (current) setBusinessAccounts(data);
    }).catch((caught: unknown) => {
      if (current) setError(caught instanceof Error ? caught.message : "Could not load accounts.");
    });
    return () => { current = false; };
  }, [reload, user?.id]);

  const accounts = businessAccounts ?? [];

  const pagination = usePagination(accounts);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Accounts"
        eyebrow="Sales"
        actions={
          <Link href="/accounts/new" className="btn-primary">
            <Plus aria-hidden="true" className="size-4" /> Create Account
          </Link>
        }
      />
      {error ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          {error}
          <button type="button" className="btn-secondary" onClick={() => { setError(""); setReload((value) => value + 1); }}>Retry</button>
        </div>
      ) : null}
      {accounts.length ? (
        <section aria-label="Account directory" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4">
            <span className="flex size-9 items-center justify-center rounded-xl bg-mint text-forest">
              <Building2 aria-hidden="true" className="size-4" />
            </span>
            <h2 className="text-sm font-bold text-ink">
              {accounts.length} {accounts.length === 1 ? "account" : "accounts"}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="border-b border-line bg-paper/50 text-ink-soft">
                <tr>
                  <th scope="col" className="px-4 py-3">Account name</th>
                  <th scope="col" className="px-4 py-3">Phone</th>
                  <th scope="col" className="px-4 py-3">Website</th>
                  <th scope="col" className="px-4 py-3">Account owner</th>
                  <th scope="col" className="px-4 py-3">Email</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  {isAdmin ? <th scope="col" className="w-px px-4 py-3">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-ink-soft">
                {pagination.items.map((account) => (
                  <tr key={account.id} className="transition-colors hover:bg-mint/30 focus-within:bg-mint/30">
                    <th scope="row" className="px-4 py-3 font-semibold">
                      <Link href={`/accounts/${account.id}`} className="inline-flex items-center gap-3 rounded-lg text-forest hover:underline">
                        <span aria-hidden="true">
                          <Avatar initials={account.name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")} accent="#2f7a54" size="sm" />
                        </span>
                        {account.name}
                      </Link>
                    </th>
                    <td className="whitespace-nowrap px-4 py-3">{account.phone || "—"}</td>
                    <td className="px-4 py-3 [overflow-wrap:anywhere]">
                      {account.website && /^https?:\/\//i.test(account.website) ? (
                        <a href={account.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-baseline gap-1.5 text-forest hover:underline">
                          <Globe aria-hidden="true" className="size-3.5 shrink-0 self-center text-emerald" />
                          <span>{account.website.replace(/^https?:\/\//i, "")}</span>
                        </a>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-3">{account.ownerName ?? "Unassigned"}</td>
                    <td className="px-4 py-3 [overflow-wrap:anywhere]">{account.email || "—"}</td>
                    <td className="px-4 py-3">{account.type ? customerTypeLabels[account.type] : "—"}</td>
                    {isAdmin ? (
                      <td className="w-px px-4 py-3">
                        <AccountActions account={account} compact onDeleted={() => setReload((value) => value + 1)} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination label="Account pages" {...pagination} />
        </section>
      ) : businessAccounts ? (
        <EmptyState icon={<Building2 aria-hidden="true" className="size-6" />} title="No business accounts yet" />
      ) : !error ? <p role="status" className="text-sm text-muted">Loading accounts…</p> : null}
    </div>
  );
}
