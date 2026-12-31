"use client";

import { useRef, useState, type ReactNode } from "react";

import { CalendarDays, GripVertical, Plus } from "lucide-react";
import { currency } from "@herbal/shared";
import { cn, formatOptionalDate } from "@/lib/utils";

type PipelineItem = { id: string; stage: string; value?: number };
type PipelineStage<Stage extends string> = { id: Stage; label: string; accent: string };

export function PipelineBoard<Item extends PipelineItem, Stage extends string>({
  label, itemLabel, addLabel, stages, items, onMove, canMove, canDrop, addAction, emptyText, renderCard, showValue = true,
}: {
  label: string;
  itemLabel: string;
  addLabel?: string;
  stages: readonly PipelineStage<Stage>[];
  items: Item[];
  onMove: (item: Item, stage: Stage) => void;
  canMove: (item: Item) => boolean;
  canDrop?: (item: Item, stage: Stage) => boolean;
  addAction?: (stage: Stage) => (() => void) | undefined;
  emptyText?: string;
  showValue?: boolean;
  renderCard: (item: Item, draggable: boolean) => ReactNode;
}) {
  const active = useRef<Item | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [destination, setDestination] = useState<Stage | null>(null);

  function finishDrag() {
    active.current = null;
    setDragging(null);
    setDestination(null);
  }

  return (
    <div role="region" aria-label={label} tabIndex={0} className="scroll-thin overflow-x-auto rounded-2xl border border-line bg-paper-deep/45 p-3 focus-visible:outline-emerald">
      <div className="flex items-stretch gap-3">
        {stages.map((stage) => {
          const cards = items.filter((item) => item.stage === stage.id);
          const total = cards.reduce((sum, item) => sum + (item.value ?? 0), 0);
          const add = addAction?.(stage.id);
          const highlighted = destination === stage.id;
          return (
            <section
              key={stage.id}
              aria-label={stage.label}
              onDragOver={(event) => {
                const item = active.current;
                if (!item || item.stage === stage.id || !canMove(item) || (canDrop && !canDrop(item, stage.id))) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDestination(stage.id);
              }}
              onDragLeave={(event) => {
                if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
                setDestination((current) => current === stage.id ? null : current);
              }}
              onDrop={(event) => {
                const item = active.current;
                if (!item || item.stage === stage.id || !canMove(item) || (canDrop && !canDrop(item, stage.id))) return;
                event.preventDefault();
                finishDrag();
                onMove(item, stage.id);
              }}
              className={cn("flex w-[min(18rem,80vw)] shrink-0 flex-col rounded-xl border border-line bg-surface/60 transition-colors", highlighted && "border-emerald/50 bg-mint/50 ring-1 ring-emerald/30")}
            >
              <header className="flex items-center justify-between gap-2 rounded-t-xl border-b border-line bg-surface px-3 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: stage.accent }} />
                  <h2 className="text-sm font-bold text-ink">{stage.label}</h2>
                  <span className="rounded-full bg-paper-deep/65 px-1.5 py-0.5 text-[10px] font-semibold tabular text-muted">{cards.length}</span>
                </div>
                {showValue && <span className="text-xs font-semibold tabular text-forest">{currency(total, true)}</span>}
              </header>
              <ul className="scroll-thin max-h-[36rem] min-h-28 flex-1 space-y-2 overflow-y-auto p-2">
                {cards.map((item) => {
                  const draggable = stages.length > 1 && canMove(item);
                  return (
                    <li
                      key={item.id}
                      draggable={draggable}
                      onDragStart={(event) => {
                        if (!draggable || (event.target instanceof Element && event.target.closest("select"))) {
                          event.preventDefault();
                          return;
                        }
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", item.id);
                        active.current = item;
                        setDragging(item.id);
                      }}
                      onDragEnd={finishDrag}
                      className={cn(draggable && "cursor-grab active:cursor-grabbing", dragging === item.id && "opacity-45")}
                    >
                      {renderCard(item, draggable)}
                    </li>
                  );
                })}
                {cards.length === 0 && (
                  <li className="grid min-h-24 place-items-center rounded-lg border border-dashed border-line px-2 text-center text-xs text-muted">
                    {highlighted ? `Drop ${itemLabel} here` : emptyText ?? `No ${itemLabel}s`}
                  </li>
                )}
              </ul>
              {add && (
                <button type="button" onClick={add} aria-haspopup="dialog" className="flex w-full items-center gap-1.5 border-t border-line px-3 py-2.5 text-xs font-semibold text-forest hover:bg-mint/35">
                  <Plus aria-hidden="true" className="size-3.5" /> Add {addLabel ?? itemLabel}
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function PipelineCard({
  title, subtitle, icon, value, probability, closeAt, closed, detail, footer, draggable,
}: {
  title: ReactNode;
  subtitle?: string;
  icon: ReactNode;
  value: number;
  probability: number | null;
  closeAt?: string;
  closed?: boolean;
  detail?: ReactNode;
  footer?: ReactNode;
  draggable: boolean;
}) {
  return (
    <article className="space-y-3 rounded-xl border border-line bg-surface p-3 shadow-sm transition hover:border-emerald/30 hover:shadow-card focus-within:border-emerald/40">
      <div className="flex items-start gap-2.5">
        {icon}
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-bold leading-snug text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 break-words text-xs text-muted">{subtitle}</p>}
        </div>
        {draggable && <GripVertical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" />}
      </div>
      <div className="rounded-lg bg-paper/80 px-2.5 py-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <span className="text-sm font-bold tabular text-forest">{currency(value)}</span>
          <span className="text-[11px] text-muted">{probability == null ? "Probability missing" : `${probability}% win chance`}</span>
        </div>
        {probability != null && (
          <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-full bg-paper-deep">
            <div className="h-full rounded-full bg-emerald/65" style={{ width: `${probability}%` }} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" className="size-3.5 shrink-0" />
          {closed ? "Won" : "Expected"} <time dateTime={closeAt}>{formatOptionalDate(closeAt)}</time>
        </span>
        {detail}
      </div>
      {footer && <div className="space-y-2 border-t border-line/70 pt-2">{footer}</div>}
    </article>
  );
}
