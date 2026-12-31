import { useState, type ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { editActivity } from "@/lib/api";

export type EditableLog = { id: string; kind: "note" | "email" | "task"; title: string; detail: string };

export function EditableContent({ label, onEdit, onDelete, children }: {
  label: string; onEdit?: () => void; onDelete?: () => void; children: ReactNode;
}) {
  if (!onEdit) return <>{children}</>;
  return <div className={"group/edit flex min-h-11 min-w-0 flex-1 items-center rounded-[3px] pl-1 transition-colors " +
    (label === "note" ? "border-0 hover:bg-paper focus-within:bg-paper" : "border border-transparent hover:border-neutral-400 hover:bg-[#ebebeb] focus-within:border-neutral-400 focus-within:bg-[#ebebeb]")}>
    <div className="min-w-0 flex-1">{children}</div>
    <div className="flex shrink-0 transition-opacity [@media(hover:hover)]:opacity-0 group-hover/edit:opacity-100 group-focus-within/edit:opacity-100">
    <button type="button" onClick={onEdit} title={"Edit " + label} aria-label={"Edit " + label}
      className="grid size-10 shrink-0 place-items-center text-[#006dcc] hover:text-blue-900">
      <Pencil className="size-4" />
    </button>
    {onDelete && <button type="button" title={"Delete " + label} aria-label={"Delete " + label} onClick={onDelete}
      className="grid size-10 place-items-center text-red-600 hover:text-red-800">
      <Trash2 className="size-4" />
    </button>}
    </div>
  </div>;
}

export function EditLog({ log, onClose, onSaved }: { log: EditableLog; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const email = log.kind === "email";
  return <Modal open title={email ? "Edit email · CRM copy" : "Edit " + log.kind} onClose={() => { if (!busy) onClose(); }}>
    <form className="space-y-4" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const fields = new FormData(event.currentTarget);
      setBusy(true);
      try {
        await editActivity(log.id, log.kind, String(fields.get("title")), String(fields.get("detail")));
        onSaved();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Could not save changes.");
        setBusy(false);
      }
    }}>
      {email && <p className="text-sm text-muted">Changes appear in CRM activities and your CRM mailbox. No email will be sent.</p>}
      <label className="block"><span className="label">{email ? "Subject" : "Title"}</span>
        <input className="input" name="title" required autoFocus maxLength={email ? 180 : 140} defaultValue={log.title} /></label>
      <label className="block"><span className="label">{email ? "Message" : "Details"}</span>
        <textarea className="textarea min-h-48" name="detail" maxLength={email ? 12000 : 1000} defaultValue={log.detail} /></label>
      {error && <p role="alert" className="text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      </div>
    </form>
  </Modal>;
}
