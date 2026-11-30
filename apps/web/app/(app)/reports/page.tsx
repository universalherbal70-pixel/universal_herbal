"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Download,
  Leaf,
  MapPin,
  Sparkles,
  Sprout,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { currency, number, percent } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { Avatar } from "@/components/ui/avatar";
import { AreaChart } from "@/components/charts/area-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { DonutChart } from "@/components/charts/donut-chart";
import { Sparkline } from "@/components/charts/sparkline";
import { useToast } from "@/components/ui/toast";
import { cn, downloadCsv, formatOptionalDateTime, formatOptionalMonth } from "@/lib/utils";

const rangeCopy = {
  "30d": "Last 30 days",
  quarter: "This quarter",
  ytd: "Year to date",
} as const;

type Range = keyof typeof rangeCopy;

export default function ReportsPage() {
  const { state } = useCrm();
  const { toast } = useToast();
  const [range, setRange] = useState<Range>("ytd");
  const {
    categories: categorySales,
    customerGrowth,
    monthlyTargets,
    regions: regionSales,
    revenue: revenueSeries,
    kpis,
    summary,
    now: nowIso,
  } = state.insights;

  const topCustomers = useMemo(
    () => [...state.customers].sort((a, b) => b.lifetimeValue - a.lifetimeValue).slice(0, 5),
    [state.customers],
  );

  const latestGrowth = customerGrowth[customerGrowth.length - 1];
  const previousGrowth = customerGrowth[customerGrowth.length - 2];
  const growthDelta =
    latestGrowth && previousGrowth && previousGrowth.value !== 0
      ? ((latestGrowth.value - previousGrowth.value) / Math.abs(previousGrowth.value)) * 100
      : null;

  const categoryData = categorySales.map((item) => ({
    label: item.category,
    value: item.revenue,
    accent: item.accent,
    hint: `${number(item.units)} units sold`,
  }));

  const regionTotal = regionSales.reduce((sum, item) => sum + item.revenue, 0);
  const lastTarget = monthlyTargets[monthlyTargets.length - 1];
  const sparkFor = (id: string) => kpis.find((kpi) => kpi.id === id)?.spark ?? [];

  const signals = [
    categorySales[0]
      ? {
          title: `${categorySales[0].category} leads revenue`,
          detail: `${currency(categorySales[0].revenue, true)} across ${number(categorySales[0].units)} units.`,
          icon: <Leaf className="size-3.5" />,
          tone: "bg-mint/50 text-forest",
        }
      : null,
    regionSales[0]
      ? {
          title: `${regionSales[0].region} leads regions`,
          detail: `${regionSales[0].share}% of recorded revenue comes from this region.`,
          icon: <MapPin className="size-3.5" />,
          tone: "bg-sky/10 text-sky",
        }
      : null,
    summary.lowStock > 0
      ? {
          title: `${summary.lowStock} ${summary.lowStock === 1 ? "product needs" : "products need"} attention`,
          detail: "Review stock health before the next fulfilment cycle.",
          icon: <Sprout className="size-3.5" />,
          tone: "bg-gold-soft/60 text-amber-800",
        }
      : null,
  ].filter((signal): signal is NonNullable<typeof signal> => signal !== null);

  const exportReport = () => {
    downloadCsv(
      "universal-herbal-report.csv",
      ["Category", "Revenue", "Units"],
      categorySales.map((item) => [item.category, item.revenue, item.units]),
    );
    toast({ title: "Report exported", description: "Category performance saved as CSV." });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Insight"
        title="Reports"
        description="The quiet patterns behind the shop — where revenue grows, who returns, and what the herbs are telling you."
        actions={
          <>
            <Tabs
              items={[
                { id: "30d", label: "30 days" },
                { id: "quarter", label: "Quarter" },
                { id: "ytd", label: "YTD" },
              ]}
              value={range}
              onChange={(value) => setRange(value as Range)}
              layoutId="reports-range-tabs"
            />
            <button type="button" onClick={exportReport} className="btn-secondary">
              <Download className="size-3.5" /> Export
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          {
            label: "Net revenue",
            value: summary.ytdRevenue > 0 ? currency(summary.ytdRevenue, true) : "—",
            delta: summary.ytdPreviousRevenue > 0 ? percent(summary.ytdRevenueDelta) : "—",
            hint: rangeCopy[range],
            spark: sparkFor("revenue"),
            accent: "#2f7a54",
            negative: summary.ytdRevenueDelta < 0,
          },
          {
            label: "Average order",
            value: summary.orderCount > 0 ? currency(summary.averageOrderValue, true) : "—",
            delta: "—",
            hint: `${number(summary.orderCount)} orders in the ledger`,
            spark: sparkFor("revenue"),
            accent: "#4e7a8a",
            negative: false,
          },
          {
            label: "Repeat customers",
            value: summary.orderCount > 0 ? `${summary.repeatCustomerRate.toFixed(0)}%` : "—",
            delta: "—",
            hint: `${number(summary.repeatCustomerCount)} ordered more than once`,
            spark: sparkFor("customers"),
            accent: "#c9a24b",
            negative: false,
          },
          {
            label: "Live order value",
            value: summary.liveOrderValue > 0 ? currency(summary.liveOrderValue, true) : "—",
            delta: "—",
            hint: `${number(summary.liveOrderCount)} non-cancelled orders`,
            spark: sparkFor("revenue"),
            accent: "#8a6bbe",
            negative: false,
          },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: index * 0.05 }}
            className="card card-hover group overflow-hidden p-4 sm:p-5"
          >
            <div
              className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full opacity-[0.08] blur-xl transition-opacity group-hover:opacity-[0.14]"
              style={{ backgroundColor: stat.accent }}
            />
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="eyebrow">{stat.label}</p>
                <p className="display mt-2 text-[27px] leading-none text-ink tabular">{stat.value}</p>
              </div>
              <span
                className={cn(
                  "chip shrink-0",
                  stat.negative
                    ? "bg-rose/10 text-rose ring-rose/15"
                    : "bg-emerald/10 text-emerald ring-emerald/15",
                )}
              >
                {stat.delta !== "—" &&
                  (stat.negative ? (
                    <ArrowDownRight className="size-3" />
                  ) : (
                    <ArrowUpRight className="size-3" />
                  ))}
                {stat.delta}
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <p className="text-[10.5px] leading-snug text-muted">{stat.hint}</p>
              <Sparkline data={stat.spark} color={stat.accent} width={84} height={30} className="h-[30px] w-[84px]" />
            </div>
          </motion.div>
        ))}
      </section>

      <section className="grid gap-3.5 xl:grid-cols-12">
        <div className="card p-5 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Revenue trajectory</p>
              <div className="mt-1 flex items-end gap-2.5">
                <h2 className="display text-[26px] leading-none text-ink tabular">
                  {summary.ytdRevenue > 0 ? currency(summary.ytdRevenue) : "—"}
                </h2>
                {summary.ytdPreviousRevenue > 0 ? (
                  <span
                    className={cn(
                      "chip mb-0.5 ring-emerald/15",
                      summary.ytdRevenueDelta >= 0
                        ? "bg-emerald/10 text-emerald"
                        : "bg-clay/10 text-clay ring-clay/15",
                    )}
                  >
                    {summary.ytdRevenueDelta >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                    {percent(summary.ytdRevenueDelta)}
                  </span>
                ) : (
                  <span className="chip mb-0.5 bg-paper text-muted ring-line">Awaiting comparison</span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted">Revenue series from the workspace API</p>
            </div>
            <span className="chip bg-paper text-muted ring-line">
              <BarChart3 className="size-3" /> {rangeCopy[range]}
            </span>
          </div>
          {revenueSeries.length > 0 ? (
            <AreaChart
              key={range}
              data={revenueSeries}
              height={250}
              showSecondary
              formatValue={(value) => currency(value, true)}
              className="mt-3"
            />
          ) : (
            <div className="mt-3 flex h-[250px] items-center justify-center rounded-xl bg-paper/40 text-[12px] text-muted">
              Revenue trend will appear here once chart data is available.
            </div>
          )}
        </div>

        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">By category</p>
              <h2 className="section-title mt-1">What the shelves sell</h2>
            </div>
            <Leaf className="size-4 text-emerald/50" />
          </div>
          {categoryData.length > 0 ? (
            <BarChart
              data={categoryData}
              formatValue={(value) => currency(value, true)}
              className="mt-4"
            />
          ) : (
            <p className="py-12 text-center text-[12px] text-muted">No category sales recorded yet.</p>
          )}
        </div>
      </section>

      <section className="grid gap-3.5 lg:grid-cols-2 xl:grid-cols-12">
        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Regions</p>
              <h2 className="section-title mt-1">Where the roots reach</h2>
            </div>
            <MapPin className="size-4 text-muted" />
          </div>
          {regionSales.length > 0 ? (
            <DonutChart
              data={regionSales.map((region) => ({
                label: region.region,
                value: region.revenue,
                accent: region.accent,
              }))}
              centerLabel="Revenue"
              centerValue={currency(regionTotal, true)}
              formatValue={(value) => currency(value, true)}
              className="mt-4"
            />
          ) : (
            <p className="py-12 text-center text-[12px] text-muted">No regional revenue recorded yet.</p>
          )}
        </div>

        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Targets</p>
              <h2 className="section-title mt-1">Progress against plan</h2>
            </div>
            <span className="chip bg-mint/50 text-forest ring-emerald/10">
              {monthlyTargets.length} months
            </span>
          </div>
          <ul className="mt-4 space-y-3">
            {monthlyTargets.length === 0 ? (
              <li className="py-6 text-center text-[12px] text-muted">No targets saved yet.</li>
            ) : (
              monthlyTargets.map((item) => {
                const ratio = item.target === 0 ? 0 : (item.achieved / item.target) * 100;
                return (
                  <li key={item.month}>
                    <div className="flex items-baseline justify-between text-[11px]">
                      <span className="font-semibold text-ink-soft">{formatOptionalMonth(item.month)}</span>
                      <span className="text-muted">
                        {currency(item.achieved, true)}{" "}
                        <span className="text-[10px]">/ {currency(item.target, true)}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper-deep">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          ratio >= 100 ? "bg-emerald" : "bg-gold",
                        )}
                        style={{ width: `${Math.min(ratio, 100)}%` }}
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
          <div className="mt-4 rounded-xl bg-gold-soft/40 p-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800">Latest target</p>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-900/70">
              {lastTarget
                ? `${formatOptionalMonth(lastTarget.month)} target is ${currency(lastTarget.target, true)}. ${currency(lastTarget.achieved, true)} achieved so far.`
                : "Add a monthly target in Settings → Data & metrics."}
            </p>
          </div>
        </div>

        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Customers</p>
              <h2 className="section-title mt-1">A growing community</h2>
            </div>
            <Users className="size-4 text-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="display text-[28px] leading-none text-ink tabular">
              {latestGrowth ? number(latestGrowth.value) : number(summary.activeCustomers)}
            </span>
            <span className="chip bg-paper text-muted ring-line">
              {growthDelta === null ? "—" : percent(growthDelta)}
            </span>
          </div>
          {customerGrowth.length > 0 ? (
            <AreaChart
              data={customerGrowth}
              height={180}
              color="#8a6bbe"
              formatValue={(value) => number(value)}
              className="mt-2"
            />
          ) : (
            <div className="mt-2 flex h-[180px] items-center justify-center rounded-xl bg-paper/40 text-[12px] text-muted">
              Customer growth data will appear here.
            </div>
          )}
          <p className="mt-1 text-[10.5px] text-muted">Active customers from the workspace chart data</p>
        </div>
      </section>

      <section className="grid gap-3.5 xl:grid-cols-12">
        <div className="card overflow-hidden xl:col-span-7">
          <div className="flex items-center justify-between px-5 pt-5">
            <div>
              <p className="eyebrow">Top relationships</p>
              <h2 className="section-title mt-1">The customers who carry you</h2>
            </div>
            <Link href="/customers" className="btn-ghost text-[11px]">
              All customers <ArrowUpRight className="size-3" />
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="data-table min-w-[560px]">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>City</th>
                  <th>Orders</th>
                  <th className="text-right">Lifetime value</th>
                  <th className="text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {topCustomers.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-[12px] text-muted">No customers recorded yet.</td></tr>
                ) : (
                  topCustomers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <Link href={`/customers/${customer.id}`} className="flex items-center gap-2.5">
                          <Avatar initials={customer.initials} name={customer.name} accent={customer.accent} size="sm" />
                          <span className="min-w-0">
                            <span className="block max-w-[180px] truncate text-[12px] font-bold text-ink hover:text-emerald">
                              {customer.name}
                            </span>
                            <span className="block text-[10px] text-muted">{customer.company}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="text-[11px]">{customer.city}</td>
                      <td className="tabular">{customer.ordersCount}</td>
                      <td className="text-right font-bold text-ink tabular">{currency(customer.lifetimeValue)}</td>
                      <td className="text-right text-[11px] text-muted tabular">
                        {(
                          (customer.lifetimeValue /
                            Math.max(
                              topCustomers.reduce((sum, item) => sum + item.lifetimeValue, 0),
                              1,
                            )) *
                          100
                        ).toFixed(1)}
                        %
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-3.5 xl:col-span-5">
          <div className="card p-5">
            <p className="eyebrow">Signals</p>
            <h2 className="section-title mt-1">What the data is saying</h2>
            <ul className="mt-3 space-y-3">
              {signals.length === 0 ? (
                <li className="py-4 text-center text-[12px] text-muted">
                  Signals appear once orders, regions or stock data are available.
                </li>
              ) : (
                signals.map((insight) => (
                  <li key={insight.title} className="flex items-start gap-3">
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-xl", insight.tone)}>
                      {insight.icon}
                    </span>
                    <div>
                      <p className="text-[12px] font-bold text-ink">{insight.title}</p>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{insight.detail}</p>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="card p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow">Category detail</p>
                <h2 className="section-title mt-1">Revenue per unit</h2>
              </div>
              <Sparkles className="size-4 text-gold" />
            </div>
            <ul className="mt-3 divide-y divide-line/60">
              {categorySales.length === 0 ? (
                <li className="py-5 text-center text-[12px] text-muted">No categories recorded yet.</li>
              ) : (
                categorySales.map((item) => (
                  <li key={item.category} className="flex items-center justify-between gap-2 py-2">
                    <span className="flex items-center gap-2 text-[11.5px] font-semibold text-ink-soft">
                      <span className="size-2 rounded-full" style={{ backgroundColor: item.accent }} />
                      {item.category}
                    </span>
                    <span className="text-[11px] font-bold text-ink tabular">
                      {item.units > 0 ? currency(Math.round(item.revenue / item.units)) : "—"}
                      <span className="ml-1 text-[9.5px] font-medium text-muted">/ unit</span>
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </section>

      <footer className="flex flex-col items-center justify-between gap-2 rounded-2xl border border-line/60 bg-surface/50 px-4 py-3 text-[10.5px] text-muted sm:flex-row">
        <span className="flex items-center gap-1.5">
          <Leaf className="size-3 text-emerald" />
          {nowIso ? `Report generated ${formatOptionalDateTime(nowIso)}` : "Awaiting API data"}
        </span>
        <span className="flex items-center gap-3">
          <span>Sources: orders, customers, inventory</span>
          <Link href="/dashboard" className="font-semibold text-ink-soft hover:text-forest">
            Back to overview
          </Link>
        </span>
      </footer>
    </div>
  );
}
