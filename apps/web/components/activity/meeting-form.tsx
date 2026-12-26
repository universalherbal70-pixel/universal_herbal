"use client";

import { useState, type FormEvent } from "react";
import { meetingOutcomes } from "@/lib/meetings";
import type { MeetingOutcome, SalesActivityEntry } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { saveMeeting } from "@/lib/api";
import { localDay } from "@/lib/tasks";

function localDateTime(date: Date) {
  const time = [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, "0")).join(":");
  return `${localDay(date)}T${time}`;
}

export function MeetingForm({ record, entry, logging = false, onSaved, onClose }: {
  entry?: SalesActivityEntry;
  logging?: boolean;
  record?: { kind: "lead" | "deal" | "company" | "contact"; id: string };
  onSaved: (entry: SalesActivityEntry) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const meeting = entry?.meeting;
  const [defaultStart] = useState(() => entry ? new Date(meeting?.startsAt ?? entry.createdAt) : logging ? new Date() : new Date(Math.ceil((Date.now() + 60000) / 900000) * 900000));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const field = (key: string) => String(fields.get(key) ?? "").trim();
    const start = new Date(field("startsAt"));
    if (!field("title")) { setError("Enter a meeting title."); return; }
    if (!Number.isFinite(start.getTime()) || localDateTime(start) !== field("startsAt")) {
      setError("Choose a valid start date and time in your time zone.");
      return;
    }
    if (!entry && logging && start.getTime() > Date.now()) return setError("Choose a past time to log a meeting.");
    if (!entry && (record?.kind === "company" || record?.kind === "contact") && !logging && start.getTime() <= Date.now()) return setError("Choose a future start time or log a past meeting.");
    setBusy(true);
    setError("");
    try {
      onSaved(await saveMeeting({
        recordKind: record?.kind, recordId: record?.id,
        title: field("title"),
        description: field("description"),
        outcome: (field("outcome") || undefined) as MeetingOutcome | undefined,
        location: field("location") || undefined,
        startsAt: start.toISOString(),
        durationMinutes: Number(field("duration")),
        attendeeCount: field("attendees") ? Number(field("attendees")) : undefined,
        platform: field("platform") || undefined,
        joinUrl: field("joinUrl") || undefined,
        recordingUrl: field("recordingUrl") || undefined,
      }, entry?.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the meeting.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={entry ? "Edit meeting" : logging ? "Log a meeting" : "Schedule meeting"} onClose={() => { if (!busy) onClose(); }}>
      <form className="space-y-4" onSubmit={submit}>
        <fieldset className="grid gap-3" disabled={busy}>
          <label className="grid gap-1 text-sm font-medium">Meeting title<input autoFocus className="input" name="title" defaultValue={entry?.title} required maxLength={140} /></label>
          <label className="grid gap-1 text-sm font-medium">Attendee description
            <textarea className="textarea" name="description" rows={2} maxLength={1000} defaultValue={entry?.detail} />
          </label>
          <label className="grid gap-1 text-sm font-medium">Meeting outcome
            <select className="select" name="outcome" defaultValue={entry ? meeting?.outcome ?? "" : logging ? "completed" : "scheduled"}>
              <option value="">Not recorded</option>
              {Object.entries(meetingOutcomes).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">Start date and time<input className="input" name="startsAt" type="datetime-local" defaultValue={localDateTime(defaultStart)} required />
            <span className="text-xs font-normal text-muted">Uses your device time zone.</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-1 text-sm font-medium">Duration (minutes)<input className="input" name="duration" type="number" min={1} max={1440} step={1} defaultValue={meeting?.durationMinutes ?? 30} required /></label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Attendee count<input className="input" name="attendees" type="number" min={0} max={10000} step={1} defaultValue={meeting?.attendeeCount} /></label>
          </div>
          <label className="grid gap-1 text-sm font-medium">Location type or platform<input className="input" name="platform" placeholder="Zoom, Google Meet, Teams or in person" maxLength={60} defaultValue={meeting?.platform} /></label>
          <label className="grid gap-1 text-sm font-medium">Meeting location<input name="location" className="input" maxLength={250} defaultValue={meeting?.location} placeholder="Office, address or room" /></label>
          <label className="grid gap-1 text-sm font-medium">Join link<input className="input" name="joinUrl" type="url" placeholder="https://" maxLength={2000} defaultValue={meeting?.joinUrl} /></label>
          <label className="grid gap-1 text-sm font-medium">Recording link<input className="input" name="recordingUrl" type="url" placeholder="https://" maxLength={2000} defaultValue={meeting?.recordingUrl} /></label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : entry ? "Save changes" : logging ? "Log a meeting" : "Schedule meeting"}</button>
        </div>
      </form>
    </Modal>
  );
}
