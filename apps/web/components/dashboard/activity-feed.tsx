"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { Banknote, Boxes, MessageSquareText, PackageCheck, Target, UserPlus } from "lucide-react";
import type { Activity, ActivityKind } from "@herbal/types";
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

export function ActivityFeed({ items }: { items: Activity[] }) {
  const reduced = useReducedMotion();
  const { state } = useCrm();

  return (
    <ol className="relative space-y-1">
      <span className="absolute bottom-3 left-[13px] top-3 w-px bg-line" aria-hidden />
      {items.map((activity, index) => (
        <motion.li
          key={activity.id}
          initial={reduced ? undefined : { opacity: 0, x: -8 }}
          animate={reduced ? undefined : { opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.05 * index }}
        >
          <Link
            href={activity.href ?? "/dashboard"}
            className="group relative flex gap-3 rounded-xl px-1 py-2 transition hover:bg-paper/60"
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
