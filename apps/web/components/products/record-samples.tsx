"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { SampleRequest } from "@herbal/types";
import { CompanyRecords } from "@/components/accounts/company-records";
import { listSampleRequests } from "@/lib/api";
import { sampleDate, sampleNumber } from "@/lib/sample-requests";

export function RecordSamples({ contactIds, companyId }: { contactIds: string[]; companyId?: string }) {
  const [requests, setRequests] = useState<SampleRequest[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listSampleRequests(controller.signal).then(
      (rows) => { if (!controller.signal.aborted) setRequests(rows); },
      () => { if (!controller.signal.aborted) setError(true); },
    );
    return () => controller.abort();
  }, [attempt]);

  const ids = new Set(contactIds);
  const rows = requests?.filter((row) => ids.has(row.customerId));
  const renderSample = (row: SampleRequest) => (
    <>
      <Link className="font-semibold text-forest hover:underline" href={`/samples/${encodeURIComponent(row.id)}`}>
        {sampleNumber(row.number)} · {row.productName}
      </Link>
      <p className="text-ink-soft">{row.contactPerson} · {row.quantity}</p>
      <p className="text-xs text-muted">{sampleDate(row.requestedOn)} · {row.trialStatus}</p>
    </>
  );
  if (companyId && rows) return (
    <CompanyRecords companyId={companyId} kind="samples" rows={rows}
      fields={(row) => [row.productName, row.contactPerson, sampleNumber(row.number), row.trialStatus]}>
      {renderSample}
    </CompanyRecords>
  );

  return (
    <section className="card min-w-0 p-5" aria-label="Sample orders">
      <h2 className="section-title">Sample orders{rows && ` (${rows.length})`}</h2>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-clay">Could not load sample orders.{" "}
          <button type="button" className="underline" onClick={() => { setError(false); setAttempt(attempt + 1); }}>Retry</button>
        </p>
      ) : !rows?.length ? (
        <p className="mt-3 text-sm text-muted">{rows ? "No sample orders yet." : "Loading sample orders…"}</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row.id} className="space-y-1 py-3 text-sm [overflow-wrap:anywhere]">
              {renderSample(row)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
