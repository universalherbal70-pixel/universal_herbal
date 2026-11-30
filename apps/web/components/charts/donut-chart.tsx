"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

interface DonutDatum {
  label: string;
  value: number;
  accent: string;
}

interface DonutChartProps {
  data: DonutDatum[];
  centerLabel: string;
  centerValue: string;
  formatValue?: (value: number) => string;
  className?: string;
}

export function DonutChart({
  data,
  centerLabel,
  centerValue,
  formatValue = (value) => value.toLocaleString("en-IN"),
  className,
}: DonutChartProps) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const total = useMemo(() => data.reduce((sum, item) => sum + item.value, 0), [data]);

  const segments = useMemo(() => {
    const withShares = data.map((item) => ({
      ...item,
      share: total > 0 ? (item.value / total) * 100 : 0,
    }));
    return withShares.map((item, index) => ({
      ...item,
      offset: withShares.slice(0, index).reduce((sum, previous) => sum + previous.share, 0),
    }));
  }, [data, total]);

  return (
    <div className={cn("flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6", className)}>
      <div className="relative size-[168px] shrink-0">
        <svg viewBox="0 0 168 168" className="-rotate-90">
          <circle cx="84" cy="84" r="62" fill="none" stroke="rgba(20,36,28,0.06)" strokeWidth="20" />
          {segments.map((segment, index) => (
            <motion.circle
              key={segment.label}
              cx="84"
              cy="84"
              r="62"
              fill="none"
              stroke={segment.accent}
              strokeWidth={active === index ? 24 : 20}
              strokeLinecap="butt"
              pathLength={100}
              strokeDasharray={`${Math.max(segment.share - 1.2, 0)} ${100 - Math.max(segment.share - 1.2, 0)}`}
              strokeDashoffset={-segment.offset}
              initial={reduced ? undefined : { opacity: 0, strokeDasharray: "0 100" }}
              animate={reduced ? undefined : { opacity: 1, strokeDasharray: `${Math.max(segment.share - 1.2, 0)} ${100 - Math.max(segment.share - 1.2, 0)}` }}
              transition={{ duration: 0.9, delay: 0.12 * index, ease: [0.22, 1, 0.36, 1] }}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
              style={{ cursor: "pointer", transition: "stroke-width 180ms ease" }}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
            {active !== null ? segments[active].label : centerLabel}
          </span>
          <span className="display mt-0.5 text-[22px] text-ink tabular">
            {active !== null ? `${Math.round(segments[active].share)}%` : centerValue}
          </span>
          {active !== null ? (
            <span className="text-[10px] text-muted tabular">{formatValue(segments[active].value)}</span>
          ) : null}
        </div>
      </div>

      <ul className="w-full space-y-2">
        {segments.map((segment, index) => (
          <li
            key={segment.label}
            className={cn(
              "flex items-center justify-between gap-3 rounded-lg px-1.5 py-0.5 transition-colors",
              active === index && "bg-paper/70",
            )}
            onPointerEnter={() => setActive(index)}
            onPointerLeave={() => setActive(null)}
          >
            <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-ink-soft">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: segment.accent }}
              />
              <span className="truncate">{segment.label}</span>
            </span>
            <span className="text-[11.5px] font-bold text-ink tabular">{Math.round(segment.share)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
