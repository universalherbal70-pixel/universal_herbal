"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Trash2 } from "lucide-react";
import type { Customer } from "@herbal/types";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

export function CustomerActions({ customer, onDeleted, compact = false }: { customer: Customer; onDeleted?: () => void; compact?: boolean }) {
  const { user, deleteCustomer } = useCrm();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  if (user?.role !== "admin") return null;

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteCustomer(customer.id);
      setDialog(null);
      toast({ title: "Customer deleted", description: customer.name });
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
        aria-label={`Edit ${customer.name}`} title={compact ? "Edit customer" : undefined}
        onClick={() => setDialog("edit")}>
        <Pencil className="size-3.5" /> {compact ? null : "Edit"}
      </button>
      <button type="button" className={compact ? "icon-btn size-8 text-clay" : "btn-ghost text-clay"}
        aria-label={`Delete ${customer.name}`} title={compact ? "Delete customer" : undefined}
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
          <Modal
            open
            size="sm"
            title="Delete customer?"
            description={customer.name}
            onClose={() => { if (!deleting) setDialog(null); }}
            footer={
              <>
                <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDialog(null)}>Cancel</button>
                <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void remove()}>
                  {deleting ? "Deleting…" : "Delete customer"}
                </button>
              </>
            }
          >
            <p className="text-sm text-muted">This permanently removes the customer. If they have order history, you can mark them Inactive instead.</p>
            {error ? <p role="alert" className="mt-3 text-sm text-clay">{error}</p> : null}
          </Modal>
        ),
        document.body,
      ) : null}
    </div>
  );
}
