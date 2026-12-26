"use client";

import { useEffect, useId, useRef, useState, type FormEventHandler, type ReactNode } from "react";
import { X } from "lucide-react";
import { RelatedTabs, type RelatedRow } from "@/components/ui/modal";

const button = "rounded-full border border-neutral-300 px-5 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const primary = button + " bg-forest text-white disabled:border-transparent disabled:bg-neutral-200 disabled:text-neutral-600";

export function SampleRequestDrawer({ children, busy, disabled, error, related, onClose, onSubmit, allowAnother, addingProducts = false, orderTitle }: {
  orderTitle?: string;
  addingProducts?: boolean;
  children: ReactNode;
  busy: boolean;
  disabled: boolean;
  error: string;
  related?: RelatedRow[];
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  allowAnother?: boolean;
}) {
  const titleText = orderTitle ?? (addingProducts ? "Add Sample Products" : "Create Sample Request");
  const existingText = addingProducts ? "Existing Sample Products" : "Existing Sample Requests";
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    const panel = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.showModal();
    panel.querySelector<HTMLElement>("form select:not(:disabled), form input:not(:disabled)")?.focus();
    return () => { panel.close(); document.body.style.overflow = previous; };
  }, []);

  return <dialog ref={dialog} aria-labelledby={title} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-[750px] overflow-hidden bg-white p-0 text-neutral-800 shadow-2xl backdrop:bg-black/10">
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-neutral-300 px-6 py-6 sm:px-12">
        <h2 id={title} className="text-2xl font-semibold">{existing ? existingText : titleText}</h2>
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose}><X strokeWidth={1.4} /></button>
      </header>
      {related && <RelatedTabs rows={related} existing={existing} setExisting={setExisting} busy={busy} />}
      {existing && <button type="button" className={button + " m-6 self-start"} onClick={onClose}>Done</button>}
      <form className={existing ? "hidden" : "flex min-h-0 flex-1 flex-col"} onSubmit={onSubmit}>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 py-5 sm:px-12 [&_label]:text-base [&_label]:font-semibold [&_.input]:min-h-[52px] [&_.select]:min-h-[52px] [&_.input]:rounded-lg [&_.select]:rounded-lg [&_.input]:border-neutral-500 [&_.select]:border-neutral-500 [&_fieldset]:min-w-0">
          {children}
        </div>
        <footer className="mx-6 border-t border-neutral-200 py-5 sm:mx-12">
          {error && <p role="alert" className="mb-3 text-sm text-clay">{error}</p>}
          <div className="flex flex-wrap gap-3 text-sm">
            <button type="submit" disabled={busy || disabled} className={primary}>{busy ? "Saving..." : orderTitle ? "Submit for approval" : titleText}</button>
            {orderTitle && <button type="submit" formNoValidate value="draft" disabled={busy} className={button}>Save draft</button>}
            {allowAnother && <button type="submit" value="another" disabled={busy || disabled} className={primary}>Create and add another</button>}
            <button type="button" disabled={busy} onClick={onClose} className={button}>Cancel</button>
          </div>
        </footer>
      </form>
    </div>
  </dialog>;
}
