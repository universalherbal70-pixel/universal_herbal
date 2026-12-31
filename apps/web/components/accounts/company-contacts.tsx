"use client";

import { useState } from "react";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import Link from "next/link";
import { Copy, Plus, UserRound } from "lucide-react";
import type { BusinessAccount, Customer } from "@herbal/types";
import { useToast } from "@/components/ui/toast";
import { CustomerActions } from "@/components/customers/customer-actions";
import { CompanyRecords } from "./company-records";

export function CompanyContacts({ company, contacts }: { company: BusinessAccount; contacts: Customer[] }) {

  const { toast } = useToast();
  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      toast({ title: "Email copied" });
    } catch {
      toast({ title: "Could not copy email", tone: "error" });
    }
  }

  return (
    <CompanyRecords companyId={company.id} kind="contacts" rows={contacts}
      addAction={<CompanyContactAdd company={company} contacts={contacts} />}
      fields={(contact) => [contact.name, contact.email, contact.phone, contact.contactDetails?.title]}>
      {(contact) => (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <Link href={`/customers/${encodeURIComponent(contact.id)}`} className="flex items-center gap-2 font-semibold text-forest hover:underline">
              <UserRound className="size-4 shrink-0" />{contact.name}
            </Link>
            <CustomerActions compact customer={contact} />
          </div>
          {contact.contactDetails?.title && <p className="text-muted">{contact.contactDetails.title}</p>}
          {contact.email && <div className="flex items-center gap-1">
            <a className="min-w-0 text-forest hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a>
            <button type="button" className="shrink-0 p-1" aria-label={`Copy email for ${contact.name}`} onClick={() => void copyEmail(contact.email)}>
              <Copy className="size-3.5" />
            </button>
          </div>}
          {contact.phone && <a className="block hover:underline" href={`tel:${contact.phone}`}>{contact.phone}</a>}
        </>
      )}
    </CompanyRecords>
  );
}

export function CompanyContactAdd({ company, contacts }: { company: BusinessAccount; contacts: Customer[] }) {
  const [adding, setAdding] = useState(false);
  return <>
    <button type="button" aria-label="Add contact" onClick={() => setAdding(true)}
      className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline">
      <Plus className="size-4" /> Add
    </button>
    {adding && <DealRecordDrawer kind="contact" company={company} companyContacts={contacts}
      close={() => setAdding(false)} />}
  </>;
}
