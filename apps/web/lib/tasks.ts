import type { CrmTask, TaskPriority, TaskRecordKind, TaskStatus, TaskType } from "@herbal/types";
import { documentRecordHref, recordKinds } from "./documents";

export const taskPriorities: Record<TaskPriority, string> = { none: "None", low: "Low", medium: "Medium", high: "High" };
export const taskTypes: Record<TaskType, string> = { call: "Call", email: "Email", todo: "To-do" };
export const taskStatuses: Record<TaskStatus, string> = { todo: "Not Started", "in-progress": "In Progress", waiting: "Waiting", done: "Completed", deferred: "Deferred" };
export const taskRecordKinds: Record<TaskRecordKind, string> = recordKinds;
export const taskRecordHref = documentRecordHref;

export type TaskView = "all" | "today" | "mine" | "upcoming" | "overdue" | "completed";

export function localDay(date: Date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((value) => String(value).padStart(2, "0")).join("-");
}

export function taskDueDay(task: CrmTask) {
  return task.dueDate ?? (task.dueAt ? localDay(new Date(task.dueAt)) : null);
}

export function taskDeadline(task: CrmTask) {
  if (task.dueAt) return new Date(task.dueAt).getTime();
  if (!task.dueDate) return Number.POSITIVE_INFINITY;
  const nextDay = new Date(`${task.dueDate}T00:00:00`);
  nextDay.setDate(nextDay.getDate() + 1);
  return nextDay.getTime() - 1;
}

export function isTaskOverdue(task: CrmTask, now: Date) {
  return task.status !== "done" && taskDeadline(task) < now.getTime();
}

export function taskInView(task: CrmTask, view: TaskView, userId: string, now: Date) {
  if (view === "all") return true;
  if (view === "completed") return task.status === "done";
  if (task.status === "done") return false;
  if (view === "mine") return task.assigneeId === userId;
  if (view === "overdue") return isTaskOverdue(task, now);
  const dueDay = taskDueDay(task);
  if (view === "today") return dueDay === localDay(now);
  return dueDay !== null && dueDay >= localDay(now);
}

export function compareTasks(a: CrmTask, b: CrmTask, view: TaskView) {
  if (view === "completed" || (a.status === "done" && b.status === "done")) {
    return (b.completedAt ?? "").localeCompare(a.completedAt ?? "") || a.id.localeCompare(b.id);
  }
  if (a.status === "done" || b.status === "done") return a.status === "done" ? 1 : -1;
  return taskDeadline(a) - taskDeadline(b) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

export function taskMatchesDate(task: CrmTask, filter: string, now: Date) {
  const due = taskDueDay(task);
  if (!filter) return true;
  if (filter === "undated") return due === null;
  const today = localDay(now);
  if (filter === "today") return due === today;
  const lastDay = new Date(now);
  lastDay.setDate(lastDay.getDate() + 6);
  return !!due && due >= today && due <= localDay(lastDay);
}

export function taskSummary(tasks: CrmTask[], now: Date) {
  const today = localDay(now);
  const start = new Date(now);
  start.setDate(start.getDate() - 6);
  const lastWeek = localDay(start);
  return tasks.reduce((counts, task) => {
    if (task.status === "done") {
      if (task.completedAt) {
        const completed = localDay(new Date(task.completedAt));
        if (completed >= lastWeek && completed <= today) counts.done++;
      }
    } else {
      counts.open++;
      if (taskDueDay(task) === today) counts.today++;
      if (isTaskOverdue(task, now)) counts.overdue++;
    }
    return counts;
  }, { open: 0, overdue: 0, today: 0, done: 0 });
}
