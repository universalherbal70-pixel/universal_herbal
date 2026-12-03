"use client";

import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";

export default function CompanyPage() {
  const { state } = useCrm();
  const companies = new Map<string, { name: string; contacts: typeof state.customers }>();

  for (const customer of state.customers) {
    const name = customer.company?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const company = companies.get(key);
    if (company) company.contacts.push(customer);
    else companies.set(key, { name, contacts: [customer] });
  }

  const rows = Array.from(companies.values()).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Sales" title="Company" description="Browse companies and their contacts from customer records." />
      {rows.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ name, contacts }) => (
            <li key={name} className="min-w-0 rounded-2xl border border-line bg-surface p-4">
              <h2 className="flex items-center gap-2 font-semibold text-ink">
                <Building2 aria-hidden="true" className="size-4 shrink-0 text-emerald" />
                <span className="break-words">{name}</span>
              </h2>
              <ul className="mt-2 space-y-1 text-sm">
                {contacts.map((contact) => (
                  <li key={contact.id}>
                    <Link href={`/customers/${contact.id}`} className="text-forest hover:underline">{contact.name}</Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No companies recorded yet" />}
    </div>
  );
}
