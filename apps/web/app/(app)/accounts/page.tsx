"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { customerTypeLabels, customerTypes, type BusinessAccount } from "@herbal/types";
import { Building2, ChevronRight, Globe, Mail, Phone, Plus } from "lucide-react";
import { AccountActions } from "@/components/accounts/account-actions";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { CompaniesHeader } from "@/components/accounts/companies-header";
import { SearchFilters } from "@/components/ui/search-filters";
import { useDirectoryTabs } from "@/components/ui/directory-tabs";
import { useCrm } from "@/lib/crm-store";
import { listBusinessAccounts } from "@/lib/api";

type CompanyFilters = { search: string; owner: string; type: string };

function matchesCompany(account: BusinessAccount, { type, owner, search }: CompanyFilters) {
  const query = search.trim().toLowerCase();
  return (type === "all" || type === (account.type ?? "uncategorized")) &&
    (!owner || owner === (account.ownerId ?? "unassigned")) &&
    (!query || [account.name, account.email, account.phone, account.website, account.ownerName, account.number]
      .some((value) => value?.toLowerCase().includes(query)));
}

export default function AccountsPage() {
  const { user } = useCrm();
  return <CompanyDirectory key={user?.id} />;
}

function CompanyDirectory() {
  const router = useRouter();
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
  const mine = accounts.filter((account) => user?.id && account.ownerId === user.id);
  const { tabBar, scope, search, type, owner, updateFilters } = useDirectoryTabs("company", user, accounts.length, mine.length,
    (filters) => accounts.filter((account) => matchesCompany(account, filters)).length);
  const scoped = scope === "mine" ? mine : accounts;

  const ownerOptions = new Map(accounts.flatMap((account) =>
    account.ownerId ? [[account.ownerId, account.ownerName ?? "Owner unavailable"] as const] : []));
  const typeCounts = new Map<string, number>();
  for (const account of scoped) {
    const id = account.type ?? "uncategorized";
    typeCounts.set(id, (typeCounts.get(id) ?? 0) + 1);
  }
  const visible = scoped.filter((account) => matchesCompany(account, { search, type, owner }));
  const pagination = usePagination(visible, JSON.stringify([scope, search, type, owner]), 10);

  return (
    <div className="space-y-4">
      <CompaniesHeader
        actions={
          <Link href="/accounts/new" className="btn-primary">
            <Plus aria-hidden="true" className="size-4" /> Create Company
          </Link>
        }
      />
      {error ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          {error}
          <button type="button" className="btn-secondary" onClick={() => { setError(""); setReload((value) => value + 1); }}>Retry</button>
        </div>
      ) : null}
      <section aria-label="Company directory" className="card min-w-0 overflow-hidden max-sm:[&_input[type=search]]:text-base">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4 max-sm:p-3">
          {tabBar}
          <SearchFilters search={search} onSearch={(search) => updateFilters({ search })} label="Search companies" placeholder="Search name, email, phone or website">
            {scope !== "mine" && <select aria-label="Company owner" className="select w-auto py-2 text-[11.5px] max-sm:min-h-11 max-sm:min-w-0 max-sm:max-w-full max-sm:flex-1 max-sm:truncate max-sm:pl-3 max-sm:pr-7" value={owner} onChange={(event) => updateFilters({ owner: event.target.value })}>
              <option value="">All owners</option>
              {[...ownerOptions].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              {accounts.some((account) => !account.ownerId) && <option value="unassigned">Unassigned</option>}
            </select>}
            <select aria-label="Company type" className="select w-auto py-2 text-[11.5px] max-sm:min-h-11 max-sm:min-w-0 max-sm:max-w-full max-sm:flex-1 max-sm:truncate max-sm:pl-3 max-sm:pr-7" value={type} onChange={(event) => updateFilters({ type: event.target.value })}>
              <option value="all">All types</option>
              {customerTypes.map((id) => (
                <option key={id} value={id}>{customerTypeLabels[id]} ({typeCounts.get(id) ?? 0})</option>
              ))}
              {(typeCounts.has("uncategorized") || type === "uncategorized") && (
                <option value="uncategorized">Uncategorized ({typeCounts.get("uncategorized") ?? 0})</option>
              )}
            </select>
          </SearchFilters>
        </div>
        {visible.length ? <>
          <ul className="divide-y divide-line sm:hidden" aria-label="Companies">
            {pagination.items.map((account) => (
              <li key={account.id} className="space-y-2 p-4 text-sm text-ink-soft [overflow-wrap:anywhere]">
                <Link href={`/accounts/${encodeURIComponent(account.id)}`} className="flex min-h-11 items-center gap-3 rounded-lg">
                  <Avatar initials={account.name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-forest">{account.name}</span>
                    {account.type && <span className="block text-xs text-muted">{customerTypeLabels[account.type]}</span>}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                </Link>
                {account.phone && <a href={`tel:${account.phone}`} className="flex min-h-9 items-center gap-2">
                  <Phone aria-hidden="true" className="size-4 shrink-0 text-muted" />{account.phone}
                </a>}
                {account.email && <a href={`mailto:${account.email}`} className="flex min-h-9 items-center gap-2">
                  <Mail aria-hidden="true" className="size-4 shrink-0 text-muted" />{account.email}
                </a>}
                {account.website && /^https?:\/\//i.test(account.website) && (
                  <a href={account.website} target="_blank" rel="noopener noreferrer" className="flex min-h-9 items-center gap-2 text-forest">
                    <Globe aria-hidden="true" className="size-4 shrink-0" />{account.website.replace(/^https?:\/\//i, "")}
                  </a>
                )}
                <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-2">
                  <div className="min-w-0 text-xs"><span className="block text-muted">Company owner</span>{account.ownerName ?? "Unassigned"}</div>
                  {isAdmin && <AccountActions account={account} compact onDeleted={() => setReload((value) => value + 1)} />}
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="data-table min-w-[48rem]">
              <thead>
                <tr>
                  <th scope="col" className="px-4 py-3">Company name</th>
                  <th scope="col" className="px-4 py-3">Phone</th>
                  <th scope="col" className="px-4 py-3">Website</th>
                  <th scope="col" className="px-4 py-3">Company owner</th>
                  <th scope="col" className="px-4 py-3">Email</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  {isAdmin ? <th scope="col" className="w-px px-4 py-3">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-ink-soft">
                {pagination.items.map((account) => (
                  <tr key={account.id} onClick={(event) => {
                    const target = event.target as Element;
                    if (!event.currentTarget.contains(target) || target.closest("a, button, [data-actions]") || window.getSelection()?.toString()) return;
                    router.push(`/accounts/${encodeURIComponent(account.id)}`);
                  }} className="cursor-pointer transition-colors hover:bg-mint/30 focus-within:bg-mint/30">
                    <th scope="row" className="px-4 py-3 font-semibold">
                      <Link href={`/accounts/${encodeURIComponent(account.id)}`} className="inline-flex items-center gap-3 rounded-lg text-forest hover:underline">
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
                      <td data-actions className="w-px cursor-default px-4 py-3">
                        <AccountActions account={account} compact onDeleted={() => setReload((value) => value + 1)} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </> : businessAccounts ? (
          <div className="p-4">
            <EmptyState icon={<Building2 aria-hidden="true" className="size-6" />}
              title={scope === "mine" && !mine.length ? "No companies assigned to you yet" : accounts.length ? "No companies match your filters" : "No companies yet"} />
          </div>
        ) : !error ? <p role="status" className="p-4 text-sm text-muted">Loading companies...</p> : null}
        {businessAccounts && <Pagination
          label="Company pages"
          {...pagination}
        />}
      </section>
    </div>
  );
}
