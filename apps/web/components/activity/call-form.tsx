"use client";

import { useState, type FormEvent } from "react";
import type { CallDirection, CallOutcome, SalesActivityEntry } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { saveCall } from "@/lib/api";
import { callDuration, callOutcome, callOutcomeLabels } from "@/lib/calls";
import { useCrm } from "@/lib/crm-store";
import { activityTimestamp } from "@/lib/sales-activity";
import { localDay } from "@/lib/tasks";

function dateTimeField(date: Date) {
  const time = [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, "0")).join(":");
  return `${localDay(date)}T${time}`;
}

export function CallForm({ entry, onSaved, onClose }: {
  entry?: SalesActivityEntry;
  onSaved: (entry: SalesActivityEntry) => void;
  onClose: () => void;
}) {
  const { state } = useCrm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<CallOutcome>(entry ? callOutcome(entry) : "connected");
  const [when, setWhen] = useState(() => dateTimeField(entry ? new Date(activityTimestamp(entry)) : new Date()));
  const [contactId, setContactId] = useState(entry?.link?.kind === "contact" ? entry.link.id : "");
  const [contact, setContact] = useState(entry?.call?.contactName ?? (entry?.link?.kind === "contact" ? entry.link.name : entry?.title) ?? "");
  const [company, setCompany] = useState(entry?.call?.company ?? (entry?.link?.kind === "company" ? entry.link.name : ""));
  const scheduled = outcome === "scheduled";
  const originalContact = entry?.link?.kind === "contact" ? entry.link : undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const field = (key: string) => String(fields.get(key) ?? "").trim();
    const time = new Date(when);
    if (!contact.trim()) { setError("Enter a contact name."); return; }
    if (!Number.isFinite(time.getTime()) || dateTimeField(time) !== when) { setError("Choose a valid date and time in your time zone."); return; }
    const duration = field("duration");
    const [minutes, seconds] = duration.split(":").map(Number);
    const total = duration ? minutes * 60 + seconds : undefined;
    if (!scheduled && total !== undefined && (!/^\d{1,4}:[0-5]\d$/.test(duration) || total > 86400)) {
      setError("Enter a duration in minutes:seconds, up to 24 hours.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onSaved(await saveCall({
        contactName: contact.trim(),
        contactId: contactId || (originalContact ? null : undefined),
        company: company.trim() || undefined,
        when: time.toISOString(),
        direction: field("direction") as CallDirection,
        outcome,
        durationSeconds: scheduled ? undefined : total,
        recordingUrl: scheduled ? undefined : field("recording") || undefined,
        notes: field("notes") || undefined,
      }, entry?.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the call.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={entry ? "Edit call" : "New Call"} onClose={() => { if (!busy) onClose(); }}>
      <form className="space-y-4" onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-3">
          <label className="grid gap-1 text-sm font-medium">Link to a CRM contact (optional)
            <select className="select" value={contactId} onChange={(event) => {
              const id = event.target.value;
              setContactId(id);
              const match = state.customers.find((customer) => customer.id === id);
              if (match) { setContact(match.name); setCompany(match.company ?? ""); }
            }}>
              <option value="">No linked contact</option>
              {originalContact && !state.customers.some(({ id }) => id === originalContact.id) && <option value={originalContact.id}>{originalContact.name}</option>}
              {state.customers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium">Contact name<input className="input" maxLength={140} required value={contact} onChange={(event) => setContact(event.target.value)} /></label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Company<input className="input" maxLength={160} value={company} onChange={(event) => setCompany(event.target.value)} /></label>
            <label className="grid gap-1 text-sm font-medium">Direction
              <select name="direction" className="select" defaultValue={entry?.call?.direction ?? "outbound"}>
                <option value="outbound">Outbound</option><option value="inbound">Inbound</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">Outcome
              <select className="select" value={outcome} onChange={(event) => {
                const value = event.target.value as CallOutcome;
                setOutcome(value);
                if (!entry && value === "scheduled" && new Date(when).getTime() <= Date.now()) setWhen(dateTimeField(new Date(Date.now() + 15 * 60000)));
              }}>
                {Object.entries(callOutcomeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          <label className="grid gap-1 text-sm font-medium">Date and time
            <input className="input" type="datetime-local" required value={when} onChange={(event) => setWhen(event.target.value)} />
            <span className="text-xs font-normal text-muted">Uses your device time zone.</span>
          </label>
          <div hidden={scheduled} className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium">Duration<input className="input" name="duration" disabled={scheduled} placeholder="8:42" defaultValue={entry?.call?.durationSeconds !== undefined ? callDuration(entry.call.durationSeconds) : ""} /></label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Recording link<input className="input" name="recording" disabled={scheduled} type="url" maxLength={2000} placeholder="https://" defaultValue={entry?.call?.recordingUrl} /></label>
          </div>
          <label className="grid gap-1 text-sm font-medium">Notes<textarea className="textarea" name="notes" defaultValue={entry?.detail} rows={2} maxLength={1000} /></label>
        </fieldset>
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Saving..." : entry ? "Save changes" : scheduled ? "Schedule call" : "Log call"}</button>
        </div>
      </form>
    </Modal>
  );
}
