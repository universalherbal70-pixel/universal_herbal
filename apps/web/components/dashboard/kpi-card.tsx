"use client";

import type { Kpi } from "@herbal/types";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Sparkline } from "@/components/charts/sparkline";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn } from "@/lib/utils";

const accents = ["#2f7a54", "#4e7a8a", "#c9a24b", "#8a6bbe"];

export function KpiCard({ kpi, index }: { kpi: Kpi; index: number }) {
  const accent = accents[index % accents.length];
  const reduced = useReducedMotion();
  const negative = kpi.trend === "down";

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.5, delay: 0.05 * index, ease: [0.22, 1, 0.36, 1] }}
      className="card card-hover group overflow-hidden p-4 sm:p-5"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full opacity-[0.08] blur-xl transition-opacity group-hover:opacity-[0.14]"
        style={{ backgroundColor: accent }}
      />
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="eyebrow">{kpi.label}</p>
          <p className="display mt-2 text-[27px] leading-none text-ink tabular">
            {kpi.id === "conversion" ? (
              <>
                <AnimatedNumber
                  value={kpi.value}
                  format={(value) => value.toFixed(1)}
                />
                <span className="ml-0.5 text-[18px] text-muted">%</span>
              </>
            ) : (
              <AnimatedNumber
                value={kpi.value}
                format={
                  kpi.id === "revenue" || kpi.id === "leads"
                    ? (value) => `₹${(value / 100000).toFixed(2)}L`
                    : (value) => Math.round(value).toLocaleString("en-IN")
                }
              />
            )}
          </p>
        </div>
        {kpi.delta !== 0 && <span
          className={cn(
            "chip shrink-0",
            negative ? "bg-rose/10 text-rose ring-rose/15" : "bg-emerald/10 text-emerald ring-emerald/15",
          )}
        >
          {negative ? <ArrowDownRight className="size-3" /> : <ArrowUpRight className="size-3" />}
          {Math.abs(kpi.delta)}%
        </span>}
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <p className="text-[10.5px] leading-snug text-muted">{kpi.hint}</p>
        {kpi.spark.length > 0 && <Sparkline data={kpi.spark} color={accent} width={84} height={30} className="h-[30px] w-[84px]" />}
      </div>
    </motion.div>
  );
}
