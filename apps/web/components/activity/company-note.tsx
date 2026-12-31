import { useEffect, useRef, useState } from "react";
import { Bold, Check, ChevronDown, ChevronUp, Italic, Link2, List, Maximize2, Minimize2, Strikethrough, Trash2, Underline, X } from "lucide-react";
import type { SalesActivityEntry } from "@herbal/types";
import { logSalesActivity, saveTask } from "@/lib/api";
import { localDay } from "@/lib/tasks";

export function NoteText({ text }: { text: string }) {
  return text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|https?:\/\/[^\s]+)/g).map((part, i) => {
    if (!(i % 2)) return part;
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2,-2)}</strong>;
    if (part.startsWith("__")) return <u key={i}>{part.slice(2,-2)}</u>;
    if (part.startsWith("~~")) return <s key={i}>{part.slice(2,-2)}</s>;
    if (part.startsWith("*")) return <em key={i}>{part.slice(1,-1)}</em>;
    return <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline">{part}</a>;
  });
}

function businessDate(days: number) {
  const date = new Date();
  while (days > 0) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) days--;
  }
  return localDay(date);
}

export function formatSelection(input: HTMLTextAreaElement, mark: string, write: (value: string) => void, setError: (message: string) => void) {
    const body = input.value;
    const start = input.selectionStart, end = input.selectionEnd;
    const selection = body.slice(start, end);
    const insert = mark === "• " ? "• " + selection.replaceAll("\n", "\n• ")
      : mark === "https://" ? selection.match(/^https?:\/\//) ? selection : mark + selection
      : mark + selection + mark;
    const next = body.slice(0,start) + insert + body.slice(end);
    if (next.length > input.maxLength) return setError("Formatting would exceed the character limit.");
    write(next);
    input.focus();
    requestAnimationFrame(() => input.setSelectionRange(start + mark.length, start + mark.length + selection.length));
  }

export const formattingTools = [
  ["Bold", Bold, "**"], ["Italic", Italic, "*"], ["Underline", Underline, "__"],
  ["Strikethrough", Strikethrough, "~~"], ["Bulleted list", List, "• "], ["Link", Link2, "https://"],
] as const;

export function CompanyNote({ record, userId, onClose, onSaved }: {
  record: { kind: "contact" | "company"; id: string; name: string }; userId: string; onClose: () => void;
  onSaved: (entry: SalesActivityEntry) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const key = record.kind + "-note:" + userId + ":" + record.id;
  const [body, setBody] = useState(() => {
    try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
  });
  const [draft, setDraft] = useState(!!body);
  const [small, setSmall] = useState(false);
  const [large, setLarge] = useState(false);
  const [preview, setPreview] = useState(false);
  const [follow, setFollow] = useState(false);
  const [kind, setKind] = useState("To-do");
  const [days, setDays] = useState("3");
  const [date, setDate] = useState(() => businessDate(3));
  const [time, setTime] = useState("08:00");
  const [saved, setSaved] = useState<SalesActivityEntry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    editor.current?.focus();
    return () => node.close();
  }, []);

  function write(value: string) {
    setBody(value);
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      setDraft(!!value);
    } catch { setDraft(false); }
  }
  function close() {
    if (!busy) {
      if (saved) onSaved(saved);
      else onClose();
    }
  }
  async function submit() {
    if (busy || !body.trim()) return;
    setBusy(true);
    setError("");
    const link = { recordKind: record.kind, recordId: record.id };
    let entry = saved;
    try {
      if (!entry) {
        entry = await logSalesActivity({ ...link, kind: "note", title: "Note", detail: body.trim() });
        setSaved(entry);
        try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
        setDraft(false);
      }
      if (follow) await saveTask({
        ...link, title: (kind + " · Follow up with " + record.name).slice(0,120),
        taskType: kind === "Call" ? "call" : kind === "Email" ? "email" : "todo",
        description: body.trim(), assigneeId: userId, status: "todo", priority: "medium",
        dueDate: null, dueAt: new Date(date + "T" + time).toISOString(),
      });
      onSaved(entry);
    } catch (reason) {
      setError((entry ? "Note saved. Follow-up failed. " : "") + (reason instanceof Error ? reason.message : "Please try again."));
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="company-note-heading" onCancel={e => { e.preventDefault(); close(); }}
    className={"fixed inset-auto right-2 bottom-2 m-0 overflow-auto rounded-xl border border-line bg-surface text-ink shadow-2xl backdrop:bg-black/10 sm:right-6 sm:bottom-5 " +
      (large && !small ? "h-[92dvh] w-[95vw]" : "w-[min(45rem,calc(100vw-1rem))] sm:resize")}>
    <form className="flex h-full flex-col divide-y divide-line text-sm" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <header className="flex items-center gap-4 px-5 py-4">
        <button type="button" aria-label={small ? "Restore note" : "Minimize note"} onClick={() => setSmall(!small)}>{small ? <ChevronUp size={20}/> : <ChevronDown size={20}/>}</button>
        <h2 id="company-note-heading" className="mr-auto text-lg font-bold">Note</h2>
        <button type="button" aria-label={large ? "Restore size" : "Expand note"} onClick={() => { setSmall(false); setLarge(!large); }}>{large ? <Minimize2 size={19}/> : <Maximize2 size={19}/>}</button>
        <button type="button" aria-label="Close note" disabled={busy} onClick={close}><X size={21}/></button>
      </header>
      {!small && <>
        <div className="flex items-center gap-3 px-6 py-5 font-medium">For <span className="truncate rounded-lg bg-neutral-100 px-3 py-1 text-neutral-600">{record.name}</span></div>
        <div className="mx-4 mb-3 flex flex-1 flex-col rounded-xl border border-line px-3 pt-3 pb-2 focus-within:border-emerald">
          {preview ? <div className="min-h-36 flex-1 whitespace-pre-wrap break-words text-base"><NoteText text={body}/></div>
            : <textarea ref={editor} aria-label="Note body" placeholder="Write a note…" maxLength={1000} value={body} disabled={busy || !!saved}
              onChange={e => write(e.target.value)} className="min-h-36 w-full flex-1 resize-none bg-transparent text-base outline-none" />}
          <div className="flex flex-wrap items-center gap-1">
            {formattingTools.map(([label, Icon, mark]) => <button type="button" key={label} title={label} aria-label={label} disabled={preview || busy || !!saved}
              className="rounded p-2 hover:bg-paper disabled:opacity-40" onClick={() => formatSelection(editor.current!, mark, write, setError)}><Icon size={16}/></button>)}
            <button type="button" className="px-2 font-semibold" onClick={() => setPreview(!preview)}>{preview ? "Edit" : "Preview"}</button>
            <span className="ml-auto text-xs text-muted">{body.length}/1000</span>
          </div>
        </div>
        <details className="px-6 py-3"><summary className="cursor-pointer font-semibold">Associated with 1 record</summary><p className="mt-2 text-muted">{record.kind === "contact" ? "Contact" : "Company"} &middot; {record.name}</p></details>
        <fieldset disabled={busy} className="flex items-center gap-3 px-6 py-3">
          <input type="checkbox" className="size-5 accent-orange-600" id="note-follow" checked={follow} onChange={e => setFollow(e.target.checked)}/>
          <div className="space-y-1">
            <div>Create a <select aria-label="Follow-up type" className="font-semibold" value={kind} onChange={e => setKind(e.target.value)}><option>To-do</option><option>Call</option><option>Email</option></select> <label htmlFor="note-follow">task to follow up</label></div>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Follow-up date" className="font-semibold" value={days} onChange={e => { setDays(e.target.value); if (e.target.value) setDate(businessDate(Number(e.target.value))); }}>
                {[1,3,5].map(n => <option key={n} value={n}>In {n} business day{n > 1 ? "s" : ""} ({new Date(businessDate(n) + "T12:00").toLocaleDateString("en", { weekday: "long" })})</option>)}
                <option value="">Custom date</option>
              </select>
              {!days && <input type="date" required={follow} aria-label="Custom date" value={date} onChange={e => setDate(e.target.value)} />}
              <input type="time" aria-label="Follow-up time" required={follow} className="rounded-lg border border-ink-soft px-3 py-1" value={time} onChange={e => setTime(e.target.value)}/>
            </div>
          </div>
        </fieldset>
        {error && <p role="alert" className="px-6 py-2 text-clay">{error}</p>}
        <footer className="flex flex-wrap items-center gap-3 px-6 py-5">
          <button disabled={busy || !body.trim()} className="mr-auto rounded-full bg-[#df4100] px-7 py-3 font-bold text-white hover:bg-orange-800 disabled:opacity-60">{busy ? "Saving…" : saved ? follow ? "Retry follow-up" : "Done" : "Create note"}</button>
          {draft && <span className="flex items-center gap-2"><Check className="size-4 text-green-700"/>Draft saved</span>}
          {!draft && body && !saved && <span>Draft unavailable</span>}
          <button type="button" disabled={busy || !!saved} aria-label="Discard draft" onClick={() => { write(""); onClose(); }}><Trash2 size={17}/></button>
        </footer>
      </>}
    </form>
  </dialog>;
}
