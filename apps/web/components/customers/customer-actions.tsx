"use client";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2 } from "lucide-react";
import type { Customer } from "@herbal/types";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

export function CustomerActions({ customer, onDeleted, compact = false }: { customer: Customer; onDeleted?: () => void; compact?: boolean }) {
  const { user, deleteCustomer } = useCrm();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const confirm = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const panel = confirm.current;
    if (dialog !== "delete" || !panel) return;
    panel.showModal();
    return () => panel.close();
  }, [dialog]);
  if (!hasAdminAccess(user?.role)) return null;

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteCustomer(customer.id);
      setDialog(null);
      toast({ title: "Contact deleted", description: customer.name });
      onDeleted?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the customer.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={compact ? "flex w-max items-center gap-1.5" : "flex flex-wrap gap-2"}>
      <button type="button" className={compact ? "icon-btn size-8" : "btn-secondary"}
        aria-label={`Edit ${customer.name}`} title={compact ? "Edit contact" : undefined}
        onClick={() => setDialog("edit")}>
        <Pencil className="size-3.5" /> {compact ? null : "Edit"}
      </button>
      <button type="button" className={compact ? "icon-btn size-8 text-clay" : "btn-ghost text-clay"}
        aria-label={`Delete ${customer.name}`} title={compact ? "Delete contact" : undefined}
        onClick={() => {
          setError("");
          setDialog("delete");
        }}>
        <Trash2 className="size-3.5" /> {compact ? null : "Delete"}
      </button>
      {dialog ? createPortal(
        dialog === "edit" ? (
          <DealRecordDrawer kind="contact" editing={customer} close={() => setDialog(null)} />
        ) : (
          <dialog ref={confirm} aria-labelledby={titleId}
            onCancel={event => { event.preventDefault(); if (!deleting) setDialog(null); }}
            className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface p-6 text-ink shadow-xl backdrop:bg-black/30">
            <h2 id={titleId} className="text-lg font-semibold">Delete contact?</h2>
            <p className="mt-2 break-words font-medium">{customer.name}</p>
            <p className="mt-2 text-sm text-muted">This permanently deletes the contact from the CRM and removes it from every company. The companies will remain. Contacts with order history can be marked Inactive instead.</p>
            {error && <p role="alert" className="mt-3 text-sm text-clay">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" autoFocus className="btn-secondary" disabled={deleting} onClick={() => setDialog(null)}>Cancel</button>
              <button type="button" className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white" disabled={deleting} onClick={() => void remove()}>
                {deleting ? "Deleting..." : "Delete contact"}
              </button>
            </div>
          </dialog>
        ),
        document.body,
      ) : null}
    </div>
  );
}
