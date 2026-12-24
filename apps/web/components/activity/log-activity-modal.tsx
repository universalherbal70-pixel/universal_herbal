"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { BusinessAccount, SalesActivityKind } from "@herbal/types";
import { Modal } from "@/components/ui/modal";
import { RecordFields, type RecordChoice, type RecordOptions } from "@/components/documents/document-fields";
import { listBusinessAccounts, logSalesActivity } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { callOutcomes } from "@/lib/sales-activity";

export function LogActivityModal({ onClose, onSaved, full = false, company, contact, deal, initialKind }: {
  full?: boolean;
  initialKind?: SalesActivityKind;
  company?: BusinessAccount;
  deal?: { id: string; name: string; kind: "deal" | "lead" };
  contact?: { id: string; name: string };
  onClose: () => void;
  onSaved: (entry: Awaited<ReturnType<typeof logSalesActivity>>) => void;
}) {
  const { state } = useCrm();
  const [record, setRecord] = useState<RecordChoice>(contact ? { kind: "contact", id: contact.id } : company ? { kind: "company", id: company.id } : { kind: "", id: "" });
  const [companies, setCompanies] = useState<BusinessAccount[] | undefined>(company ? [company] : undefined);
  const [companyError, setCompanyError] = useState("");
  const [companyAttempt, setCompanyAttempt] = useState(0);
  useEffect(() => {
    if (record.kind !== "company" || companies) return;
    let active = true;
    listBusinessAccounts().then(
      ({ data }) => { if (active) setCompanies(data); },
      (caught: Error) => { if (active) setCompanyError(caught.message); },
    );
    return () => { active = false; };
  }, [record.kind, companies, companyAttempt]);

  const records: RecordOptions = {
    lead: state.leads,
    deal: state.deals
      .map((lead) => ({ id: lead.id, name: lead.details?.deal ? lead.name : lead.company?.trim() || lead.name })),
    company: companies ?? [],
    contact: state.customers,
  };
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      const entry = await logSalesActivity({
        kind: fields.get("kind") as SalesActivityKind,
        title: String(fields.get("title") ?? "").trim(),
        detail: String(fields.get("detail") ?? "").trim(),
        ...(deal ? { recordKind: deal.kind, recordId: deal.id } : record.kind && record.id ? { recordKind: record.kind, recordId: record.id } : {}),
      });
      onSaved(entry);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not log activity.");
      setSaving(false);
    }
  }

  return (
    <Modal open title="Log Activity" onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <label className="block"><span className="label">Activity</span>
          <select name="kind" defaultValue={initialKind} className="select">
            {callOutcomes.map(({ key, label }) => <option key={key} value={key}>Call · {label}</option>)}
            <option value="email">Email sent</option>
            <option value="meeting">Meeting held</option>
            <option value="task">Task completed</option>
            {full && <option value="note">Note</option>}
          </select>
        </label>
        <label className="block"><span className="label">Title</span><input name="title" className="input" required maxLength={140} autoFocus /></label>
        <label className="block"><span className="label">Notes</span><textarea name="detail" className="textarea" maxLength={1000} /></label>
        {company && <p className="text-sm text-muted">Company · {company.name}</p>}
        {contact && <p className="text-sm text-muted">Contact ? {contact.name}</p>}
        {deal && <p className="text-sm text-muted">{deal.kind === "lead" ? "Lead" : "Deal"} &middot; {deal.name}</p>}
        {full && !company && !contact && !deal && <RecordFields value={record} onChange={setRecord} records={records} loadingCompanies={!companies && !companyError} />}
        {full && record.kind === "company" && companyError && <p role="alert" className="text-sm text-clay">{companyError} <button type="button" className="underline" onClick={() => { setCompanyError(""); setCompanyAttempt(companyAttempt + 1); }}>Retry</button></p>}
        {error ? <p className="text-sm text-clay" role="alert">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save activity"}</button>
        </div>
      </form>
    </Modal>
  );
}
