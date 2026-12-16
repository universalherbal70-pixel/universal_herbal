"use client";
import {
  BarChart3,
  Target,
  Users,
  FlaskConical,
  Wallet,
  CalendarDays,
  Megaphone,
  TrendingUp,
} from "lucide-react";
import { SummaryCards } from "@/components/ui/summary-cards";
import { money, summarize, type Catalogue, type Row } from "./model";

function Bars({ title, items }: { title: string; items: [string, number][] }) {
  const max = Math.max(1, ...items.map(([, n]) => n));
  return (
    <div className="card space-y-3 p-5">
      <h3 className="font-semibold">{title}</h3>
      {!items.length && <p className="text-sm text-muted">No attributed records yet.</p>}
      {items.map(([name, n]) => (
        <div key={name} className="space-y-1">
          <div className="flex justify-between text-xs capitalize">
            <span>{name}</span>
            <strong>{n}</strong>
          </div>
          <div className="h-2 rounded-full bg-mint">
            <div className="h-full rounded-full bg-forest" style={{ width: (n / max) * 100 + "%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}
export function Performance({ rows, data }: { rows: Row[]; data: Catalogue }) {
  const s = summarize(rows, data);
  const sources = new Map<string, number>();
  for (const lead of s.leads) sources.set(lead.source, (sources.get(lead.source) ?? 0) + 1);
  const months = new Map<string, Row[]>();
  for (const row of rows)
    if (row.startAt) {
      const key = row.startAt.slice(0, 7);
      months.set(key, [...(months.get(key) ?? []), row]);
    }
  const stats = [
    ["Total campaigns", rows.length, Megaphone],
    ["Active", rows.filter((r) => r.status === "Active").length, TrendingUp],
    ["Scheduled", rows.filter((r) => r.status === "Scheduled").length, CalendarDays],
    ["Generated leads", s.counts.leads, Target],
    ["Sample requests", s.counts.samples, FlaskConical],
    ["Converted customers", s.counts.customers, Users],
    ["Marketing expenditure", money(s.spend), Wallet],
    ["Attributed revenue", money(s.revenue), TrendingUp],
    ["Cost per lead", s.cpl, Target],
    ["Customer acquisition cost", s.cac, Users],
    ["Marketing ROI", s.roi, BarChart3],
    ["Won deals", s.deals.filter((d) => d.stage === "won").length, Wallet],
  ] as const;
  return (
    <div className="space-y-4">
      <SummaryCards
        className="sm:grid-cols-3 xl:grid-cols-4"
        stats={stats.map(([label, value, Icon], i) => ({
          label,
          value: String(value),
          icon: <Icon className="size-4" />,
          accent: ["#155ca8", "#1f6a45", "#4e7a8a", "#a56428"][i % 4],
        }))}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="Campaign conversion funnel" items={Object.entries(s.counts)} />
        <Bars title="Lead source distribution" items={[...sources.entries()]} />
      </div>
      <section className="card overflow-x-auto p-5">
        <h3 className="font-semibold">Monthly performance by campaign start</h3>
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {["Month", "Campaigns", "Leads", "Samples", "Spend", "Revenue", "ROI"].map((k) => (
                <th key={k} className="p-2">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...months.entries()]
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([month, group]) => {
                const x = summarize(group, data);
                return (
                  <tr className="border-t border-line" key={month}>
                    {[
                      month,
                      group.length,
                      x.counts.leads,
                      x.counts.samples,
                      money(x.spend),
                      money(x.revenue),
                      x.roi,
                    ].map((v, i) => (
                      <td key={i} className="p-2">
                        {v}
                      </td>
                    ))}
                  </tr>
                );
              })}
          </tbody>
        </table>
        {!months.size && <p className="text-sm text-muted">No dated campaigns yet.</p>}
        <p className="mt-3 text-xs text-muted">
          Historical campaign totals without a plan are excluded from spend. Each linked record belongs to one
          campaign. Customers are counted once per report for non-cancelled orders. Revenue uses finalized
          invoices less credits or paid orders without invoices. Acquisition cost uses converted customers.
          Monthly rows group campaigns by start month.
        </p>
      </section>
    </div>
  );
}
