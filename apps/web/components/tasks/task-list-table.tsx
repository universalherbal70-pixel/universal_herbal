import Link from "next/link";
import { Briefcase, Building2, Target, UserRound } from "lucide-react";
import type { CrmTask } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { taskRecordHref } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { TaskDue, TaskPriorityBadge, TaskStatusBadge } from "./task-badges";
import type { TaskRowActions } from "./task-row";

const columns = [
  ["Due Date", "w-44"],
  ["Status", "w-32"],
  ["Priority", "w-24"],
  ["Related To", "w-48"],
  ["Contact Name", "w-44"],
  ["Task Owner", "w-44"],
];
const recordIcons = { company: Building2, contact: UserRound, deal: Briefcase, lead: Target };

function RecordLink({ record }: { record: CrmTask["link"] }) {
  if (!record) return <span className="text-muted">—</span>;
  const Icon = recordIcons[record.kind];
  return (
    <Link href={taskRecordHref(record.kind, record.id)} className="inline-flex items-start gap-2 wrap-break-word text-forest hover:underline">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{record.name}</span>
    </Link>
  );
}

export function TaskListTable({ tasks, actions, emptyTitle }: {
  tasks: CrmTask[];
  actions: TaskRowActions;
  emptyTitle: string;
}) {
  return (
    <div role="region" aria-label="Task table" tabIndex={0} className="overflow-x-auto rounded-t-[inherit] focus-visible:outline-emerald">
      <table className="w-full min-w-[75rem] table-fixed text-left text-sm">
        <thead className="bg-paper/60 text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="w-12"><span className="sr-only">Completion</span></th>
            <th scope="col" className="w-60 px-2 py-3">Subject</th>
            {columns.map(([label, width]) => (
              <th key={label} scope="col" className={cn("px-2 py-3", width)}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {tasks.length === 0 && <tr><td colSpan={columns.length + 2} className="px-4 py-5 text-muted">{emptyTitle}</td></tr>}
          {tasks.map((task) => {
            const done = task.status === "done";
            const busy = actions.pending.includes(task.id);
            const contact = task.link?.kind === "contact" ? task.link : null;
            const owner = task.assigneeId ? actions.team.get(task.assigneeId) : undefined;
            const ownerName = task.assigneeName ?? "Unassigned";
            const initials = owner?.initials ?? ownerName.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase();
            return (
              <tr key={task.id} className="hover:bg-mint/15 focus-within:bg-mint/15">
                <td className="px-4 py-4">
                  <input type="checkbox" className="size-4 accent-emerald focus-visible:outline-emerald" aria-label={`${done ? "Reopen" : "Complete"} ${task.title}`} checked={done} disabled={busy} onChange={() => actions.onStatus(task, done ? "todo" : "done")} />
                </td>
                <th scope="row" className="px-2 py-3 text-left font-semibold wrap-break-word text-ink">
                  {task.title}
                </th>
                <td className="px-2 py-3 text-xs text-muted"><TaskDue task={task} now={actions.now} /></td>
                <td className="px-2 py-3 text-xs text-muted"><TaskStatusBadge status={task.status} /></td>
                <td className="px-2 py-3 text-xs text-muted"><TaskPriorityBadge priority={task.priority} /></td>
                <td className="px-2 py-3 text-xs text-muted"><RecordLink record={contact ? null : task.link} /></td>
                <td className="px-2 py-3 text-xs text-muted"><RecordLink record={contact} /></td>
                <td className="px-2 py-3">
                  <span className="flex items-center gap-1.5 text-xs text-muted" title={ownerName}>
                    {task.assigneeId && <Avatar initials={initials} name={ownerName} size="xs" />}
                    <span className="truncate">{ownerName}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
