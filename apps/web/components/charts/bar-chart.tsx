"use client";

import { motion, useReducedMotion } from "motion/react";

interface BarDatum {
  label: string;
  value: number;
  accent?: string;
  hint?: string;
}

interface BarChartProps {
  data: BarDatum[];
  formatValue?: (value: number) => string;
  className?: string;
}

export function BarChart({
  data,
  formatValue = (value) => value.toLocaleString("en-IN"),
  className,
}: BarChartProps) {
  const reduced = useReducedMotion();
  const max = Math.max(...data.map((item) => item.value), 1);

  return (
    <div className={className}>
      <div className="space-y-3.5">
        {data.map((item, index) => {
          const width = (item.value / max) * 100;
          return (
            <div key={item.label} className="group">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="text-[12.5px] font-semibold text-ink-soft">{item.label}</span>
                <span className="text-[12px] font-bold text-ink tabular">{formatValue(item.value)}</span>
              </div>
              <div className="relative h-2 overflow-hidden rounded-full bg-paper-deep">
                <motion.div
                  className="absolute inset-y-0 left-0 rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${item.accent ?? "#2f7a54"}, ${item.accent ?? "#2f7a54"}cc)`,
                  }}
                  initial={reduced ? false : { width: 0 }}
                  whileInView={reduced ? undefined : { width: `${width}%` }}
                  viewport={{ once: true, amount: 0.6 }}
                  transition={reduced ? { duration: 0 } : { duration: 0.9, delay: 0.08 * index, ease: [0.22, 1, 0.36, 1] }}
                  animate={reduced ? { width: `${width}%` } : undefined}
                />
              </div>
              {item.hint ? <p className="mt-1 text-[10.5px] text-muted">{item.hint}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
