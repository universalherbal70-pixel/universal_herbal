"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Check, Clock3, Send, UserRound } from "lucide-react";
import { supportStatuses, type SupportCase, type SupportCaseDetail } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { addSupportReply, getSupportCase, listSupportAssignees, updateSupportCase } from "@/lib/api";
import { caseNumber, errorText, initials, priorityLabels, responseSla, statusLabels, SupportChip } from "./support-ui";

const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function SupportCaseView({ id }: { id: string }) {
  const [record, setRecord] = useState<SupportCaseDetail>();
  const [assignees, setAssignees] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [reply, setReply] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getSupportCase(id, controller.signal), listSupportAssignees(controller.signal)]).then(
      ([data, staff]) => {
        if (!controller.signal.aborted) { setRecord(data); setAssignees(staff); setNow(Date.now()); }
      },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [id, attempt]);

  async function mutate(work: () => Promise<SupportCaseDetail>, complete?: () => void) {
    if (busy) return;
    setBusy(true);
    setError("");
    try { setRecord(await work()); complete?.(); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reply.trim()) void mutate(() => addSupportReply(id, reply.trim()), () => setReply(""));
  }

  const back = <Link href="/support/cases" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline">
    <ArrowLeft className="size-4" /> Cases
  </Link>;
  if (!record) return <div className="space-y-4">{back}{error ? <div className="card flex items-center gap-3 p-4">
    <p role="alert" className="text-sm text-clay">{error}</p>
    <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
  </div> : <p role="status" className="text-sm text-muted">Loading ticket...</p>}</div>;

  const sla = responseSla(record, now);
  return <div className="space-y-5">
    {back}
    <PageHeader eyebrow="Ticket details" title={`${caseNumber(record.number)} | ${record.subject}`}
      description={`${priorityLabels[record.priority]} priority / ${statusLabels[record.status]} / ${record.customer}`}
      actions={<>
        {record.status !== "resolved" && <button type="button" className="btn-primary" disabled={busy}
          onClick={() => void mutate(() => updateSupportCase(id, { status: "resolved" }))}><Check className="size-4" /> Resolve</button>}
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setError(""); setAssigning(true); }}><UserRound className="size-4" /> Assign</button>
      </>} />
    {error && !assigning && <p className="card p-4 text-sm text-clay" role="alert">{error}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <section className="card space-y-4 p-4 sm:p-5" aria-label="Conversation">
        <h2 className="section-title">Conversation</h2>
        {record.messages.map((message) => <article key={message.id}
          className={`rounded-xl border border-line p-4 ${message.customer ? "bg-surface" : "bg-mint/40"}`}>
          <header className="flex flex-wrap items-center gap-2">
            <Avatar size="sm" name={message.author} initials={initials(message.author)} />
            <p className="font-semibold text-ink">{message.author}</p>
            <time dateTime={message.createdAt} className="ml-auto text-xs text-muted">{date.format(new Date(message.createdAt))}</time>
          </header>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{message.body}</p>
        </article>)}
        <form className="overflow-hidden rounded-xl border border-line" onSubmit={submitReply}>
          <label htmlFor="ticket-reply" className="block border-b border-line bg-paper px-4 py-2.5 text-xs font-semibold text-muted">Reply</label>
          <textarea id="ticket-reply" className="block w-full bg-surface p-4 text-sm focus-visible:outline-forest" rows={5}
            placeholder="Type your reply..." value={reply} maxLength={10000} onChange={(event) => setReply(event.target.value)} />
          <div className="flex justify-end border-t border-line p-3">
            <button type="submit" className="btn-primary" disabled={busy || !reply.trim()}><Send className="size-4" /> Save reply</button>
          </div>
        </form>
      </section>
      <aside className="space-y-4">
        <section className="card overflow-hidden" aria-labelledby="case-details">
          <h2 id="case-details" className="section-title border-b border-line px-5 py-4">Details</h2>
          <dl className="grid gap-3 px-5 py-4 text-sm">
            <div><dt className="mb-1 text-xs text-muted">Priority</dt><dd><SupportChip value={record.priority} /></dd></div>
            <div><dt className="mb-1 text-xs text-muted"><label htmlFor="case-status">Status</label></dt><dd>
              <select id="case-status" className="select w-full" value={record.status} disabled={busy}
                onChange={(event) => { const status = event.target.value as SupportCase["status"]; void mutate(() => updateSupportCase(id, { status })); }}>
                {supportStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
              </select>
            </dd></div>
            {record.order && <div><dt className="text-xs text-muted">Sales order</dt><dd><Link className="font-semibold text-forest hover:underline" href={`/orders/${record.orderId}`}>{record.order.number}</Link></dd></div>}
            {[["Customer", record.customer], ["Contact", record.contact], ["Channel", record.channel],
              ["Category", record.category], ["Assigned", record.assigneeName ?? "Unassigned"]].map(([label, value]) =>
              <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="break-words text-ink">{value}</dd></div>)}
            <div><dt className="mb-1 text-xs text-muted"><label htmlFor="case-rating">Customer satisfaction</label></dt><dd>
              <select id="case-rating" className="select w-full" value={record.satisfaction ?? ""} disabled={busy}
                onChange={(event) => { const satisfaction = event.target.value ? Number(event.target.value) : null; void mutate(() => updateSupportCase(id, { satisfaction })); }}>
                <option value="">No rating recorded</option>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} / 5</option>)}
              </select>
            </dd></div>
          </dl>
        </section>
        <section className="card overflow-hidden" aria-labelledby="case-sla">
          <h2 id="case-sla" className="section-title border-b border-line px-5 py-4">Response SLA</h2>
          <div className="space-y-2 p-5 text-sm">
            <p className={`flex items-center gap-2 font-semibold ${sla.tone}`}><Clock3 className="size-4" /> {sla.label}</p>
            <p className="text-xs text-muted">Due {date.format(new Date(record.responseDueAt))}</p>
          </div>
        </section>
      </aside>
    </div>
    {assigning && <Modal open title="Assign ticket" onClose={() => { if (!busy) setAssigning(false); }}>
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        const assigneeId = String(new FormData(event.currentTarget).get("assignee") ?? "") || null;
        void mutate(() => updateSupportCase(id, { assigneeId }), () => setAssigning(false));
      }}>
        <label className="block text-xs font-semibold">Assigned to
          <select className="select mt-1 w-full" name="assignee" disabled={busy} defaultValue={record.assigneeId ?? ""}>
            <option value="">Unassigned</option>
            {assignees.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAssigning(false)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>Save assignment</button>
        </div>
      </form>
    </Modal>}
  </div>;
}
