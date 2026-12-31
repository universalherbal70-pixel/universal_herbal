"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

type SummaryStat = {
  label: string;
  value: string;
  valueClassName?: string;
  hint?: string;
  icon: ReactNode;
  accent: string;
  onSelect?: () => void;
  selected?: boolean;
};

export function SummaryCards({ stats, className }: { stats: SummaryStat[]; className: string }) {
  const reduced = useReducedMotion();
  return (
    <dl className={`grid grid-cols-2 gap-3.5 ${className}`}>
      {stats.map(({ label, value, valueClassName = "text-ink", hint, icon, accent, onSelect, selected }, index) => (
        <motion.div
          key={label}
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.45, delay: index * 0.05 }}
          className={`card min-w-0 p-4${onSelect ? " relative" : ""}`}
          data-selected={selected}
        >
          <dt className="flex items-center justify-between gap-2">
            {onSelect ? <button type="button" className="eyebrow text-left after:absolute after:inset-0" aria-pressed={selected} onClick={onSelect}>{label}</button> : <span className="eyebrow">{label}</span>}
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full" style={{ background: `${accent}18`, color: accent }}>
              {icon}
            </span>
          </dt>
          <dd className={`display mt-2 break-words text-[25px] leading-none tabular ${valueClassName}`}>{value}</dd>
          {hint && <dd className="mt-1.5 text-[10.5px] text-muted">{hint}</dd>}
        </motion.div>
      ))}
    </dl>
  );
}
