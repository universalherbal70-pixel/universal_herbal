"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { CrmTask } from "@herbal/types";
import { localDay, taskDueDay } from "@/lib/tasks";
import { cn, formatOptionalDate } from "@/lib/utils";
import { TaskRow, type TaskRowActions } from "./task-row";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

export function TaskCalendar({ tasks, actions }: { tasks: CrmTask[]; actions: TaskRowActions }) {
  const { now } = actions;
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selected, setSelected] = useState(() => localDay(now));
  const startOffset = (month.getDay() + 6) % 7;
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const byDay = new Map<string, CrmTask[]>();
  for (const task of tasks) {
    const day = taskDueDay(task);
    if (!day) continue;
    const existing = byDay.get(day);
    if (existing) existing.push(task);
    else byDay.set(day, [task]);
  }
  const dayTasks = byDay.get(selected) ?? [];
  const today = localDay(now);

  function moveMonth(offset: number) {
    const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setMonth(next);
    setSelected(localDay(next));
  }

  return (
    <div className="space-y-4">
      <section aria-label="Task calendar" className="card overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3 sm:px-5">
          <h2 className="section-title" aria-live="polite">{monthLabel.format(month)}</h2>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary text-xs" onClick={() => {
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelected(today);
            }}>Today</button>
            <button type="button" className="icon-btn size-8" aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft aria-hidden="true" className="size-4" /></button>
            <button type="button" className="icon-btn size-8" aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight aria-hidden="true" className="size-4" /></button>
          </div>
        </header>
        <div className="grid grid-cols-7 border-b border-line bg-paper/45">
          {weekdays.map((day) => <span key={day} className="p-2 text-center text-xs font-medium text-muted">{day}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-px bg-line">
          {Array.from({ length: startOffset }, (_, index) => <span aria-hidden="true" key={`blank-${index}`} className="min-h-12 bg-paper/70 sm:min-h-20" />)}
          {Array.from({ length: dayCount }, (_, index) => {
            const day = index + 1;
            const dayKey = localDay(new Date(month.getFullYear(), month.getMonth(), day));
            const dated = byDay.get(dayKey) ?? [];
            const active = selected === dayKey;
            return (
              <button key={dayKey} type="button" aria-pressed={active} aria-current={dayKey === today ? "date" : undefined}
                aria-label={`${formatOptionalDate(`${dayKey}T00:00:00`)} with ${dated.length} ${dated.length === 1 ? "task" : "tasks"}`}
                className={cn("flex min-h-12 min-w-0 flex-col items-center gap-1 p-1 text-xs focus-visible:z-10 focus-visible:outline-emerald sm:min-h-20 sm:items-start sm:p-2", active ? "bg-mint/70 text-forest" : "bg-surface text-ink hover:bg-mint/30")}
                onClick={() => setSelected(dayKey)}>
                <span className={cn("grid size-5 place-items-center rounded-full font-semibold", dayKey === today && "bg-forest text-cream")}>{day}</span>
                {dated.length > 0 && <span className="rounded-full bg-emerald/10 px-1.5 py-0.5 text-[10px] font-bold text-forest">
                  {dated.length}<span className="hidden sm:inline"> {dated.length === 1 ? "task" : "tasks"}</span>
                </span>}
              </button>
            );
          })}
          {Array.from({ length: (7 - (startOffset + dayCount) % 7) % 7 }, (_, index) => <span aria-hidden="true" key={`end-${index}`} className="bg-paper/70" />)}
        </div>
      </section>
      <section className="card" aria-label="Tasks on selected date">
        <h2 className="section-title border-b border-line px-4 py-3">{formatOptionalDate(`${selected}T00:00:00`)}</h2>
        {dayTasks.length ? <ul className="divide-y divide-line">
          {dayTasks.map((task) => <li key={task.id}><TaskRow task={task} actions={actions} /></li>)}
        </ul> : <p className="p-4 text-sm text-muted">No tasks due on this date.</p>}
      </section>
    </div>
  );
}
