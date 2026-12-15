"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, CircleAlert, ClipboardCheck, Columns3, List, Plus, X } from "lucide-react";
import type { CrmTask, TaskStatus } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PipelineBoard } from "@/components/ui/pipeline-board";
import { SearchFilters } from "@/components/ui/search-filters";
import { Tabs } from "@/components/ui/tabs";
import { SummaryCards } from "@/components/ui/summary-cards";
import { useToast } from "@/components/ui/toast";
import { changeTaskStatus, listTasks } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { compareTasks, taskInView, taskMatchesDate, taskPriorities, taskStatuses, taskSummary, type TaskView } from "@/lib/tasks";
import { TaskCalendar } from "./task-calendar";
import { TaskRow, type TaskRowActions } from "./task-row";
import { TaskDrawer } from "./task-drawer";
import { TaskListTable } from "./task-list-table";

const views = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "overdue", label: "Overdue" },
  { id: "mine", label: "My Tasks" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
] as const satisfies readonly { id: TaskView; label: string }[];

const layouts = [
  { id: "list", label: "List", icon: List },
  { id: "board", label: "Board", icon: Columns3 },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
] as const;

const stages: { id: TaskStatus; label: string; accent: string }[] = [
  { id: "todo", label: taskStatuses.todo, accent: "#648173" },
  { id: "in-progress", label: taskStatuses["in-progress"], accent: "#ad7d27" },
  { id: "done", label: taskStatuses.done, accent: "#2f7a54" },
];

export function TasksPage() {
  const { user, state } = useCrm();
  const { toast } = useToast();
  const [tasks, setTasks] = useState<CrmTask[]>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<TaskView>("all");
  const [layout, setLayout] = useState<(typeof layouts)[number]["id"]>("list");
  const [search, setSearch] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState("");
  const [date, setDate] = useState("");
  const [drawer, setDrawer] = useState<{ task?: CrmTask }>();
  const [now, setNow] = useState(() => new Date());
  const statusRequests = useRef(new Set<string>());
  const [pending, setPending] = useState<string[]>([]);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listTasks().then(
      (data) => { if (current) setTasks(data); },
      (error: Error) => { if (current) setLoadError(error.message); },
    );
    return () => { current = false; };
  }, [attempt, user?.id]);

  useEffect(() => {
    const refreshNow = () => setNow(new Date());
    const timer = window.setInterval(refreshNow, 30_000);
    window.addEventListener("focus", refreshNow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshNow);
    };
  }, []);

  const team = new Map((user?.role === "admin" ? state.insights.team : []).map(({ id, name }) => [id, name]));
  if (user) team.set(user.id, user.name);
  for (const task of tasks ?? []) if (task.assigneeId && task.assigneeName) team.set(task.assigneeId, task.assigneeName);

  const query = search.trim().toLocaleLowerCase();
  const visible = (tasks ?? []).filter((task) =>
    taskInView(task, view, user?.id ?? "", now) &&
    (!assignee || (assignee === "unassigned" ? task.assigneeId === null : task.assigneeId === assignee)) &&
    (!priority || priority === task.priority) &&
    taskMatchesDate(task, date, now) &&
    (!query || [task.title, task.description, task.link?.name].some((value) => value?.toLocaleLowerCase().includes(query))),
  ).sort((a, b) => compareTasks(a, b, view));
  const pagination = usePagination(visible, JSON.stringify([view, query, assignee, priority, date]));
  const counts = taskSummary(tasks ?? [], now);
  const count = (value: number) => tasks ? value.toLocaleString("en-IN") : "\u2014";

  function applyTask(task: CrmTask) {
    setTasks((current) => [...(current ?? []).filter(({ id }) => id !== task.id), task]);
  }

  async function updateStatus(task: CrmTask, status: TaskStatus) {
    if (task.status === status || statusRequests.current.has(task.id)) return;
    statusRequests.current.add(task.id);
    setPending((current) => [...current, task.id]);
    try {
      applyTask(await changeTaskStatus(task.id, status));
      toast({ title: status === "done" ? "Task completed" : task.status === "done" ? "Task reopened" : "Task status updated" });
    } catch (error) {
      toast({ title: "Could not update the task", description: error instanceof Error ? error.message : undefined, tone: "error" });
    } finally {
      statusRequests.current.delete(task.id);
      setPending((current) => current.filter((id) => id !== task.id));
    }
  }

  const rowActions: TaskRowActions = {
    now,
    team: new Map(state.insights.team.map((person) => [person.id, person])),
    pending,
    onEdit: (task) => setDrawer({ task }),
    onStatus: (task, status) => void updateStatus(task, status),
  };
  const emptyTitle = search || assignee || priority || date
    ? "No tasks match these filters"
    : view === "today" ? "No tasks due today"
    : view === "mine" ? "No open tasks assigned to you"
    : view === "all" ? "No tasks"
    : `No ${view} tasks`;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Activity / Tasks" title="Tasks" description="Track to-dos, deadlines, and who owns them."
        actions={<>
          <div role="group" aria-label="Task layout" className="inline-flex max-w-full flex-wrap rounded-xl border border-line bg-surface p-0.5">
            {layouts.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={layout === id}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold focus-visible:outline-emerald sm:px-3 ${layout === id ? "bg-forest text-cream" : "text-ink-soft hover:bg-paper"}`}
                onClick={() => setLayout(id)}>
                <Icon aria-hidden="true" className="size-3.5" /> {label}
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary" disabled={!user || !tasks} onClick={() => setDrawer({})}>
            <Plus aria-hidden="true" className="size-4" /> New Task
          </button>
        </>}
      />
      <SummaryCards className="xl:grid-cols-4" stats={[
        { label: "Open", value: count(counts.open), icon: <List className="size-4" />, accent: "#648173" },
        { label: "Overdue", value: count(counts.overdue), valueClassName: "text-clay", icon: <CircleAlert className="size-4" />, accent: "#a54538" },
        { label: "Today", value: count(counts.today), valueClassName: "text-amber-800", icon: <CalendarDays className="size-4" />, accent: "#ad7d27" },
        { label: "Done (7d)", value: count(counts.done), valueClassName: "text-forest", icon: <ClipboardCheck className="size-4" />, accent: "#2f7a54" },
      ]} />
      <section className={layout === "list" ? "card overflow-hidden" : "space-y-4"} aria-label="Tasks workspace">
        <div className={`flex flex-col gap-3 bg-paper/40 p-4 ${layout === "list" ? "border-b border-line/70" : "card"}`}>
          <SearchFilters search={search} onSearch={setSearch} label="Search tasks" placeholder="Search by task or linked record">
            <select aria-label="Assignee" className="select w-auto py-2 text-[11.5px]" value={assignee} onChange={(event) => setAssignee(event.target.value)}>
              <option value="">All assignees</option>
              {[...team].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              {user?.role === "admin" && <option value="unassigned">Unassigned</option>}
            </select>
            <select aria-label="Priority" className="select w-auto py-2 text-[11.5px]" value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="">All priorities</option>
              {Object.entries(taskPriorities).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <select aria-label="Due date" className="select w-auto py-2 text-[11.5px]" value={date} onChange={(event) => setDate(event.target.value)}>
              <option value="">All due dates</option>
              <option value="today">Today</option>
              <option value="week">Next 7 days</option>
              <option value="undated">No due date</option>
            </select>
            {(search || assignee || priority || date || view !== "all") && <button type="button" className="btn-ghost text-[11px]" onClick={() => { setSearch(""); setAssignee(""); setPriority(""); setDate(""); setView("all"); }}><X aria-hidden="true" className="size-3" /> Clear</button>}
          </SearchFilters>
          <Tabs items={views.map((tab) => ({
            ...tab,
            count: tasks?.filter((task) => taskInView(task, tab.id, user?.id ?? "", now)).length,
          }))} value={view} onChange={(value) => setView(value as TaskView)} layoutId="task-view-tabs" />
        </div>

        {loadError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
            <p className="text-clay">{loadError}</p>
            <button type="button" className="btn-secondary" onClick={() => { setLoadError(""); setAttempt(attempt + 1); }}>Retry</button>
          </div>
        ) : !tasks ? (
          <p role="status" className="p-5 text-sm text-muted">Loading tasks...</p>
        ) : layout === "calendar" ? (
          <TaskCalendar tasks={visible} actions={rowActions} />
        ) : layout === "board" && !visible.length ? (
          <EmptyState icon={<ClipboardCheck aria-hidden="true" className="size-6" />} title={emptyTitle} />
        ) : layout === "board" ? (
          <PipelineBoard label="Task board" itemLabel="task" stages={stages} items={visible.map((task) => ({ ...task, stage: task.status }))}
            showValue={false} addHref={() => undefined} canMove={(task) => !pending.includes(task.id)}
            onMove={(task, status) => void updateStatus(task, status)}
            renderCard={(task) => <TaskRow task={task} actions={rowActions} board />}
          />
        ) : (
          <>
            <TaskListTable tasks={pagination.items} actions={rowActions} emptyTitle={emptyTitle} />
            <Pagination label="Task pages" {...pagination}
              summary={pagination.total > 0
                ? <>Showing {pagination.start}&ndash;{pagination.end} of {pagination.total} matching tasks</>
                : "0 matching tasks"} />
          </>
        )}
      </section>
      {drawer && user && <TaskDrawer task={drawer.task} user={user} onClose={() => setDrawer(undefined)} onSaved={(task) => {
        applyTask(task);
        setDrawer(undefined);
        toast({ title: drawer.task ? "Task updated" : "Task created" });
      }} />}
    </div>
  );
}
