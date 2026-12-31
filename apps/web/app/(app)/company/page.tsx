"use client";

import { hasAdminAccess } from "@herbal/types";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { CompanyDirectoryEntry } from "@herbal/types";
import { Building2, Pencil, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";
import { listCompanies } from "@/lib/api";

export default function CompanyPage() {
  const { user, updateCustomerCompany } = useCrm();
  const { toast } = useToast();
  const [action, setAction] = useState<{ kind: "edit" | "delete"; company: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<CompanyDirectoryEntry[]>();
  const [listError, setListError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listCompanies().then(
      (companies) => { if (current) setRows(companies); },
      (caught: unknown) => {
        if (current) setListError(caught instanceof Error ? caught.message : "Could not load companies.");
      },
    );
    return () => { current = false; };
  }, [reload, user?.id]);

  const pagination = usePagination(rows ?? []);

  function openAction(kind: "edit" | "delete", company: string) {
    setError("");
    setAction({ kind, company });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const name = action.kind === "edit" ? String(new FormData(event.currentTarget).get("name")).trim() : null;
    if (name === "") {
      setError("Enter a company name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updateCustomerCompany(action.company, name);
      setAction(undefined);
      setListError("");
      setReload((value) => value + 1);
      toast({ title: name === null ? "Company removed" : "Company renamed" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the company.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Sales" title="Company" description="Browse companies and their contacts from customer records." />
      {listError ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm">
          {listError}
          <button type="button" className="btn-secondary" onClick={() => {
            setListError("");
            setReload((value) => value + 1);
          }}>Retry</button>
        </div>
      ) : !rows ? <p role="status" className="text-sm text-muted">Loading companies…</p> : rows.length ? (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pagination.items.map(({ id, name, contacts }) => (
              <li key={id} className="min-w-0 rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="flex min-w-0 items-center gap-2 font-semibold text-ink">
                    <Building2 aria-hidden="true" className="size-4 shrink-0 text-emerald" />
                    <span className="break-words">{name}</span>
                  </h2>
                  {hasAdminAccess(user?.role) && (
                    <div className="flex shrink-0 gap-1">
                      <button type="button" className="icon-btn size-8" aria-label={`Edit ${name}`} title="Edit company" onClick={() => openAction("edit", name)}>
                        <Pencil aria-hidden="true" className="size-3.5" />
                      </button>
                      <button type="button" className="icon-btn size-8 text-clay" aria-label={`Delete ${name}`} title="Delete company" onClick={() => openAction("delete", name)}>
                        <Trash2 aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {contacts.map((contact) => (
                    <li key={contact.id}>
                      <Link href={`/customers/${contact.id}`} className="text-forest hover:underline">{contact.name}</Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <Pagination label="Company pages" {...pagination} />
        </>
      ) : <EmptyState title="No companies recorded yet" />}
      {action && (
        <Modal open size="sm" title={action.kind === "edit" ? "Edit company" : "Delete company?"}
          onClose={() => { if (!busy) setAction(undefined); }}>
          <form className="space-y-4" onSubmit={save}>
            {action.kind === "edit" ? (
              <label className="grid gap-1 text-sm font-medium text-ink">
                Company name
                <input name="name" className="input" defaultValue={action.company} required maxLength={240} disabled={busy} />
              </label>
            ) : (
              <p className="text-sm text-muted">Remove <strong className="text-ink">{action.company}</strong> from its linked customer records? The customer records and their orders will be kept.</p>
            )}
            {error && <p role="alert" className="text-sm text-clay">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-line pt-3">
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => setAction(undefined)}>Cancel</button>
              <button type="submit" className={action.kind === "edit" ? "btn-primary" : "btn-secondary text-clay"} disabled={busy}>
                {busy ? "Saving..." : action.kind === "edit" ? "Save changes" : "Delete company"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
