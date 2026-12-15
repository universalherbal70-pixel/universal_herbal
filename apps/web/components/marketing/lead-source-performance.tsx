"use client";

import Link from "next/link";
import { Download } from "lucide-react";
import { currency, number } from "@herbal/shared";
import type { LeadSource } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";
import { downloadCsv } from "@/lib/utils";

interface SourcePerformance {
  leads: number;
  won: number;
  wonValue: number;
}

function conversionRate({ leads, won }: SourcePerformance) {
  return ((won / leads) * 100).toFixed(1);
}

export function LeadSourcePerformance({ title = "Marketing", embedded = false }: { title?: string; embedded?: boolean }) {
  const { state } = useCrm();
  const bySource = new Map<LeadSource, SourcePerformance>();

  for (const lead of state.leads) {
    const stats = bySource.get(lead.source) ?? { leads: 0, won: 0, wonValue: 0 };
    stats.leads += 1;
    if (lead.stage === "won") {
      stats.won += 1;
      stats.wonValue += lead.value;
    }
    bySource.set(lead.source, stats);
  }

  const sources = [...bySource].sort(([, first], [, second]) => second.leads - first.leads);

  const exportSources = () => {
    downloadCsv(
      "lead-source-performance.csv",
      ["Source", "Leads", "Won leads", "Lead-to-win rate (%)", "Won lead value (INR)"],
      sources.map(([source, stats]) => [
        leadSourceLabels[source], stats.leads, stats.won, conversionRate(stats), stats.wonValue,
      ]),
    );
  };

  const exportButton = (
    <button type="button" className="btn-secondary" onClick={exportSources} disabled={sources.length === 0}>
      <Download className="size-4" /> Export CSV
    </button>
  );

  return (
    <div className="space-y-6">
      {!embedded && <PageHeader
        eyebrow="Workspace"
        title={title}
        actions={exportButton}
      />}
      {embedded && <div className="flex justify-end">{exportButton}</div>}
      <section aria-labelledby="lead-sources" className="card p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="lead-sources" className="display text-xl text-ink">Lead source performance</h2>
          <Link href="/leads" className="text-sm font-semibold text-forest hover:underline">
            View all leads
          </Link>
        </div>
        {sources.length > 0 ? (
          <>
            <p id="lead-source-rate" className="mt-2 text-sm text-muted">
              Lead-to-win rate is won leads divided by all leads from the source.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table aria-labelledby="lead-sources" aria-describedby="lead-source-rate" className="w-full min-w-[32rem] text-sm">
                <thead className="border-b border-line text-muted">
                  <tr>
                    <th scope="col" className="py-2 text-left">Source</th>
                    <th scope="col" className="py-2 text-right">Leads</th>
                    <th scope="col" className="py-2 text-right">Won leads</th>
                    <th scope="col" className="py-2 text-right">Lead-to-win rate</th>
                    <th scope="col" className="py-2 text-right">Won lead value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-ink">
                  {sources.map(([source, stats]) => (
                    <tr key={source}>
                      <th scope="row" className="py-3 text-left">
                        <Link href={{ pathname: "/leads", query: { source } }} className="font-semibold text-forest hover:underline">
                          {leadSourceLabels[source]}
                        </Link>
                      </th>
                      <td className="text-right tabular-nums">{number(stats.leads)}</td>
                      <td className="text-right tabular-nums">{number(stats.won)}</td>
                      <td className="text-right tabular-nums">{conversionRate(stats)}%</td>
                      <td className="text-right tabular-nums">{currency(stats.wonValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">No leads recorded yet.</p>
        )}
      </section>
    </div>
  );
}

