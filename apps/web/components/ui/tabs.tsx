"use client";

import { X } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

interface TabItem {
  id: string;
  label: string;
  mobileLabel?: string;
  count?: number;
  onRemove?: () => void;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  layoutId?: string;
  children?: ReactNode;
  onReorder?: (ids: string[]) => void;
}

export function Tabs({ items, value, onChange, className, layoutId = "tabs", onReorder, children }: TabsProps) {
  const dragging = useRef<string | null>(null);
  function move(from: number, to: number) {
    if (!onReorder || from < 0 || from === to || to < 0 || to >= items.length) return;
    const ids = items.map((item) => item.id);
    ids.splice(from, 1);
    ids.splice(to, 0, items[from].id);
    onReorder(ids);
  }
  return (
    <div className={cn("scroll-thin flex items-center gap-1 overflow-x-auto rounded-full border border-line/80 bg-paper/60 p-1", className)}>
      {items.map((item, index) => {
        const active = item.id === value;
        const button = (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            draggable={onReorder ? true : undefined}
            title={onReorder ? "Drag to reorder or use Alt + Left or Right" : undefined}
            onDragStart={onReorder && ((event) => {
              dragging.current = item.id;
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", item.label);
            })}
            onDragOver={(event) => {
              if (dragging.current) event.preventDefault();
            }}
            onDrop={(event) => {
              if (!dragging.current) return;
              event.preventDefault();
              move(items.findIndex(({ id }) => id === dragging.current), index);
              dragging.current = null;
            }}
            onDragEnd={() => { dragging.current = null; }}
            onKeyDown={(event) => {
              if (!onReorder || !event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
              event.preventDefault();
              move(index, index + (event.key === "ArrowLeft" ? -1 : 1));
            }}
            onClick={() => onChange(item.id)}
            className={cn(
              "relative shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors",
              item.onRemove && "pr-9",
              onReorder && "cursor-grab select-none active:cursor-grabbing",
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
              {item.mobileLabel ? <><span className="sm:hidden">{item.mobileLabel}</span><span className="hidden sm:inline">{item.label}</span></> : item.label}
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
        if (!item.onRemove) return button;
        return (
          <div key={item.id} data-closable-tab={layoutId} className="relative shrink-0">
            {button}
            <button type="button" aria-label={`Remove ${item.label} tab`} title="Remove tab"
              onClick={item.onRemove}
              className="absolute inset-y-0 right-1 my-auto grid size-6 place-items-center rounded-full text-muted hover:bg-mint hover:text-forest focus-visible:outline-emerald">
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
      {children}
    </div>
  );
}
