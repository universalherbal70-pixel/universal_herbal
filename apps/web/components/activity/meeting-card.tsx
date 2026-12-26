import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, MessagesSquare } from "lucide-react";
import { brand } from "@herbal/config";
import type { MeetingComment, MeetingDetails, TaskLink } from "@herbal/types";
import { meetingOutcomes } from "@/lib/meetings";
import { taskRecordHref } from "@/lib/tasks";
import { EditableContent } from "./edit-activity";

type MeetingRow = {
  subject: string; date: string; ownerName: string; detail?: string;
  meeting?: MeetingDetails; meetingComments?: MeetingComment[]; link?: TaskLink | null;
  edit?: () => void; remove?: () => void; addComment?: (text: string) => Promise<void>;
};

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: brand.timezone, timeZoneName: "shortOffset",
});

function duration(minutes?: number) {
  if (!minutes) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && hours + (hours === 1 ? " hour" : " hours"), rest && rest + " min"].filter(Boolean).join(" ");
}

export function MeetingCard({ row, collapsed }: { row: MeetingRow; collapsed: boolean }) {
  const [expanded, setExpanded] = useState(!collapsed);
  const [previous, setPrevious] = useState(collapsed);
  if (previous !== collapsed) {
    setPrevious(collapsed);
    setExpanded(!collapsed);
  }
  const [commenting, setCommenting] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { meeting, link, edit, remove, addComment } = row;
  const count = meeting?.attendeeCount;
  const date = timestamp.format(new Date(row.date));
  const record = link && <Link href={taskRecordHref(link.kind, link.id)} className="font-semibold text-blue-700 hover:underline">{link.name}</Link>;

  return <article className="@container min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm text-ink [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
        className="flex min-w-40 flex-1 items-center gap-2 text-left font-semibold">
        {expanded ? <ChevronDown className="size-4 shrink-0"/> : <ChevronRight className="size-4 shrink-0"/>}
        <span className="truncate" title={row.subject}>Meeting · {row.subject}</span>
      </button>
      {edit && <select aria-label={"Actions for " + row.subject} className="cursor-pointer bg-transparent font-medium" value=""
        onChange={e => {
          if (e.target.value === "edit") edit();
          if (e.target.value === "delete") remove?.();
        }}>
        <option disabled value="">Actions</option>
        <option value="edit">Edit</option>
        {remove && <option value="delete">Delete</option>}
      </select>}
      <time className="text-xs text-muted" dateTime={row.date}>{date}</time>
    </header>
    <div className="mt-1 space-y-2 sm:ml-6">
      {record && <p>with {record}</p>}
      {expanded && <>
        <p>{row.ownerName || "No owner"}</p>
        <p className="text-muted">Attendee description</p>
        <EditableContent label="meeting" onEdit={edit} onDelete={remove}>
          <p className="whitespace-pre-wrap leading-relaxed">{row.detail || "No description"}</p>
        </EditableContent>
        <dl className="grid grid-cols-1 @xs:grid-cols-2 @lg:grid-cols-[1fr_1.5fr_1fr] gap-x-4 gap-y-3 border-y border-line py-4 [&_dt]:mb-1 [&_dt]:text-muted">
          <div><dt>Meeting outcome</dt><dd>{meeting?.outcome ? meetingOutcomes[meeting.outcome] : "—"}</dd></div>
          <div><dt>Meeting start time</dt><dd>{meeting ? date : "—"}</dd></div>
          <div><dt>Attendees</dt><dd className="font-semibold text-blue-700">{count == null ? "—" : count + (count === 1 ? " attendee" : " attendees")}</dd></div>
          <div><dt>Duration</dt><dd>{duration(meeting?.durationMinutes)}</dd></div>
          <div><dt>Location type</dt><dd>{meeting?.platform || (meeting?.joinUrl ? "Online" : "—")}</dd></div>
          <div><dt>Meeting location</dt><dd>{meeting?.location || "—"}</dd></div>
        </dl>
        {meeting && <div className="flex flex-wrap gap-3">
          {([[meeting.joinUrl, "Join meeting"], [meeting.recordingUrl, "Play recording"]] as const).map(([url, label]) =>
            url && /^https?:\/\//i.test(url) && <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-700 hover:underline">{label}</a>)}
        </div>}
        {row.meetingComments?.map((comment, index) => <div key={index} className="rounded-lg bg-paper p-3">
          <strong>{comment.author}</strong> <time className="text-xs text-muted">{timestamp.format(new Date(comment.createdAt))}</time>
          <p className="whitespace-pre-wrap">{comment.text}</p>
        </div>)}
        <footer className="flex flex-wrap items-start justify-between gap-2 pt-2">
          {addComment && <button type="button" className="flex items-center gap-2 hover:underline" aria-expanded={commenting}
            onClick={() => setCommenting(!commenting)}><MessagesSquare size={16}/>Add comment</button>}
          {record && <details className="ml-auto text-right"><summary className="cursor-pointer font-semibold">1 association</summary>{record}</details>}
        </footer>
        {commenting && addComment && <form className="space-y-2" onSubmit={async event => {
          event.preventDefault();
          if (!text.trim() || busy) return;
          setBusy(true);
          setError("");
          try {
            await addComment(text.trim());
            setText("");
            setCommenting(false);
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Could not save comment.");
          } finally { setBusy(false); }
        }}>
          <textarea className="textarea" aria-label="Meeting comment" autoFocus required maxLength={1000} disabled={busy} value={text} onChange={e => setText(e.target.value)} />
          {error && <p role="alert" className="text-clay">{error}</p>}
          <button className="btn-primary" disabled={!text.trim() || busy}>{busy ? "Saving…" : "Save comment"}</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setText(""); setCommenting(false); }}>Cancel</button>
        </form>}
      </>}
    </div>
  </article>;
}
