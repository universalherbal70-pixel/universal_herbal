"use client";

import { useId, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { ChartPoint } from "@herbal/types";
import { cn } from "@/lib/utils";

interface AreaChartProps {
  data: ChartPoint[];
  height?: number;
  color?: string;
  secondaryColor?: string;
  formatValue?: (value: number) => string;
  className?: string;
  showSecondary?: boolean;
}

const WIDTH = 760;
const PAD_X = 26;
const PAD_TOP = 22;
const PAD_BOTTOM = 34;

function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return path;
}

export function AreaChart({
  data,
  height = 280,
  color = "var(--emerald)",
  secondaryColor = "#c9a24b",
  formatValue = (value) => `₹${Math.round(value).toLocaleString("en-IN")}`,
  className,
  showSecondary = false,
}: AreaChartProps) {
  const id = useId().replace(/:/g, "");
  const reduced = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const values = data.map((point) => point.value);
    const secondary = data.map((point) => point.secondary ?? 0);
    const all = showSecondary ? [...values, ...secondary] : values;
    const max = Math.max(...all, 1) * 1.08;
    const min = Math.min(...all, 0) * 0.92;
    const plotHeight = height - PAD_TOP - PAD_BOTTOM;
    const step = data.length > 1 ? (WIDTH - PAD_X * 2) / (data.length - 1) : 0;

    const toY = (value: number) =>
      PAD_TOP + plotHeight - ((value - min) / (max - min || 1)) * plotHeight;

    const primaryPoints = data.map((point, index) => ({
      x: PAD_X + index * step,
      y: toY(point.value),
    }));
    const secondaryPoints = data.map((point, index) => ({
      x: PAD_X + index * step,
      y: toY(point.secondary ?? 0),
    }));

    const line = smoothPath(primaryPoints);
    const area = `${line} L ${primaryPoints[primaryPoints.length - 1]?.x ?? PAD_X} ${height - PAD_BOTTOM} L ${primaryPoints[0]?.x ?? PAD_X} ${height - PAD_BOTTOM} Z`;

    return {
      primaryPoints,
      secondaryPoints,
      line,
      area,
      secondaryLine: smoothPath(secondaryPoints),
      baseline: height - PAD_BOTTOM,
    };
  }, [data, height, showSecondary]);

  const activePoint = active !== null ? geometry.primaryPoints[active] : null;
  const activeDatum = active !== null ? data[active] : null;

  return (
    <div className={cn("relative w-full select-none", className)}>
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="w-full touch-none"
        style={{ height: "auto" }}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientX - rect.left) / rect.width;
          const x = ratio * WIDTH;
          let nearest = 0;
          let distance = Number.POSITIVE_INFINITY;
          geometry.primaryPoints.forEach((point, index) => {
            const current = Math.abs(point.x - x);
            if (current < distance) {
              distance = current;
              nearest = index;
            }
          });
          setActive(nearest);
        }}
        onPointerLeave={() => setActive(null)}
        role="img"
        aria-label="Revenue trend chart"
      >
        <defs>
          <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="65%" stopColor={color} stopOpacity="0.08" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`stroke-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor={color} stopOpacity="0.75" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = PAD_TOP + (height - PAD_TOP - PAD_BOTTOM) * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={PAD_X}
              x2={WIDTH - PAD_X}
              y1={y}
              y2={y}
              stroke="rgba(20,36,28,0.07)"
              strokeDasharray="3 6"
            />
          );
        })}

        {showSecondary ? (
          <motion.path
            d={geometry.secondaryLine}
            fill="none"
            stroke={secondaryColor}
            strokeWidth={1.6}
            strokeDasharray="4 6"
            opacity={0.6}
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reduced ? { duration: 0 } : { duration: 1.4, ease: "easeOut", delay: 0.15 }}
          />
        ) : null}

        <motion.path
          d={geometry.area}
          fill={`url(#fill-${id})`}
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.9, delay: 0.25 }}
        />

        <motion.path
          d={geometry.line}
          fill="none"
          stroke={`url(#stroke-${id})`}
          strokeWidth={2.6}
          strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
        />

        {data.map((point, index) => (
          <text
            key={`${point.label}-${index}`}
            x={geometry.primaryPoints[index].x}
            y={height - 10}
            textAnchor={index === 0 ? "start" : index === data.length - 1 ? "end" : "middle"}
            fontSize={11}
            fill={active === index ? "#14241c" : "#8b958d"}
            fontWeight={active === index ? 700 : 500}
          >
            {point.label}
          </text>
        ))}

        {activePoint ? (
          <g pointerEvents="none">
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={PAD_TOP}
              y2={geometry.baseline}
              stroke="rgba(20,36,28,0.16)"
              strokeDasharray="4 4"
            />
            <circle cx={activePoint.x} cy={activePoint.y} r={9} fill={color} opacity={0.14} />
            <circle cx={activePoint.x} cy={activePoint.y} r={4.5} fill={color} stroke="#fffdf8" strokeWidth={2.5} />
          </g>
        ) : null}
      </svg>

      {activePoint && activeDatum ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-xl border border-line bg-surface px-3 py-2 shadow-lift"
          style={{
            left: `${(activePoint.x / WIDTH) * 100}%`,
            top: `${Math.max((activePoint.y / height) * 100 - 4, 0)}%`,
            transform: "translate(-50%, -100%)",
          }}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{activeDatum.label}</p>
          <p className="mt-0.5 text-[13px] font-bold text-ink tabular">{formatValue(activeDatum.value)}</p>
          {showSecondary && activeDatum.secondary ? (
            <p className="text-[10.5px] text-muted tabular">
              Last year {formatValue(activeDatum.secondary)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
