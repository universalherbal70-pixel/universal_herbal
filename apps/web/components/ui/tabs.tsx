"use client";

import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface TabItem {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  layoutId?: string;
}

export function Tabs({ items, value, onChange, className, layoutId = "tabs" }: TabsProps) {
  return (
    <div className={cn("scroll-thin flex items-center gap-1 overflow-x-auto rounded-full border border-line/80 bg-paper/60 p-1", className)}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors",
              active ? "text-forest" : "text-muted hover:text-ink",
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-surface shadow-sm ring-1 ring-line/60"
                transition={{ type: "spring", stiffness: 400, damping: 34 }}
              />
            ) : null}
            <span className="relative flex items-center gap-1.5">
              {item.label}
              {typeof item.count === "number" ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[9.5px] font-bold tabular",
                    active ? "bg-mint text-forest" : "bg-line/60 text-muted",
                  )}
                >
                  {item.count}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
