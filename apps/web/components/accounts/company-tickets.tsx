"use client";

import { TicketDrawer } from "@/components/support/deal-ticket-drawer";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { SupportCase } from "@herbal/types";
import { listSupportCases } from "@/lib/api";
import { caseNumber, priorityLabels, statusLabels, SupportChip } from "@/components/support/support-ui";
import { CompanyRecords } from "./company-records";

export function CompanyTickets({ companyId, companyName, contactName, label, orderIds, deal }: { deal?: boolean; orderIds?: string[]; label?: string; companyId?: string; companyName: string; contactName?: string }) {
  const [adding, setAdding] = useState(false);
  const [tickets, setTickets] = useState<SupportCase[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const name = companyName.trim().toLowerCase();
    listSupportCases(controller.signal).then(
      (rows) => {
        if (!controller.signal.aborted) setTickets(rows.filter((row) => row.orderId && orderIds ? orderIds.includes(row.orderId) : (!deal || !!name || !!contactName) && (!contactName || row.contact.trim().toLowerCase() === contactName.trim().toLowerCase()) &&
          (!name || row.customer.trim().toLowerCase() === name)));
      },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [companyName, contactName, attempt, orderIds, deal]);

  if (failed) return <div className="card p-4 text-sm" role="alert">
    Could not load tickets. <button className="btn-secondary" onClick={() => {
      setFailed(false);
      setAttempt((n) => n + 1);
    }}>Retry</button>
  </div>;
  if (!tickets) return <p className="card p-4 text-sm text-muted" role="status">Loading tickets...</p>;

  return (
    <>
    {adding && <TicketDrawer orderIds={orderIds} onClose={() => setAdding(false)}
      related={tickets.map(row => ({ id: row.id, name: row.subject, detail: [caseNumber(row.number), row.contact, statusLabels[row.status]].join(" / ") }))}
      onCreated={ticket => setTickets(current => [ticket, ...(current ?? []).filter(row => row.id !== ticket.id)])} />}
    <CompanyRecords addAction={orderIds ? <button type="button" aria-label="Add ticket" className="inline-flex items-center gap-1 text-sm font-semibold text-forest" onClick={() => setAdding(true)}><Plus size={16} /> Add</button> : undefined} heading={label} companyId={companyId} kind="tickets" rows={tickets}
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
    </>
  );
}
