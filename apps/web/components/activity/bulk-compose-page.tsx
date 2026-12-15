"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Send, Sparkles } from "lucide-react";
import type { BulkMailCampaign, BulkMailDraft, BulkMailRecipient, MailSignature } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { askCrmAssistant, bulkMailRecipients, listBulkMail, listMailSignatures, queueBulkMail, saveBulkMail } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { localDay } from "@/lib/tasks";
import { formatOptionalDateTime } from "@/lib/utils";

const maxRecipients = 96;
const mergeTags = ["{{first_name}}", "{{company}}", "{{sender_name}}"];
const statusLabels: Record<BulkMailCampaign["status"], string> = {
  draft: "Draft", queued: "Queued", sending: "Sending", finished: "Finished", attention: "Needs attention",
};
type RecipientMode = "recent" | "all" | "custom";

function localDateTime(value: string) {
  const date = new Date(value);
  const time = [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, "0")).join(":");
  return `${localDay(date)}T${time}`;
}

export function BulkComposePage({ title = "Bulk Compose", embedded = false }: { title?: string; embedded?: boolean }) {
  const { user } = useCrm();
  const [records, setRecords] = useState<BulkMailRecipient[]>();
  const [signatures, setSignatures] = useState<MailSignature[]>([]);
  const [signatureId, setSignatureId] = useState<string | null>();
  const [campaigns, setCampaigns] = useState<BulkMailCampaign[]>([]);
  const [available, setAvailable] = useState(false);
  const [trackingAvailable, setTrackingAvailable] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [attempt, retry] = useState(0);
  const [mode, setMode] = useState<RecipientMode>("recent");
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [personalize, setPersonalize] = useState(true);
  const [trackEngagement, setTrackEngagement] = useState(false);
  const [alternate, setAlternate] = useState(false);
  const [subjectB, setSubjectB] = useState("");
  const [schedule, setSchedule] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [draftId, setDraftId] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const running = useRef(false);
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    Promise.all([bulkMailRecipients(), listBulkMail(), listMailSignatures()]).then(
      ([recipients, result, savedSignatures]) => {
        if (!active) return;
        setRecords(recipients);
        setSignatures(savedSignatures);
        setCampaigns(result.campaigns);
        setAvailable(result.deliveryAvailable);
        setTrackingAvailable(result.trackingAvailable);
      },
      (caught: Error) => { if (active) setLoadError(caught.message); },
    );
    return () => { active = false; };
  }, [user?.id, attempt]);

  const activeDelivery = campaigns.some(({ status }) => status === "queued" || status === "sending");
  useEffect(() => {
    if (!activeDelivery || busy) return;
    let active = true;
    const interval = window.setInterval(() => {
      listBulkMail().then(
        ({ campaigns, deliveryAvailable, trackingAvailable }) => { if (active && !running.current) { setCampaigns(campaigns); setAvailable(deliveryAvailable); setTrackingAvailable(trackingAvailable); } },
        () => {},
      );
    }, 5000);
    return () => { active = false; window.clearInterval(interval); };
  }, [activeDelivery, busy]);

  const chosenSignatureId = signatureId === undefined ? signatures.find(({ isDefault }) => isDefault)?.id ?? null : signatureId;
  const recent = (records ?? []).filter(({ segment }) => segment === "recent-lead");
  const segment = mode === "recent" ? recent : records ?? [];
  const keys = mode === "custom" ? selected : segment.slice(0, maxRecipients).map(({ key }) => key);
  const allowed = new Set((records ?? []).map(({ key }) => key));
  const unavailable = keys.filter((key) => !allowed.has(key)).length;
  const canSend = !!records && available && (!trackEngagement || trackingAvailable) && !!keys.length && !unavailable && !!subject.trim() && !!body.trim() && !busy;
  const matching = (records ?? []).filter(({ name, address, company }) =>
    [name, address, company].some((value) => value?.toLowerCase().includes(search.toLowerCase())));

  function remember(campaign: BulkMailCampaign) {
    setCampaigns((current) => [campaign, ...current.filter(({ id }) => id !== campaign.id)]);
  }

  function openDraft(draft: BulkMailCampaign) {
    setDraftId(draft.id);
    setSubject(draft.subject);
    setBody(draft.body);
    setPersonalize(draft.personalize);
    setSignatureId(draft.signatureId ?? null);
    setTrackEngagement(draft.trackEngagement ?? false);
    setAlternate(!!draft.subjectB);
    setSubjectB(draft.subjectB ?? "");
    setSchedule(!!draft.scheduledAt);
    setScheduledAt(draft.scheduledAt ? localDateTime(draft.scheduledAt) : "");
    setMode("custom");
    setSelected(draft.recipientKeys);
    setError("");
    setNotice("");
  }

  async function save(send: boolean) {
    if (running.current) return;
    const date = schedule && scheduledAt ? new Date(scheduledAt) : undefined;
    if (!subject.trim()) { setError("Enter a subject."); return; }
    if (alternate && !subjectB.trim()) { setError("Enter your alternate subject."); return; }
    if (schedule && (!date || !Number.isFinite(date.getTime()) || localDateTime(date.toISOString()) !== scheduledAt || (send && date.getTime() <= Date.now()))) {
      setError("Choose a valid future date and time.");
      return;
    }
    running.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const input: BulkMailDraft = { subject, body, personalize, trackEngagement, signatureId: chosenSignatureId, recipientKeys: keys, subjectB: alternate ? subjectB : undefined, scheduledAt: date?.toISOString() };
      const saved = await saveBulkMail(input, draftId);
      remember(saved);
      setDraftId(saved.id);
      if (send) {
        const queued = await queueBulkMail(saved.id);
        remember(queued);
        setDraftId(undefined);
        setSubject("");
        setSignatureId(undefined);
        setBody("");
        setSubjectB("");
        setTrackEngagement(false);
        setAlternate(false);
        setSchedule(false);
        setScheduledAt("");
        setNotice(date ? "Campaign scheduled." : "Campaign queued for delivery.");
      } else setNotice("Draft saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the campaign.");
    } finally {
      running.current = false;
      setBusy(false);
      setConfirm(false);
    }
  }

  async function draftWithAi(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (aiBusy) return;
    const brief = String(new FormData(event.currentTarget).get("brief") ?? "").trim();
    if (!brief) return;
    setAiBusy(true);
    setAiError("");
    try {
      const prompt = `Draft a concise plain-text CRM email body based on this brief. Return only the body, without a subject. Use {{first_name}} if greeting the recipient and {{sender_name}} if signing off. Do not invent claims about the recipient. Brief: ${brief}`;
      const result = await askCrmAssistant(prompt, []);
      if (result.source !== "gemini") throw new Error("AI drafting is currently unavailable.");
      setBody(result.reply.slice(0, 12000));
      setAiOpen(false);
    } catch (caught) {
      setAiError(caught instanceof Error ? caught.message : "Could not generate a draft.");
    } finally {
      setAiBusy(false);
    }
  }

  function insertTag(tag: string) {
    const field = editor.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const text = body.slice(0, start) + tag + body.slice(end);
    if (text.length > 12000) return;
    setBody(text);
    window.requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + tag.length, start + tag.length); });
  }

  return (
    <div className="@container space-y-5">
      {!embedded && <PageHeader eyebrow="Marketing" title={title} description="Send personalized email to up to 96 CRM recipients."
        actions={<>
          <Link href="/activity/email" className="btn-secondary"><ArrowLeft aria-hidden="true" className="size-4" /> Inbox</Link>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setAiError(""); setAiOpen(true); }}><Sparkles aria-hidden="true" className="size-4" /> AI Draft</button>
        </>} />}
      {embedded && <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn-secondary" disabled={busy} onClick={() => { setAiError(""); setAiOpen(true); }}><Sparkles aria-hidden="true" className="size-4" /> AI Draft</button></div>}
      {loadError && <div role="alert" className="card flex items-center justify-between gap-3 p-4 text-sm"><p className="text-clay">{loadError}</p><button type="button" className="btn-secondary" onClick={() => { setLoadError(""); retry(attempt + 1); }}>Retry</button></div>}
      <div className="grid items-start gap-4 @min-[40rem]:grid-cols-[minmax(0,2.05fr)_minmax(16rem,1fr)]">
        <section className="card min-w-0 space-y-4 p-4 sm:p-6" aria-label="Message">
          <label className="grid gap-1.5 text-sm font-semibold">Recipients
            <select className="select" value={mode} disabled={!records || busy} onChange={(event) => setMode(event.target.value as RecipientMode)}>
              <option value="recent">Hot Leads (last 7 days) &middot; {recent.length} eligible</option>
              <option value="all">All eligible contacts and recent leads &middot; {records?.length ?? 0}</option>
              <option value="custom">Choose recipients</option>
            </select>
            <span className="text-xs font-normal text-muted">{records ? `${keys.length} of ${maxRecipients} recipients selected` : "Loading recipients..."}{mode !== "custom" && segment.length > maxRecipients ? " (first 96 in this segment)" : ""}</span>
          </label>
          {mode === "custom" && (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <input className="input" type="search" aria-label="Search recipients" placeholder="Search contacts and recent leads" value={search} onChange={(event) => setSearch(event.target.value)} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-ghost text-xs" disabled={busy || selected.length >= maxRecipients} onClick={() => setSelected((current) => [...new Set([...current, ...matching.map(({ key }) => key)])].slice(0, maxRecipients))}>Select matches</button>
                <button type="button" className="btn-ghost text-xs" disabled={busy || !selected.length} onClick={() => setSelected([])}>Clear selection</button>
              </div>
              <div className="max-h-48 space-y-1 overflow-auto">
                {matching.map(({ key, name, address }) => (
                  <label key={key} className="flex items-center gap-2 px-1 py-1 text-sm">
                    <input type="checkbox" className="size-4 shrink-0 accent-emerald" checked={selected.includes(key)} disabled={busy || (selected.length >= maxRecipients && !selected.includes(key))}
                      onChange={() => setSelected((current) => current.includes(key) ? current.filter((id) => id !== key) : [...current, key].slice(0, maxRecipients))} />
                    <span className="min-w-0 break-words">{name} <span className="text-xs text-muted">{address}</span></span>
                  </label>
                ))}
                {!matching.length && <p className="text-sm text-muted">No eligible recipients match.</p>}
              </div>
              {unavailable > 0 && <p className="text-xs text-clay">{unavailable} saved recipients are no longer eligible. <button type="button" className="underline" onClick={() => setSelected((current) => current.filter((key) => allowed.has(key)))}>Remove unavailable recipients</button></p>}
            </div>
          )}
          <label className="grid gap-1.5 text-sm font-semibold">Subject
            <input className="input" value={subject} maxLength={180} disabled={busy} onChange={(event) => setSubject(event.target.value)} />
          </label>
          {alternate && <label className="grid gap-1.5 text-sm font-semibold">Alternate subject<input className="input" maxLength={180} value={subjectB} disabled={busy} onChange={(event) => setSubjectB(event.target.value)} /></label>}
          <div className="overflow-hidden rounded-xl border border-line focus-within:ring-1 focus-within:ring-emerald">
            <div className="flex flex-wrap items-center gap-1 border-b border-line bg-paper/70 p-2">
              <label htmlFor="bulk-message" className="mr-auto px-1 text-sm font-semibold">Message</label>
              {personalize && mergeTags.map((tag) => <button type="button" key={tag} className="btn-ghost px-2 text-xs" disabled={busy} onClick={() => insertTag(tag)}>{tag}</button>)}
            </div>
            <textarea id="bulk-message" ref={editor} rows={12} maxLength={12000} disabled={busy} className="block min-h-64 w-full resize-y p-4 text-sm leading-relaxed outline-none" value={body} onChange={(event) => setBody(event.target.value)} />
          </div>
        </section>
        <aside className="min-w-0 space-y-3">
          <section className="card" aria-label="Send options">
            <h2 className="section-title border-b border-line px-4 py-3">Send Options</h2>
            <fieldset className="space-y-3 p-4 text-sm" disabled={busy}>
              <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-emerald" checked={trackEngagement} disabled={!trackingAvailable && !trackEngagement} onChange={(event) => setTrackEngagement(event.target.checked)} /> Track opens and clicks</label>
              {!trackingAvailable && <p className="text-xs text-muted">A public HTTPS tracking URL is needed to enable tracking.</p>}
              <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-emerald" checked={personalize} onChange={(event) => setPersonalize(event.target.checked)} /> Personalize with merge tags</label>
              <label className="grid gap-1 text-xs text-muted">Signature
                <select className="select" value={chosenSignatureId ?? ""} onChange={(event) => setSignatureId(event.target.value || null)}>
                  <option value="">No signature</option>
                  {signatures.map(({ id, name, isDefault }) => <option key={id} value={id}>{name}{isDefault ? " (default)" : ""}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-emerald" checked={schedule} onChange={(event) => setSchedule(event.target.checked)} /> Schedule send</label>
              {schedule && <label className="grid gap-1 text-xs text-muted">Send time (device time zone)<input type="datetime-local" className="input" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></label>}
              <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-emerald" checked={alternate} onChange={(event) => setAlternate(event.target.checked)} /> Split delivery between two subjects</label>
            </fieldset>
          </section>
          {records && !available && <p className="rounded-xl border border-line bg-paper px-3 py-2 text-xs text-muted">SMTP delivery is not configured. You can save drafts now.</p>}
          <button type="button" className="btn-primary w-full justify-center" disabled={!canSend} onClick={() => setConfirm(true)}>
            <Send aria-hidden="true" className="size-4" /> {schedule ? "Schedule for" : "Send to"} {keys.length} {keys.length === 1 ? "recipient" : "recipients"}
          </button>
          <button type="button" className="btn-secondary w-full justify-center" disabled={busy || !records || !subject.trim()} onClick={() => void save(false)}>{busy ? "Saving..." : "Save Draft"}</button>
          {error && <p role="alert" className="text-sm text-clay">{error}</p>}
          {notice && <p role="status" className="text-sm text-forest">{notice}</p>}
          {campaigns.length > 0 && <section className="card">
            <h2 className="section-title border-b border-line px-4 py-3">Campaigns</h2>
            <ul className="max-h-56 divide-y divide-line overflow-auto" aria-live="polite">
              {campaigns.map((campaign) => <li key={campaign.id} className="space-y-1 px-4 py-3 text-sm">
                {campaign.status === "draft" ? <button type="button" className="break-words text-left font-semibold text-forest hover:underline" disabled={busy} onClick={() => openDraft(campaign)}>{campaign.subject}</button>
                  : <p className="break-words font-semibold">{campaign.subject}</p>}
                <p className="text-xs text-muted">{statusLabels[campaign.status]}{campaign.scheduledAt && campaign.status === "queued" ? ` at ${formatOptionalDateTime(campaign.scheduledAt)}` : ""}
                  {campaign.status !== "draft" && ` / ${campaign.sent} sent, ${campaign.failed} failed, ${campaign.skipped} skipped`}
                </p>
              </li>)}
            </ul>
          </section>}
        </aside>
      </div>
      {confirm && <Modal open title={schedule ? "Schedule campaign?" : "Send campaign?"} onClose={() => { if (!busy) setConfirm(false); }} size="sm">
        <p className="text-sm text-ink-soft">Each of the {keys.length} recipients will receive a separate email.</p>
        {error && <p role="alert" className="mt-3 text-sm text-clay">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void save(true)}>{busy ? "Queuing..." : schedule ? "Schedule send" : "Confirm send"}</button>
        </div>
      </Modal>}
      {aiOpen && <Modal open title="AI Draft" onClose={() => { if (!aiBusy) setAiOpen(false); }}>
        <form className="space-y-3" onSubmit={draftWithAi}>
          <label className="grid gap-1 text-sm">What should the email say?<textarea name="brief" className="textarea" required maxLength={1400} disabled={aiBusy} rows={4} /></label>
          {body && <p className="text-xs text-muted">The generated draft will replace the current message body.</p>}
          {aiError && <p role="alert" className="text-sm text-clay">{aiError}</p>}
          <button type="submit" className="btn-primary" disabled={aiBusy}>{aiBusy ? "Drafting..." : "Generate draft"}</button>
        </form>
      </Modal>}
    </div>
  );
}
