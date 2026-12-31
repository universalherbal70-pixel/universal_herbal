"use client";

import { hasAdminAccess } from "@herbal/types";
import { useRecordSearch } from "@/lib/use-record-search";
import { useOptions } from "@/components/ui/api-options";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { customerTypeLabels, type BusinessAccount } from "@herbal/types";
import { dealStage } from "@/lib/deals";
import { Building2, CalendarPlus, ChevronRight, Globe, Mail, Phone, Plus, SlidersHorizontal, UserCheck, UserMinus, X } from "lucide-react";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { AccountActions } from "@/components/accounts/account-actions";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { CompaniesHeader } from "@/components/accounts/companies-header";
import { SearchFilters } from "@/components/ui/search-filters";
import { SummaryCards } from "@/components/ui/summary-cards";
import { directorySelect, CompanyFilter, keepLatest, useDirectoryActivity, useLeadStatusOptions, matchesDate, matchesValues } from "@/components/accounts/company-filter";
import { useDirectoryTabs, type QuickFilters } from "@/components/ui/directory-tabs";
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
  const leadStatusOptions = useLeadStatusOptions();
  const types = useOptions("customerTypes");
  const router = useRouter();
  const { user, state } = useCrm();
  const { dates, activityError } = useDirectoryActivity("company", user?.id);
  const canWrite = hasAdminAccess(user?.role);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [businessAccounts, setBusinessAccounts] = useState<BusinessAccount[]>();
  function updateCompany(saved: BusinessAccount) {
    setBusinessAccounts(rows => rows?.map(row => row.id === saved.id ? saved : row));
  }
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
  const today = new Date();
  const createdToday = accounts.filter(account => matchesDate({ preset: "Today" }, account.createdAt, today)).length;
  const unassigned = accounts.filter(account => !account.ownerId).length;
  const count = (value: number) => businessAccounts ? value.toLocaleString("en-IN") : "—";
  const activity = new Map(dates?.company);
  const names = new Map<string, string[]>();
  for (const account of accounts) {
    // Creation is the first activity, even before linked deals have loaded.
    keepLatest(activity, account.id, account.createdAt);
    const name = account.name.trim().toLowerCase();
    if (!name) continue;
    names.set(name, [...(names.get(name) ?? []), account.id]);
  }
  const contactCompanyIds = new Map<string, string[]>();
  for (const contact of state.customers) {
    const linked = contact.contactDetails?.linkedCompanyIds;
    const ids = linked?.length ? linked : (names.get(contact.company?.trim().toLowerCase() ?? "") ?? []);
    if (ids.length) contactCompanyIds.set(contact.id, ids);
    for (const id of ids) keepLatest(activity, id, dates?.contact.get(contact.id));
  }
  const stages = new Map<string, string[]>();
  for (const kind of ["lead", "deal"] as const) {
    const records = kind === "lead" ? state.leads : state.deals;
    for (const record of records) {
      const stage = dealStage(record.stage);
      const linked = record.details?.linkedCompanyIds;
      let ids = linked?.length ? linked : (names.get(record.company?.trim().toLowerCase() ?? "") ?? []);
      if (!ids.length) {
        ids = (record.details?.linkedContactIds ?? []).flatMap((contactId) => contactCompanyIds.get(contactId) ?? []);
      }
      for (const id of new Set(ids)) {
        stages.set(id, [...(stages.get(id) ?? []), stage]);
        keepLatest(activity, id, record.createdAt);
        keepLatest(activity, id, dates?.[kind].get(record.id));
      }
    }
  }
  function matches(account: BusinessAccount, filters: CompanyFilters & { quick?: QuickFilters }) {
    const rules = filters.quick;
    return matchesCompany(account, filters) &&
      matchesValues(rules?.stage, stages.get(account.id) ?? ["none"]) &&
      matchesDate(rules?.created, account.createdAt) &&
      matchesDate(rules?.activity, activity.get(account.id));
  }
  const { tabBar, scope, search, type, owner, quick, updateFilters } = useDirectoryTabs("company", user, accounts.length, mine.length,
    (filters) => accounts.filter((account) => matches(account, filters)).length);
  const filterCount = [quick.created?.preset || quick.created?.from || quick.created?.to,
    quick.activity?.preset || quick.activity?.from || quick.activity?.to,
    quick.stage?.values?.length, type !== "all"].filter(Boolean).length;
  const scoped = scope === "mine" ? mine : accounts;

  const typeCounts = new Map<string, number>();
  for (const account of scoped) {
    const id = account.type ?? "uncategorized";
    typeCounts.set(id, (typeCounts.get(id) ?? 0) + 1);
  }
  const results = useRecordSearch("accounts", accounts, businessAccounts ? search : "", businessAccounts ? { type, ownerId: scope === "mine" ? user?.id ?? "" : owner } : {});
  const visible = results.filter(row => scope !== "mine" || row.ownerId === user?.id).filter((account) => matches(account, { search, type, owner, quick }));
  const pagination = usePagination(visible, JSON.stringify([scope, search, type, owner, quick]), 10);

  return (
    <div className="space-y-5 max-sm:space-y-3">
      {creating && <DealRecordDrawer kind="company" close={() => setCreating(false)}
        onCompany={row => setBusinessAccounts(previous => [row, ...(previous ?? []).filter(item => item.id !== row.id)])} />}
      <CompaniesHeader compactMobile
        actions={
          <button type="button" aria-haspopup="dialog" onClick={() => setCreating(true)} aria-label="Create Company" className="btn-primary max-sm:min-h-11 max-sm:px-3">
            <Plus aria-hidden="true" className="size-4" /> <span>Create<span className="hidden sm:inline"> Company</span></span>
          </button>
        }
      />
      <SummaryCards className="xl:grid-cols-4 max-sm:gap-2 max-sm:[&>div]:p-3 max-sm:[&_dt]:flex-wrap" stats={[
        { label: "Total companies", value: count(accounts.length), hint: "Across the workspace", accent: "#2f7a54", icon: <Building2 className="size-4" /> },
        { label: "My companies", value: count(mine.length), hint: "Assigned to you", accent: "#c9a24b", icon: <UserCheck className="size-4" /> },
        { label: "Unassigned", value: count(unassigned), hint: "No company owner", accent: "#b06a7a", icon: <UserMinus className="size-4" /> },
        { label: "Created today", value: count(createdToday), hint: "New companies today", accent: "#4e7a8a", icon: <CalendarPlus className="size-4" /> },
      ]} />
      {error ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          {error}
          <button type="button" className="btn-secondary" onClick={() => { setError(""); setReload((value) => value + 1); }}>Retry</button>
        </div>
      ) : null}
      <section aria-label="Company directory" className="card min-w-0 overflow-hidden max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none max-sm:[&>nav]:mt-3 max-sm:[&>nav]:px-0 max-sm:[&>nav_button]:size-11 max-sm:[&_input[type=search]]:text-base">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4 max-sm:gap-2 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:pb-3">
          {tabBar}
          <SearchFilters inline search={search} onSearch={(search) => updateFilters({ search })} label="Search companies" placeholder="Search companies">
            <button type="button" aria-expanded={filtersOpen} aria-controls="company-filters"
              className="btn-secondary min-h-11 sm:hidden" onClick={() => setFiltersOpen(open => !open)}>
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Filters{filterCount > 0 && <span className="rounded-full bg-forest px-2 text-xs text-white">{filterCount}</span>}
            </button>
            <span className="ml-auto text-xs text-muted sm:hidden" aria-live="polite">
              {visible.length} {visible.length === 1 ? "company" : "companies"}
            </span>
            <div id="company-filters" className={filtersOpen
              ? "grid w-full min-w-0 gap-2 rounded-2xl border border-line bg-surface p-3 sm:contents max-sm:[&_select]:w-full max-sm:[&_select]:text-base max-sm:[&_input]:w-full max-sm:[&_input]:min-w-0"
              : "hidden sm:contents"}>
              <CompanyFilter label="Create date" presets rule={quick.created} change={created => updateFilters({ quick: { ...quick, created } })} />
              <CompanyFilter label="Last activity date" presets rule={quick.activity} change={activity => updateFilters({ quick: { ...quick, activity } })} />
              <CompanyFilter label="Lead status" rule={quick.stage} change={stage => updateFilters({ quick: { ...quick, stage } })}
                options={leadStatusOptions} />
              <select aria-label="Company type" className={directorySelect} value={type} onChange={(event) => updateFilters({ type: event.target.value })}>
                <option value="all">All types</option>
                {types.map(({ value: id, label }) => (
                  <option key={id} value={id}>{label} ({typeCounts.get(id) ?? 0})</option>
                ))}
                {(typeCounts.has("uncategorized") || type === "uncategorized") && (
                  <option value="uncategorized">Uncategorized ({typeCounts.get("uncategorized") ?? 0})</option>
                )}
              </select>
            </div>
            {(search || owner || filterCount > 0 || quick.created?.from !== undefined || quick.activity?.from !== undefined) && (
              <button type="button" className="btn-ghost text-[11px]"
                onClick={() => updateFilters({ search: "", owner: "", quick: {}, type: "all" })}>
                <X aria-hidden="true" className="size-3" /> Clear
              </button>
            )}
          </SearchFilters>
          {activityError && <p role="alert" className="text-sm text-clay">Last activity dates could not be loaded. Refresh to retry.</p>}
        </div>
        {visible.length ? <>
          <ul className="grid min-w-0 grid-cols-1 gap-3 sm:hidden" aria-label="Companies">
            {pagination.items.map((account) => (
              <li key={account.id} className="min-w-0 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft shadow-sm [overflow-wrap:anywhere] [&_a]:min-h-11 [&_a]:gap-3 [&_a>svg]:text-emerald [&_button]:size-11">
                <Link href={`/accounts/${encodeURIComponent(account.id)}`} className="mb-1 flex min-h-11 items-center gap-3 rounded-lg">
                  <Avatar initials={account.name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold leading-snug text-forest">{account.name}</span>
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
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2">
                  <div className="min-w-0 text-xs"><span className="block text-muted">Company owner</span>{account.ownerName ?? "Unassigned"}</div>
                  {canWrite && <AccountActions account={account} onUpdated={updateCompany} compact onDeleted={() => setReload((value) => value + 1)} />}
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
                  {canWrite ? <th scope="col" className="w-px px-4 py-3">Actions</th> : null}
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
                    {canWrite ? (
                      <td data-actions className="w-px cursor-default px-4 py-3">
                        <AccountActions account={account} onUpdated={updateCompany} compact onDeleted={() => setReload((value) => value + 1)} />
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
