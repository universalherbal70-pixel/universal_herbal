import { Suspense } from "react";
import { QuoteBuilder } from "@/components/quotes/quote-builder";

export default function NewQuotePage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading quote?</p>}>
      <QuoteBuilder />
    </Suspense>
  );
}
