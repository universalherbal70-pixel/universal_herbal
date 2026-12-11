import { useEffect, useState, useSyncExternalStore } from "react";
import { brand } from "@herbal/config";
import type { QuoteDraft, QuoteLine, QuoteOverviewData } from "@herbal/types";
import { listQuotes } from "@/lib/api";

export type { QuoteDraft, QuoteLine } from "@herbal/types";

export const quotesPath = "/inventory/quotes";

export const quoteStatusStyles = {
  Sent: "bg-gold-soft text-ink ring-gold/30",
  Signed: "bg-mint text-forest ring-emerald/20",
  Accepted: "bg-mint text-forest ring-emerald/20",
  Draft: "bg-paper-deep text-ink-soft ring-line",
  Rejected: "bg-clay/10 text-clay ring-clay/20",
};

const storageKey = "inventory-quote-drafts";
const storageEvent = "inventory-quote-drafts-changed";

function subscribe(onChange: () => void) {
  window.addEventListener(storageEvent, onChange);
  return () => window.removeEventListener(storageEvent, onChange);
}

function readSnapshot() {
  try {
    return sessionStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

function readDrafts(snapshot: string): QuoteDraft[] {
  try {
    const drafts: QuoteDraft[] = JSON.parse(snapshot);
    return Array.isArray(drafts) ? drafts : [];
  } catch {
    return [];
  }
}

export function useQuoteDrafts() {
  return readDrafts(useSyncExternalStore(subscribe, readSnapshot, () => "[]"));
}

export function blankLine(id: string): QuoteLine {
  return { id, product: "", quantity: "1", unitPrice: "", discount: "0", tax: "0" };
}

export function clearLocalQuoteDraft(id: string) {
  try {
    const drafts = readDrafts(readSnapshot()).filter((draft) => draft.id !== id);
    sessionStorage.setItem(storageKey, JSON.stringify(drafts));
    window.dispatchEvent(new Event(storageEvent));
  } catch {
    // The server copy takes precedence if the browser cannot clear its draft.
  }
}

export function useQuotes() {
  const [data, setData] = useState<QuoteOverviewData>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void listQuotes(controller.signal).then(
      (quotes) => { if (!controller.signal.aborted) setData(quotes); },
      (reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load quotes.");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  return {
    data, error,
    retry: () => { setError(""); setAttempt((current) => current + 1); },
    removeFromList: (id: string) => setData((current) => current && {
      ...current,
      rows: current.rows.filter((row) => row.id !== id),
    }),
  };
}

export function quoteTotals(lines: QuoteLine[]) {
  return lines.reduce((summary, line) => {
    const subtotal = Math.round(Number(line.quantity) * Number(line.unitPrice) * 100);
    const discount = Math.round(subtotal * Number(line.discount) / 100);
    const tax = Math.round((subtotal - discount) * Number(line.tax) / 100);
    return {
      subtotal: summary.subtotal + subtotal,
      discount: summary.discount + discount,
      tax: summary.tax + tax,
      total: summary.total + subtotal - discount + tax,
    };
  }, { subtotal: 0, discount: 0, tax: 0, total: 0 });
}

export function quoteMoney(amount: number, currency: string) {
  return new Intl.NumberFormat(brand.locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount / 100);
}
