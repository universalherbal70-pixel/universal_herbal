"use client";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DealRecordDrawer } from "@/components/deals/deal-record-drawer";
import { Pencil, Trash2, Unlink } from "lucide-react";
import type { BusinessAccount } from "@herbal/types";
import { deleteBusinessAccount } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";

export function AccountActions({ account, onUpdated, onDeleted, onUnlink, compact = false }: {
  account: BusinessAccount;
  onUpdated: (account: BusinessAccount) => void;
  onDeleted?: () => void;
  onUnlink?: () => Promise<void>;
  compact?: boolean;
}) {
  const { user } = useCrm();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState<"unlink" | "delete">();
  const confirm = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const panel = confirm.current;
    if (!action || !panel) return;
    panel.showModal();
    return () => panel.close();
  }, [action]);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  if (!hasAdminAccess(user?.role)) return null;

  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      if (action === "unlink" && onUnlink) {
        await onUnlink();
        setAction(undefined);
        toast({ title: "Company unlinked", description: account.name });
        return;
      }
      if (action !== "delete") return;
      await deleteBusinessAccount(account.id);
      setAction(undefined);
      toast({ title: "Company deleted", description: account.name });
      onDeleted?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the company.");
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
      {onUnlink && <button type="button" className="icon-btn size-8" title="Unlink from contact"
        aria-label={`Unlink ${account.name}`} onClick={() => { setError(""); setAction("unlink"); }}>
        <Unlink className="size-3.5" />
      </button>}
      <button type="button" className={compact ? "icon-btn size-8 text-clay" : "btn-ghost text-clay"}
        aria-label={`Delete ${account.name}`} title={compact ? "Delete account" : undefined}
        onClick={() => {
          setError("");
          setAction("delete");
        }}>
        <Trash2 className="size-3.5" /> {compact ? null : "Delete"}
      </button>
      {action ? createPortal(
        <dialog ref={confirm} aria-labelledby={titleId}
          onCancel={event => { event.preventDefault(); if (!deleting) setAction(undefined); }}
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface p-6 text-ink shadow-xl backdrop:bg-black/30">
          <h2 id={titleId} className="text-lg font-semibold">{action === "unlink" ? "Unlink company?" : "Delete company?"}</h2>
          <p className="mt-2 break-words font-medium">{account.name}</p>
          <p className="mt-2 text-sm text-muted">{action === "unlink"
            ? "Remove this company from this contact only. Both records will remain in the CRM."
            : "Permanently delete this company from the entire CRM. Contacts and child companies will remain."}</p>
          {error && <p role="alert" className="mt-3 text-sm text-clay">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus className="btn-secondary" disabled={deleting} onClick={() => setAction(undefined)}>Cancel</button>
            <button type="button" className={action === "unlink" ? "btn-primary" : "rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white"} disabled={deleting} onClick={() => void remove()}>
              {deleting ? "Saving..." : action === "unlink" ? "Unlink company" : "Delete company"}
            </button>
          </div>
        </dialog>,
        document.body,
      ) : null}
    </div>
  );
}
