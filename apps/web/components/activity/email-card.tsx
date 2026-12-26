import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { brand } from "@herbal/config";
import { editActivity } from "@/lib/api";
import { EditableContent, type EditableLog } from "./edit-activity";
import { NoteText, formattingTools, formatSelection } from "./company-note";

type EmailRow = {
  subject: string; detail?: string; date: string; ownerName: string;
  address?: string; relatedName?: string; mailStatus?: string; href?: string;
  email?: EditableLog; edit?: () => void; remove?: () => void;
  onEmailSaved?: (subject: string, body: string) => void;
};

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: brand.timezone, timeZoneName: "shortOffset",
});

export function EmailCard({ row, collapsed }: { row: EmailRow; collapsed: boolean }) {
  const [toggle, setToggle] = useState<boolean>();
  const [lastCollapsed, setLastCollapsed] = useState(collapsed);
  if (lastCollapsed !== collapsed) {
    setLastCollapsed(collapsed);
    setToggle(undefined);
  }
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const expanded = editing || (toggle ?? !collapsed);
  const { email, onEmailSaved } = row;
  const date = timestamp.format(new Date(row.date));
  const draft = row.mailStatus === "Draft" || row.mailStatus === "Scheduled";
  const heading = draft ? row.mailStatus + " email" : row.mailStatus === "Received" ? "Received email" : "Logged email";
  function startEdit() {
    if (!email || !onEmailSaved) return row.edit?.();
    setBody(email.detail);
    setError("");
    setPreview(false);
    setToggle(true);
    setEditing(true);
  }
  return <article className="min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm text-ink [overflow-wrap:anywhere]">
    <div className="flex items-start gap-2">
      <button type="button" className="mt-0.5" disabled={editing} aria-expanded={expanded}
        aria-label={expanded ? "Collapse email" : "Expand email"} onClick={() => setToggle(!expanded)}>
        {expanded ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h3 className="min-w-32 flex-1 truncate" title={row.ownerName}>
            <strong>{heading}</strong> by {row.ownerName}
          </h3>
          {row.edit && <select aria-label={"Actions for " + row.subject} value="" disabled={busy}
            className="cursor-pointer bg-transparent font-medium" onChange={event => {
              if (event.target.value === "edit") startEdit();
              if (event.target.value === "delete") row.remove?.();
            }}>
            <option value="" disabled>Actions</option>
            <option value="edit" disabled={editing}>Edit</option>
            {row.remove && <option value="delete">Delete</option>}
          </select>}
          <time className="text-xs text-muted" dateTime={row.date}>{date}</time>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
          {row.relatedName && <span>with {row.relatedName}</span>}
          {!editing && (row.href ? <Link className="font-medium text-blue-700 hover:underline" href={row.href}>{row.subject}</Link>
            : <span className="font-medium">{row.subject}</span>)}
        </div>
      </div>
    </div>
    {expanded && <div className="mt-2 sm:ml-6">
      {editing && email && onEmailSaved ? <form onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        const subject = String(new FormData(event.currentTarget).get("subject")).trim();
        if (!subject) return setError("Enter a subject.");
        setBusy(true);
        setError("");
        try {
          await editActivity(email.id, "email", subject, body.trim());
          onEmailSaved(subject, body.trim());
          setEditing(false);
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : "Could not save the email.");
        } finally { setBusy(false); }
      }}>
        <div className="rounded-md border border-neutral-500 bg-surface focus-within:ring-1 focus-within:ring-neutral-400">
          <input aria-label="Email subject" name="subject" className="w-full border-b border-line px-3 py-2 font-semibold outline-none"
            defaultValue={email.title} maxLength={180} required disabled={busy} />
          {preview ? <div className="min-h-32 whitespace-pre-wrap p-3"><NoteText text={body}/></div> :
            <textarea aria-label="Email body" ref={editor} className="block min-h-32 w-full resize-y p-3 text-base leading-relaxed outline-none"
              autoFocus rows={Math.min(14, Math.max(4, body.split("\n").length + 1))} value={body} onChange={e => setBody(e.target.value)}
              maxLength={12000} disabled={busy} />}
          <div className="flex flex-wrap items-center gap-1 px-2 pb-1">
            {formattingTools.map(([label, Icon, mark]) => <button key={label} type="button" aria-label={label} title={label}
              className="rounded p-2 hover:bg-paper disabled:opacity-40" disabled={busy || preview}
              onClick={() => formatSelection(editor.current!, mark, setBody, setError)}><Icon size={16}/></button>)}
            <button type="button" className="px-2 font-semibold" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
          </div>
        </div>
        {error && <p role="alert" className="mt-2 text-clay">{error}</p>}
        <div className="my-2 flex flex-wrap items-center gap-3">
          <button disabled={busy} className="rounded-full border border-line px-5 py-2 font-medium hover:bg-paper">{busy ? "Saving…" : "Save"}</button>
          <button type="button" disabled={busy} className="font-semibold text-blue-700" onClick={() => setEditing(false)}>Cancel</button>
          <span className="text-xs text-muted">Updates the CRM copy only. No email will be sent.</span>
        </div>
      </form> : <EditableContent label="email" onEdit={row.edit && startEdit} onDelete={row.remove}>
        <p className="whitespace-pre-wrap py-2 leading-relaxed">
          {draft ? row.detail || "No message body" : <NoteText text={row.detail || "No message body"} />}
        </p>
      </EditableContent>}
      <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2 border-y border-line py-4">
        <div><dt className="mb-1 text-muted">{row.mailStatus === "Received" ? "From" : "Contacted"}</dt>
          <dd className="font-medium">{row.address || row.relatedName || "No contact recorded"}</dd></div>
        <div><dt className="mb-1 text-muted">Activity date</dt><dd>{date}</dd></div>
      </dl>
      <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs">
        {row.href ? <Link href={row.href} className="font-semibold text-blue-700 hover:underline">{row.mailStatus}</Link> : <span>{row.mailStatus || "Logged"}</span>}
        {row.relatedName && <span>Associated with <strong>{row.relatedName}</strong></span>}
      </footer>
    </div>}
  </article>;
}
