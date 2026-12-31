"use client";

import { hasAdminAccess } from "@herbal/types";
import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

type Field = { name: string; label: string; value: string; maxLength: number; multiline?: boolean; minLength?: number; amount?: boolean };

export function RecordRowActions({ title, fields = [], onEdit, onDelete, deleteLabel, deleteDescription, deleteDisabledReason, recordLabel = "record" }: {
  title: string;
  fields?: Field[];
  onEdit?: (data: FormData) => Promise<void>;
  onDelete: () => Promise<void>;
  deleteLabel: string;
  deleteDescription: string;
  deleteDisabledReason?: string;
  recordLabel?: string;
}) {
  const { user } = useCrm();
  const { toast } = useToast();
  const [action, setAction] = useState<"edit" | "delete">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  if (!hasAdminAccess(user?.role)) return null;

  function open(next: "edit" | "delete") {
    setError("");
    setAction(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || pending.current) return;
    const data = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "edit") await onEdit?.(data);
      else await onDelete();
      setAction(undefined);
      toast({ title: action === "edit" ? "Changes saved" : "Record updated", description: title });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The record could not be updated.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="flex items-center gap-1">
    {onEdit && <button type="button" className="icon-btn size-8" title="Edit" aria-label={`Edit ${title}`} onClick={() => open("edit")}>
      <Pencil aria-hidden="true" className="size-3.5" />
    </button>}
    <button type="button" className="icon-btn size-8 text-clay disabled:opacity-50" title={deleteDisabledReason ?? deleteLabel}
      disabled={Boolean(deleteDisabledReason)} aria-label={`${deleteLabel}: ${title}`} onClick={() => open("delete")}>
      <Trash2 aria-hidden="true" className="size-3.5" />
    </button>
    {action && createPortal(<Modal open size="sm" title={action === "edit" ? `Edit ${recordLabel}` : `${deleteLabel}?`} description={title}
      onClose={() => { if (!pending.current) setAction(undefined); }}>
      <form className="space-y-3" onSubmit={save}>
        {action === "delete" ? <p className="text-sm text-muted">{deleteDescription}</p>
          : <fieldset disabled={busy} className="space-y-3">{fields.map((field) => <label key={field.name} className="grid gap-1 text-sm font-semibold">
            {field.label}
            {field.multiline ? <textarea className="input" name={field.name} maxLength={field.maxLength} defaultValue={field.value} rows={3} />
              : <input className="input" name={field.name} required minLength={field.minLength} maxLength={field.maxLength} defaultValue={field.value}
                type={field.amount ? "number" : "text"} min={field.amount ? 0 : undefined} max={field.amount ? 2_147_483_647 : undefined} step={field.amount ? 1 : undefined} />}
          </label>)}</fieldset>}
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAction(undefined)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : action === "edit" ? "Save changes" : deleteLabel}</button>
        </div>
      </form>
    </Modal>, document.body)}
  </div>;
}
