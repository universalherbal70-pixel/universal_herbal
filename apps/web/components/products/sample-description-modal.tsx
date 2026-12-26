"use client";

import { useState } from "react";
import type { SampleRequest } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { updateSampleDescription, type SampleDescription } from "@/lib/api";
import { sampleDate, sampleErrorText, sampleNumber, sampleWorkflow } from "@/lib/sample-requests";

const sections = [
  ["discussion", "Discussed", "What did the customer request or agree to?"],
  ["samplingNotes", "Sampling", "Record preparation, packaging or delivery details."],
  ["feedback", "Feedback", "How did the product perform for the customer?"],
  ["followUpNotes", "Follow-up", "What should happen next?"],
] as const;

export function SampleDescriptionModal({ item, editable, close, saved }: {
  item: SampleRequest; editable: boolean; close: () => void; saved: (row: SampleRequest) => void;
}) {
  const [section, setSection] = useState(0);
  const [changes, setChanges] = useState<Partial<SampleDescription>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const draft = { ...item, ...changes };
  const [key, label, hint] = sections[section];
  async function save() {
    setBusy(true);
    setError("");
    try {
      saved(await updateSampleDescription(item.id, changes));
    } catch (cause) {
      setError(sampleErrorText(cause));
      setBusy(false);
    }
  }

  return <Modal open size="lg" title={item.productName}
    description={[item.customerName, item.contactPerson, item.productSku, sampleNumber(item.number)].filter(Boolean).join(" / ")}
    onClose={() => { if (!busy) close(); }}
    footer={<div className="flex justify-end gap-2">
      <button type="button" className="btn-secondary" disabled={busy} onClick={close}>Close</button>
      {editable && <button type="button" className="btn-primary" disabled={busy || !Object.keys(changes).length} onClick={save}>
        {busy ? "Saving..." : "Save description"}
      </button>}
    </div>}>
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1 sm:grid-cols-4" role="group" aria-label="Product description">
        {sections.map(([field, name], index) => <button type="button" key={field} aria-pressed={section === index}
          onClick={() => setSection(index)} className="rounded-lg px-2 py-2 text-sm font-semibold text-muted hover:bg-surface aria-pressed:bg-surface aria-pressed:text-forest aria-pressed:shadow-sm">
          {name}{(draft[field]?.trim() || (field === "followUpNotes" && draft.followUpOn)) && <span aria-label="Recorded" className="ml-1 inline-block size-1.5 rounded-full bg-emerald" />}
        </button>)}
      </div>
      {key === "discussion" && !draft.discussion && item.feedback && <p className="text-sm text-muted">Earlier discussion notes may be under Feedback.</p>}
      {key === "samplingNotes" && <dl className="grid grid-cols-2 gap-3 rounded-xl border border-line p-4 text-sm sm:grid-cols-3">
        {Object.entries({ Quantity: item.quantity, Application: item.application, Batch: item.batchNumber,
          Status: sampleWorkflow(item).label, "Sent on": sampleDate(item.dispatchedOn), Tracking: item.trackingNumber }).map(([name, value]) =>
          <div key={name}><dt className="text-xs text-muted">{name}</dt><dd className="break-words font-medium">{value || "Not recorded"}</dd></div>)}
      </dl>}
      {key === "followUpNotes" && <label className="grid gap-1 text-sm font-medium">Follow-up date
        <input type="date" className="input" disabled={busy || !editable} value={draft.followUpOn ?? ""}
          onChange={event => setChanges({ ...changes, followUpOn: event.target.value || null })} />
      </label>}
      <label className="grid gap-2 text-sm font-medium">{label}
        <textarea key={key} rows={5} className="textarea w-full font-normal" maxLength={4000} disabled={busy} readOnly={!editable}
          placeholder={editable ? hint : "No notes recorded"} value={draft[key] ?? ""}
          onChange={event => setChanges({ ...changes, [key]: event.target.value || null })} />
      </label>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
    </div>
  </Modal>;
}
