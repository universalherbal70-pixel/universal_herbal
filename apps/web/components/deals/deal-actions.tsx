"use client";

import { hasAdminAccess, type Lead } from "@herbal/types";
import { Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deleteDeal } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { CreateDealForm } from "./create-deal-form";

export function DealActions({ deal, disabled, onDeleted, onEdited }: {
  deal: Lead & { recordId?: string };
  disabled?: boolean;
  onDeleted?: () => void;
  onEdited?: (updated: Lead) => void;
}) {
  const { user, reloadWorkspace } = useCrm();
  const { toast } = useToast();
  const [mode, setMode] = useState<"edit" | "delete">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const id = deal.recordId ?? deal.id;
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    panel.showModal();
    return () => panel.close();
  }, [mode]);

  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      await deleteDeal(id);
      setMode(undefined);
      toast({ title: "Deal deleted", tone: "success" });
      onDeleted?.();
      void reloadWorkspace();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete deal.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="relative z-10 flex w-max shrink-0 items-center gap-1.5">
    <button type="button" disabled={disabled} className="icon-btn size-8" title="Edit deal" aria-label={"Edit " + deal.name}
      onClick={() => setMode("edit")}><Pencil className="size-3.5" /></button>
    {hasAdminAccess(user?.role) && <button type="button" disabled={disabled} className="icon-btn size-8 text-clay"
      title="Delete deal" aria-label={"Delete " + deal.name} onClick={() => { setError(""); setMode("delete"); }}>
      <Trash2 className="size-3.5" />
    </button>}
    {mode && createPortal(<dialog ref={dialog} aria-label={mode === "edit" ? "Edit Deal" : "Delete deal?"}
      onCancel={event => { event.preventDefault(); if (!busy) setMode(undefined); }}
      className={"bg-surface p-6 text-ink shadow-xl backdrop:bg-black/30 " + (mode === "edit"
        ? "fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-3xl overflow-y-auto"
        : "m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl")}>
      {mode === "edit" ? <CreateDealForm initial={{ ...deal, id }} onClose={updated => {
        setMode(undefined);
        onEdited?.(updated);
      }} /> : <>
        <h2 className="text-lg font-semibold">Delete deal?</h2>
        <p className="mt-2 break-words font-medium">{deal.name}</p>
        <p className="mt-2 text-sm text-muted">This permanently deletes the deal. Linked contacts, companies, quotes, tasks and documents will remain.</p>
        {error && <p role="alert" className="mt-3 text-sm text-clay">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus className="btn-secondary" disabled={busy} onClick={() => setMode(undefined)}>Cancel</button>
          <button type="button" className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white" disabled={busy} onClick={remove}>
            {busy ? "Deleting..." : "Delete deal"}
          </button>
        </div>
      </>}
    </dialog>, document.body)}
  </div>;
}
