"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, Eye, Plus, Save, Send, ShieldAlert, X } from "lucide-react";
import { brand } from "@herbal/config";
import { ComposeMail } from "@/components/activity/compose-mail";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import type { SampleRequest } from "@herbal/types";
import { SampleQuotationButton } from "@/components/products/sample-quotation-button";
import { sampleNumber } from "@/lib/sample-requests";
import { listSampleRequests, saveQuote } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { useHasHydrated } from "@/lib/use-has-hydrated";
import { blankLine, quoteMoney, quoteTotals, quotesPath, clearLocalQuoteDraft, useQuoteDrafts, useQuotes, type QuoteDraft, type QuoteLine } from "./quotes";

const currencies = [...new Set([brand.currency, "USD", "EUR", "GBP"])];
const lineColumns = ["Product", "Qty", "Unit price", "Discount (%)", "Tax (%)", "Total"];

function QuoteCard({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card min-w-0">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-6">
        <h2 className="section-title">{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

function QuoteSummary({ quote }: { quote: QuoteDraft }) {
  const { subtotal, discount, tax, total } = quoteTotals(quote.lines);
  const money = (amount: number) => quoteMoney(amount, quote.currency);
  return (
    <dl className="space-y-3 p-4 text-sm sm:p-6">
      <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd className="font-semibold">{money(subtotal)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Discount</dt><dd className="text-orange-ink">−{money(discount)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Tax</dt><dd>{money(tax)}</dd></div>
      <div className="flex justify-between gap-3 border-t border-line pt-4 font-bold"><dt>Total</dt><dd className="text-lg text-forest">{money(total)}</dd></div>
    </dl>
  );
}

export function QuoteBuilder() {
  const params = useSearchParams();
  const { state, hydrated } = useCrm();
  if (params.has("draft") || params.get("from") === "sample") return <ExistingOrSampleQuote />;
  if (!hydrated) return <p role="status">Loading quotation...</p>;
  const deal = state.deals.find(row => row.id === params.get("dealId"));
  if (params.has("dealId") && !deal) return <p role="alert">Deal unavailable.</p>;
  const contacts = deal?.details?.linkedContactIds;
  const customerId = params.get("customerId") || (contacts?.length === 1 ? contacts[0] : undefined);
  const customer = state.customers.find(row => row.id === customerId);
  return <DirectQuote key={params.toString()} deal={deal} customer={customer} />;
}

function DirectQuote({ customer, deal }: { customer?: import("@herbal/types").Customer; deal?: import("@herbal/types").Lead }) {
  const { state } = useCrm();
  const [draft] = useState<QuoteDraft>(() => {
    const id = crypto.randomUUID();
    const now = new Date();
    const date = (days: number) => new Date(now.getTime() + 330 * 60000 + days * 86400000).toISOString().slice(0, 10);
    const lines = (deal?.details?.lineItems ?? []).flatMap(item => {
      const product = state.products.find(row => row.id === item.productId && row.status !== "archived");
      return product ? [{ ...blankLine(crypto.randomUUID()), productId: product.id, product: product.name,
        quantity: String(item.quantity), unitPrice: String(product.price) }] : [];
    });
    return {
      id, number: "Q-" + date(0).replaceAll("-", "") + "-" + id.slice(0, 8).toUpperCase(),
      title: deal?.name.slice(0, 140) ?? "", dealId: deal?.id, customerId: customer?.id,
      customer: customer?.company || customer?.name || "", contact: customer?.name.slice(0, 140) ?? "",
      issuedOn: date(0), validUntil: date(30), currency: brand.currency, showBrand: true,
      createdAt: now.toISOString(), lines: lines.length ? lines : [blankLine(crypto.randomUUID())],
    };
  });
  return <QuoteForm draft={draft} editing={false} />;
}

function ExistingOrSampleQuote() {
  const hydrated = useHasHydrated();
  const params = useSearchParams();
  const drafts = useQuoteDrafts();
  const { data, error, retry } = useQuotes();
  const { state, hydrated: crmReady } = useCrm();
  const draftId = params.get("draft");
  const dealId = draftId ? null : params.get("dealId");
  const customerId = draftId || dealId ? null : params.get("customerId");
  const record = data?.rows.find(({ id }) => id === draftId);
  const draft = record ? (record.editable ? record : undefined) : drafts.find(({ id }) => id === draftId);
  const needsSamples = !draftId || !!draft?.number.startsWith("Q-SMP-");
  const [samples, setSamples] = useState<SampleRequest[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    if (!needsSamples) return;
    const controller = new AbortController();
    listSampleRequests(controller.signal).then(rows => {
      if (!controller.signal.aborted) setSamples(rows.filter(row => row.trialStatus === "Delivered"));
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); });
    return () => controller.abort();
  }, [needsSamples]);
  if (needsSamples && loadFailed) return <p role="alert">Could not load delivered samples. Refresh to retry.</p>;
  if (needsSamples && (!samples || !crmReady)) return <p role="status">Loading delivered samples...</p>;
  const deal = state.deals.find(item => item.id === dealId);
  if (dealId && !crmReady) return <p role="status">Loading deal...</p>;
  if (dealId && !deal) return <p role="alert">Deal unavailable.</p>;
  if (!hydrated || (!data && !error && !draft)) return <p role="status" className="text-sm text-muted">Loading quote…</p>;
  if (error && !draft) {
    return <div className="space-y-3"><p role="alert" className="text-sm text-clay">{error}</p><button type="button" className="btn-secondary" onClick={retry}>Retry</button></div>;
  }
  if (draftId && !draft) {
    return <div className="space-y-3"><p role="alert" className="text-sm text-clay">This quote is unavailable for editing.</p><Link href={quotesPath} className="btn-secondary"><ArrowLeft aria-hidden="true" className="size-4" /> Back to Quotes</Link></div>;
  }

  if (!draft) {
    const eligible = (samples ?? []).filter(sample => (!customerId || sample.customerId === customerId)
      && (!deal?.company || sample.customerName.trim().toLowerCase() === deal.company.trim().toLowerCase()));
    return <div className="space-y-4">
      <PageHeader eyebrow="Quotes" title="Choose a delivered sample"
        description="Select the customer and product to create a quotation or reopen an existing one." />
      {!eligible.length && <p className="card p-4 text-sm">No delivered samples available for this selection.</p>}
      {eligible.map(sample => <div key={sample.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p className="font-semibold">{sample.customerName}</p>
          <p className="text-sm text-muted">{sampleNumber(sample.number)} &middot; {sample.productName} &middot; {sample.quantity}</p>
        </div>
        <SampleQuotationButton sample={sample} dealId={dealId ?? undefined} />
      </div>)}
      <Link href={quotesPath} className="btn-secondary">Back to Quotes</Link>
    </div>;
  }
  return <QuoteForm key={draft.id} draft={draft} editing={Boolean(record)} samples={needsSamples ? samples : undefined} />;
}

function QuoteForm({ draft, editing, samples }: { draft: QuoteDraft; editing: boolean; samples?: SampleRequest[] }) {
  const router = useRouter();
  const { state, hydrated, reloadWorkspace } = useCrm();
  const [quotation, setQuotation] = useState<{ subject: string; body: string; quoteId: string; quoteTotal: string }>();
  const form = useRef<HTMLFormElement>(null);
  const [quote, setQuote] = useState<QuoteDraft>(draft);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const needsApproval = quote.lines.some(({ discount }) => Number(discount) >= 5);
  const deliveredProducts = new Set(samples?.filter(sample => sample.customerId === quote.customerId).map(sample => sample.productId));
  const products = state.products.filter(product => product.status !== "archived" && (!samples || deliveredProducts.has(product.id)));

  function update<Key extends keyof QuoteDraft>(field: Key, value: QuoteDraft[Key]) {
    setQuote((current) => ({ ...current, [field]: value }));
  }

  function updateLine(id: string, field: Exclude<keyof QuoteLine, "id">, value: string) {
    setQuote((current) => ({
      ...current,
      lines: current.lines.map((line) => line.id === id
        ? { ...line, [field]: value, ...(field === "product" ? { productId: undefined } : {}) }
        : line),
    }));
  }

  function linkProduct(id: string, productId: string) {
    const product = products.find((item) => item.id === productId);
    setQuote((current) => ({
      ...current,
      lines: current.lines.map((line) => line.id === id ? {
        ...line,
        productId: product?.id,
        product: product?.name ?? line.product,
        unitPrice: product ? (current.currency === brand.currency ? String(product.price) : "") : line.unitPrice,
      } : line),
    }));
  }

  function getFormData() {
    const normalized = { ...quote, number: quote.number.trim(), title: quote.title.trim(), customer: quote.customer.trim() };
    if (!normalized.number || !normalized.title || !normalized.customer) {
      setError("Enter a quote number, title, and customer.");
      return;
    }
    setError("");
    return normalized;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = getFormData();
    if (normalized && await persist(normalized)) returnToRecord();
  }

  function returnToRecord() {
    router.push(quote.dealId ? `/deals/${encodeURIComponent(quote.dealId)}` : quotesPath);
  }

  async function persist(normalized: QuoteDraft) {
    if (saving.current) return false;
    saving.current = true;
    setBusy(true);
    try {
      const { id, number, title, customerId, customer, contact, issuedOn, validUntil, currency, lines, notes, showBrand } = normalized;
      await saveQuote({ id, dealId: quote.dealId, number, title, customerId, customer, contact, issuedOn, validUntil, currency, lines, notes, showBrand }, editing);
      clearLocalQuoteDraft(id);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the quote.");
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function prepareEmail() {
    if (!form.current?.reportValidity()) return;
    const normalized = getFormData();
    if (!normalized) return;
    const items = normalized.lines.flatMap((line, index) => {
      const product = line.product.trim() || products.find(item => item.id === line.productId)?.name;
      if (product) return [{ ...line, product }];
      if (line.unitPrice.trim()) return [{ ...line, product: `Item ${index + 1}` }];
      return [];
    });
    if (!items.length) {
      setError("Select a product, type a name, or enter a unit price to prepare the quote email.");
      form.current.querySelector<HTMLInputElement>('[aria-label="Product, line 1"]')?.focus();
      return;
    }
    const lines = items.map((line) => `${line.product} × ${line.quantity}: ${quoteMoney(quoteTotals([line]).total, normalized.currency)}`);
    const body = [`Quote ${normalized.number} for ${normalized.customer}`, ...lines, `Total: ${quoteMoney(quoteTotals(items).total, normalized.currency)}`];
    if (await persist({ ...normalized, lines: items })) {
      setQuotation({
        subject: normalized.title,
        body: body.join("\n"),
        quoteId: normalized.id,
        quoteTotal: normalized.currency + ":" + quoteTotals(items).total,
      });
    }
  }

  return (
    <>
    <form ref={form} id="quote-form" onSubmit={save} className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-center gap-3">
          <Link href={quotesPath} className="icon-btn shrink-0" aria-label="Back to Quotes"><ArrowLeft aria-hidden="true" className="size-4" /></Link>
          <PageHeader eyebrow="Quotes / Builder" title="Quote Builder" description="Build proposals, attach line items, and apply discounts." />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => setPreview(true)}><Eye aria-hidden="true" className="size-4" /> Preview</button>
          <button type="submit" className="btn-secondary" disabled={busy}><Save aria-hidden="true" className="size-4" /> {busy ? "Saving?" : "Save Draft"}</button>
          <button type="button" className="btn-primary" disabled={busy} onClick={prepareEmail}><Send aria-hidden="true" className="size-4" /> Prepare email</button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl bg-clay/10 p-3 text-sm text-clay">{error}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <div className="min-w-0 space-y-5">
          <QuoteCard title="Quote Header">
            <div className="space-y-5 p-4 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label><span className="label">Quote #</span><input className="input" required readOnly={!!samples} maxLength={30} value={quote.number} onChange={(event) => update("number", event.target.value)} /></label>
                <label><span className="label">Title</span><input className="input" required maxLength={140} value={quote.title} onChange={(event) => update("title", event.target.value)} /></label>
                <label><span className="label">Customer</span>
                  {samples ? <input className="input" readOnly value={quote.customer} /> :
                    <select className="select" required value={quote.customerId ?? ""} onChange={event => {
                      const customer = state.customers.find(row => row.id === event.target.value);
                      setQuote(current => ({ ...current, customerId: customer?.id,
                        customer: customer?.company || customer?.name || "", contact: customer?.name.slice(0, 140) ?? "" }));
                    }}>
                      <option value="">Select customer</option>
                      {state.customers.map(row => <option key={row.id} value={row.id}>
                        {row.company ? row.company + " / " : ""}{row.name} {row.email && "(" + row.email + ")"}
                      </option>)}
                    </select>}
                </label>
                <label><span className="label">Contact</span><input className="input" maxLength={140} value={quote.contact} onChange={(event) => update("contact", event.target.value)} /></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="min-w-0"><span className="label">Issue Date</span><input className="input" type="date" required value={quote.issuedOn} onChange={(event) => update("issuedOn", event.target.value)} /></label>
                <label className="min-w-0"><span className="label">Valid Until</span><input className="input" type="date" min={quote.issuedOn} value={quote.validUntil} onChange={(event) => update("validUntil", event.target.value)} /></label>
                <label><span className="label">Currency</span><select className="select" value={quote.currency} onChange={(event) => update("currency", event.target.value)}>{currencies.map((value) => <option key={value}>{value}</option>)}</select></label>
              </div>
            </div>
          </QuoteCard>
          <QuoteCard title="Line Items" actions={<button type="button" className="btn-secondary" disabled={quote.lines.length >= 100} onClick={() => update("lines", [...quote.lines, blankLine(crypto.randomUUID())])}><Plus aria-hidden="true" className="size-4" /> Add Line</button>}>
            <div role="region" aria-label="Quote line items" tabIndex={0} className="overflow-x-auto focus-visible:outline-emerald">
              <table className="w-full min-w-[43rem] text-left text-sm">
                <thead className="border-b border-line bg-paper/60">
                  <tr>
                    {lineColumns.map((label) => <th key={label} scope="col" className="eyebrow px-3 py-3">{label}</th>)}
                    <th scope="col" className="w-10"><span className="sr-only">Remove line</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {quote.lines.map((line, index) => (
                    <tr key={line.id}>
                      <td className="min-w-48 space-y-2 px-3 py-3">
                        <select required className="select" aria-label={`Catalogue product, line ${index + 1}`} value={line.productId ?? ""} onChange={(event) => linkProduct(line.id, event.target.value)}>
                          <option value="">Choose catalogue product</option>
                          {line.productId && !products.some(({ id }) => id === line.productId) && <option value={line.productId}>{line.product || "Previously linked product"}</option>}
                          {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
                        </select>
                        <input className="input" readOnly aria-label={`Product, line ${index + 1}`} value={line.product} />
                      </td>
                      {([
                        ["quantity", "Quantity", "1", "1000000", "1"],
                        ["unitPrice", "Unit price", "0", "10000000", "0.01"],
                        ["discount", "Discount percent", "0", "100", "0.01"],
                        ["tax", "Tax percent", "0", "100", "0.01"],
                      ] as const).map(([field, label, min, max, step]) => (
                        <td key={field} className="px-3 py-3"><input className="input min-w-18" aria-label={`${label}, line ${index + 1}`} type="number" min={min} max={max} step={step} value={line[field]} onChange={(event) => updateLine(line.id, field, event.target.value)} /></td>
                      ))}
                      <td className="whitespace-nowrap px-3 py-3 font-semibold">{quoteMoney(quoteTotals([line]).total, quote.currency)}</td>
                      <td className="pr-2">
                        <button type="button" aria-label={`Remove line ${index + 1}`} className="icon-btn size-7" disabled={quote.lines.length === 1} onClick={() => update("lines", quote.lines.filter(({ id }) => id !== line.id))}><X aria-hidden="true" className="size-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </QuoteCard>
          <QuoteCard title="Notes">
            <div className="p-4 sm:p-6">
              <textarea aria-label="Quote notes" className="textarea" maxLength={2000} value={quote.notes ?? ""} onChange={(event) => update("notes", event.target.value)} />
            </div>
          </QuoteCard>
        </div>
        <aside className="space-y-5" aria-label="Quote totals and options">
          <QuoteCard title="Summary"><QuoteSummary quote={quote} /></QuoteCard>
          <QuoteCard title="Discount Approval">
            <div className={`m-4 flex items-start gap-2 rounded-xl p-3 text-sm sm:m-6 ${needsApproval ? "bg-gold-soft text-orange-ink" : "bg-paper text-muted"}`}>
              <ShieldAlert aria-hidden="true" className="size-4 shrink-0" />
              <p>{needsApproval ? "A line has a discount of 5% or more. Review it with a manager before sharing." : "Discounts of 5% or more are flagged for manager review."}</p>
            </div>
          </QuoteCard>
          <QuoteCard title="Branding">
            <label className="flex items-center gap-2 p-4 text-sm sm:p-6">
              <input type="checkbox" className="size-4 accent-emerald" checked={quote.showBrand} onChange={(event) => update("showBrand", event.target.checked)} />
              Include {brand.name} in the preview
            </label>
          </QuoteCard>
        </aside>
      </div>
      {preview && <Modal open onClose={() => setPreview(false)} title={quote.title || "Quote preview"} description={quote.number} size="lg">
        {quote.showBrand && <p className="eyebrow mb-3">{brand.name}</p>}
        <p className="mb-4 text-sm text-muted">{[quote.customer, quote.contact].filter(Boolean).join(" · ")}</p>
        <ul className="divide-y divide-line border-y border-line">
          {quote.lines.map((line) => <li key={line.id} className="flex justify-between gap-4 py-3 text-sm"><span>{line.product || "Untitled item"} × {line.quantity || "0"}</span><span className="shrink-0 font-semibold">{quoteMoney(quoteTotals([line]).total, quote.currency)}</span></li>)}
        </ul>
        <QuoteSummary quote={quote} />
      </Modal>}
    </form>
    {quotation && <ComposeMail
      quotation={quotation}
      recipient={state.customers.find(customer => customer.id === quote.customerId)?.email
        || state.deals.find(item => item.id === quote.dealId)?.email}
      onClose={() => setQuotation(undefined)}
      onSaved={message => {
        setQuotation(undefined);
        if (message.folder === "sent") void reloadWorkspace();
        returnToRecord();
      }}
    />}
    </>
  );
}
