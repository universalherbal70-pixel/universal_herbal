"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { customerTypeLabels, customerTypes, type BusinessAccount } from "@herbal/types";
import { Building2, Globe, Plus } from "lucide-react";
import { AccountActions } from "@/components/accounts/account-actions";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { CompaniesHeader } from "@/components/accounts/companies-header";
import { SearchFilters } from "@/components/ui/search-filters";
import { Modal } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";
import { useCrm } from "@/lib/crm-store";
import { listBusinessAccounts } from "@/lib/api";

const defaults = [
  { id: "all", label: "All Companies" },
  { id: "mine", label: "My Companies" },
];
const emptyFilters = { search: "", owner: "", type: "all" };
type CompanyTab = { id: string; label: string; filters?: typeof emptyFilters };

function readTabs(key: string): CompanyTab[] {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "mine") return [...defaults].reverse();
    const tabs: CompanyTab[] = JSON.parse(saved ?? "[]");
    if (Array.isArray(tabs) && new Set(tabs.map((tab) => tab.id)).size === tabs.length &&
      tabs.length > 0 &&
      tabs.every((tab) => typeof tab.label === "string" && typeof tab.id === "string" &&
        (defaults.some(({ id }) => id === tab.id) || (typeof tab.filters?.search === "string" &&
          typeof tab.filters.owner === "string" && typeof tab.filters.type === "string")))) return tabs;
  } catch {
    // Fall back to the built-in views if browser storage is unavailable.
  }
  return defaults;
}

function matchesCompany(account: BusinessAccount, { type, owner, search }: typeof emptyFilters) {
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
  const storageKey = `company-tabs:${user?.id}`;
  const [tabs, setTabs] = useState<CompanyTab[]>(() => user ? readTabs(storageKey) : defaults);
  const [scope, setScope] = useState(() => tabs.some((tab) => tab.id === "all") ? "all" : tabs[0].id);
  const [showClose, setShowClose] = useState(false);
  useEffect(() => {
    if (!showClose) return;
    function dismiss(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest('[data-closable-tab="company-owner-tabs"]')) return;
      setShowClose(false);
    }
    document.addEventListener("click", dismiss, true);
    return () => document.removeEventListener("click", dismiss, true);
  }, [showClose]);
  const [filters, setFilters] = useState(emptyFilters);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const active = tabs.find((tab) => tab.id === scope)!;
  const { search, type, owner } = active.filters ?? filters;
  const hiddenDefaults = defaults.filter(({ id }) => !tabs.some((tab) => tab.id === id));
  const duplicate = [...tabs, ...hiddenDefaults].some((tab) => tab.label.toLowerCase() === name.trim().toLowerCase());

  function saveTabs(next: CompanyTab[]) {
    setTabs(next);
    try {
      if (user) localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Changes still work for the current visit.
    }
  }

  function updateFilters(patch: Partial<typeof emptyFilters>) {
    if (!active.filters) return setFilters({ ...filters, ...patch });
    saveTabs(tabs.map((tab) => tab === active ? { ...tab, filters: { ...active.filters!, ...patch } } : tab));
  }

  function selectTab(id: string, clicked = false) {
    setShowClose(clicked);
    if (scope === id) return;
    setScope(id);
    setFilters(emptyFilters);
  }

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
      <section aria-label="Company directory" className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          <Tabs items={tabs.map((tab) => ({
            ...tab,
            onRemove: tab === active && showClose && (tabs.length > 1 || tab.filters) ? () => {
              const remaining = tabs.filter((item) => item !== tab);
              if (!remaining.length) remaining.push(defaults[0]);
              saveTabs(remaining);
              selectTab(remaining[0].id);
            } : undefined,
            count: tab.filters ? accounts.filter((account) => matchesCompany(account, tab.filters!)).length
              : tab.id === "mine" ? mine.length : accounts.length,
          }))} value={scope} onChange={(id) => selectTab(id, true)} layoutId="company-owner-tabs"
            onReorder={(ids) => saveTabs(ids.map((id) => tabs.find((tab) => tab.id === id)!))}>
            <button type="button" aria-label="Add company tab" title="Add company tab" disabled={!user}
              className="icon-btn size-8 shrink-0" onClick={() => { setName(""); setAdding(true); }}>
              <Plus className="size-4" />
            </button>
          </Tabs>
          <Modal open={adding} onClose={() => setAdding(false)} size="sm" title="Add company tab"
            description="This tab saves your search and filters in this browser. Removing a tab keeps all companies.">
            {hiddenDefaults.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {hiddenDefaults.map((tab) => (
                  <button key={tab.id} type="button" className="btn-secondary" onClick={() => {
                    saveTabs([...tabs, tab]);
                    selectTab(tab.id);
                    setAdding(false);
                  }}>Restore {tab.label}</button>
                ))}
              </div>
            )}
            <form className="space-y-4" onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim() || duplicate) return;
              const id = crypto.randomUUID();
              saveTabs([...tabs, { id, label: name.trim(), filters: { search, type, owner: scope === "mine" ? user?.id ?? "" : owner } }]);
              selectTab(id);
              setAdding(false);
            }}>
              <label className="block"><span className="label">Tab name</span>
                <input autoFocus required maxLength={40} className="input" placeholder="Regional distributors"
                  value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              {duplicate && <p role="alert" className="text-sm text-clay">This tab name is already in use.</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => setAdding(false)}>Cancel</button>
                <button type="submit" disabled={!name.trim() || duplicate} className="btn-primary">
                  Add tab
                </button>
              </div>
            </form>
          </Modal>
          <SearchFilters search={search} onSearch={(search) => updateFilters({ search })} label="Search companies" placeholder="Search name, email, phone or website">
            {scope !== "mine" && <select aria-label="Company owner" className="select w-auto py-2 text-[11.5px]" value={owner} onChange={(event) => updateFilters({ owner: event.target.value })}>
              <option value="">All owners</option>
              {[...ownerOptions].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              {accounts.some((account) => !account.ownerId) && <option value="unassigned">Unassigned</option>}
            </select>}
            <select aria-label="Company type" className="select w-auto py-2 text-[11.5px]" value={type} onChange={(event) => updateFilters({ type: event.target.value })}>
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
          <div className="overflow-x-auto">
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
