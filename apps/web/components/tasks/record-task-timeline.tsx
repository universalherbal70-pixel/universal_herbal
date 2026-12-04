"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import type { CrmTask, TaskRecordKind } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { listTasks } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { formatOptionalDateTime } from "@/lib/utils";
import { TaskDue, TaskPriorityBadge, TaskStatusBadge } from "./task-badges";

export function RecordTaskTimeline({ kind, id }: { kind: TaskRecordKind; id: string }) {
  const { user } = useCrm();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; tasks?: CrmTask[]; error?: string }>();
  const key = `${kind}:${id}:${user?.id ?? ""}:${attempt}`;
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    listTasks({ kind, id }).then(
      (tasks) => { if (active) setResult({ key, tasks }); },
      (error: Error) => { if (active) setResult({ key, error: error.message }); },
    );
    return () => { active = false; };
  }, [kind, id, key, user?.id]);

  const rows = (current?.tasks ?? []).slice().sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt));
  const pagination = usePagination(rows, key);
  const now = new Date();

  return (
    <section className="card" aria-label="Activity timeline">
      <header className="border-b border-line px-5 py-4"><h2 className="section-title">Activity timeline</h2></header>
      {current?.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-clay">{current.error}</p>
          <button type="button" className="btn-secondary" onClick={() => setAttempt(attempt + 1)}>Retry</button>
        </div>
      ) : !current ? (
        <p role="status" className="p-5 text-sm text-muted">Loading activity...</p>
      ) : !rows.length ? (
        <div className="p-4"><EmptyState title="No linked tasks yet" /></div>
      ) : (
        <>
          <ol className="divide-y divide-line">
            {pagination.items.map((task) => (
              <li key={task.id} className="flex items-start gap-3 px-5 py-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint/65 text-forest"><ClipboardCheck aria-hidden="true" className="size-4" /></span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words text-sm font-semibold text-ink">{task.title}</p>
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </div>
                  {task.description && <p className="whitespace-pre-wrap break-words text-sm text-ink-soft">{task.description}</p>}
                  <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    <span>{task.assigneeName ?? "Unassigned"}</span>
                    <TaskDue task={task} now={now} />
                    <span>{task.completedAt ? "Completed" : "Task created"} {formatOptionalDateTime(task.completedAt ?? task.createdAt)}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <Pagination label="Activity timeline pages" {...pagination} />
        </>
      )}
    </section>
  );
}
