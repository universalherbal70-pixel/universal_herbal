"use client";

import Link from "next/link";
import { Copy, UserRound } from "lucide-react";
import type { Customer } from "@herbal/types";
import { useToast } from "@/components/ui/toast";
import { CompanyRecords } from "./company-records";

export function CompanyContacts({ companyId, contacts }: { companyId: string; contacts: Customer[] }) {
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
    <CompanyRecords companyId={companyId} kind="contacts" rows={contacts}
      fields={(contact) => [contact.name, contact.email, contact.phone, contact.contactDetails?.title]}>
      {(contact) => (
        <>
          <Link href={`/customers/${encodeURIComponent(contact.id)}`} className="flex items-center gap-2 font-semibold text-forest hover:underline">
            <UserRound className="size-4 shrink-0" />{contact.name}
          </Link>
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
