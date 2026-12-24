"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { currency } from "@herbal/shared";
import { dealStage, dealStages, dealStageLabel } from "@/lib/deals";
import { type DealForecast } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { getDealForecast } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { forecastPeriod } from "@/lib/sales-forecast";
import { cn } from "@/lib/utils";

const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

export function ConversionFunnel() {
  const [reportOpen, setReportOpen] = useState(false);
  const { state: { deals, metrics }, user, hydrated, error } = useCrm();
  const { start, label: month } = forecastPeriod("month", new Date());
  const periodStart = start.slice(0, 7);
  const [forecast, setForecast] = useState<{ periodStart: string; userId: string; data?: DealForecast }>();

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const userId = user.id;
    getDealForecast("month", periodStart, "", "").then(
      (data) => { if (active) setForecast({ periodStart, userId, data }); },
      () => { if (active) setForecast({ periodStart, userId }); },
    );
    return () => { active = false; };
  }, [deals, metrics.monthlyTargets, periodStart, user?.id]);

  const records = deals;
  const stageCounts = new Map<string, number>();
  for (const record of records) {
    const stage = dealStage(record.stage);
    stageCounts.set(stage, (stageCounts.get(stage) ?? 0) + 1);
  }
  const stages = dealStages.filter(stage => stage.id !== "lost").map(({ id, label }, index, steps) => ({
    label, currentCount: stageCounts.get(id) ?? 0,
    count: steps.slice(index).reduce((sum, step) => sum + (stageCounts.get(step.id) ?? 0), 0),
  }));
  const total = records.length;
  const funnel = [{ label: "All deals", count: total, currentCount: undefined }, ...stages.slice(1)]
    .map((stage, index, steps) => {
      const prior = steps[index - 1]?.count;
      return { ...stage, prior, width: total ? (stage.count / total) * 100 : 0 };
    });
  const result = forecast?.periodStart === periodStart && forecast.userId === user?.id ? forecast : undefined;
  const sales = result?.data;

  return (
    <section aria-labelledby="conversion-funnel" className="card flex min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-5 py-4">
        <div>
          <h3 id="conversion-funnel" className="section-title">Conversion Funnel</h3>
          <p className="mt-1 text-xs text-muted">Current deal stages</p>
        </div>
        <button type="button" onClick={() => setReportOpen(true)} disabled={!hydrated || Boolean(error)} className="btn-secondary text-xs">Detailed report</button>
      </header>

      {!hydrated || error || total === 0 ? (
        <p role="status" className="px-5 py-8 text-sm text-muted">
          {!hydrated ? "Loading conversion funnel…" : error ? "Could not load pipeline records." : "No deals yet."}
        </p>
      ) : <div aria-hidden="true" className="flex w-full flex-1 flex-col justify-center px-6 py-8 sm:px-10 sm:py-12">
        {funnel.filter((stage) => stage.count > 0).map((stage, index, visible) => {
          const next = visible[index + 1];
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
                  <span className="hidden @min-[8rem]:inline">{stage.label}: {stage.count}</span>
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
      </div>}

      <footer className="border-t border-line/70 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-ink">{month} sales target</h4>
          <Link href="/forecasts" className="text-xs font-semibold text-forest hover:underline">Sales Forecast</Link>
        </div>
        {sales ? (
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div><dt className="text-xs text-muted">Target</dt><dd className="font-semibold">{sales.target === undefined ? "Not set" : currency(sales.target)}</dd></div>
            <div><dt className="text-xs text-muted">Projected revenue</dt><dd className="font-semibold">{currency(sales.projected)}</dd></div>
            <div><dt className="text-xs text-muted">Remaining to target</dt><dd className="font-semibold">{sales.remaining === undefined ? "No target set" : currency(sales.remaining)}</dd></div>
          </dl>
        ) : (
          <p role="status" className="mt-2 text-xs text-muted">{result ? "Could not load the sales forecast." : "Loading sales forecast..."}</p>
        )}
      </footer>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Conversion funnel report" description="The first step includes every record. Each later step counts records currently at that stage or further along through Won.">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Stage</th>
                <th scope="col">Current stage</th>
                <th scope="col">At stage or later</th>
                <th scope="col" className="whitespace-normal">Share of prior step</th>
              </tr>
            </thead>
            <tbody>
              {funnel.map((stage) => (
                <tr key={stage.label}>
                  <td>{stage.label}</td>
                  <td>{stage.currentCount ?? "–"}</td>
                  <td>{stage.count}</td>
                  <td>{stage.prior ? percent.format(stage.count / stage.prior) : "–"}</td>
                </tr>
              ))}
              <tr><td>{dealStageLabel("new")}</td><td>{stageCounts.get("new") ?? 0}</td><td colSpan={2}>–</td></tr>
              <tr><td>{dealStageLabel("lost")}</td><td>{stageCounts.get("lost") ?? 0}</td><td colSpan={2}>–</td></tr>
            </tbody>
          </table>
        </div>
      </Modal>
    </section>
  );
}
