"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { MailMessage, MailSignature, SaveMailInput } from "@herbal/types";
import { Send, Clock3 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { listMailSignatures, saveMail } from "@/lib/api";
import { localDay } from "@/lib/tasks";

function localDateTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  const clock = [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
  return `${localDay(date)}T${clock}`;
}

export function ComposeMail({ companyId, recipient, inline = false, draft, quotation, received = false, onClose, onSaved }: {
  quotation?: Pick<MailMessage, "subject" | "body" | "quoteId" | "quoteTotal">;
  companyId?: string;
  recipient?: string;
  inline?: boolean;
  draft?: MailMessage;
  received?: boolean;
  onClose: () => void;
  onSaved: (message: MailMessage) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [showSchedule, setShowSchedule] = useState(draft?.folder === "scheduled");
  const [error, setError] = useState("");
  const [signatures, setSignatures] = useState<MailSignature[]>([]);
  const [signatureId, setSignatureId] = useState<string>();

  useEffect(() => {
    if (received) return;
    let current = true;
    listMailSignatures().then(
      (items) => { if (current) setSignatures(items); },
      () => {},
    );
    return () => { current = false; };
  }, [received]);

  const chosenSignatureId = signatureId ?? (draft ? "" : signatures.find(({ isDefault }) => isDefault)?.id ?? "");
  const signature = signatures.find(({ id }) => id === chosenSignatureId);
  const signatureText = signature ? [
    signature.body,
    signature.linkUrl && (signature.linkLabel ? `${signature.linkLabel}: ${signature.linkUrl}` : signature.linkUrl),
  ].filter(Boolean).join("\n") : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    const action = button instanceof HTMLButtonElement ? button.value : received ? "log-received" : "draft";
    const fields = new FormData(event.currentTarget);
    const field = (key: string) => String(fields.get(key) ?? "").trim();
    const subject = field("subject");
    const address = field("address");
    const message = field("body");
    const body = !received && signatureText && !message.endsWith(signatureText)
      ? [message, signatureText].filter(Boolean).join("\n\n") : message;
    if (body.length > 12000) { setError("The message and signature must total at most 12,000 characters."); return; }
    if (!subject) { setError("Enter a subject."); return; }
    if (action === "send" && !message) { setError("Enter a message."); return; }
    if (action === "schedule" && !field("scheduledAt")) {
      setError("Choose a planned date and time.");
      return;
    }
    const planned = action === "schedule" ? new Date(field("scheduledAt")) : null;
    if (planned && (!Number.isFinite(planned.getTime()) || localDateTime(planned.toISOString()) !== field("scheduledAt"))) {
      setError("Choose a valid planned date and time.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onSaved(await saveMail({
        companyId: draft?.companyId ?? companyId,
        quoteId: quotation?.quoteId ?? draft?.quoteId,
        quoteTotal: quotation?.quoteTotal ?? draft?.quoteTotal,
        address, subject, body,
        senderName: received ? field("senderName") || undefined : undefined,
        action: action as SaveMailInput["action"],
        scheduledAt: planned?.toISOString(),
      }, draft?.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the email.");
    } finally {
      setBusy(false);
    }
  }

  const form = (
      <form className={inline ? "card space-y-5 p-5 sm:p-7" : "space-y-4"} onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-3">
          <label className="grid gap-1 text-sm font-medium">{received ? "From" : "To"}
            <input autoFocus placeholder="recipient@example.com" name="address" type="email" className="input" required maxLength={254} defaultValue={draft?.address ?? recipient} />
          </label>
          {received && <label className="grid gap-1 text-sm font-medium">Sender name<input className="input" name="senderName" maxLength={140} /></label>}
          {(quotation || draft?.quoteId) && <p className="text-sm text-muted">
            Sending marks the quotation as sent. For open deals, a positive INR total updates the deal value in whole rupees.
          </p>}
          <label className="grid gap-1 text-sm font-medium">Subject<input className="input" placeholder="What is this email about?" name="subject" required maxLength={180} defaultValue={draft?.subject ?? quotation?.subject} /></label>
          <label className="grid gap-1 text-sm font-medium">Message<textarea className="textarea" name="body" placeholder="Write your message..." rows={inline ? 11 : 6} maxLength={12000} defaultValue={draft?.body ?? quotation?.body} /></label>
          {!received && signatures.length > 0 && (
            <label className="grid gap-1 text-sm font-medium">Signature
              <select className="select" value={chosenSignatureId} onChange={(event) => setSignatureId(event.target.value)}>
                <option value="">No signature</option>
                {signatures.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          )}
          {!received && (
            <div className="space-y-2">
              <button type="button" className="btn-ghost text-xs" aria-expanded={showSchedule} onClick={() => setShowSchedule(!showSchedule)}>
                <Clock3 className="size-4" /> {showSchedule ? "Hide planned time" : "Plan for later"}
              </button>
              {showSchedule && <label className="grid gap-1 text-sm font-medium">Planned date and time
                <input type="datetime-local" name="scheduledAt" className="input" defaultValue={localDateTime(draft?.scheduledAt)} />
                <span className="text-xs font-normal text-muted">Saves the draft in Scheduled for you to send later.</span>
              </label>}
            </div>
          )}
        </fieldset>
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>Cancel</button>
          {received ? <button type="submit" value="log-received" className="btn-primary" disabled={busy}>Save to Inbox</button> : <>
            <button type="submit" value="draft" className="btn-secondary" disabled={busy}>Save draft</button>
            {showSchedule && <button type="submit" value="schedule" className="btn-secondary" disabled={busy}>Save planned draft</button>}
            <button type="submit" value="send" className="btn-primary" disabled={busy}><Send className="size-4" />{busy ? "Working..." : "Send email"}</button>
          </>}
        </div>
      </form>
  );
  return inline ? form : (
    <Modal open title={received ? "Log received email" : "Compose email"} onClose={() => { if (!busy) onClose(); }}>
      {form}
    </Modal>
  );
}
