"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export type RelatedRow = { id: string; name: string; detail?: string };

export function RelatedTabs({ rows, existing, setExisting, busy }: {
  rows: RelatedRow[]; existing: boolean; setExisting: (value: boolean) => void; busy?: boolean;
}) {
  const [query, setQuery] = useState("");
  const matches = rows.filter(row => [row.name,row.detail].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  return <>
    <div className="mx-6 grid grid-cols-2 border-b border-line">
      {[false,true].map(value => <button key={String(value)} type="button" disabled={busy} aria-pressed={existing === value}
        className={"border-b-4 py-4 " + (existing === value ? "border-orange-600 font-semibold" : "border-transparent text-muted")}
        onClick={() => setExisting(value)}>{value ? "Add existing" : "Create new"}</button>)}
    </div>
    {existing && <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
      <input type="search" className="input w-full rounded-full" aria-label="Search linked records" placeholder="Search linked records"
        value={query} onChange={event => setQuery(event.target.value)} />
      {!matches.length && <p>{rows.length ? "No matches found." : "No records linked yet."}</p>}
      {matches.map(row => <label key={row.id} className="flex items-start gap-3">
        <input type="checkbox" checked disabled className="mt-1 size-5 shrink-0" />
        <span className="min-w-0 break-words">{row.name}<small className="block text-muted">{row.detail}</small></span>
      </label>)}
    </div>}
  </>;
}

interface ModalProps {
  related?: RelatedRow[];
  busy?: boolean;
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

const widths = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
};

export function Modal({ open, onClose, title, description, children, footer, size = "md", related, busy }: ModalProps) {
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className={related ? "fixed inset-0 z-[80] flex justify-end" : "fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6"}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-forest-deep/35 backdrop-blur-[3px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 32, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className={cn(
              !related && "relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] border border-line bg-surface shadow-lift sm:rounded-[28px]",
              related ? "relative z-10 flex h-dvh w-full max-w-[750px] flex-col overflow-hidden bg-surface shadow-lift" : widths[size],
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line/70 px-5 py-4 sm:px-6">
              <div>
                <h2 className="display text-[22px] text-ink">{existing ? "Linked records" : title}</h2>
                {description && !existing ? <p className="mt-0.5 text-[12.5px] text-muted">{description}</p> : null}
              </div>
              <button type="button" onClick={onClose} className="icon-btn shrink-0" aria-label="Close dialog">
                <X className="size-4" />
              </button>
            </div>
            {related && <RelatedTabs rows={related} existing={existing} setExisting={setExisting} busy={busy} />}
            <div hidden={existing} className="scroll-thin flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
            {existing ? <div className="border-t border-line p-5"><button type="button" className="btn-secondary" onClick={onClose}>Done</button></div> : footer ? (
              <div className="flex items-center justify-end gap-2 border-t border-line/70 bg-paper/40 px-5 py-3.5 sm:px-6">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
