"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import type { CrmTask, TaskStatus, User } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { taskRecordHref, taskStatuses } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { TaskDue, TaskPriorityBadge, TaskStatusBadge } from "./task-badges";

export type TaskRowActions = {
  now: Date;
  team: Map<string, User>;
  pending: string[];
  onEdit: (task: CrmTask) => void;
  onStatus: (task: CrmTask, status: TaskStatus) => void;
};

export function TaskRow({ task, actions, board = false }: { task: CrmTask; actions: TaskRowActions; board?: boolean }) {
  const { now, team, pending, onEdit, onStatus } = actions;
  const done = task.status === "done";
  const busy = pending.includes(task.id);
  const person = task.assigneeId ? team.get(task.assigneeId) : undefined;
  const name = task.assigneeName ?? "Unassigned";
  const initials = person?.initials ?? (task.assigneeName ? name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() : "?");
  const completionStatus = done ? "todo" : "done";

  return (
    <article className={cn("flex items-start gap-3 p-4", board ? "flex-wrap rounded-xl border border-line bg-surface p-3" : "hover:bg-mint/15 sm:px-5")}>
      <input type="checkbox" className="mt-1 size-4 shrink-0 accent-emerald focus-visible:outline-emerald"
        aria-label={`${done ? "Reopen" : "Complete"} ${task.title}`} checked={done} disabled={busy} onChange={() => onStatus(task, completionStatus)} />
      <div className="min-w-0 flex-1">
        <button type="button" className={cn("break-words text-left text-sm font-semibold hover:underline focus-visible:outline-emerald", done ? "text-muted line-through" : "text-ink")}
          disabled={busy} onClick={() => onEdit(task)}>{task.title}</button>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <TaskDue task={task} now={now} />
          {task.link && <Link draggable={false} href={taskRecordHref(task.link.kind, task.link.id)} className="break-words font-medium text-forest hover:underline">{task.link.name}</Link>}
        </p>
      </div>
      <div className={cn("flex shrink-0 items-center gap-2", board && "w-full justify-end border-t border-line/70 pt-2")}>
        <TaskPriorityBadge priority={task.priority} />
        {!board && task.status === "in-progress" && <span className="hidden sm:inline"><TaskStatusBadge status={task.status} /></span>}
        {board ? (
          <select aria-label={`Change status for ${task.title}`} value={task.status} disabled={busy} className="select w-auto text-[11px]"
            onChange={(event) => onStatus(task, event.target.value as TaskStatus)}>
            {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        ) : (
          <>
            <Avatar name={name} initials={initials} accent={person?.avatarColor} size="xs" />
            <details className="relative" onKeyDown={(event) => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}>
              <summary aria-label={`Actions for ${task.title}`} className="icon-btn size-7 cursor-pointer list-none [&::-webkit-details-marker]:hidden"><MoreHorizontal aria-hidden="true" className="size-4" /></summary>
              <div className="absolute right-0 z-20 mt-1 grid w-36 rounded-xl border border-line bg-surface p-1 shadow-lift">
                <button type="button" className="rounded-lg p-2 text-left text-xs hover:bg-paper" disabled={busy} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); onEdit(task); }}>Edit task</button>
                <button type="button" className="rounded-lg p-2 text-left text-xs hover:bg-paper" disabled={busy} onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); onStatus(task, completionStatus); }}>{done ? "Reopen" : "Mark complete"}</button>
              </div>
            </details>
          </>
        )}
      </div>
    </article>
  );
}
