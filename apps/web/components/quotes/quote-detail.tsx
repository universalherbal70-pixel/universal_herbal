"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Eye, FileText, FlaskConical, Pencil, Printer, Send } from "lucide-react";
import { brand } from "@herbal/config";
import type { QuoteDetails } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { acceptQuote, getQuote } from "@/lib/api";
import { formatOptionalDate, formatOptionalDateTime } from "@/lib/utils";
import { quoteMoney, quoteStatusStyles, quoteTotals, quotesPath } from "./quotes";

function formatQuoteDate(date: string) {
  return formatOptionalDate(`${date}T00:00:00`);
}

export function QuoteDetail({ id }: { id: string }) {
  const [quote, setQuote] = useState<QuoteDetails>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void getQuote(id, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setQuote(result); },
      (reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load quote details.");
      },
    );
    return () => controller.abort();
  }, [id, attempt]);

  async function markAccepted() {
    if (accepting) return;
    setAccepting(true);
    setError("");
    try {
      setQuote(await acceptQuote(id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not mark the quote accepted.");
    } finally {
      setAccepting(false);
    }
  }

  const back = <Link href={quotesPath} className="icon-btn shrink-0" aria-label="Back to Quotes"><ArrowLeft aria-hidden="true" className="size-4" /></Link>;
  if (!quote) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">{back}<PageHeader eyebrow="Quotes" title="Quote details" /></div>
        {error ? <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span className="text-clay">{error}</span>
          <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Retry</button>
        </div> : <p role="status" className="text-sm text-muted">Loading quote details...</p>}
      </div>
    );
  }

  const money = (amount: number) => quoteMoney(amount, quote.currency);
  const totals = quoteTotals(quote.lines);
  const samples = new Map(quote.chemicalSamples.map((sample) => [sample.id, sample]));
  const timeline = [
    ...(quote.acceptedAt ? [{ label: "Accepted", date: quote.acceptedAt, icon: CheckCircle2, detail: "" }] : []),
    ...(quote.signedAt ? [{ label: "Signed", date: quote.signedAt, icon: CheckCircle2, detail: "" }] : []),
    ...(quote.sentAt ? [{ label: "Sent to customer", date: quote.sentAt, icon: Send, detail: "" }] : []),
    { label: "Quote created", date: quote.createdAt, icon: FileText, detail: quote.owner },
  ];
  const summary = [
    ["Subtotal", money(totals.subtotal)],
    ["Discount", totals.discount ? `-${money(totals.discount)}` : money(0)],
    ["Tax", money(totals.tax)],
    ["Total", money(totals.total)],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          {back}
          <PageHeader eyebrow={`Quotes / ${quote.number}`} title={`Quote ${quote.number}`}
            description={[quote.customer, money(totals.total), quote.status, quote.opens ? `${quote.opens} opens` : ""].filter(Boolean).join(" \u00b7 ")} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => window.print()}><Printer aria-hidden="true" className="size-4" /> Print / Save PDF</button>
          {quote.editable && <Link href={`${quotesPath}/new?draft=${encodeURIComponent(quote.id)}`} className="btn-secondary"><Pencil aria-hidden="true" className="size-4" /> Edit</Link>}
          {quote.canAccept && <button type="button" className="btn-primary" disabled={accepting} onClick={() => void markAccepted()}>
            <CheckCircle2 aria-hidden="true" className="size-4" /> {accepting ? "Saving..." : "Mark Accepted"}
          </button>}
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-clay/10 p-4 text-sm text-clay print:hidden">{error}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] print:block">
        <article className="quote-print-document card min-w-0 overflow-hidden p-5 sm:p-7" aria-label={`Quote document ${quote.number}`}>
          <header className="flex flex-wrap justify-between gap-4">
            {quote.showBrand && <div className="flex items-center gap-2.5 self-start font-semibold text-ink">
              <span className="grid size-9 place-items-center rounded-lg bg-emerald text-white"><FlaskConical aria-hidden="true" className="size-5" /></span>
              {brand.name}
            </div>}
            <div className="ml-auto text-right">
              <h2 className="display text-3xl text-forest">Quote {quote.number}</h2>
              <p className="mt-1 text-sm text-muted">Issued: {formatQuoteDate(quote.issuedOn)}{quote.validUntil && ` \u00b7 Valid until: ${formatQuoteDate(quote.validUntil)}`}</p>
            </div>
          </header>
          <h3 className="section-title mt-6">{quote.title}</h3>
          <div className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {quote.showBrand && <div><p className="eyebrow">From</p><p className="mt-1 font-semibold text-ink">{brand.name}</p><p className="text-muted">{brand.supportEmail}</p></div>}
            <div><p className="eyebrow">To</p><p className="mt-1 font-semibold text-ink">{quote.customer}</p>{quote.contact && <p className="text-muted">{quote.contact}</p>}</div>
          </div>
          <div role="region" aria-label="Quote items" tabIndex={0} className="mt-7 overflow-x-auto print:overflow-visible focus-visible:outline-2 focus-visible:outline-forest">
            <table className="w-full min-w-[30rem] text-left text-sm print:min-w-0">
              <thead className="border-b border-line bg-paper/60">
                <tr><th scope="col" className="eyebrow px-3 py-3">Item</th><th scope="col" className="eyebrow px-3 py-3 text-right">Qty</th><th scope="col" className="eyebrow px-3 py-3 text-right">Unit price</th><th scope="col" className="eyebrow px-3 py-3 text-right">Total</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {quote.lines.map((line) => {
                  const sample = line.productId ? samples.get(line.productId) : undefined;
                  const identifiers = sample && [sample.sku, sample.casNumber && `CAS ${sample.casNumber}`, sample.grade, sample.lotNumber && `Lot ${sample.lotNumber}`, sample.unit].filter(Boolean).join(" \u00b7 ");
                  return <tr key={line.id}>
                    <th scope="row" className="px-3 py-4 font-medium text-ink">
                      <div className="flex items-start gap-2">
                        {sample && <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald" />}
                        <div>
                          <p className="font-semibold">{line.product || sample?.chemicalName || "Untitled item"}</p>
                          {identifiers && <p className="mt-1 text-xs text-muted">{identifiers}</p>}
                        </div>
                      </div>
                    </th>
                    <td className="whitespace-nowrap px-3 py-4 text-right tabular">{line.quantity || "0"}</td>
                    <td className="whitespace-nowrap px-3 py-4 text-right tabular">{money(Math.round(Number(line.unitPrice) * 100))}
                      {Number(line.discount) > 0 && <span className="block text-xs text-muted">{line.discount}% discount</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-4 text-right font-semibold tabular">{money(quoteTotals([line]).total)}
                      {Number(line.tax) > 0 && <span className="block text-xs font-normal text-muted">Includes {line.tax}% tax</span>}
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          <dl className="divide-y divide-line border-y border-line text-sm">
            {summary.map(([label, value]) => <div key={label} className={`flex justify-end gap-5 px-3 py-3 ${label === "Total" ? "font-bold text-forest" : "text-ink"}`}>
              <dt>{label}</dt><dd className="min-w-24 text-right tabular">{value}</dd>
            </div>)}
          </dl>
          {quote.notes && <section className="mt-5 rounded-xl bg-paper p-4"><h3 className="section-title">Notes</h3><p className="mt-1 whitespace-pre-wrap text-sm text-muted">{quote.notes}</p></section>}
        </article>
        <aside className="space-y-5 print:hidden" aria-label="Quote history and engagement">
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="section-title">Status Timeline</h2>
              <span className={`chip ${quoteStatusStyles[quote.status]}`}>{quote.status}</span>
            </div>
            <ol className="mt-4 space-y-3">
              {timeline.map(({ label, date, icon: Icon, detail }) => (
                <li key={label} className="flex items-start gap-3 rounded-xl border border-line p-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-mint text-emerald"><Icon aria-hidden="true" className="size-4" /></span>
                  <div><p className="text-sm font-semibold text-ink">{label}</p><p className="mt-1 text-xs text-muted">{formatOptionalDateTime(date)}{detail && ` \u00b7 ${detail}`}</p></div>
                </li>
              ))}
            </ol>
          </section>
          <section className="card p-5">
            <h2 className="section-title">Engagement</h2>
            <dl className="mt-4 flex items-center justify-between text-sm">
              <dt className="flex items-center gap-2 text-muted"><Eye aria-hidden="true" className="size-4" /> Opens</dt>
              <dd className="font-semibold text-ink">{quote.opens}</dd>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
