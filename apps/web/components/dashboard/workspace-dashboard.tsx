"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  Download,
  FlaskConical,
  FileCheck2,
  AlertTriangle,
  Plus,
  Sparkles,
  ClipboardCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { currency, percent } from "@herbal/shared";
import { isChemicalCategory } from "@herbal/types";
import { brand, leadStages } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { OVERVIEW_ORDER_LIMIT, latestOrders } from "@/lib/orders";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/ui/page-header";
import { SummaryCards } from "@/components/ui/summary-cards";
import { Tabs } from "@/components/ui/tabs";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { ConversionFunnel } from "@/components/dashboard/conversion-funnel";
import { TopSalesReps } from "@/components/dashboard/top-sales-reps";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { AreaChart } from "@/components/charts/area-chart";
import { Funnel } from "@/components/charts/funnel";
import { Sparkline } from "@/components/charts/sparkline";
import {
  cn,
  formatOptionalDate,
  formatOptionalDateTime,
  formatOptionalMonth,
} from "@/lib/utils";

function daysLeftInMonth(month: string, nowIso: string) {
  const match = /^(\d{4})-(\d{1,2})/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]);
  if (!year || monthIndex < 1 || monthIndex > 12) return null;
  const reference = nowIso ? new Date(nowIso) : null;
  const lastDay = new Date(year, monthIndex, 0);
  if (!reference || Number.isNaN(reference.getTime())) return null;
  return Math.max(0, Math.ceil((lastDay.getTime() - reference.getTime()) / 86_400_000));
}

export function WorkspaceDashboard() {
  const { state, user } = useCrm();
  const { toast } = useToast();
  const reduced = useReducedMotion();
  const [period, setPeriod] = useState("7d");
  const showLeadPerformance = user?.role === "admin" || user?.role === "sales";

  const {
    kpis,
    revenue: revenueSeries,
    weeklyRevenue,
    activity: activities,
    monthlyTargets,
    summary,
    now: nowIso,
    recentOrders: insightOrders,
    pipeline: insightPipeline,
  } = state.insights;

  const currentTarget = monthlyTargets[monthlyTargets.length - 1] ?? {
    month: "",
    target: 0,
    achieved: 0,
  };
  const targetPercent = currentTarget.target === 0 ? 0 : (currentTarget.achieved / currentTarget.target) * 100;
  const targetDaysLeft = daysLeftInMonth(currentTarget.month, nowIso);

  const chartData = period === "7d" ? weeklyRevenue : revenueSeries;

  const pipelineStages = [
    ...leadStages.map((stage) => {
      const grouped = insightPipeline.find((item) => item.stage === stage.id);
      return {
        label: stage.label,
        count: grouped?.count ?? 0,
        value: grouped?.value ?? 0,
        accent: stage.accent,
      };
    }),
    ...insightPipeline
      .filter((item) => !leadStages.some((stage) => stage.id === item.stage))
      .map((item) => ({
        label: item.stage.charAt(0).toUpperCase() + item.stage.slice(1),
        count: item.count,
        value: item.value,
        accent: "#C9C2B2",
      })),
  ];

  const overviewOrders = latestOrders(state.orders);
  const recentOrders = insightOrders;
  const samples = state.products.filter(({ category, status }) => isChemicalCategory(category) && status === "active");
  const samplesLow = samples.filter(({ stock, reorderLevel }) => stock <= reorderLevel).sort((a, b) => a.stock - b.stock);
  const documentedSamples = samples.filter(({ sdsUrl }) => Boolean(sdsUrl)).length;
  const topProducts = [...samples].filter(({ soldThisMonth }) => soldThisMonth > 0).sort((a, b) => b.soldThisMonth - a.soldThisMonth).slice(0, 5);
  const maxSold = Math.max(topProducts[0]?.soldThisMonth ?? 0, 1);
  const lowStock = samplesLow.slice(0, 4);
  const averageOrder = state.orders.length > 0 ? summary.revenue / state.orders.length : null;

  const followUps = state.leads
    .filter((lead) => ["negotiation", "proposal", "qualified"].includes(lead.stage))
    .sort((a, b) => a.expectedCloseAt.localeCompare(b.expectedCloseAt))
    .slice(0, 4);

  const revenueNarrative =
    summary.previousRevenue > 0
      ? `Revenue is ${summary.revenueDelta >= 0 ? "up" : "down"} ${Math.abs(summary.revenueDelta).toFixed(1)}% against last month.`
      : "Revenue comparison appears once last month has recorded orders.";
  const attentionNarrative =
    samplesLow.length > 0
      ? ` ${samplesLow.length} ${samplesLow.length === 1 ? "sample is" : "samples are"} at or below the reorder level.`
      : samples.length ? " Sample stock is above reorder levels." : "";

  const exportCsv = () => {
    const header = ["Order", "Customer", "Status", "Payment", "Total", "Created"];
    const rows = overviewOrders.map((order) => [
      order.number,
      order.customerName,
      order.status,
      order.paymentStatus,
      order.total,
      order.createdAt,
    ]);
    const csv = [header, ...rows].map((row) => row.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "chemical-sample-orders.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast({
      title: "Export ready",
      description: `${overviewOrders.length} orders saved as chemical-sample-orders.csv`,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={nowIso ? formatOptionalDate(nowIso, "long") : "Workspace overview"}
        title="Chemical Sample Dashboard"
        description="Monitor chemical sample stock, SDS coverage, sales opportunities, and orders."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-secondary">
              <Download className="size-3.5" /> Export
            </button>
            <Link href={user?.role === "admin" ? "/products?new=1" : "/products"} className="btn-secondary">
              <FlaskConical className="size-3.5" /> {user?.role === "admin" ? "Add chemical sample" : "Browse samples"}
            </Link>
            <Link href="/orders?new=1" className="btn-primary">
              <Plus className="size-3.5" /> New order
            </Link>
          </>
        }
      />

      {/* Hero */}
      <motion.section
        initial={reduced ? undefined : { opacity: 0, y: 16 }}
        animate={reduced ? undefined : { opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-[28px] chemical-hero border border-mint-deep/25 p-5 text-cream shadow-lift sm:p-7"
      >
        <div className="relative grid gap-7 lg:grid-cols-[1.35fr_0.65fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-mint-deep/25 bg-forest-deep/65 px-3 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-gold backdrop-blur">
              <FlaskConical className="size-3" /> {formatOptionalMonth(currentTarget.month)}
            </span>
            <h2 className="display mt-4 max-w-xl text-[30px] leading-[1.06] text-cream sm:text-[38px]">
              Sample operations overview
              <span className="block italic text-gold">
                {summary.revenue > 0 ? `${currency(summary.revenue, true)} in revenue` : "No revenue recorded yet."}
              </span>
            </h2>
            <p className="mt-3 max-w-lg text-[12.5px] leading-relaxed text-mint-deep">
              {revenueNarrative}
              {attentionNarrative}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                href="/reports"
                className="inline-flex items-center gap-2 rounded-full bg-forest px-4 py-2.5 text-[12px] font-bold text-cream transition hover:-translate-y-0.5 hover:brightness-105"
              >
                Open reports <ArrowUpRight className="size-3.5" />
              </Link>
              <Link
                href="/customers/new"
                className="btn-primary"
              >
                <Plus className="size-3.5" /> Add customer
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-7 gap-y-3 border-t border-mint-deep/25 pt-4">
              {[
                {
                  label: "Open orders",
                  value: `${summary.openOrders}`,
                  note: "Awaiting fulfilment",
                },
                {
                  label: "Avg. order value",
                  value: averageOrder === null ? "—" : currency(averageOrder, true),
                  note: "Per recorded order",
                },
                {
                  label: "Active customers",
                  value: `${summary.activeCustomers}`,
                  note: "Across your customer accounts",
                },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-mint-deep">
                    {stat.label}
                  </p>
                  <p className="mt-0.5 text-[15px] font-bold text-cream tabular">{stat.value}</p>
                  <p className="text-[9.5px] text-mint-deep">{stat.note}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[260px] rounded-[24px] border border-mint-deep/25 bg-forest-deep/65 p-5 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-mint-deep">
                Monthly target
              </p>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-mint-deep">
                {currentTarget.target > 0 ? "In progress" : "No target"}
              </span>
            </div>
            <div className="relative mx-auto mt-3 size-[150px]">
              <svg viewBox="0 0 160 160" className="-rotate-90">
                <circle cx="80" cy="80" r="64" fill="none" stroke="rgba(184,219,255,0.24)" strokeWidth="9" />
                <motion.circle
                  cx="80"
                  cy="80"
                  r="64"
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="100 100"
                  initial={reduced ? undefined : { strokeDashoffset: 100 }}
                  animate={reduced ? undefined : { strokeDashoffset: 100 - Math.min(targetPercent, 100) }}
                  transition={{ duration: 1.5, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
                />
                <circle cx="80" cy="80" r="64" fill="none" stroke="var(--mint-deep)" strokeWidth="9" strokeLinecap="round" pathLength={100} strokeDasharray="2 98" strokeDashoffset="-52" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="display text-[30px] leading-none text-cream tabular">
                  {currentTarget.target > 0 ? `${targetPercent.toFixed(0)}%` : "—"}
                </span>
                <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-mint-deep">
                  of target
                </span>
              </div>
            </div>
            <div className="mt-4 space-y-2 border-t border-mint-deep/25 pt-3 text-[11px]">
              <div className="flex justify-between">
                <span className="text-mint-deep">Achieved</span>
                <span className="font-bold text-cream tabular">
                  {currentTarget.target > 0 ? currency(currentTarget.achieved, true) : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-mint-deep">Target</span>
                <span className="font-semibold text-mint-deep tabular">
                  {currentTarget.target > 0 ? currency(currentTarget.target, true) : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-mint-deep">Days left</span>
                <span className="font-semibold text-gold">{targetDaysLeft === null ? "—" : `${targetDaysLeft} days`}</span>
              </div>
            </div>
            <Sparkline
              data={monthlyTargets.map((target) => target.achieved)}
              color="#c9a24b"
              className="mt-2 h-8 w-full"
              width={200}
              height={32}
            />
          </div>
        </div>
      </motion.section>

      <SummaryCards className="lg:grid-cols-4" stats={[
        { label: "Active samples", value: String(samples.length), icon: <FlaskConical className="size-4" />, accent: "#176b8a" },
        { label: "At reorder level", value: String(samplesLow.length), icon: <AlertTriangle className="size-4" />, accent: "#a56428" },
        { label: "SDS on file", value: `${documentedSamples} of ${samples.length}`, icon: <FileCheck2 className="size-4" />, accent: "#23776d" },
        { label: "Open opportunities", value: String(state.leads.filter(({ stage }) => stage !== "won" && stage !== "lost").length), icon: <ClipboardCheck className="size-4" />, accent: "#2d5392" },
      ]} />

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi, index) => (
          <KpiCard key={kpi.id} kpi={kpi} index={index} />
        ))}
      </section>

      {/* Charts */}
      <section className="grid gap-3.5 lg:grid-cols-12">
        <div className="card min-w-0 p-5 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Revenue</p>
              <div className="mt-1 flex items-end gap-2.5">
                <h3 className="display text-[25px] leading-none text-ink tabular">
                  {summary.revenue > 0 ? currency(summary.revenue) : "—"}
                </h3>
                {summary.previousRevenue > 0 ? (
                  <span
                    className={cn(
                      "mb-0.5 chip ring-emerald/15",
                      summary.revenueDelta >= 0
                        ? "bg-emerald/10 text-emerald"
                        : "bg-clay/10 text-clay ring-clay/15",
                    )}
                  >
                    {summary.revenueDelta >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                    {percent(summary.revenueDelta)}
                  </span>
                ) : (
                  <span className="mb-0.5 chip bg-paper text-muted ring-line">Awaiting comparison</span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted">Net of discounts and returns · current month</p>
            </div>
            <Tabs
              items={[
                { id: "7d", label: "7 days" },
                { id: "12m", label: "12 months" },
              ]}
              value={period}
              onChange={setPeriod}
              layoutId="dashboard-revenue-tabs"
            />
          </div>
          <div className="mt-2 flex items-center gap-4 text-[10.5px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-4 rounded-full bg-emerald" /> This period
            </span>
            {period === "12m" ? (
              <span className="flex items-center gap-1.5">
                <span className="h-0 w-4 border-t border-dashed border-gold" /> Last year
              </span>
            ) : null}
          </div>
          {chartData.length > 0 ? (
            <AreaChart
              key={period}
              data={chartData}
              height={258}
              showSecondary={period === "12m"}
              formatValue={(value) => currency(value, true)}
              color="#2f7a54"
              className="mt-2"
            />
          ) : (
            <div className="mt-2 flex h-[258px] items-center justify-center rounded-xl bg-paper/40 text-[12px] text-muted">
              Revenue trend will appear here once chart data is available.
            </div>
          )}
        </div>

        <div id="dashboard-sales" className="card min-w-0 scroll-mt-24 p-5 lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow">Sales pipeline</p>
              <h3 className="section-title mt-1">Where the interest lives</h3>
            </div>
            <Link href="/leads" className="icon-btn" aria-label="Open leads">
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="display text-[26px] leading-none text-ink tabular">
              {summary.pipeline > 0 ? currency(summary.pipeline, true) : "—"}
            </span>
            <span className="text-[10.5px] font-medium text-muted">open pipeline</span>
          </div>
          <Funnel stages={pipelineStages} className="mt-4" />
          <div className="mt-4 flex items-center justify-between rounded-xl bg-mint/30 px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-forest">
              <Sparkles className="size-3" />
              {followUps.length > 0
                ? `${followUps.length} ${followUps.length === 1 ? "follow-up" : "follow-ups"} coming up`
                : "No follow-ups scheduled"}
            </span>
            <Link href="/leads" className="text-[10.5px] font-bold text-forest hover:underline">
              Review
            </Link>
          </div>
        </div>
      </section>

      <div className={cn("grid w-full items-stretch gap-3.5", showLeadPerformance && "md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]")}>
        <ConversionFunnel />
        {showLeadPerformance ? (
          <TopSalesReps reps={state.insights.topSalesReps ?? []} personal={user?.role === "sales"} />
        ) : null}
      </div>

      {/* Orders + activity */}
      <section className="grid gap-3.5 xl:grid-cols-12">
        <div className="card overflow-hidden xl:col-span-8">
          <div className="flex items-center justify-between gap-3 px-5 pt-5">
            <div>
              <p className="eyebrow">Orders</p>
              <h3 className="section-title mt-1">Fresh from the shelves</h3>
            </div>
            <Link href={`/orders?limit=${OVERVIEW_ORDER_LIMIT}`} className="btn-ghost text-[11.5px]">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="data-table min-w-[620px]">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Payment</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.length === 0 ? (
                  <tr><td colSpan={5} className="py-6 text-center text-[12px] text-muted">No recent orders yet.</td></tr>
                ) : (
                  recentOrders.map((order) => (
                    <tr key={order.id} className="group cursor-pointer">
                      <td>
                        <Link href={`/orders/${order.id}`} className="font-bold text-ink hover:text-emerald">
                          {order.number}
                        </Link>
                        <p className="mt-0.5 text-[10px] text-muted">{formatOptionalDate(order.createdAt)}</p>
                      </td>
                      <td>
                        <Link href={`/orders/${order.id}`} className="flex items-center gap-2.5">
                          <Avatar
                            initials={order.customerInitials}
                            name={order.customerName}
                            accent="#2f7a54"
                            size="sm"
                          />
                          <span className="min-w-0">
                            <span className="block max-w-[150px] truncate text-[12px] font-semibold text-ink">
                              {order.customerName}
                            </span>
                            <span className="block text-[10px] text-muted">{order.city}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <StatusBadge kind="order" value={order.status} />
                      </td>
                      <td>
                        <StatusBadge kind="payment" value={order.paymentStatus} />
                      </td>
                      <td className="text-right font-bold text-ink tabular">{currency(order.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div id="dashboard-activity" className="card scroll-mt-24 p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Activity</p>
              <h3 className="section-title mt-1">What just happened</h3>
            </div>
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald" />
            </span>
          </div>
          <div className="mt-3">
            <ActivityFeed items={activities} />
          </div>
        </div>
      </section>

      {/* Bottom row */}
      <section className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-12">
        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Products</p>
              <h3 className="section-title mt-1">The month&apos;s bestsellers</h3>
            </div>
            <FlaskConical className="size-4 text-emerald/50" />
          </div>
          <ul className="mt-4 space-y-3">
            {topProducts.length === 0 ? (
              <li className="py-6 text-center text-[12px] text-muted">No product sales recorded yet.</li>
            ) : (
              topProducts.map((product) => (
                <li key={product.id}>
                  <Link href={{ pathname: "/products", query: { search: product.sku } }} className="group block">
                    <div className="flex items-center gap-3">
                      <span
                        className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl text-[11px] font-bold text-white/90"
                        style={{
                          background: `linear-gradient(140deg, ${product.accent[0]}, ${product.accent[1]})`,
                        }}
                      >
                        <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.3),transparent_55%)]" />
                        {product.name.slice(0, 2)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate text-[12px] font-semibold text-ink group-hover:text-forest">
                            {product.name}
                          </p>
                          <span className="shrink-0 text-[11px] font-bold text-ink tabular">
                            {product.soldThisMonth}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-deep">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ backgroundColor: product.accent[1] }}
                            initial={reduced ? undefined : { width: 0 }}
                            whileInView={reduced ? undefined : { width: `${(product.soldThisMonth / maxSold) * 100}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </div>
                      </div>
                    </div>
                  </Link>
                </li>
              ))
            )}
          </ul>
          <Link href="/products" className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-line py-2 text-[11px] font-bold text-ink-soft transition hover:border-emerald/25 hover:text-forest">
            Browse all products <ArrowRight className="size-3" />
          </Link>
        </div>

        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Stock health</p>
              <h3 className="section-title mt-1">Needs a little care</h3>
            </div>
            <span className="chip bg-amber-50 text-amber-700 ring-amber-600/20">{summary.lowStock} low</span>
          </div>
          <ul className="mt-4 space-y-3">
            {lowStock.length === 0 ? (
              <li className="rounded-xl bg-mint/30 px-3 py-4 text-center text-[12px] font-medium text-forest">
                No low-stock products.
              </li>
            ) : (
              lowStock.map((product) => {
                const ratio = Math.min(100, (product.stock / (product.reorderLevel || 1)) * 100);
                return (
                  <li key={product.id} className="rounded-xl border border-line/60 bg-paper/30 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-ink">{product.name}</p>
                        <p className="text-[10px] text-muted">{product.sku} · reorder at {product.reorderLevel}</p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-[11px] font-bold tabular",
                          product.stock === 0 ? "text-rose" : "text-amber-600",
                        )}
                      >
                        {product.stock} left
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-deep">
                      <div
                        className={cn("h-full rounded-full", product.stock === 0 ? "bg-rose" : "bg-gold")}
                        style={{ width: `${Math.max(ratio, 4)}%` }}
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
          <Link href="/inventory?stock=attention" className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-forest py-2 text-[11px] font-bold text-cream transition hover:bg-forest-deep">
            <Boxes className="size-3.5" /> View low stock
          </Link>
        </div>

        <div className="card p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Next steps</p>
              <h3 className="section-title mt-1">Upcoming follow-ups</h3>
            </div>
            <CalendarDays className="size-4 text-muted" />
          </div>
          <ul className="mt-3 divide-y divide-line/60">
            {followUps.length === 0 ? (
              <li className="py-6 text-center text-[12px] text-muted">No follow-ups scheduled.</li>
            ) : (
              followUps.map((lead) => (
                <li key={lead.id}>
                  <Link href="/leads" className="flex items-center gap-3 py-3 transition hover:opacity-80">
                    <Avatar initials={lead.initials} name={lead.name} accent={lead.accent} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-ink">{lead.name}</p>
                      <p className="truncate text-[10px] text-muted">
                        {lead.company} · closes {formatOptionalDate(lead.expectedCloseAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-bold text-ink tabular">{currency(lead.value, true)}</p>
                      <p className="text-[9.5px] capitalize text-muted">{lead.stage}</p>
                    </div>
                  </Link>
                </li>
              ))
            )}
          </ul>
          <div className="mt-3 rounded-xl bg-gold-soft/50 p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800">
              <ClipboardCheck className="size-3" /> Next follow-up
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-amber-900/70">
              {followUps[0]
                ? `${followUps[0].name} is in ${followUps[0].stage}. A quick follow-up before ${formatOptionalDate(followUps[0].expectedCloseAt)} could move things along.`
                : "Add a lead to see your next follow-up here."}
            </p>
          </div>
        </div>
      </section>

      <footer className="flex flex-col items-center justify-between gap-2 rounded-2xl border border-line/60 bg-surface/50 px-4 py-3 text-[10.5px] text-muted sm:flex-row">
        <span className="flex items-center gap-1.5">
          <FlaskConical className="size-3 text-emerald" /> {brand.product}
        </span>
        <span className="flex items-center gap-3">
          <span>{nowIso ? `Updated ${formatOptionalDateTime(nowIso)}` : "Awaiting API data"}</span>
          <Link href="/settings" className="font-semibold text-ink-soft hover:text-forest">
            Need help?
          </Link>
        </span>
      </footer>
    </div>
  );
}
