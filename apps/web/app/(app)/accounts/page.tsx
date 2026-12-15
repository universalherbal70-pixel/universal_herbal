"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { customerTypeLabels, customerTypes, type BusinessAccount } from "@herbal/types";
import { Building2, Globe, Plus } from "lucide-react";
import { AccountActions } from "@/components/accounts/account-actions";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { useCrm } from "@/lib/crm-store";
import { listBusinessAccounts } from "@/lib/api";

export default function AccountsPage() {
  const { user } = useCrm();
  const isAdmin = user?.role === "admin";
  const [businessAccounts, setBusinessAccounts] = useState<BusinessAccount[]>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [owner, setOwner] = useState("");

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

  const query = search.trim().toLowerCase();
  const ownerOptions = new Map(accounts.flatMap((account) =>
    account.ownerId ? [[account.ownerId, account.ownerName ?? "Owner unavailable"] as const] : []));
  const typeCounts = new Map<string, number>();
  for (const account of accounts) {
    const id = account.type ?? "uncategorized";
    typeCounts.set(id, (typeCounts.get(id) ?? 0) + 1);
  }
  const visible = accounts.filter((account) =>
    (type === "all" || type === (account.type ?? "uncategorized")) &&
    (!owner || owner === (account.ownerId ?? "unassigned")) &&
    [account.name, account.email, account.phone, account.website, account.ownerName, account.number]
      .some((value) => value?.toLowerCase().includes(query)));
  const pagination = usePagination(visible, JSON.stringify([query, type, owner]));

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
      <section aria-label="Account directory" className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <SearchFilters search={search} onSearch={setSearch} label="Search accounts" placeholder="Search name, email, phone or website">
            <select aria-label="Account owner" className="select w-auto py-2 text-[11.5px]" value={owner} onChange={(event) => setOwner(event.target.value)}>
              <option value="">All owners</option>
              {[...ownerOptions].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              {accounts.some((account) => !account.ownerId) && <option value="unassigned">Unassigned</option>}
            </select>
          </SearchFilters>
          <Tabs items={[
            { id: "all", label: "All", count: accounts.length },
            ...customerTypes.map((id) => ({ id, label: customerTypeLabels[id], count: typeCounts.get(id) ?? 0 })),
            ...(typeCounts.has("uncategorized") || type === "uncategorized"
              ? [{ id: "uncategorized", label: "Uncategorized", count: typeCounts.get("uncategorized") ?? 0 }] : []),
          ]} value={type} onChange={setType} layoutId="account-type-tabs" />
        </div>
        {visible.length ? <>
          <div className="overflow-x-auto">
            <table className="data-table min-w-[48rem]">
              <thead>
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
                          <Avatar initials={account.name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")} size="sm" />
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
          <Pagination label="Account pages" {...pagination}
            summary={<>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching accounts</>} />
        </> : businessAccounts ? (
          <div className="p-4">
            <EmptyState icon={<Building2 aria-hidden="true" className="size-6" />}
              title={accounts.length ? "No accounts match your filters" : "No business accounts yet"} />
          </div>
        ) : !error ? <p role="status" className="p-4 text-sm text-muted">Loading accounts...</p> : null}
      </section>
    </div>
  );
}
