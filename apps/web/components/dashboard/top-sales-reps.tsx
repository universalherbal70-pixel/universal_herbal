"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SalesRepPerformance } from "@herbal/types";
import { number } from "@herbal/shared";
import { Avatar } from "@/components/ui/avatar";

export function TopSalesReps({ reps, personal }: { reps: (Omit<SalesRepPerformance, "leadCount"> & { dealCount: number })[]; personal: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const teamTotal = reps.reduce((sum, rep) => sum + rep.dealCount, 0);
  const visible = expanded ? reps : reps.slice(0, 5);

  return (
    <section aria-labelledby="top-sales-reps" className="card min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-5 py-4">
        <div>
          <h3 id="top-sales-reps" className="section-title">{personal ? "My Deals This Month" : "Top Reps This Month"}</h3>
          <p className="mt-1 text-xs text-muted">
            {personal ? "Deals created this month and assigned to you." : "Ranked by new deals created this month."}
          </p>
        </div>
        {reps.length > 5 ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="sales-rep-leaderboard"
            onClick={() => setExpanded((current) => !current)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline"
          >
            {expanded ? "Show top five" : "Leaderboard"} <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        ) : (
          <Link href="/deals" className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:underline">
            View Deals <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        )}
      </header>
      {visible.length === 0 ? (
        <p className="m-5 rounded-xl bg-paper/40 p-4 text-sm text-muted">
          {personal ? "No new deals are assigned to you this month." : "No sales accounts are available to rank."}
        </p>
      ) : (
        <ol id="sales-rep-leaderboard" className="divide-y divide-line/70 px-5 py-1">
          {visible.map((rep) => {
            const share = teamTotal > 0 ? (rep.dealCount / teamTotal) * 100 : 0;
            return (
              <li key={rep.id} className="flex items-start gap-3 py-4">
                <Avatar initials={rep.initials} name={rep.name} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-ink">{rep.name}</span>
                    <span className="text-xs font-bold text-forest tabular-nums">
                      {number(rep.dealCount)} {rep.dealCount === 1 ? "deal" : "deals"}
                    </span>
                  </div>
                  {!personal ? <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-paper-deep" aria-hidden="true">
                      <div className="h-full rounded-full bg-forest" style={{ width: `${share}%`, backgroundColor: rep.avatarColor }} />
                    </div>
                    <span className="text-[10px] font-semibold text-muted tabular-nums" title="Share of deals assigned to the sales team">
                      <span className="sr-only">Share of team deals </span>{share.toFixed(0)}%
                    </span>
                  </div> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
