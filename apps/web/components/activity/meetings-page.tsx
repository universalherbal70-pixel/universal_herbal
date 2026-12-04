"use client";

import { useEffect, useState } from "react";
import { CalendarDays, CirclePlay, Pencil, Plus, Video } from "lucide-react";
import type { SalesActivityEntry } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { listMeetings } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { formatOptionalDateTime } from "@/lib/utils";
import { MeetingForm } from "./meeting-form";

function startOfMeeting(entry: SalesActivityEntry) {
  return entry.meeting?.startsAt ?? entry.createdAt;
}

function isUpcoming(entry: SalesActivityEntry, now: number) {
  return !!entry.meeting && Date.parse(entry.meeting.startsAt) + entry.meeting.durationMinutes * 60000 > now;
}

export function MeetingsPage() {
  const { user } = useCrm();
  const { toast } = useToast();
  const [meetings, setMeetings] = useState<SalesActivityEntry[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<{ entry?: SalesActivityEntry }>();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    listMeetings().then(
      (data) => { if (active) setMeetings(data); },
      (caught: Error) => { if (active) setError(caught.message); },
    );
    return () => { active = false; };
  }, [user?.id, attempt]);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);

  const upcoming = (meetings ?? []).filter((entry) => isUpcoming(entry, now)).sort((a, b) => startOfMeeting(a).localeCompare(startOfMeeting(b)));
  const past = (meetings ?? []).filter((entry) => !isUpcoming(entry, now)).sort((a, b) => startOfMeeting(b).localeCompare(startOfMeeting(a)));

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Activity / Meetings" title="Meetings" description="Past and upcoming meetings."
        actions={<button type="button" className="btn-primary" disabled={!user || !meetings} onClick={() => setForm({})}><Plus aria-hidden="true" className="size-4" /> Schedule</button>}
      />
      {error ? (
        <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <p className="text-clay">{error}</p>
          <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Retry</button>
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <MeetingPanel upcoming meetings={meetings ? upcoming : undefined} onEdit={(entry) => setForm({ entry })} />
          <MeetingPanel meetings={meetings ? past : undefined} onEdit={(entry) => setForm({ entry })} />
        </div>
      )}
      {form && <MeetingForm entry={form.entry} onClose={() => setForm(undefined)} onSaved={(entry) => {
        setMeetings((current) => [...(current ?? []).filter(({ id }) => id !== entry.id), entry]);
        toast({ title: form.entry ? "Meeting updated" : "Meeting scheduled" });
        setForm(undefined);
      }} />}
    </div>
  );
}

function MeetingPanel({ upcoming = false, meetings, onEdit }: {
  upcoming?: boolean;
  meetings?: SalesActivityEntry[];
  onEdit: (entry: SalesActivityEntry) => void;
}) {
  const pagination = usePagination(meetings ?? []);
  const title = upcoming ? "Upcoming" : "Past & Recordings";
  const Icon = upcoming ? Video : CirclePlay;

  return (
    <section className="card" aria-label={title}>
      <header className="border-b border-line px-5 py-4"><h2 className="section-title">{title}</h2></header>
      {!meetings ? (
        <p className="px-5 py-4 text-sm text-muted" role="status">Loading meetings...</p>
      ) : !meetings.length ? (
        <div className="p-4"><EmptyState title={upcoming ? "No upcoming meetings" : "No past meetings"} icon={<CalendarDays aria-hidden="true" className="size-5" />} /></div>
      ) : (
        <>
          <ul className="divide-y divide-line px-4 sm:px-5">
            {pagination.items.map((entry) => {
              const meeting = entry.meeting;
              const start = startOfMeeting(entry);
              const href = upcoming ? meeting?.joinUrl : meeting?.recordingUrl;
              const details = [
                !upcoming && meeting ? `${meeting.durationMinutes} min` : undefined,
                meeting?.attendeeCount != null ? `${meeting.attendeeCount} ${meeting.attendeeCount === 1 ? "attendee" : "attendees"}` : undefined,
                meeting?.platform,
              ].filter(Boolean);
              return (
                <li key={entry.id} className="flex items-start gap-3 py-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint/65 text-forest"><Icon aria-hidden="true" className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => onEdit(entry)} className="break-words text-left text-sm font-semibold text-ink hover:text-forest hover:underline focus-visible:outline-emerald">{entry.title}</button>
                    <p className="mt-0.5 break-words text-xs text-muted">
                      <time dateTime={start}>{formatOptionalDateTime(start)}</time>
                      {details.map((detail) => <span key={detail}> &middot; {detail}</span>)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {href && <a href={href} target="_blank" rel="noopener noreferrer" className="btn-secondary px-2.5 text-xs">
                      {!upcoming && <CirclePlay aria-hidden="true" className="size-3.5" />} {upcoming ? "Join" : "Play"}
                    </a>}
                    <button type="button" onClick={() => onEdit(entry)} className="icon-btn size-8" aria-label={`Edit ${entry.title}`} title="Edit meeting"><Pencil aria-hidden="true" className="size-3.5" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination label={`${title} meeting pages`} {...pagination} />
        </>
      )}
    </section>
  );
}
