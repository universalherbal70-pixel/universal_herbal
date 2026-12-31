"use client";
import { RelatedHeading, RelatedQuote } from "@/components/ui/related-heading";
import { AdminOrderActions } from "@/components/orders/admin-order-actions";
import { CustomerActions } from "@/components/customers/customer-actions";
import { DealActions } from "@/components/deals/deal-actions";
import { useRouter } from "next/navigation";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AddRelatedOrder } from "./new-order-modal";
import { OrderRelatedRecords } from "./order-related-records";
import type { Order, SampleRequest, SalesActivityKind } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { CompanyRecords } from "@/components/accounts/company-records";
import { RecordSamples } from "@/components/products/record-samples";
import { RelatedPayments } from "@/components/accounts/related-payments";
import { DocumentsWorkspace } from "@/components/documents/documents-workspace";
import { QuickActions, RecordOverview } from "@/components/accounts/record-overview";
import { AllActivities } from "@/components/activity/all-activities";
import { useQuotes } from "@/components/quotes/quotes";

type OrderWorkspaceProps = { header: ReactNode; overview: ReactNode; children: ReactNode } &
  ({ sample: SampleRequest; sampleProducts?: ReactNode; salesOrder?: never } | { salesOrder: Order; sample?: never; sampleProducts?: never });

export function OrderWorkspace({ sample, sampleProducts, salesOrder, header, overview, children }: OrderWorkspaceProps) {
  const router = useRouter();
  const request = sample ?? salesOrder;
  const { state, hydrated, error: catalogueError } = useCrm();
  const { data: quotes, error: quoteError, removeFromList } = useQuotes();
  const [panel, setPanel] = useState<"Overview" | "Activities" | "Contact files">("Activities");
  const [quickKind, setQuickKind] = useState<SalesActivityKind>();
  const contact = state.customers.find(row => row.id === request.customerId);
  const orders = state.orders.filter(row => row.customerId === request.customerId);
  const deals = state.deals.filter(row => row.details?.linkedContactIds?.includes(request.customerId));
  const customerQuotes = quotes?.rows.filter(row => row.customerId === request.customerId);
  const recordLink = "font-semibold text-forest hover:underline";
  const card = "card [overflow-wrap:anywhere]";
  const scope = {
    sample, salesOrder, contact: { id: request.customerId, name: contact?.name || request.customerName },
    records: new Set(["contact:" + request.customerId]), emails: new Set<string>(),
    quickKind, closeQuickAction: () => setQuickKind(undefined),
  };

  const timeline = (
    <section aria-label={sample ? "Sample workspace" : "Sales order workspace"} className="scroll-thin min-w-0 space-y-4 [overflow-wrap:anywhere]">
      <div className="grid grid-cols-3 overflow-hidden rounded-t-lg border border-line bg-surface">
        {(["Overview", "Activities", "Contact files"] as const).map(name => <button key={name} type="button"
          className={cn("border-r border-line px-1 py-3 text-xs last:border-0 xl:text-sm", panel === name ? "font-semibold" : "border-transparent bg-paper text-muted")}
          aria-pressed={panel === name} onClick={() => setPanel(name)}>{name}</button>)}
      </div>
      {panel === "Overview" ? <>
        {overview}
      </> : panel === "Contact files" ? <section className={cn(card, "space-y-3 p-4")}>
        <p className="text-sm text-muted">Files shared across records for {scope.contact.name}</p>
        <DocumentsWorkspace key={request.customerId} scope={{ kind: "contact", ...scope.contact }} />
      </section> : <>
        <p className="px-1 text-xs text-muted">{sample ? "Sample" : "Order"} events and contact activity for {scope.contact.name}. New activities are saved to this contact.</p>
        <AllActivities key={request.customerId} company={scope} />
      </>}
    </section>
  );
  const relatedRecords = (
    <>
        {sampleProducts}
        {sample && contact && <RecordSamples key={sample.groupId ?? sample.id} sample={sample} contacts={[contact]} />}
        {salesOrder && <OrderRelatedRecords key={salesOrder.id} order={salesOrder} />}
        <CompanyRecords kind="contacts" sampleCustomerId={request.customerId} rows={[scope.contact]}
          fields={row => [row.name, contact?.company, contact?.email, contact?.phone]}>
          {row => <div className="grid gap-2">
            <RelatedHeading actions={contact && <CustomerActions compact customer={contact} />}><Link className={recordLink} href={"/customers/" + row.id}>{row.name}</Link></RelatedHeading>
            {contact?.company && <span>{contact.company}</span>}
            {contact?.email && <a href={"mailto:" + contact.email}>{contact.email}</a>}
            {contact?.phone && <a href={"tel:" + contact.phone}>{contact.phone}</a>}
          </div>}
        </CompanyRecords>
        {customerQuotes ? <CompanyRecords kind="quotes" sampleCustomerId={request.customerId} rows={customerQuotes}
          fields={row => [row.number, row.title, row.status]}>
          {row => <RelatedQuote quote={row} onDeleted={removeFromList} />}
        </CompanyRecords> : <p className="card p-4 text-sm">{quoteError || "Loading quotes..."}</p>}
        {hydrated ? <>
          <CompanyRecords kind="deals" sampleCustomerId={request.customerId} rows={deals} fields={row => [row.name, row.stage]}>
            {row => <RelatedHeading actions={<DealActions deal={row} />}><Link className={recordLink} href={"/deals/" + row.id}>{row.name}</Link></RelatedHeading>}
          </CompanyRecords>
          <RelatedPayments orders={orders} />
          <CompanyRecords kind="orders" sampleCustomerId={request.customerId} rows={orders}
            addAction={<AddRelatedOrder companyId={sample?.companyId ?? undefined} orders={orders} customerIds={[request.customerId]} />} fields={row => [row.number, row.status]}>
            {row => <RelatedHeading actions={<AdminOrderActions compact order={row} onDeleted={salesOrder?.id === row.id ? () => router.replace("/orders") : undefined} />}><Link className={recordLink} href={"/orders/" + row.id}>{row.number}</Link></RelatedHeading>}
          </CompanyRecords>
        </> : <p className="card p-4 text-sm">{catalogueError || "Loading records..."}</p>}
    </>
  );

  return <>
    <RecordOverview sample={!!sample} salesOrder={!!salesOrder} timeline={timeline} relatedRecords={relatedRecords} onDocuments={() => setPanel("Contact files")}>
      <section className={card}>
        {header}
        <QuickActions setDocuments={() => setPanel("Contact files")} setQuickKind={kind => { setPanel("Activities"); setQuickKind(kind); }} />
      </section>
      {children}
    </RecordOverview>
  </>;
}
