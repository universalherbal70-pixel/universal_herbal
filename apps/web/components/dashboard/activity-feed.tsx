"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { Banknote, Boxes, MessageSquareText, PackageCheck, Target, UserPlus } from "lucide-react";
import type { Activity, ActivityKind, Customer, Order, Product } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { timeAgoWithReference } from "@/lib/utils";

const iconMap: Record<ActivityKind, React.ReactNode> = {
  order: <PackageCheck className="size-3.5" />,
  lead: <Target className="size-3.5" />,
  customer: <UserPlus className="size-3.5" />,
  payment: <Banknote className="size-3.5" />,
  stock: <Boxes className="size-3.5" />,
  note: <MessageSquareText className="size-3.5" />,
};

const toneMap: Record<ActivityKind, string> = {
  order: "bg-mint text-forest",
  lead: "bg-violet-50 text-violet-700",
  customer: "bg-sky-50 text-sky-700",
  payment: "bg-emerald-50 text-emerald-700",
  stock: "bg-amber-50 text-amber-700",
  note: "bg-stone-100 text-stone-600",
};

const deepLink = /^\/(orders|customers)\/([^/?#]+)/;

/**
 * Point an activity at the exact record it describes. Activities store a link
 * when they are written, but older rows may only carry a list link (or none at
 * all), so fall back to matching the referenced order/customer.
 */
function resolveHref(activity: Activity, orders: Order[], customers: Customer[], products: Product[]): string | undefined {
  const href = activity.href ?? "";
  const match = deepLink.exec(href);

  if (activity.kind === "order" || activity.kind === "payment") {
    const number = /\bUH-\d{4}-\d{3,}\b/.exec(`${activity.title} ${activity.detail}`)?.[0];
    const order = match?.[1] === "orders"
      ? orders.find((item) => item.id === match[2])
      : orders.find((item) => item.number === number);
    return order ? `/orders/${order.id}` : undefined;
  }

  if (activity.kind === "customer") {
    if (href === "/customers") return href;
    if (match?.[1] === "customers") return href;
    const detail = activity.detail.trim();
    const customer =
      customers.find((item) => detail === item.name || detail.startsWith(`${item.name} ·`)) ??
      (match ? customers.find((item) => item.id === match[2]) : undefined) ??
      customers.find((item) => activity.title.includes(item.name));
    return customer ? `/customers/${customer.id}` : "/customers";
  }

  if (activity.kind === "stock") {
    if (href.startsWith("/products?")) return href;
    const productName = activity.detail.split(" · ")[0];
    const product = products.find((item) => item.name === productName);
    return product ? `/products?search=${encodeURIComponent(product.sku)}` : "/products";
  }

  return href || "/dashboard";
}

export function ActivityFeed({ items }: { items: Activity[] }) {
  const reduced = useReducedMotion();
  const { state } = useCrm();
  const seenCreations = new Set<string>();
  const entries = items.flatMap((activity) => {
    const href = resolveHref(activity, state.orders, state.customers, state.products);
    if (!href) return [];
    if (activity.kind === "order" && /^Order UH-\d{4}-\d{3,} created$/.test(activity.title)) {
      if (seenCreations.has(activity.title)) return [];
      seenCreations.add(activity.title);
    }
    return [{ activity, href }];
  }).slice(0, 6);

  if (entries.length === 0) {
    return <p className="py-8 text-center text-xs text-muted">No activity recorded yet.</p>;
  }

  return (
    <ol className="relative space-y-1">
      <span className="absolute bottom-3 left-[13px] top-3 w-px bg-line" aria-hidden />
      {entries.map(({ activity, href }, index) => (
        <motion.li
          key={activity.id}
          initial={reduced ? undefined : { opacity: 0, x: -8 }}
          animate={reduced ? undefined : { opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.05 * index }}
        >
          <Link
            href={href}
            className="group relative flex gap-3 rounded-xl px-1 py-2 transition hover:bg-paper/60 focus-visible:bg-paper/60 focus-visible:outline-2 focus-visible:outline-forest"
          >
            <span
              className={`relative z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ring-4 ring-surface ${toneMap[activity.kind]}`}
            >
              {iconMap[activity.kind]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-semibold leading-snug text-ink group-hover:text-forest">
                {activity.title}
              </span>
              <span className="mt-0.5 block truncate text-[10.5px] text-muted">{activity.detail}</span>
              <span className="mt-0.5 block text-[9.5px] font-semibold uppercase tracking-wider text-muted/60">
                {timeAgoWithReference(activity.createdAt, state.insights.now)} · {activity.actor}
              </span>
            </span>
          </Link>
        </motion.li>
      ))}
    </ol>
  );
}
