"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { hasAdminAccess, type QuoteRecord } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { deleteQuote } from "@/lib/api";
import { clearLocalQuoteDraft, quotesPath } from "@/components/quotes/quotes";
import { RecordRowActions } from "./record-row-actions";

export function RelatedHeading({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
    <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>
  </div>;
}

export function RelatedQuote({ quote, onDeleted }: { quote: QuoteRecord; onDeleted: (id: string) => void }) {
  const { user } = useCrm();
  const id = encodeURIComponent(quote.id);
  return <RelatedHeading actions={hasAdminAccess(user?.role) && <>
    {quote.editable && <Link href={quotesPath + "/new?draft=" + id} className="icon-btn size-8" title="Edit quotation"
      aria-label={"Edit " + quote.number}><Pencil className="size-3.5" /></Link>}
    {quote.status === "Draft" && <RecordRowActions title={quote.number} deleteLabel="Delete draft"
      deleteDescription="This permanently deletes this draft quotation." onDelete={async () => {
        await deleteQuote(quote.id);
        clearLocalQuoteDraft(quote.id);
        onDeleted(quote.id);
      }} />}
  </>}>
    <Link className="font-semibold text-forest hover:underline" href={quotesPath + "/" + id}>{quote.number} &middot; {quote.title}</Link>
  </RelatedHeading>;
}
