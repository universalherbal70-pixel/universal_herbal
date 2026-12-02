"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import stages from "@/lib/conversion-funnel.json";
import { cn } from "@/lib/utils";

const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

export function ConversionFunnel() {
  const [reportOpen, setReportOpen] = useState(false);

  return (
    <section aria-labelledby="conversion-funnel" className="card flex min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-5 py-4">
        <div>
          <h3 id="conversion-funnel" className="section-title">Conversion Funnel</h3>
          <p className="mt-1 text-xs text-muted">Lead-to-close conversion across the journey</p>
        </div>
        <button type="button" onClick={() => setReportOpen(true)} className="btn-secondary text-xs">Detailed report</button>
      </header>

      <div aria-hidden="true" className="flex w-full flex-1 flex-col justify-center px-6 py-8 sm:px-10 sm:py-12">
        {stages.map((stage, index) => {
          const next = stages[index + 1];
          const edge = (100 - stage.width) / 2;
          const nextEdge = next ? (100 - next.width) / 2 : edge;
          return (
            <div key={stage.label}>
              <div
                className={cn(
                  "@container mx-auto flex h-9 items-center justify-center bg-forest sm:h-11",
                  index === 0 && "rounded-t-md",
                  !next && "rounded-b-sm",
                )}
                style={{ width: `${stage.width}%` }}
              >
                <span className="whitespace-nowrap text-[10px] font-bold text-white tabular-nums @min-[8rem]:text-xs">
                  <span className="hidden @min-[8rem]:inline">{stage.label}: </span>{stage.count}
                </span>
              </div>
              {next ? (
                <div
                  className="h-3 bg-forest/45"
                  style={{ clipPath: `polygon(${edge}% 0, ${100 - edge}% 0, ${100 - nextEdge}% 100%, ${nextEdge}% 100%)` }}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <footer className="border-t border-line/70 px-5 py-4">
        <ol aria-label="Stage conversion rates" className="grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
          {stages.slice(1).map((stage, index) => (
            <li key={stage.label}>
              <p className="text-[11px] leading-snug text-muted">{stages[index].label} → {stage.label}</p>
              <p className="mt-1 font-semibold text-forest tabular-nums">{stage.conversionRate === null ? "—" : percent.format(stage.conversionRate)}</p>
              <p className="text-[10px] text-muted">{stage.count} of {stages[index].count} leads</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-center text-[11px] text-muted">Example cohort of {stages[0].count} leads</p>
      </footer>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Conversion funnel report" description="Example cohort">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Stage</th>
              <th scope="col">Leads</th>
              <th scope="col" className="whitespace-normal">From prior stage</th>
            </tr>
          </thead>
          <tbody>
            {stages.map((stage) => (
              <tr key={stage.label}>
                <td>{stage.label}</td>
                <td>{stage.count}</td>
                <td>{stage.conversionRate === null ? "—" : percent.format(stage.conversionRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Modal>
    </section>
  );
}
