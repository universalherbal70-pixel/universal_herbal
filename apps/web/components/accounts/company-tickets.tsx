"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SupportCase } from "@herbal/types";
import { listSupportCases } from "@/lib/api";
import { caseNumber, priorityLabels, statusLabels, SupportChip } from "@/components/support/support-ui";
import { CompanyRecords } from "./company-records";

export function CompanyTickets({ companyId, companyName, contactName, label }: { label?: string; companyId?: string; companyName: string; contactName?: string }) {
  const [tickets, setTickets] = useState<SupportCase[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const name = companyName.trim().toLowerCase();
    listSupportCases(controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setTickets(rows.filter((row) => (!contactName || row.contact.trim().toLowerCase() === contactName.trim().toLowerCase()) &&
          (!name || row.customer.trim().toLowerCase() === name)));
      },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [companyName, contactName, attempt]);

  if (failed) return <div className="card p-4 text-sm" role="alert">
    Could not load tickets. <button className="btn-secondary" onClick={() => {
      setFailed(false);
      setAttempt((n) => n + 1);
    }}>Retry</button>
  </div>;
  if (!tickets) return <p className="card p-4 text-sm text-muted" role="status">Loading tickets...</p>;

  return (
    <CompanyRecords heading={label} companyId={companyId} kind="tickets" rows={tickets}
      fields={(ticket) => [ticket.subject, caseNumber(ticket.number), ticket.contact, statusLabels[ticket.status], priorityLabels[ticket.priority]]}>
      {(ticket) => (
        <>
          <Link href={`/support/cases/${encodeURIComponent(ticket.id)}`} className="font-semibold text-forest hover:underline">
            {caseNumber(ticket.number)} &middot; {ticket.subject}
          </Link>
          <p className="text-muted">{ticket.contact}</p>
          <div className="flex flex-wrap gap-2">
            <SupportChip value={ticket.status} />
            <SupportChip value={ticket.priority} />
          </div>
        </>
      )}
    </CompanyRecords>
  );
}
