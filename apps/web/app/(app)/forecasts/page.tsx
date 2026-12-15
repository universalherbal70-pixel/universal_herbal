"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, CircleGauge, Target, TrendingUp, X } from "lucide-react";
import { currency, leadStageLabels } from "@herbal/shared";
import type { DealForecast, ForecastPeriod, LeadStage } from "@herbal/types";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { getDealForecast, saveForecastTarget } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { forecastPeriod } from "@/lib/sales-forecast";

const closeDateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const columns = ["Deal Name", "Salesperson", "Stage", "Expected Close Date", "Deal Value", "Win Probability", "Weighted Value"];

export default function ForecastPage() {
  const { state, user } = useCrm();
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<ForecastPeriod>("month");
  const [ownerId, setOwnerId] = useState("");
  const [now] = useState(() => new Date());
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ key: string; data?: DealForecast; error?: string }>();
  const range = forecastPeriod(period, now);
  const periodStart = range.start.slice(0, 7);
  const teamMonth = period === "month" && !ownerId;
  const term = search.trim();
  const key = JSON.stringify([period, periodStart, ownerId, term, attempt, user?.id]);
  const result = response?.key === key ? response : undefined;

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    const timer = window.setTimeout(() => {
      getDealForecast(period, periodStart, ownerId, term).then(
        (data) => { if (current) setResponse({ key, data }); },
        (reason: unknown) => {
          if (current) setResponse({ key, error: reason instanceof Error ? reason.message : "Could not load forecast." });
        },
      );
    }, term ? 250 : 0);
    return () => { current = false; window.clearTimeout(timer); };
  }, [key, ownerId, period, periodStart, term, user?.id]);

  const salespeople = new Map(state.insights.team.map(({ id, name }) => [id, name]));
  if (user) salespeople.set(user.id, user.name);
  for (const deal of state.deals) {
    if (deal.ownerId && deal.ownerName && !salespeople.has(deal.ownerId)) {
      salespeople.set(deal.ownerId, deal.ownerName);
    }
  }

  const toolbar = (
    <SearchFilters search={search} onSearch={setSearch} label="Search forecast deals" placeholder="Search deals, accounts or contacts">
      <select aria-label="Period" className="select w-auto py-2 text-[11.5px]" value={period} onChange={(event) => setPeriod(event.target.value as ForecastPeriod)}>
        <option value="month">This Month</option>
        <option value="quarter">This Quarter</option>
      </select>
      <select aria-label="Salesperson" className="select w-auto py-2 text-[11.5px]" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
        <option value="">Team</option>
        {[...salespeople].sort((first, second) => first[1].localeCompare(second[1])).map(([id, name]) => (
          <option key={id} value={id}>{name}</option>
        ))}
      </select>
      {(search || period !== "month" || ownerId) && (
        <button type="button" className="btn-ghost text-[11px]" onClick={() => { setSearch(""); setPeriod("month"); setOwnerId(""); }}>
          <X className="size-3" /> Clear
        </button>
      )}
    </SearchFilters>
  );

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Sales" title="Sales Forecast" description="See how projected deal revenue compares with your sales target." />
      <ForecastResults
        forecast={result?.data}
        filterKey={key}
        salespeople={salespeople}
        toolbar={toolbar}
        periodLabel={range.label}
        feedback={result?.error ? (
          <div className="flex items-center justify-between gap-3 p-4" role="alert">
            <p className="text-sm text-clay">Could not load forecast. {result.error}</p>
            <button type="button" className="btn-secondary" onClick={() => setAttempt((value) => value + 1)}>Retry</button>
          </div>
        ) : <p className="p-4 text-sm text-muted" role="status">Loading forecast...</p>}
        targetControl={result?.data && user?.role === "admin" && (teamMonth ? (
          <Link href="/settings?tab=data" className="btn-secondary">Manage monthly team target</Link>
        ) : (
          <TargetForm key={`${period}:${periodStart}:${ownerId}`} target={result.data.target} onSave={async (amount) => {
            await saveForecastTarget(period, periodStart, { ownerId, amount });
            const data = await getDealForecast(period, periodStart, ownerId, term);
            setResponse((previous) => previous?.key === key ? { key, data } : previous);
          }} />
        ))}
      />
    </div>
  );
}

type ResultsProps = {
  forecast?: DealForecast;
  toolbar: ReactNode;
  feedback: ReactNode;
  periodLabel: string;
  filterKey: string;
  salespeople: Map<string, string>;
  targetControl?: ReactNode;
};

function TargetForm({ target, onSave }: { target?: number; onSave: (amount: number) => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const amount = Number(new FormData(event.currentTarget).get("target"));
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await onSave(amount);
      setMessage("Sales target saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the sales target.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
      <label className="space-y-1 text-sm font-medium text-ink">
        <span className="block">Sales target (INR)</span>
        <input name="target" className="input w-40" type="number" step={1} min={0} max={2147483647} required defaultValue={target} disabled={saving} />
      </label>
      <button type="submit" className="btn-secondary" disabled={saving}>{saving ? "Saving…" : "Save target"}</button>
      {error && <p className="w-full text-sm text-clay" role="alert">{error}</p>}
      {message && <p className="w-full text-sm text-forest" role="status">{message}</p>}
    </form>
  );
}

function ForecastResults({ forecast, filterKey, salespeople, targetControl, toolbar, periodLabel, feedback }: ResultsProps) {
  const [stage, setStage] = useState<"all" | LeadStage>("all");
  const { rows = [], target, weightedOpen = 0, projected = 0, remaining, undatedWins = 0 } = forecast ?? {};
  const matching = stage === "all" ? rows : rows.filter(({ deal }) => deal.stage === stage);
  const pagination = usePagination(matching, JSON.stringify([filterKey, stage]));
  const stageCounts = new Map<LeadStage, number>();
  for (const { deal } of rows) stageCounts.set(deal.stage, (stageCounts.get(deal.stage) ?? 0) + 1);
  return (
    <>
      {forecast && <SummaryCards className="lg:grid-cols-4" stats={[
        { label: "Sales Target", value: target === undefined ? "Target not set" : currency(target), icon: <Target className="size-4" />, accent: "#2f7a54" },
        { label: "Weighted Open Pipeline", value: currency(weightedOpen), icon: <TrendingUp className="size-4" />, accent: "#c9a24b" },
        { label: "Projected Revenue", value: currency(projected), icon: <ArrowUpRight className="size-4" />, accent: "#8a6bbe" },
        { label: "Remaining to Target", value: remaining === undefined ? "" : currency(remaining), icon: <CircleGauge className="size-4" />, accent: "#2f7a54" },
      ]} />}
      {targetControl}
      {undatedWins > 0 && (
        <p className="text-sm text-muted">
          {undatedWins === 1 ? "One won deal has" : `${undatedWins} won deals have`} no recorded actual close date and cannot be assigned to a forecast period.
        </p>
      )}
      <section aria-label="Forecast deals" className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
          {toolbar}
          <Tabs items={[
            { id: "all", label: "All", count: forecast ? rows.length : undefined },
            ...Object.entries(leadStageLabels).filter(([id]) => id !== "lost").map(([id, label]) => ({
              id, label, count: forecast ? stageCounts.get(id as LeadStage) ?? 0 : undefined,
            })),
          ]} value={stage} onChange={(value) => setStage(value as typeof stage)} layoutId="forecast-stage-tabs" />
        </div>
        <p className="px-4 py-2.5 text-right text-[10.5px] text-muted">{periodLabel}</p>
        {!forecast ? feedback : matching.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">No forecast deals match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[54rem]">
              <thead>
                <tr>{columns.map((column, index) => (
                  <th key={column} scope="col" aria-sort={index === 3 ? "ascending" : undefined} className={index >= 4 ? "text-right" : undefined}>{column}</th>
                ))}</tr>
              </thead>
              <tbody>
                {pagination.items.map(({ deal, closeDay, probability, weighted, usesStageProbability }) => (
                  <tr key={deal.id}>
                    <td>
                      <Link href={`/deals/${deal.id}`} className="font-semibold text-forest hover:underline">
                        {deal.details?.deal ? deal.name : deal.company?.trim() || deal.name}
                      </Link>
                    </td>
                    <td>{deal.ownerName ?? salespeople.get(deal.ownerId) ?? (deal.ownerId ? "Unknown salesperson" : "Unassigned")}</td>
                    <td>{leadStageLabels[deal.stage]}</td>
                    <td>
                      {closeDateFormat.format(new Date(deal.expectedCloseAt))}
                      {closeDay && <span className="block text-xs text-muted">Won {closeDateFormat.format(new Date(closeDay))}</span>}
                    </td>
                    <td className="text-right tabular-nums">{currency(deal.value)}</td>
                    <td className="text-right tabular-nums">
                      {probability === undefined ? "Probability missing" : `${probability}%${usesStageProbability ? " (stage)" : ""}`}
                    </td>
                    <td className="text-right tabular-nums">{weighted === undefined ? "Excluded from weighted total" : currency(weighted)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {forecast && <Pagination label="Forecast deal pages" {...pagination}
          summary={pagination.total > 0
            ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching deals</>
            : "0 matching deals"} />}
      </section>
    </>
  );
}
