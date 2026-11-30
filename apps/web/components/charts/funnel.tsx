"use client";

import { motion, useReducedMotion } from "motion/react";
import { currency } from "@herbal/shared";
import { cn } from "@/lib/utils";

interface FunnelStage {
  label: string;
  count: number;
  value: number;
  accent: string;
}

export function Funnel({ stages, className }: { stages: FunnelStage[]; className?: string }) {
  const reduced = useReducedMotion();
  const max = Math.max(...stages.map((stage) => stage.value), 1);

  return (
    <div className={cn("space-y-3", className)}>
      {stages.map((stage, index) => {
        const width = Math.max((stage.value / max) * 100, 12);
        return (
          <div key={stage.label} className="group">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: stage.accent }}
                />
                <span className="text-[12px] font-semibold text-ink-soft">{stage.label}</span>
                <span className="rounded-full bg-paper-deep px-1.5 py-0.5 text-[9.5px] font-bold text-muted tabular">
                  {stage.count}
                </span>
              </div>
              <span className="text-[11px] font-bold text-ink tabular">{currency(stage.value, true)}</span>
            </div>
            <div className="relative h-6 overflow-hidden rounded-lg bg-paper-deep/70">
              <motion.div
                className="flex h-full items-center rounded-lg px-2 text-[9.5px] font-bold text-white/90"
                style={{
                  background: `linear-gradient(90deg, ${stage.accent}, ${stage.accent}b3)`,
                }}
                initial={reduced ? undefined : { width: 0 }}
                whileInView={reduced ? undefined : { width: `${width}%` }}
                animate={reduced ? { width: `${width}%` } : undefined}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ duration: 0.85, delay: 0.07 * index, ease: [0.22, 1, 0.36, 1] }}
              >
                {width > 24 ? `${Math.round((stage.value / max) * 100)}%` : ""}
              </motion.div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
