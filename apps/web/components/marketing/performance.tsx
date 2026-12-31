"use client";
import {
  CircleCheck,
  BarChart3,
  Target,
  Users,
  FlaskConical,
  Wallet,
  CalendarDays,
  Megaphone,
  TrendingUp,
} from "lucide-react";
import { OverviewCards } from "@/components/ui/overview-cards";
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
export function CampaignOverviewCards({ rows }: { rows: Row[] }) {
  const count = (status: string) => rows.filter((r) => r.status === status).length;
  return (
    <OverviewCards
      items={[
        {
          label: "Total campaigns",
          value: String(rows.length),
          hint: "Excluding archived campaigns",
          icon: Megaphone,
          color: "bg-mint text-forest",
        },
        {
          label: "Active",
          value: String(count("Active")),
          hint: "Currently running",
          icon: TrendingUp,
          color: "bg-sky/15 text-sky",
        },
        {
          label: "Scheduled",
          value: String(count("Scheduled")),
          hint: "Waiting to start",
          icon: CalendarDays,
          color: "bg-clay/10 text-clay",
        },
        {
          label: "Completed",
          value: String(count("Completed")),
          hint: "Finished campaigns",
          icon: CircleCheck,
          color: "bg-gold-soft text-forest",
        },
      ]}
    />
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
    ["Generated leads", s.counts.leads, Target],
    ["Sample requests", s.counts.samples, FlaskConical],
    ["Converted customers", s.counts.customers, Users],
    ["Marketing expenditure", money(s.spend), Wallet],
    ["Attributed revenue", money(s.revenue), TrendingUp],
    ["Cost per lead", s.cpl, Target],
    ["Customer acquisition cost", s.cac, Users],
    ["Marketing ROI", s.roi, BarChart3],
  ] as const;
  return (
    <div className="space-y-4">
      <OverviewCards
        items={stats.map(([label, value, icon], i) => ({
          label,
          value: String(value),
          icon,
          hint: [
            "Linked to campaigns",
            "Linked sample requests",
            "Unique customers",
            "Campaign expenses",
            s.deals.filter((d) => d.stage === "won").length + " won deals",
            "Spend per generated lead",
            "Spend per new customer",
            "Return on investment",
          ][i],
          color: [
            "bg-mint text-forest",
            "bg-sky/15 text-sky",
            "bg-clay/10 text-clay",
            "bg-gold-soft text-forest",
          ][i % 4],
        }))}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="Campaign conversion funnel" items={Object.entries(s.counts)} />
        <Bars title="Lead source distribution" items={[...sources.entries()]} />
      </div>
      <section aria-label="Monthly campaign performance" tabIndex={0} className="card overflow-x-auto p-5 focus-visible:outline-2 focus-visible:outline-forest">
        <h3 className="font-semibold">Monthly performance by campaign start</h3>
        <table className="data-table">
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
