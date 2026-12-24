"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  Download,
  Mail,
  MapPin,
  Plus,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { customerTypeLabels, customerTypes, type Customer, type CustomerStatus, type CustomerType } from "@herbal/types";
import { currency, formatDate } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { useDirectoryTabs } from "@/components/ui/directory-tabs";
import { CompaniesHeader } from "@/components/accounts/companies-header";
import { SearchFilters } from "@/components/ui/search-filters";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CustomerActions } from "@/components/customers/customer-actions";
import { useToast } from "@/components/ui/toast";
import { downloadCsv, timeAgoWithReference } from "@/lib/utils";

const customerStatusTabs = [
  { id: "active", label: "Active" },
  { id: "vip", label: "VIP" },
  { id: "new", label: "New" },
  { id: "at-risk", label: "At risk" },
  { id: "inactive", label: "Inactive" },
] as const satisfies readonly { id: CustomerStatus; label: string }[];

function filterContacts(records: Customer[], { search, status, type, owner }: {
  search: string; status: string; type: string; owner: string;
}) {
  const term = search.trim().toLowerCase();
  return records.filter((customer) => {
    const matchesSearch =
      !term ||
      `${customer.name} ${customer.company ?? ""} ${customer.email} ${customer.city} ${customer.tags.join(" ")}`
        .toLowerCase()
        .includes(term);
    const matchesStatus = status === "all" || customer.status === status;
    const matchesType = type === "all" || customer.type === type;
    return (!owner || customer.ownerId === owner) && matchesSearch && matchesStatus && matchesType;
  });
}

type SortKey = "recent" | "ltv" | "name" | "orders";

export default function CustomersPage() {
  return <Suspense fallback={<PageHeader eyebrow="CRM" title="Contacts" />}><CustomerFilters /></Suspense>;
}

function CustomerFilters() {
  const { user } = useCrm();
  const requestedType = useSearchParams().get("type");
  const type = customerTypes.find((item) => item === requestedType) ?? "all";
  return <CustomerList key={`${user?.id}:${type}`} initialType={type} />;
}

function CustomerList({ initialType }: { initialType: "all" | CustomerType }) {
  const { state, user } = useCrm();
  const isAdmin = user?.role === "admin";
  const { toast } = useToast();
  const router = useRouter();
  const mine = useMemo(() => state.customers.filter((customer) => user && customer.ownerId === user.id), [state.customers, user]);
  const { tabBar, scope, search, type, owner, status, updateFilters } = useDirectoryTabs(
    "contact", user, state.customers.length, mine.length,
    (filters) => filterContacts(state.customers, filters).length, initialType,
  );
  const [sort, setSort] = useState<SortKey>("recent");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      router.replace("/customers/new");
    }
  }, [router]);

  const customers = useMemo(() => {
    const filtered = filterContacts(scope === "mine" ? mine : state.customers, { search, status, type, owner });
    return filtered.sort((a, b) => {
      if (sort === "ltv") return b.lifetimeValue - a.lifetimeValue;
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "orders") return b.ordersCount - a.ordersCount;
      return (b.lastOrderAt ?? "").localeCompare(a.lastOrderAt ?? "");
    });
  }, [state.customers, mine, scope, owner, search, status, type, sort]);

  const stats = useMemo(() => {
    const vip = state.customers.filter((customer) => customer.status === "vip").length;
    const atRisk = state.customers.filter((customer) => customer.status === "at-risk").length;
    const total = state.customers.reduce((sum, customer) => sum + customer.lifetimeValue, 0);
    const active = state.customers.filter((customer) => ["active", "vip", "new"].includes(customer.status)).length;
    return {
      total: state.customers.length,
      vip,
      atRisk,
      active,
      avg: total / Math.max(state.customers.length, 1),
    };
  }, [state.customers]);

  const firstAtRisk = state.customers.find((customer) => customer.status === "at-risk");
  const newClinics = state.customers.filter(
    (customer) => customer.type === "clinic" && customer.status === "new",
  ).length;

  const exportCsv = () => {
    const header = ["Name", "Company", "Email", "Phone", "Type", "Status", "City", "Lifetime value", "Orders"];
    const rows = customers.map((customer) => [
      customer.name,
      customer.company ?? "",
      customer.email,
      customer.phone,
      customer.type,
      customer.status,
      customer.city,
      customer.lifetimeValue,
      customer.ordersCount,
    ]);
    downloadCsv("chemical-crm-customers.csv", header, rows);
    toast({ title: "Customers exported", description: `${customers.length} records saved as CSV.` });
  };

  const pagination = usePagination(customers, JSON.stringify([scope, owner, search, status, type, sort]));

  return (
    <div className="space-y-5">
      <CompaniesHeader contacts
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-secondary">
              <Download className="size-3.5" /> Export
            </button>
            <Link href="/customers/new" className="btn-primary">
              <Plus className="size-3.5" /> Add Contact
            </Link>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          { label: "Total customers", value: stats.total.toString(), hint: `${stats.active} active, VIP or new`, accent: "#2f7a54", icon: <Users className="size-4" /> },
          { label: "VIP customers", value: stats.vip.toString(), hint: "Flagged as VIP in the workspace", accent: "#c9a24b", icon: <ArrowUpRight className="size-4" /> },
          { label: "Need attention", value: stats.atRisk.toString(), hint: "At risk of drifting away", accent: "#b06a7a", icon: <Mail className="size-4" /> },
          { label: "Avg. lifetime value", value: stats.total > 0 ? currency(stats.avg, true) : "—", hint: "Across all customers", accent: "#4e7a8a", icon: <SlidersHorizontal className="size-4" /> },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: index * 0.05 }}
            className="card p-4"
          >
            <div className="flex items-center justify-between">
              <p className="eyebrow">{stat.label}</p>
              <span
                className="flex size-7 items-center justify-center rounded-full"
                style={{ backgroundColor: `${stat.accent}18`, color: stat.accent }}
              >
                {stat.icon}
              </span>
            </div>
            <p className="display mt-2 text-[26px] leading-none text-ink tabular">{stat.value}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </motion.div>
        ))}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          {tabBar}
          <SearchFilters search={search} onSearch={(search) => updateFilters({ search })} label="Search customers" placeholder="Search name, company, city or tag">
            <select aria-label="Contact status" value={status} onChange={(event) => updateFilters({ status: event.target.value })} className="select w-auto py-2 text-[11.5px]">
              <option value="all">All statuses</option>
              {customerStatusTabs.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
            <select aria-label="Customer type" value={type} onChange={(event) => updateFilters({ type: event.target.value })} className="select w-auto py-2 text-[11.5px]">
              <option value="all">All types</option>
              {customerTypes.map((id) => <option key={id} value={id}>{customerTypeLabels[id]}</option>)}
            </select>
            <select aria-label="Sort customers" value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="select w-auto py-2 text-[11.5px]">
              <option value="recent">Recent order</option>
              <option value="ltv">Highest value</option>
              <option value="orders">Most orders</option>
              <option value="name">Name A–Z</option>
            </select>
          </SearchFilters>
        </div>

        <div className="hidden justify-end px-4 py-2.5 text-[10.5px] text-muted sm:flex">
          <span className="flex items-center gap-1">
            Sorted by <span className="font-semibold text-ink-soft">{sort === "recent" ? "most recent" : sort === "ltv" ? "lifetime value" : sort === "orders" ? "orders" : "name"}</span>
          </span>
        </div>

        {customers.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No customers match those filters"
              description="Try a different search, or add the person you had in mind."
              action={
                <Link href="/customers/new" className="btn-primary">
                  <Plus className="size-3.5" /> Add Contact
                </Link>
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="data-table min-w-[820px]">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Location</th>
                    <th>Orders placed</th>
                    <th>Lifetime value</th>
                    <th>Last order</th>
                    {isAdmin ? <th scope="col">Actions</th> : null}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pagination.items.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <Link href={`/customers/${customer.id}`} className="flex items-center gap-3">
                          <Avatar
                            initials={customer.initials}
                            name={customer.name}
                            size="md"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-ink hover:text-emerald">
                              {customer.name}
                            </span>
                            <span className="mt-0.5 block max-w-[190px] truncate text-xs text-muted">
                              {customer.company ?? customer.email}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td>{customerTypeLabels[customer.type]}</td>
                      <td><StatusBadge kind="customer" value={customer.status} /></td>
                      <td>
                        <span className="flex items-center gap-1 text-xs">
                          <MapPin className="size-3 text-muted/70" /> {customer.city}
                        </span>
                      </td>
                      <td className="font-semibold text-ink tabular">{customer.ordersCount}</td>
                      <td className="font-bold text-ink tabular">{currency(customer.lifetimeValue)}</td>
                      <td className="text-muted">
                        {customer.lastOrderAt
                          ? timeAgoWithReference(customer.lastOrderAt, state.insights.now)
                          : "No orders yet"}
                      </td>
                      {isAdmin ? <td className="w-px"><CustomerActions customer={customer} compact /></td> : null}
                      <td>
                        <Link href={`/customers/${customer.id}`} className="icon-btn size-7" aria-label={`Open ${customer.name}`}>
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2.5 p-3 md:hidden">
              {pagination.items.map((customer) => (
                <div
                  key={customer.id}
                  className="rounded-2xl border border-line/70 bg-surface p-3.5"
                >
                  <Link href={`/customers/${customer.id}`} className="block">
                  <div className="flex items-start gap-3">
                    <Avatar initials={customer.initials} name={customer.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-ink">{customer.name}</p>
                          <p className="mt-0.5 truncate text-xs text-muted">{customer.company ?? customerTypeLabels[customer.type]}</p>
                        </div>
                        <StatusBadge kind="customer" value={customer.status} />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-muted">
                        <span className="flex items-center gap-1">
                          <MapPin className="size-3" /> {customer.city}
                        </span>
                        <span className="font-bold text-ink tabular">{currency(customer.lifetimeValue)}</span>
                      </div>
                      <p className="mt-1.5 text-[9.5px] text-muted/80">
                        <span className="font-semibold text-ink">{customer.ordersCount} {customer.ordersCount === 1 ? "order" : "orders"}</span>
                        {customer.lastOrderAt ? ` · last ${formatDate(customer.lastOrderAt)}` : ""}
                      </p>
                    </div>
                  </div>
                  </Link>
                  {isAdmin ? <div className="mt-3 border-t border-line/70 pt-3"><CustomerActions customer={customer} /></div> : null}
                </div>
              ))}
            </div>
          </>
        )}
        <Pagination
          label="Customer pages"
          {...pagination}
        />
      </section>

      <div className="grid gap-3.5 md:grid-cols-2">
        <div className="card flex items-start gap-3 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose/10 text-rose">
            <Mail className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {stats.atRisk > 0
                ? `${stats.atRisk} ${stats.atRisk === 1 ? "relationship needs" : "relationships need"} a nudge`
                : "No relationships need a nudge"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {firstAtRisk
                ? `Start with ${firstAtRisk.name}${firstAtRisk.company ? ` at ${firstAtRisk.company}` : ""} — a short, personal note can bring them back.`
                : "At-risk customers will appear here as the workspace updates."}
            </p>
            {firstAtRisk ? (
              <button
                type="button"
                onClick={() => toast({ title: "Campaign drafted", description: `A gentle win-back note for ${firstAtRisk.name} is ready in your drafts.`, tone: "info" })}
                className="mt-2 text-[11px] font-bold text-forest hover:underline"
              >
                Draft win-back email →
              </button>
            ) : null}
          </div>
        </div>
        <div className="card flex items-start gap-3 p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
            <Users className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {newClinics > 0
                ? `${newClinics} new clinic ${newClinics === 1 ? "relationship" : "relationships"}`
                : "No new clinic relationships yet"}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
              {newClinics > 0
                ? "Welcome them with the details already on file — no invented story needed."
                : "New clinic customers will appear here once they are added."}
            </p>
            <Link href="/deals" className="mt-2 inline-block text-[11px] font-bold text-forest hover:underline">
              Open Deals →
            </Link>
          </div>
        </div>
      </div>

    </div>
  );
}
