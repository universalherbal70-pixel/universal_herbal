import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { brand } from "@herbal/config";
import type { TaskLink } from "@herbal/types";
import { taskRecordHref } from "@/lib/tasks";
import { NoteText, formattingTools, formatSelection } from "./company-note";
import { EditableContent } from "./edit-activity";

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: brand.timezone, timeZoneName: "shortOffset",
});

type NoteRow = {
  subject: string; detail?: string; date: string; ownerName: string; link?: TaskLink | null;
  saveNote?: (subject: string, detail: string) => Promise<void>; remove?: () => void;
};

export function NoteCard({ row, collapsed }: { row: NoteRow; collapsed: boolean }) {
  const [expanded, setExpanded] = useState(!collapsed);
  const [previous, setPrevious] = useState(collapsed);
  if (previous !== collapsed) {
    setPrevious(collapsed);
    setExpanded(!collapsed);
  }
  const [draft, setDraft] = useState<string>();
  const [title, setTitle] = useState<string>();
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const customTitle = row.subject !== "Note";
  const text = draft ?? row.detail ?? "";
  const subject = title ?? row.subject;
  const dirty = text !== (row.detail ?? "") || subject !== row.subject;
  function openEditor() {
    setPreview(false);
    setExpanded(true);
    requestAnimationFrame(() => editor.current?.focus());
  }
  function reset() {
    setExpanded(false);
    setDraft(undefined);
    setTitle(undefined);
    setError("");
    setPreview(false);
  }
  return <article style={expanded ? undefined : { borderColor: "transparent", boxShadow: "none" }}
    className="min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm text-ink [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <button type="button" aria-expanded={expanded} disabled={busy}
        className="flex min-w-32 flex-1 items-center gap-2 rounded-md border-0 text-left focus:outline-none focus-visible:bg-mint focus-visible:text-forest focus-visible:underline"
        onClick={() => expanded ? setExpanded(false) : openEditor()}>
        {expanded ? <ChevronDown className="size-4 shrink-0"/> : <ChevronRight className="size-4 shrink-0"/>}
        <span className="truncate"><strong>Note</strong> by {row.ownerName}</span>
      </button>
      {expanded && row.saveNote && <select aria-label="Note actions" className="cursor-pointer bg-transparent font-medium"
        value="" disabled={busy} onChange={e => {
          if (e.target.value === "edit") openEditor();
          if (e.target.value === "delete") row.remove?.();
        }}>
        <option value="" disabled>Actions</option>
        <option value="edit">Edit</option>
        {row.remove && <option value="delete">Delete</option>}
      </select>}
      <time dateTime={row.date} className="text-sm text-muted">{timestamp.format(new Date(row.date))}</time>
    </header>
    <div className="ml-6 mt-2">
      {!expanded ? <EditableContent label="note" onEdit={row.saveNote && openEditor} onDelete={row.remove}>
        <p className="truncate">{customTitle && <strong>{row.subject} </strong>}<NoteText text={row.detail ?? ""}/></p>
        {dirty && <span className="text-xs text-muted">Unsaved changes</span>}
      </EditableContent> : <>
        {row.saveNote ? <form onSubmit={async event => {
          event.preventDefault();
          if (!row.saveNote || busy) return;
          if (!subject.trim() || (!customTitle && !text.trim())) return setError("Enter a note before saving.");
          setBusy(true);
          setError("");
          try {
            await row.saveNote(subject.trim(), text.trim());
            reset();
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Could not save the note.");
          } finally { setBusy(false); }
        }}>
          <div className="rounded-md border border-neutral-500 bg-surface shadow-sm focus-within:ring-1 focus-within:ring-neutral-400">
            {customTitle && <input className="w-full border-b border-line px-3 py-2 font-semibold" aria-label="Note title"
              value={subject} onChange={e => setTitle(e.target.value)} maxLength={140} required disabled={busy}/>}
            {preview ? <div className="min-h-36 whitespace-pre-wrap p-3"><NoteText text={text}/></div> :
              <textarea ref={editor} aria-label="Note body" value={text} onChange={e => setDraft(e.target.value)}
                className="block min-h-36 w-full resize-y bg-transparent p-3 text-base leading-relaxed outline-none"
                maxLength={1000} disabled={busy}/>}
            <div className="flex flex-wrap items-center gap-1 px-2 pb-1">
              {formattingTools.map(([label, Icon, mark]) => <button key={label} type="button" title={label} aria-label={label}
                className="rounded p-2 hover:bg-paper disabled:opacity-40" disabled={busy || preview}
                onClick={() => formatSelection(editor.current!, mark, setDraft, setError)}><Icon size={16}/></button>)}
              <button type="button" className="px-2 font-semibold" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
            </div>
          </div>
          {error && <p role="alert" className="mt-2 text-clay">{error}</p>}
          <div className="mt-3 flex items-center gap-4">
            <button disabled={busy} className="rounded-full border border-line px-5 py-2 font-medium hover:bg-paper">{busy ? "Saving…" : "Save"}</button>
            <button type="button" disabled={busy} className="font-semibold text-blue-700" onClick={reset}>Cancel</button>
          </div>
        </form> : <div className="whitespace-pre-wrap py-2">{customTitle && <h3 className="font-semibold">{row.subject}</h3>}<NoteText text={text}/></div>}
        {row.link && <details className="mt-4 text-right">
          <summary className="cursor-pointer font-semibold">1 association</summary>
          <Link className="text-blue-700 hover:underline" href={taskRecordHref(row.link.kind, row.link.id)}>{row.link.name}</Link>
        </details>}
      </>}
    </div>
  </article>;
}
