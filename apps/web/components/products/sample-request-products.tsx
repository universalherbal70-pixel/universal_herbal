"use client";
import { SampleActions } from "./sample-actions";
import { RelatedHeading } from "@/components/ui/related-heading";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CompanyRecords } from "@/components/accounts/company-records";
import { MessageSquare, Plus } from "lucide-react";
import { SampleDescriptionModal } from "./sample-description-modal";
import type { SampleRequest } from "@herbal/types";
import { getSampleProducts } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleErrorText, sampleNumber, sampleWorkflow } from "@/lib/sample-requests";
import { useToast } from "@/components/ui/toast";
import { SampleProductAddModal } from "./sample-product-add-modal";

export function SampleRequestProducts({ sample, onUpdated, backHref }: {
  sample: SampleRequest; onUpdated: (row: SampleRequest) => void; backHref: string;
}) {
  const { state, hydrated, user, error: catalogueError } = useCrm();
  const { toast } = useToast();
  const [items, setItems] = useState<SampleRequest[]>();
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getSampleProducts(sample.id, controller.signal).then(rows => {
      if (!controller.signal.aborted) setItems(rows);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(sampleErrorText(cause));
    });
    return () => controller.abort();
  }, [sample.id, attempt]);

  const rows = items?.map(row => row.id === sample.id ? sample : row);
  const selected = rows?.find(row => row.id === selectedId);
  const included = new Set(rows?.map(row => row.productId));
  const available = state.products.filter(row => row.status !== "archived" && !included.has(row.id));
  const query = backHref.includes("?") ? backHref.slice(backHref.indexOf("?")) : "";

  return <>
    <CompanyRecords heading="Sample products" kind="products" rows={rows ?? []} sampleCustomerId={sample.customerId}
      fields={row => [row.productName, row.productSku, sampleNumber(row.number), row.application, sampleWorkflow(row).label,
        row.discussion ?? "", row.samplingNotes ?? "", row.feedback ?? "", row.followUpNotes ?? ""]}
      addAction={hasAdminAccess(user?.role) ? <button type="button" aria-label="Add product" aria-haspopup="dialog"
        className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline disabled:opacity-50"
        disabled={!items || !hydrated} onClick={() => setAdding(true)}>
        <Plus className="size-4" /> Add
      </button> : null}
      emptyText={error ? <span role="alert" className="text-clay">{error}{" "}
        <button type="button" className="underline" onClick={() => { setError(""); setAttempt(n => n + 1); }}>Retry</button>
      </span> : !rows ? "Loading products..." : "No products on this request."}>
      {row => <>
        <RelatedHeading actions={<SampleActions row={row} currentId={sample.id} onChange={saved => {
          setItems(current => current?.flatMap(item => item.id !== row.id ? [item] : saved ? [saved] : []));
          if (saved?.id === sample.id) onUpdated(saved);
        }} />}>
        <Link href={"/samples/" + encodeURIComponent(row.id) + query}
          aria-current={row.id === sample.id ? "page" : undefined}
          className="font-semibold text-forest hover:underline">{row.productName}</Link>
        </RelatedHeading>
        <p className="text-xs text-muted">{row.productSku} &middot; {sampleNumber(row.number)}</p>
        <p>{row.quantity} &middot; {sampleWorkflow(row).label}</p>
        {row.application && <p className="text-xs text-muted">{row.application}</p>}
        {row.discussion && <p className="line-clamp-2 text-xs text-ink-soft">
          <strong>Discussed</strong> &middot; {row.discussion}
        </p>}
        {(!hasAdminAccess(user?.role) || !(row.discussion || row.samplingNotes || row.feedback || row.followUpNotes || row.followUpOn)) && (
          <button type="button" aria-haspopup="dialog" aria-label={"Product details for " + row.productName}
          className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-forest hover:underline"
          onClick={() => setSelectedId(row.id)}>
          <MessageSquare className="size-3.5" aria-hidden="true" />
          {!hasAdminAccess(user?.role) ? "View details" : "Add details"}
          </button>
        )}
      </>}
    </CompanyRecords>
    {selected && <SampleDescriptionModal key={selected.id} item={selected} editable={hasAdminAccess(user?.role)}
      close={() => setSelectedId(undefined)} saved={updated => {
        setItems(current => current?.map(row => row.id === updated.id ? updated : row));
        if (updated.id === sample.id) onUpdated(updated);
        setSelectedId(undefined);
        toast({ title: "Product details saved", description: updated.productName });
      }} />}
    {hasAdminAccess(user?.role) && hydrated && items && !available.length &&
      <p className="mt-2 text-xs text-muted">{catalogueError || "No other catalogue products are available."}</p>}
    {adding && <SampleProductAddModal existing={sample}
      related={rows?.map(row => ({ id: row.id, name: row.productName,
        detail: [row.productSku, row.quantity, row.application, sampleWorkflow(row).label].filter(Boolean).join(" / ") }))} customers={state.customers} products={available}
      defaultCustomerId={sample.customerId} defaultContact={sample.contactPerson} defaultAssignee={sample.assigneeId}
      assignees={[{ id: sample.assigneeId, name: sample.assigneeName }]} catalogueError={catalogueError}
      onClose={() => setAdding(false)} onSaved={saved => {
        setItems(saved);
        const updated = saved.find(row => row.id === sample.id);
        if (updated) onUpdated(updated);
        setAdding(false);
        toast({ title: "Sample products updated", description: saved.length + " products on this request" });
      }} />}
  </>;
}
