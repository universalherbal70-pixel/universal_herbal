"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { Customer } from "@herbal/types";
import { AddCustomerModal } from "@/components/customers/add-customer-modal";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

export function CustomerActions({ customer, onDeleted }: { customer: Customer; onDeleted?: () => void }) {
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
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn-secondary" onClick={() => setDialog("edit")}>Edit</button>
      <button type="button" className="btn-secondary text-clay" onClick={() => {
        setError("");
        setDialog("delete");
      }}>Delete</button>
      {dialog ? createPortal(
        dialog === "edit" ? (
          <AddCustomerModal open customer={customer} onClose={() => setDialog(null)} />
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
