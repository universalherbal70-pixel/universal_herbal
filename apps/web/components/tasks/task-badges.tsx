import type { CrmTask } from "@herbal/types";
import { formatOptionalDate, formatOptionalDateTime } from "@/lib/utils";
import { isTaskOverdue, taskPriorities, taskStatuses } from "@/lib/tasks";

export function TaskPriorityBadge({ priority }: { priority: CrmTask["priority"] }) {
  const color = priority === "high" ? "bg-clay/10 text-clay" : priority === "medium" ? "bg-gold-soft/65 text-amber-900" : "bg-paper-deep text-ink-soft";
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${color}`}>{taskPriorities[priority]}</span>;
}

export function TaskStatusBadge({ status }: { status: CrmTask["status"] }) {
  const color = status === "done" ? "bg-mint text-forest" : status === "in-progress" ? "bg-teal-100 text-teal-900" : status === "waiting" ? "bg-orange-100 text-orange-900" : "bg-paper-deep text-ink-soft";
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${color}`}>{taskStatuses[status]}</span>;
}

export function TaskDue({ task, now }: { task: CrmTask; now: Date }) {
  const value = task.dueAt ?? task.dueDate;
  if (!value) return <span className="text-muted">No due date</span>;
  const label = task.dueAt ? formatOptionalDateTime(task.dueAt) : formatOptionalDate(`${task.dueDate}T00:00:00`);
  const overdue = isTaskOverdue(task, now);
  return <time dateTime={value} className={overdue ? "inline-block rounded-md bg-clay/10 px-1.5 py-0.5 font-semibold text-clay" : undefined}>
    {label}{overdue && <><span className="sr-only"> (</span><span className="ml-1">Overdue</span><span className="sr-only">)</span></>}
  </time>;
}
