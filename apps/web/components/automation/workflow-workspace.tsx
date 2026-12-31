"use client";
import { hasAdminAccess } from "@herbal/types";
import { ApiSelect, ApiOptions } from "@/components/ui/api-options";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import { type AutomationWorkflow, type AutomationWorkflowInput, type User } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { listAutomationWorkflows, listManagedAccounts, saveAutomationWorkflow } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { leadSourceLabels } from "@/lib/lead-sources";

type Mode = "workflows" | "workflow-builder" | "assignment-rules";
const titles = { workflows: "Workflows", "workflow-builder": "Workflow Builder", "assignment-rules": "Assignment Rules" };
const sourceLabel = (source: AutomationWorkflow["source"]) => source === "any" ? "Any lead source" : leadSourceLabels[source];
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Could not load automation.";

export function WorkflowWorkspace({ mode }: { mode: Mode }) {
  const { user, hydrated } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const [data, setData] = useState<{ workflows: AutomationWorkflow[]; assignees: User[] }>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [editing, setEditing] = useState<AutomationWorkflow>();
  const isAdmin = hasAdminAccess(user?.role);
  const builder = mode === "workflow-builder";
  const pagination = usePagination(data?.workflows ?? [], mode);

  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    Promise.all([listAutomationWorkflows(controller.signal), isAdmin ? listManagedAccounts() : []]).then(
      ([workflows, assignees]) => { if (!controller.signal.aborted) setData({ workflows, assignees }); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt, hydrated, isAdmin]);

  function saved(workflow: AutomationWorkflow) {
    setData((current) => current && { ...current,
      workflows: [workflow, ...current.workflows.filter((row) => row.id !== workflow.id)],
    });
    setEditing(undefined);
    toast({ title: "Workflow saved", description: workflow.name });
    if (builder) router.push("/automation/workflows");
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Automation" title={titles[mode]}
      description={builder ? "Choose a lead source and the Sales employee who should receive new leads."
        : "Assign new CRM leads by source when no owner is selected."}
      actions={!builder && isAdmin && <Link href="/automation/workflow-builder" className="btn-primary">
        <Plus className="size-4" /> New workflow
      </Link>} />
    {error ? <div className="card flex flex-wrap items-center gap-3 p-4">
      <p role="alert" className="text-sm text-clay">{error}</p>
      <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
    </div> : !data ? <p role="status" className="text-sm text-muted">Loading automation...</p> : builder ? (
      isAdmin ? <section className="card max-w-2xl p-5" aria-label="Build a lead assignment workflow">
        <WorkflowForm assignees={data.assignees} onSaved={saved} />
      </section> : <div className="card p-4"><EmptyState title="Workflow editing is available to Admin" /></div>
    ) : <section className="card overflow-hidden" aria-label={titles[mode]}>
      {!data.workflows.length ? <div className="p-4"><EmptyState title={mode === "assignment-rules" ? "No assignment rules yet" : "No workflows yet"} /></div> : <>
        <div className="overflow-x-auto">
          <table className="data-table min-w-[650px]">
            <thead><tr>{["Workflow", "Lead source", "Assigned employee", "Status", ...(isAdmin ? ["Action"] : [])]
              .map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{pagination.items.map((workflow) => <tr key={workflow.id}>
              <td className="font-semibold">{workflow.name}</td><td>{sourceLabel(workflow.source)}</td>
              <td>{workflow.assigneeName}</td>
              <td><span className={`chip ${workflow.enabled ? "bg-mint text-forest" : "bg-paper text-muted"}`}>{workflow.enabled ? "Enabled" : "Draft"}</span></td>
              {isAdmin && <td><button type="button" className="btn-secondary" onClick={() => setEditing(workflow)}>Edit <ArrowRight className="size-3.5" /></button></td>}
            </tr>)}</tbody>
          </table>
        </div>
        <Pagination label={`${titles[mode]} pages`} {...pagination} />
      </>}
    </section>}
    {editing && data && isAdmin && <Modal open title="Edit workflow" onClose={() => setEditing(undefined)}>
      <WorkflowForm workflow={editing} assignees={data.assignees} onSaved={saved} onCancel={() => setEditing(undefined)} />
    </Modal>}
  </div>;
}

function WorkflowForm({ workflow, assignees, onSaved, onCancel }: {
  workflow?: AutomationWorkflow;
  assignees: User[];
  onSaved: (workflow: AutomationWorkflow) => void;
  onCancel?: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = new FormData(event.currentTarget);
    const input: AutomationWorkflowInput = {
      name: String(form.get("name") ?? "").trim(),
      source: String(form.get("source")) as AutomationWorkflowInput["source"],
      assigneeId: String(form.get("assigneeId") ?? ""),
      enabled: form.get("enabled") === "on",
    };
    saving.current = true;
    setBusy(true);
    setError("");
    try { onSaved(await saveAutomationWorkflow(input, workflow?.id)); }
    catch (cause) { setError(errorText(cause)); }
    finally { saving.current = false; setBusy(false); }
  }

  return <form className="space-y-4" onSubmit={submit}>
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-xs font-semibold sm:col-span-2">Workflow name
        <input className="input" name="name" maxLength={160} defaultValue={workflow?.name} required />
      </label>
      <label className="grid gap-1 text-xs font-semibold">Lead source
        <ApiSelect className="select" name="source" defaultValue={workflow?.source ?? "any"}>
          <option value="any">Any lead source</option>
          <ApiOptions group="leadSourceLabels" />
        </ApiSelect>
      </label>
      <label className="grid gap-1 text-xs font-semibold">Assign to
        <select className="select" name="assigneeId" defaultValue={workflow?.assigneeId ?? ""} required>
          <option value="">Select Sales employee</option>
          {assignees.map((assignee) => <option key={assignee.id} value={assignee.id}>{assignee.name}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="enabled" defaultChecked={workflow?.enabled} /> Enable this workflow
      </label>
    </fieldset>
    {!assignees.length && <p className="text-sm text-muted">Add a Sales account before creating a workflow.</p>}
    {error && <p role="alert" className="text-sm text-clay">{error}</p>}
    <div className="flex justify-end gap-2">
      {onCancel && <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>Cancel</button>}
      <button type="submit" className="btn-primary" disabled={busy || !assignees.length}>{busy ? "Saving..." : "Save workflow"}</button>
    </div>
  </form>;
}
