"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { Pencil, Trash2 } from "lucide-react";
import type { BusinessAccount } from "@herbal/types";
import { deleteBusinessAccount } from "@/lib/api";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

export function AccountActions({ account, onUpdated, onDeleted, compact = false }: {
  account: BusinessAccount;
  onUpdated: (account: BusinessAccount) => void;
  onDeleted?: () => void;
  compact?: boolean;
}) {
  const { user } = useCrm();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  if (user?.role !== "admin") return null;

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteBusinessAccount(account.id);
      setOpen(false);
      toast({ title: "Account deleted", description: account.name });
      onDeleted?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the account.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className={compact ? "flex w-max items-center gap-1.5" : "flex flex-wrap gap-2"}>
      <button type="button" aria-haspopup="dialog" onClick={() => setEditing(true)} className={compact ? "icon-btn size-8" : "btn-secondary"}
        aria-label={`Edit ${account.name}`} title={compact ? "Edit account" : undefined}>
        <Pencil className="size-3.5" /> {compact ? null : "Edit"}
      </button>
      {editing && createPortal(<DealRecordDrawer kind="company" editAccount={account}
        onCompany={onUpdated} close={() => setEditing(false)} />, document.body)}
      <button type="button" className={compact ? "icon-btn size-8 text-clay" : "btn-ghost text-clay"}
        aria-label={`Delete ${account.name}`} title={compact ? "Delete account" : undefined}
        onClick={() => {
          setError("");
          setOpen(true);
        }}>
        <Trash2 className="size-3.5" /> {compact ? null : "Delete"}
      </button>
      {open ? createPortal(
        <Modal
          open
          size="sm"
          title="Delete account?"
          description={account.name}
          onClose={() => { if (!deleting) setOpen(false); }}
          footer={
            <>
              <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className="btn-secondary text-clay" disabled={deleting} onClick={() => void remove()}>
                {deleting ? "Deleting…" : "Delete account"}
              </button>
            </>
          }
        >
          <p className="text-sm text-muted">This permanently removes the account. Any child accounts will be kept and become top-level accounts.</p>
          {error ? <p role="alert" className="mt-3 text-sm text-clay">{error}</p> : null}
        </Modal>,
        document.body,
      ) : null}
    </div>
  );
}
