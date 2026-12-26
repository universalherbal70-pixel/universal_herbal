"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ClipboardList, X } from "lucide-react";
import type { BusinessAccount, CrmTask, SessionUser, TaskLink, TaskPriority, TaskRecordKind, TaskStatus, TaskType } from "@herbal/types";
import { listBusinessAccounts, saveTask } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { localDay, taskPriorities, taskRecordKinds, taskStatuses, taskTypes } from "@/lib/tasks";

function localTime(date: Date) {
  return [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, "0")).join(":");
}

export function TaskDrawer({ task, dealId, initialLink, user, onClose, onSaved }: {
  task?: CrmTask;
  dealId?: string;
  initialLink?: TaskLink;
  user: SessionUser;
  onClose: () => void;
  onSaved: (task: CrmTask) => void;
}) {
  const { state } = useCrm();
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<TaskRecordKind | "">(task?.link?.kind ?? initialLink?.kind ?? (dealId ? "deal" : ""));
  const [recordId, setRecordId] = useState(task?.link?.id ?? initialLink?.id ?? dealId ?? "");
  const [companies, setCompanies] = useState<BusinessAccount[]>();
  const [companyError, setCompanyError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const initialDue = task?.dueAt ? new Date(task.dueAt) : null;
  const [dueDate, setDueDate] = useState(task?.dueDate ?? (initialDue ? localDay(initialDue) : ""));
  const [dueTime, setDueTime] = useState(initialDue ? localTime(initialDue) : "");
  const team = new Map([[user.id, user.name]]);
  if (user.role === "admin") {
    for (const person of state.insights.team) team.set(person.id, person.name);
    if (task?.assigneeId && !team.has(task.assigneeId)) team.set(task.assigneeId, task.assigneeName ?? "Current assignee");
  }

  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);

  useEffect(() => {
    if (kind !== "company" || companies) return;
    let current = true;
    listBusinessAccounts().then(
      ({ data }) => { if (current) setCompanies(data); },
      (reason: Error) => { if (current) setCompanyError(reason.message); },
    );
    return () => { current = false; };
  }, [kind, companies, attempt]);

  const options = kind === "company" ? companies ?? [] : kind === "contact" ? state.customers : (kind === "deal" ? state.deals : state.leads)
    .map((lead) => ({ id: lead.id, name: kind === "deal" && !lead.details?.deal ? lead.company?.trim() || lead.name : lead.name }));
  const records = new Map(options.map(({ id, name }) => [id, name]));
  if (initialLink && kind === initialLink.kind) records.set(initialLink.id, initialLink.name);
  if (kind === task?.link?.kind && task.link) records.set(task.link.id, task.link.name);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const field = new FormData(event.currentTarget);
    const title = String(field.get("title") ?? "").trim();
    if (!title) { setError("Enter a task title."); return; }
    if (dueTime && !dueDate) { setError("Choose a due date for this time."); return; }
    const deadline = dueDate && dueTime ? new Date(`${dueDate}T${dueTime}`) : null;
    if (deadline && (!Number.isFinite(deadline.getTime()) || localDay(deadline) !== dueDate || localTime(deadline) !== dueTime)) {
      setError("Choose a valid due date and time in your time zone.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await saveTask({
        title,
        description: String(field.get("description") ?? "").trim(),
        assigneeId: String(field.get("assignee") ?? user.id),
        taskType: field.get("taskType") as TaskType,
        priority: field.get("priority") as TaskPriority,
        status: field.get("status") as TaskStatus,
        dueDate: deadline ? null : dueDate || null,
        dueAt: deadline?.toISOString() ?? null,
        recordKind: kind || null,
        recordId: kind ? recordId : null,
      }, task?.id);
      onSaved(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the task.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="task-form-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface p-0 text-ink shadow-lift backdrop:bg-forest-deep/35 sm:inset-y-3 sm:right-3 sm:h-[calc(100dvh-1.5rem)] sm:w-[min(36rem,90vw)] sm:rounded-[26px] sm:border sm:border-line">
      <form className="flex h-full flex-col" onSubmit={submit}>
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mint text-forest">
              <ClipboardList aria-hidden="true" className="size-5" />
            </span>
            <h2 id="task-form-title" className="display text-[25px] leading-tight">{task ? "Edit task" : "New task"}</h2>
          </div>
          <button type="button" className="icon-btn shrink-0" disabled={busy} onClick={onClose} aria-label="Close task form"><X aria-hidden="true" className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-paper/65 px-4 py-5 sm:px-6">
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            <section aria-labelledby="task-details-heading" className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <h3 id="task-details-heading" className="text-sm font-semibold text-forest">Task details</h3>
              <label className="grid gap-1 text-sm font-medium">Task title<input autoFocus name="title" className="input" required maxLength={180} defaultValue={task?.title} /></label>
              <label className="grid gap-1 text-sm font-medium">Description<textarea name="description" className="textarea" rows={3} maxLength={4000} defaultValue={task?.description} /></label>
            </section>
            <section aria-labelledby="task-assignment-heading" className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <h3 id="task-assignment-heading" className="text-sm font-semibold text-forest">Assignment and schedule</h3>
              <label className="grid gap-1 text-sm font-medium">Task Type
                <select name="taskType" className="select" defaultValue={task?.taskType ?? "todo"}>
                  {Object.entries(taskTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">Assignee
                <select name="assignee" className="select" defaultValue={task?.assigneeId ?? user.id}>
                  {[...team].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3" aria-describedby="task-time-help">
                <label className="grid min-w-0 gap-1 text-sm font-medium">Due date<input type="date" className="input min-w-0" max="9999-12-31" value={dueDate} onChange={(event) => { setDueDate(event.target.value); if (!event.target.value) setDueTime(""); }} /></label>
                <label className="grid min-w-0 gap-1 text-sm font-medium">Due time<input type="time" className="input min-w-0" disabled={!dueDate} value={dueTime} onChange={(event) => setDueTime(event.target.value)} /></label>
                <p id="task-time-help" className="col-span-2 text-xs text-muted">Uses your device time zone. Leave the time blank for a date-only task.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm font-medium">Priority
                  <select name="priority" className="select" defaultValue={task?.priority ?? "medium"}>
                    {Object.entries(taskPriorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-medium">Status
                  <select name="status" className="select" defaultValue={task?.status ?? "todo"}>
                    {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              </div>
            </section>
            <section aria-labelledby="task-link-heading" className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <h3 id="task-link-heading" className="text-sm font-semibold text-forest">Linked record</h3>
              <label className="grid gap-1 text-sm font-medium">Linked record type
                <select className="select" value={kind} onChange={(event) => { setKind(event.target.value as typeof kind); setRecordId(""); }}>
                  <option value="">No linked record</option>
                  {Object.entries(taskRecordKinds).filter(([key]) => key !== "lead" || task?.link?.kind === "lead").map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {kind && <label className="grid gap-1 text-sm font-medium">{taskRecordKinds[kind]}
                <select required className="select" value={recordId} onChange={(event) => setRecordId(event.target.value)}>
                  <option value="">{kind === "company" && !companies && !companyError ? "Loading companies..." : "Choose a record"}</option>
                  {[...records].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>}
              {kind === "company" && companyError && <p role="alert" className="text-sm text-clay">{companyError} <button type="button" className="underline" onClick={() => { setCompanyError(""); setAttempt(attempt + 1); }}>Retry</button></p>}
            </section>
          </fieldset>
          {error && <p role="alert" className="mt-4 rounded-lg bg-clay/10 p-3 text-sm text-clay">{error}</p>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-line bg-surface px-5 py-4 sm:px-6">
          <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : task ? "Save changes" : "Create task"}</button>
        </footer>
      </form>
    </dialog>
  );
}
