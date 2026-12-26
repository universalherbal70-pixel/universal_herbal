"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import type { SampleRequest } from "@herbal/types";
import { quotesPath } from "@/components/quotes/quotes";
import { useToast } from "@/components/ui/toast";
import { getSampleRequest, listQuotes, saveQuote } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleQuotation } from "@/lib/sample-quotation";

export function SampleQuotationButton({ sample, dealId }: { sample: SampleRequest; dealId?: string }) {
  const { state, user, hydrated } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (sample.trialStatus !== "Delivered" || !user || !["admin", "sales"].includes(user.role)) return null;

  async function openQuote() {
    if (busy) return;
    setBusy(true);
    try {
      const [current, quotes] = await Promise.all([getSampleRequest(sample.id), listQuotes()]);
      const customer = state.customers.find(row => row.id === current.customerId);
      const product = state.products.find(row => row.id === current.productId);
      if (!customer || !product) throw new Error("The linked customer or product is unavailable.");
      const draft = sampleQuotation(current, customer, product);
      const existing = quotes.rows.find(row => row.number === draft.number && row.customerId === customer.id);
      if (existing && !existing.editable) {
        router.push(quotesPath + "/" + encodeURIComponent(existing.id));
        return;
      }
      const saved = existing ?? await saveQuote({ ...draft, dealId });
      if (product.status === "draft") toast({ title: "Product is still a draft", description: "Review the product before sending this quote.", tone: "info" });
      router.push(quotesPath + "/new?draft=" + encodeURIComponent(saved.id));
    } catch (error) {
      toast({ title: "Could not open quotation", description: error instanceof Error ? error.message : "Please retry.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return <button type="button" className="btn-secondary" disabled={busy || !hydrated} onClick={openQuote}>
    <FileText className="size-4" />{busy ? "Opening..." : "Create Quotation"}
  </button>;
}
