"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { supportChannels, supportPriorities, supportStatuses, type SupportCase } from "@herbal/types";
import { RelatedTabs, type RelatedRow } from "@/components/ui/modal";
import { createSupportCase, listBusinessAccounts, listSupportAssignees, listTicketOrders } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { caseNumber, priorityLabels, statusLabels } from "./support-ui";

const control = "mt-1.5 block min-h-[52px] w-full rounded-lg border border-neutral-600 bg-white px-4 py-2.5 font-normal focus:border-blue-600 focus:outline-1 focus:outline-blue-600";
const action = "rounded-full border border-neutral-300 px-6 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const submit = action + " bg-forest text-white disabled:border-transparent disabled:bg-neutral-200 disabled:text-neutral-600";

export function TicketDrawer({ orderIds, orderId, companyId, customer, related, onClose, onCreated }: {
  orderIds?: string[];
  orderId?: string | null;
  companyId?: string | null;
  customer?: string | null;
  related?: RelatedRow[];
  onClose: () => void;
  onCreated: (ticket: SupportCase) => void;
}) {
  const { user } = useCrm();
  const { toast } = useToast();
  const dialog = useRef<HTMLDialogElement>(null);
  const subject = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<{
    orders: Awaited<ReturnType<typeof listTicketOrders>>;
    owners: Awaited<ReturnType<typeof listSupportAssignees>>;
  }>();
  const [existing, setExisting] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const panel = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.showModal();
    subject.current?.focus();
    return () => { panel.close(); document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listTicketOrders(controller.signal), listSupportAssignees(controller.signal), companyId && !orderId ? listBusinessAccounts() : undefined]).then(
      ([rows, owners, accounts]) => {
        if (controller.signal.aborted) return;
        const name = (companyId ? accounts?.data.find(item => item.id === companyId)?.name : customer)?.trim().toLowerCase();
        const orders = rows.filter(row => {
          if (orderId) return row.id === orderId;
          if (!companyId && !customer) return true;
          return !!name && [row.customer.name, row.customer.company].some(value => value?.trim().toLowerCase() === name);
        });
        setOptions({ orders, owners });
      },
      () => { if (!controller.signal.aborted) setFailed(true); },
    );
    return () => controller.abort();
  }, [attempt, orderId, companyId, customer]);

  const orders = options?.orders.filter(order => !orderIds || orderIds.includes(order.id)) ?? [];
  const selected = orders.find(order => order.id === choice) ?? (orders.length === 1 ? orders[0] : undefined);
  const owner = options?.owners.find(row => row.id === user?.id);
  const canSave = ready && !!selected && !busy;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || !selected) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (key: string) => String(data.get(key) ?? "").trim();
    const again = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
    setBusy(true);
    setError("");
    try {
      const saved = await createSupportCase({
        subject: read("subject"), body: read("body"), category: read("category"), orderId: selected.id,
        channel: read("channel") as SupportCase["channel"], priority: read("priority") as SupportCase["priority"],
        status: read("status") as SupportCase["status"], assigneeId: read("assigneeId") || undefined,
      });
      onCreated(saved);
      toast({ title: "Ticket created", description: caseNumber(saved.number), tone: "success" });
      if (again) {
        form.reset();
        const order = form.elements.namedItem("orderId");
        if (order instanceof HTMLSelectElement) order.value = selected.id;
        setReady(false);
        setChoice(selected.id);
        requestAnimationFrame(() => subject.current?.focus());
      } else onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the ticket.");
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="deal-ticket-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[750px] bg-white p-0 text-neutral-800 shadow-2xl backdrop:bg-black/10">
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-neutral-300 px-6 py-6 sm:px-12">
        <h2 id="deal-ticket-title" className="text-2xl font-semibold">{existing ? "Add existing Ticket" : "Create Ticket"}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose}><X strokeWidth={1.4} /></button>
      </header>
      {related && <RelatedTabs rows={related} existing={existing} setExisting={setExisting} busy={busy} />}
      {existing && <button type="button" className={action + " m-5 self-start"} onClick={onClose}>Done</button>}
    <form onSubmit={save} className={existing ? "hidden" : "flex min-h-0 flex-1 flex-col"} onInput={event => {
      const data = new FormData(event.currentTarget);
      setReady(["subject","body","category"].every(key => String(data.get(key) ?? "").trim()));
    }}>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-12">
        <fieldset disabled={busy} className="min-w-0 space-y-3.5 font-semibold [&_label]:block">
          <label>Ticket name *<input ref={subject} className={control} name="subject" required maxLength={200} /></label>
          <label>Pipeline *<select className={control} required><option>Support Pipeline</option></select></label>
          <label>Ticket status *<select className={control} name="status" required defaultValue="open">
            {supportStatuses.map(status => <option key={status} value={status}>{status === "open" ? "New" : statusLabels[status]}</option>)}
          </select></label>
          <label>Ticket description *<textarea className={control} rows={1} name="body" required maxLength={10000} /></label>
          <label>Source<select name="channel" className={control}>
            {supportChannels.map(value => <option key={value}>{value}</option>)}
          </select></label>
          <label>Ticket owner<select key={owner?.id ?? "unassigned"} name="assigneeId" defaultValue={owner?.id ?? ""} className={control}>
            <option value="">Unassigned</option>
            {options?.owners.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select></label>
          <label>Priority<select name="priority" className={control} defaultValue="medium">
            {supportPriorities.map(value => <option key={value} value={value}>{priorityLabels[value]}</option>)}
          </select></label>
          <label>Create date<input readOnly className={control} value={new Date().toLocaleDateString(undefined, { dateStyle: "medium" })} /></label>
          <label>Category *<input name="category" className={control} defaultValue="General" required maxLength={100} /></label>
          <label>Paid and delivered sales order *<select name="orderId" className={control} required value={selected?.id ?? ""}
            onChange={event => setChoice(event.target.value)}>
            <option value="" disabled>{options ? "Select an order" : "Loading orders..."}</option>
            {orders.map(row => <option key={row.id} value={row.id}>{row.number} / {row.customer.name}</option>)}
          </select></label>
          {selected && <p className="text-sm font-normal">{[selected.customer.company,selected.customer.name].filter(Boolean).join(" / ")}</p>}
        </fieldset>
      </div>
      <footer className="mx-6 border-t border-neutral-200 py-5 sm:mx-12">
        {failed && <p role="alert" className="mb-3 text-clay">Could not load ticket options. <button type="button" className="underline"
          onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>Retry</button></p>}
        {options && !orders.length && <p role="status" className="mb-3 text-sm">No paid and delivered sales orders are available for this selection.</p>}
        {error && <p role="alert" className="mb-3 text-clay">{error}</p>}
        <div className="flex flex-wrap gap-3 text-sm">
          <button className={submit} disabled={!canSave}>{busy ? "Creating..." : "Create"}</button>
          <button className={submit} disabled={!canSave} value="another">Create and add another</button>
          <button className={action} type="button" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
      </footer>
    </form>
    </div>
  </dialog>;
}
