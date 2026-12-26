import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, CirclePlay } from "lucide-react";
import { brand } from "@herbal/config";
import type { CallDetails, CallOutcome, TaskLink } from "@herbal/types";
import { callDuration, callOutcomeLabels } from "@/lib/calls";
import { taskRecordHref } from "@/lib/tasks";
import { EditableContent } from "./edit-activity";

type CallRow = {
  subject: string; detail?: string; date: string; ownerName: string;
  call?: CallDetails; callResult?: CallOutcome; link?: TaskLink | null;
  edit?: () => void; remove?: () => void;
};

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: brand.timezone, timeZoneName: "shortOffset",
});

export function CallCard({ row, collapsed }: { row: CallRow; collapsed: boolean }) {
  const [override, setOverride] = useState<boolean>();
  const [previous, setPrevious] = useState(collapsed);
  if (previous !== collapsed) {
    setPrevious(collapsed);
    setOverride(undefined);
  }
  const expanded = override ?? !collapsed;
  const { call, link, edit, remove } = row;
  const name = call?.contactName || (link?.kind === "contact" ? link.name : row.subject);
  const date = timestamp.format(new Date(row.date));
  const outcome = call?.outcome ?? row.callResult ?? "other";
  const direction = call?.direction === "inbound" ? "Inbound" : call?.direction === "outbound" ? "Outbound" : "Not recorded";
  const recording = call?.recordingUrl;
  const association = link && <Link className="font-semibold text-blue-700 hover:underline" href={taskRecordHref(link.kind, link.id)}>{link.name}</Link>;
  return <article className="min-w-0 flex-1 rounded-2xl border border-line bg-surface p-4 text-sm text-ink [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <button type="button" className="flex items-center gap-2 font-bold" aria-expanded={expanded} onClick={() => setOverride(!expanded)}>
        {expanded ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
        {outcome === "scheduled" ? "Scheduled call" : "Logged call"}
      </button>
      {edit && <select aria-label={"Actions for call with " + name} className="ml-auto cursor-pointer bg-transparent font-medium" value=""
        onChange={event => {
          if (event.target.value === "edit") edit();
          if (event.target.value === "delete") remove?.();
        }}>
        <option value="" disabled>Actions</option>
        <option value="edit">Edit</option>
        {remove && <option value="delete">Delete</option>}
      </select>}
      <time className="text-xs text-muted" dateTime={row.date}>{date}</time>
    </div>
    <div className="mt-1 space-y-2 sm:ml-6">
      <p>with {link?.kind === "contact" ? association : <strong>{name}</strong>}</p>
      {expanded && <>
        <EditableContent label="call" onEdit={edit} onDelete={remove}>
          <p className="whitespace-pre-wrap py-2 leading-relaxed">{row.detail || (edit ? "Add call notes" : "No notes")}</p>
        </EditableContent>
        <dl className="grid gap-5 border-y border-line py-5 sm:grid-cols-2 [&_dt]:mb-1 [&_dt]:text-muted [&_dd]:font-semibold">
          <div><dt>Contacted</dt><dd>{name}</dd></div>
          <div><dt>Call outcome</dt><dd>{callOutcomeLabels[outcome]}</dd></div>
          <div><dt>Call direction</dt><dd>{direction}</dd></div>
          <div><dt>Activity date</dt><dd>{date}</dd></div>
          {call?.durationSeconds != null && <div><dt>Duration</dt><dd>{callDuration(call.durationSeconds)}</dd></div>}
          {recording && /^https?:\/\//i.test(recording) && <div><dt>Recording</dt><dd>
            <a className="inline-flex items-center gap-1 text-blue-700" href={recording} target="_blank" rel="noopener noreferrer"><CirclePlay size={16}/>Play recording</a>
          </dd></div>}
        </dl>
        <footer className="flex flex-wrap justify-between gap-2 pt-2 text-xs text-muted">
          <span>Logged by {row.ownerName}</span>
          {(link || call?.company) && <span>Associated with {association ?? call?.company}</span>}
        </footer>
      </>}
    </div>
  </article>;
}
