"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Check,
  CreditCard,
  Download,
  IndianRupee,
  Search,
  Wallet,
} from "lucide-react";
import type { PaymentStatus } from "@herbal/types";
import { currency, formatDate, paymentStatusStyles } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { cn, formatOptionalDateTime } from "@/lib/utils";

const methodLabels: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  "bank-transfer": "Bank transfer",
  cash: "Cash",
  cod: "Cash on delivery",
};

export default function PaymentsPage() {
  const { state, markOrderPaid } = useCrm();
  const { toast } = useToast();
  const [filter, setFilter] = useState<"all" | PaymentStatus>("all");
  const [search, setSearch] = useState("");

  const rows = useMemo(
    () =>
      state.orders
        .map((order) => ({
          id: `pay_${order.id}`,
          orderId: order.id,
          orderNumber: order.number,
          customerName: order.customerName,
          customerInitials: order.customerInitials,
          amount: order.total,
          method: order.paymentMethod,
          status: order.paymentStatus,
          paidAt: order.paymentStatus === "paid" || order.paymentStatus === "partial" ? order.createdAt : null,
          dueAt: new Date(new Date(order.createdAt).getTime() + 15 * 86400000).toISOString(),
          reference: `TXN-${order.number.slice(-6)}`,
        }))
        .sort((a, b) => b.dueAt.localeCompare(a.dueAt)),
    [state.orders],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesSearch =
        !term || `${row.orderNumber} ${row.customerName} ${row.reference}`.toLowerCase().includes(term);
      const matchesFilter = filter === "all" || row.status === filter;
      return matchesSearch && matchesFilter;
    });
  }, [rows, search, filter]);

  const stats = useMemo(() => {
    const collected = rows.filter((row) => row.status === "paid").reduce((sum, row) => sum + row.amount, 0);
    const outstanding = rows
      .filter((row) => ["pending", "partial", "overdue"].includes(row.status))
      .reduce((sum, row) => sum + row.amount, 0);
    const overdue = rows.filter((row) => row.status === "overdue");
    const refunded = rows.filter((row) => row.status === "refunded").reduce((sum, row) => sum + row.amount, 0);
    const rate = collected + outstanding > 0 ? (collected / (collected + outstanding)) * 100 : 0;
    return {
      collected,
      outstanding,
      overdueCount: overdue.length,
      overdueValue: overdue.reduce((sum, row) => sum + row.amount, 0),
      refunded,
      rate,
    };
  }, [rows]);

  const codOverdue = rows.filter((row) => row.method === "cod" && row.status === "overdue");

  const exportCsv = () => {
    const header = ["Reference", "Order", "Customer", "Amount", "Method", "Status", "Due"];
    const csv = [header, ...filtered.map((row) => [row.reference, row.orderNumber, row.customerName, row.amount, row.method, row.status, row.dueAt])]
      .map((row) => row.join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "universal-herbal-payments.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast({ title: "Payments exported", description: `${filtered.length} records saved as CSV.` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Commerce"
        title="Payments"
        description="Money in, money gently pending. Keep the ledger clear and the relationships warm."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn-secondary">
              <Download className="size-3.5" /> Export
            </button>
            <Link href="/orders?new=1" className="btn-primary">
              <Banknote className="size-3.5" /> Record order
            </Link>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[
          {
            label: "Collected",
            value: currency(stats.collected, true),
            hint: `${stats.rate.toFixed(0)}% collection rate`,
            icon: <IndianRupee className="size-4" />,
            accent: "#2f7a54",
          },
          {
            label: "Outstanding",
            value: currency(stats.outstanding, true),
            hint: "Pending, partial and overdue",
            icon: <Wallet className="size-4" />,
            accent: "#c9a24b",
          },
          {
            label: "Overdue",
            value: currency(stats.overdueValue, true),
            hint: `${stats.overdueCount} invoices past due`,
            icon: <AlertTriangle className="size-4" />,
            accent: "#b06a7a",
          },
          {
            label: "Refunded",
            value: currency(stats.refunded, true),
            hint: "Returned to customers",
            icon: <CreditCard className="size-4" />,
            accent: "#4e7a8a",
          },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: index * 0.05 }}
            className="card p-4"
          >
            <div className="flex items-center justify-between">
              <p className="eyebrow">{stat.label}</p>
              <span
                className="flex size-7 items-center justify-center rounded-full"
                style={{ backgroundColor: `${stat.accent}18`, color: stat.accent }}
              >
                {stat.icon}
              </span>
            </div>
            <p className="display mt-2 text-[25px] leading-none text-ink tabular">{stat.value}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </motion.div>
        ))}
      </section>

      <section className="card p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="eyebrow">Collection health</p>
            <h2 className="section-title mt-1">
              {stats.overdueCount > 0 ? "Follow-ups are due" : "No overdue invoices"}
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              {stats.overdueCount > 0
                ? `${stats.overdueCount} ${stats.overdueCount === 1 ? "invoice needs" : "invoices need"} a gentle follow-up${codOverdue.length > 0 ? `, including ${codOverdue.length} COD ${codOverdue.length === 1 ? "order" : "orders"}` : ""}.`
                : "Every invoice is within its credit window."}
            </p>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="display text-[32px] leading-none text-forest tabular">{stats.rate.toFixed(0)}%</span>
            <span className="text-[10.5px] text-muted">collected</span>
          </div>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-paper-deep">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(stats.rate, 100)}%` }}
            transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-full bg-gradient-to-r from-emerald to-mint-deep"
          />
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[
            { label: "Within terms", value: currency(stats.outstanding - stats.overdueValue, true), accent: "text-ink" },
            { label: "Past due", value: currency(stats.overdueValue, true), accent: "text-amber-700" },
            { label: "Settled this cycle", value: currency(stats.collected, true), accent: "text-emerald" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-line/60 bg-paper/30 px-3 py-2.5">
              <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">{item.label}</p>
              <p className={cn("mt-0.5 text-[13px] font-bold tabular", item.accent)}>{item.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/70 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            items={[
              { id: "all", label: "All", count: rows.length },
              { id: "paid", label: "Paid", count: rows.filter((row) => row.status === "paid").length },
              { id: "pending", label: "Pending", count: rows.filter((row) => row.status === "pending").length },
              { id: "partial", label: "Partial", count: rows.filter((row) => row.status === "partial").length },
              { id: "overdue", label: "Overdue", count: rows.filter((row) => row.status === "overdue").length },
              { id: "refunded", label: "Refunded", count: rows.filter((row) => row.status === "refunded").length },
            ]}
            value={filter}
            onChange={(value) => setFilter(value as typeof filter)}
            layoutId="payments-status-tabs"
            className="max-w-full"
          />
          <div className="relative w-full sm:w-[260px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search reference, order or customer…"
              className="input pl-9 text-[12px]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState title="No payments here" description="Try another status or search term." />
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="data-table min-w-[820px]">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Customer</th>
                    <th>Order</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Due</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <p className="font-bold text-ink">{row.reference}</p>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {row.paidAt ? `Paid ${formatDate(row.paidAt)}` : "Awaiting settlement"}
                        </p>
                      </td>
                      <td>
                        <span className="flex items-center gap-2.5">
                          <Avatar initials={row.customerInitials} name={row.customerName} accent="#2f7a54" size="sm" />
                          <span className="max-w-[170px] truncate text-[12px] font-semibold text-ink">
                            {row.customerName}
                          </span>
                        </span>
                      </td>
                      <td>
                        <Link href={`/orders/${row.orderId}`} className="text-[11.5px] font-semibold text-forest hover:underline">
                          {row.orderNumber}
                        </Link>
                      </td>
                      <td className="text-[11px]">{methodLabels[row.method] ?? row.method}</td>
                      <td>
                        <span className={cn("chip capitalize", paymentStatusStyles[row.status])}>
                          <span className="size-1.5 rounded-full bg-current opacity-70" />
                          {row.status}
                        </span>
                      </td>
                      <td className="text-[10.5px] text-muted">{formatDate(row.dueAt)}</td>
                      <td className="text-right font-bold text-ink tabular">{currency(row.amount)}</td>
                      <td className="text-right">
                        {row.status === "paid" || row.status === "refunded" ? (
                          <Link href={`/orders/${row.orderId}`} className="icon-btn size-7" aria-label={`Open ${row.orderNumber}`}>
                            <ArrowUpRight className="size-3.5" />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              markOrderPaid(row.orderId);
                              toast({
                                title: "Payment recorded",
                                description: `${row.orderNumber} · ${currency(row.amount)} settled.`,
                              });
                            }}
                            className="btn-secondary px-2.5 py-1.5 text-[10.5px]"
                          >
                            <Check className="size-3" /> Mark paid
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-2.5 p-3 md:hidden">
              {filtered.map((row) => (
                <div key={row.id} className="rounded-2xl border border-line/70 bg-surface p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-bold text-ink">{row.reference}</p>
                      <p className="truncate text-[10.5px] text-muted">{row.customerName}</p>
                    </div>
                    <span className="text-[13px] font-bold text-ink tabular">{currency(row.amount)}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className={cn("chip capitalize", paymentStatusStyles[row.status])}>{row.status}</span>
                    <span className="text-[9.5px] text-muted">{row.orderNumber}</span>
                    <span className="ml-auto text-[9.5px] text-muted">due {formatDate(row.dueAt)}</span>
                  </div>
                  {row.status !== "paid" && row.status !== "refunded" ? (
                    <button
                      type="button"
                      onClick={() => {
                        markOrderPaid(row.orderId);
                        toast({ title: "Payment recorded", description: `${row.orderNumber} settled.` });
                      }}
                      className="btn-primary mt-2.5 w-full py-2 text-[11px]"
                    >
                      <Check className="size-3" /> Mark paid
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <div className="card flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
            <Banknote className="size-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-ink">
              {codOverdue.length > 0
                ? `${codOverdue.length} COD ${codOverdue.length === 1 ? "order is" : "orders are"} past due`
                : "No payment reminders due"}
            </p>
            <p className="mt-0.5 max-w-xl text-[11px] leading-relaxed text-muted">
              {codOverdue.length > 0
                ? `Review and follow up on ${codOverdue.map((row) => row.orderNumber).join(", ")}.`
                : "Past-due COD orders will appear here as the workspace updates."}
            </p>
          </div>
        </div>
        {codOverdue.length > 0 ? (
          <button
            type="button"
            onClick={() => toast({ title: "Reminders drafted", description: `${codOverdue.length} payment ${codOverdue.length === 1 ? "reminder is" : "reminders are"} ready in your outbox.`, tone: "info" })}
            className="btn-secondary shrink-0 text-[11px]"
          >
            Draft reminders
          </button>
        ) : null}
      </div>
      {state.insights.now ? (
        <p className="text-center text-[9.5px] text-muted/70">
          Last reconciled {formatOptionalDateTime(state.insights.now)} · ledger synced with orders automatically
        </p>
      ) : null}
    </div>
  );
}
