import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Pencil, Trash2 } from "lucide-react";
import type { CrmTask } from "@herbal/types";
import { changeTaskPriority, changeTaskStatus, changeTaskType } from "@/lib/api";
import { isTaskOverdue, localDay, taskDueDay, taskRecordHref } from "@/lib/tasks";
import { TaskDue } from "@/components/tasks/task-badges";

import { TaskPriorityPicker, TaskTypePicker } from "../tasks/task-picker";
import { TaskStagePicker } from "../tasks/task-stage-picker";

export function taskGroup(task: CrmTask, now: Date) {
  if (task.status === "done") return "Completed";
  if (isTaskOverdue(task, now)) return "Overdue";
  const date = taskDueDay(task);
  if (!date) return "No due date";
  return date === localDay(now) ? "Today" : "Upcoming";
}

export function TaskCard({ task, now, collapsed, edit, remove, onSaved }: {
  task: CrmTask; now: Date; collapsed: boolean; edit?: () => void; remove?: () => void;
  onSaved?: (task: CrmTask) => void;
}) {
  const [expanded, setExpanded] = useState(!collapsed);
  const [previous, setPrevious] = useState(collapsed);
  if (previous !== collapsed) {
    setPrevious(collapsed);
    setExpanded(!collapsed);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const done = task.status === "done";
  const owner = task.assigneeName || "Unassigned";
  const deadline = task.dueAt ? new Date(task.dueAt) : task.dueDate ? new Date(task.dueDate + "T00:00:00") : null;
  async function update(save: () => Promise<CrmTask>) {
    if (!onSaved || busy) return;
    setError("");
    setBusy(true);
    try {
      onSaved(await save());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update the task.");
    } finally { setBusy(false); }
  }

  return <article style={expanded ? undefined : { borderColor: "transparent", boxShadow: "none" }}
    className="group/task min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm text-ink [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" aria-expanded={expanded} className="flex min-w-36 flex-1 items-center gap-2 rounded-md border-0 text-left focus:outline-none focus-visible:bg-mint focus-visible:text-forest focus-visible:underline"
        onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronDown className="size-4 shrink-0"/> : <ChevronRight className="size-4 shrink-0"/>}
        <span className="truncate" title={owner}><strong>Task</strong> {task.assigneeName ? "assigned to " + owner : "unassigned"}</span>
      </button>
      {expanded && edit && <select aria-label="Task actions" value="" disabled={busy} className="cursor-pointer bg-transparent"
        onChange={e => {
          if (e.target.value === "edit") edit();
          if (e.target.value === "delete") remove?.();
        }}>
        <option value="" disabled>Actions</option>
        <option value="edit">Edit</option>
        {remove && <option value="delete">Delete</option>}
      </select>}
      <span className="text-muted">{deadline && "Due: "}<TaskDue task={task} now={now}/></span>
    </header>
    <div className="sm:ml-6">
      <div className={"mt-1 flex min-h-11 items-center gap-2 rounded-md px-1 group-hover/task:bg-paper focus-within:bg-paper " +
        (expanded ? "border border-transparent group-hover/task:border-neutral-300" : "border-0")}>
        <button type="button" role="checkbox" aria-checked={done} aria-label={done ? "Reopen task" : "Complete task"}
          disabled={busy || !onSaved} onClick={() => void update(() => changeTaskStatus(task.id, done ? "todo" : "done"))}
          className={"grid size-7 shrink-0 place-items-center rounded-full border " + (done ? "border-forest bg-forest text-white" : "border-neutral-400 text-neutral-400 hover:text-forest")}>
          <Check size={16}/>
        </button>
        <h3 className={"min-w-0 flex-1 text-base font-medium " + (done ? "text-muted line-through" : "")}>{task.title}</h3>
        {expanded && <div className="flex shrink-0">
          {edit && <button type="button" disabled={busy} onClick={edit} title="Edit task" aria-label="Edit task" className="grid size-9 place-items-center text-blue-700"><Pencil size={16}/></button>}
          {remove && <button type="button" disabled={busy} onClick={remove} title="Delete task" aria-label="Delete task" className="grid size-9 place-items-center text-red-700"><Trash2 size={16}/></button>}
        </div>}
      </div>
      {error && <p role="alert" className="mt-2 text-clay">{error}</p>}
      {expanded && <div className="mt-1 divide-y divide-line border-t border-line">
        <div className="flex flex-wrap gap-x-12 gap-y-3 py-4">
          <div><p className="mb-1 text-muted">Due date</p>
            <button type="button" disabled={!edit || busy} onClick={edit} className="inline-flex items-center gap-1 font-semibold hover:underline">
              {deadline?.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", year: "numeric" }) ?? "Set due date"}<ChevronDown size={14}/>
            </button>
          </div>
          {task.dueAt && <div><p className="mb-1 text-muted">Due time</p>
            <button type="button" disabled={!edit || busy} onClick={edit} className="rounded-md border border-line px-3 py-1">
              {deadline?.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
            </button>
          </div>}
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-4 py-4">
          <div><p className="mb-1 text-muted">Task stage</p>
            <TaskStagePicker status={task.status} disabled={!onSaved || busy} onChange={status => update(() => changeTaskStatus(task.id, status))} />
          </div>
          <div><p className="mb-1 text-muted">Task Type</p>
            <TaskTypePicker value={task.taskType ?? "todo"} disabled={!onSaved || busy}
              onChange={type => update(() => changeTaskType(task.id, type))} />
          </div>
          <div><p className="mb-1 text-muted">Priority</p>
            <TaskPriorityPicker value={task.priority} disabled={!onSaved || busy}
              onChange={priority => update(() => changeTaskPriority(task.id, priority))} />
          </div>
          <div><p className="mb-1 text-muted">Assigned to</p>
            <button type="button" disabled={!edit || busy} onClick={edit} className="text-left font-semibold hover:underline">{owner}</button>
          </div>
        </div>
        {task.description && <div className="py-4"><p className="mb-1 text-muted">Task notes</p><p className="whitespace-pre-wrap">{task.description}</p></div>}
        {task.link && <footer className="pt-3 text-xs text-muted">Associated with <Link className="font-semibold text-blue-700 hover:underline" href={taskRecordHref(task.link.kind, task.link.id)}>{task.link.name}</Link></footer>}
      </div>}
    </div>
  </article>;
}
