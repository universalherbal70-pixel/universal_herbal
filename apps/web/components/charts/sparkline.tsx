"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

interface SparklineProps {
  data: number[];
  color?: string;
  className?: string;
  width?: number;
  height?: number;
}

export function Sparkline({
  data,
  color = "#2f7a54",
  className,
  width = 120,
  height = 40,
}: SparklineProps) {
  const id = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  // Callers can pass an empty or sparse array (e.g. a KPI with no spark data),
  // so normalize before computing geometry. `filter` also drops holes.
  const clean = Array.isArray(data) ? data.filter((value) => Number.isFinite(value)) : [];
  const values = clean.length > 0 ? clean : [0];
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => ({
    x: index * step,
    y: height - 4 - ((value - min) / range) * (height - 8),
  }));

  const line = points
    .map((point, index) => {
      if (index === 0) return `M ${point.x} ${point.y}`;
      const previous = points[index - 1];
      const cx = (previous.x + point.x) / 2;
      return `C ${cx} ${previous.y}, ${cx} ${point.y}, ${point.x} ${point.y}`;
    })
    .join(" ");
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-10 w-[120px] overflow-visible", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path
        d={area}
        fill={`url(#spark-${id})`}
        initial={reduced ? undefined : { opacity: 0 }}
        animate={reduced ? undefined : { opacity: 1 }}
        transition={{ duration: 1, delay: 0.3 }}
      />
      <motion.path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        initial={reduced ? undefined : { pathLength: 0 }}
        animate={reduced ? undefined : { pathLength: 1 }}
        transition={{ duration: 1.3, ease: "easeOut" }}
      />
      {last ? <circle cx={last.x} cy={last.y} r={2.4} fill={color} /> : null}
    </svg>
  );
}
