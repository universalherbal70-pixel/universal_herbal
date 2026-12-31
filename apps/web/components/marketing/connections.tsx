"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createLead, createDeal, listSampleAssignees } from "@/lib/api";
import { SampleRequestForm } from "@/components/products/sample-request-form";
import { useCrm } from "@/lib/crm-store";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { type Row, type Catalogue, money } from "./model";
import type { LeadSource } from "@herbal/types";
export type Run = (task: () => Promise<unknown>, success?: string) => void;
export type Change = (endpoint: string, value: unknown, method?: string) => void;
export function Connections({
  row,
  data,
  kind,
  admin,
  busy,
  change,
  run,
  link,
}: {
  row: Row;
  data: Catalogue;
  kind: "lead" | "sample" | "deal" | "quote" | "order";
  admin: boolean;
  busy: boolean;
  change: Change;
  run: Run;
  link: (kind: string, id: string) => Promise<unknown>;
}) {
  const { state, user } = useCrm();
  const [form, show] = useState(false);
  const [q, search] = useState("");
  const assignees = useQuery({
    queryKey: ["marketing", "assignees"],
    queryFn: () => listSampleAssignees(),
    enabled: form && kind === "sample",
  });
  const options = {
    lead: {
      name: "Leads",
      href: "/leads",
      rows: data.leads.map((l) => ({ id: l.id, label: [l.name, l.company, l.source, l.stage] })),
    },
    sample: {
      name: "Sample requests",
      href: "/samples",
      rows: data.samples.map((s) => ({
        id: s.id,
        label: [
          "#" + s.number,
          s.customerName,
          s.productName,
          s.trialStatus,
          s.dispatchedOn,
          s.trackingNumber,
          s.feedback,
          s.conversionStatus,
        ],
      })),
    },
    deal: {
      name: "Deals",
      href: "/deals",
      rows: data.deals.map((d) => ({ id: d.id, label: [d.name, d.company, d.stage, money(d.value)] })),
    },
    quote: {
      name: "Quotations",
      href: "/inventory/quotes",
      rows: data.quotes.map((d) => ({ id: d.id, label: [d.number, d.title, d.status] })),
    },
    order: {
      name: "Sales orders",
      href: "/orders",
      rows: data.orders.map((o) => ({
        id: o.id,
        label: [
          o.number,
          data.customers.find((c) => c.id === o.customerId)?.name,
          money(o.total),
          o.status,
          o.courierPartner,
          o.paymentStatus,
          o.financeDocument?.number,
        ],
      })),
    },
  }[kind];
  const selected = new Set(row.links.filter((l) => l.kind === kind).map((l) => l.recordId));
  const all = options.rows.map((o) => ({ id: o.id, name: o.label.filter(Boolean).join(" · ") }));
  const matching = all.filter((o) => !selected.has(o.id) && o.name.toLowerCase().includes(q.toLowerCase()));
  const pages = usePagination(
    [...selected].map((id) => all.find((o) => o.id === id) ?? { id, name: "Record unavailable · " + id }),
    row.id + kind,
  );
  return (
    <section className="card space-y-3 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {options.name} · {pages.total}
        </h3>
        <Link href={options.href} className="text-forest underline">
          Open {options.name}
        </Link>
      </div>
      {pages.items.map((o) => (
        <div key={o.id} className="flex items-center justify-between gap-3 border-t border-line pt-2">
          {kind !== "quote" ? (
            <Link className="underline" href={options.href + "/" + encodeURIComponent(o.id)}>
              {o.name}
            </Link>
          ) : (
            <span>{o.name}</span>
          )}
          {admin && (
            <button
              className="text-xs text-clay"
              disabled={busy}
              onClick={() => change("links", { kind, recordId: o.id }, "DELETE")}
            >
              Unlink
            </button>
          )}
        </div>
      ))}
      {admin &&
        kind === "sample" &&
        data.samples
          .filter(
            (s) =>
              selected.has(s.id) && s.trialStatus === "Trial complete" && s.conversionStatus === "Pending",
          )
          .map((s) => (
            <form
              key={s.id}
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                change("samples/" + encodeURIComponent(s.id) + "/convert", {
                  value: Number(new FormData(event.currentTarget).get("value")),
                });
              }}
            >
              <label>
                Sample #{s.number} · Deal value ₹{" "}
                <input
                  className="input max-w-36"
                  name="value"
                  type="number"
                  min="0"
                  max="2000000000"
                  required
                />
              </label>
              <button className="btn-primary" disabled={busy || !s.feedback?.trim()}>
                Convert to deal
              </button>
              {!s.feedback?.trim() && <span>Add trial feedback first.</span>}
            </form>
          ))}
      <Pagination label={options.name} {...pages} />
      {admin && (
        <>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              change("links", { kind, recordId: new FormData(e.currentTarget).get("id") });
            }}
          >
            <input
              className="input max-w-52"
              value={q}
              aria-label={"Search " + options.name} placeholder={"Search " + options.name}
              onChange={(e) => search(e.target.value)}
            />
            <select
              key={q + pages.total} aria-label={"Select existing record for " + options.name}
              name="id"
              className="select min-w-36 max-w-full flex-1"
              required
              defaultValue=""
            >
              <option disabled value="">
                Select existing record
              </option>
              {matching.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <button className="btn-secondary" disabled={busy}>
              Link to campaign
            </button>
          </form>
          {["lead", "deal", "sample"].includes(kind) && (
            <button className="btn-secondary" onClick={() => show(!form)}>
              {form ? "Cancel" : "New " + kind}
            </button>
          )}
          {form &&
            kind === "sample" &&
            (assignees.data ? (
              <SampleRequestForm
                customers={state.customers}
                products={state.products.filter((p) => !row.plan || row.plan.products.includes(p.id))}
                defaultAssignee={user!.id}
                assignees={assignees.data}
                catalogueError={null}
                onClose={() => show(false)}
                onSaved={(item) => {
                  show(false);
                  run(() => link(kind, item.id), "Sample request linked");
                }}
              />
            ) : (
              <p>{assignees.error?.message ?? "Loading sample form…"}</p>
            ))}
          {form && (kind === "lead" || kind === "deal") && (
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const value = (k: string) => String(f.get(k) ?? "").trim();
                run(async () => {
                  const saved = await (kind === "lead" ? createLead : createDeal)({
                    name: value("name"),
                    company: value("company"),
                    email: value("email"),
                    value: Number(value("amount")),
                    stage: kind === "deal" ? "qualified" : "new",
                    probability: null,
                    source: value("source") as LeadSource,
                    tags: ["campaign:" + row.id],
                  });
                  show(false);
                  try {
                    await link(kind, saved.id);
                  } catch {
                    throw new Error("Record saved. Select it above to finish linking it.");
                  }
                }, "Created and linked " + kind);
              }}
            >
              <input className="input" aria-label="Name" placeholder="Name" required name="name" minLength={2} />
              <input className="input" aria-label="Company" placeholder="Company" name="company" />
              <input type="email" className="input" required aria-label="Email" placeholder="Email" name="email" />
              <input type="number" name="amount" aria-label="Value ₹" placeholder="Value ₹" className="input" min={0} required />
              <select
                className="select"
                name="source"
                aria-label="Lead source"
                defaultValue={
                  row.channel === "Exhibition" ? "expo" : row.channel === "WhatsApp" ? "whatsapp" : "unknown"
                }
              >
                {[
                  "unknown",
                  "website",
                  "expo",
                  "whatsapp",
                  "referral",
                  "instagram",
                  "marketplace",
                  "cold-call",
                ].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <button className="btn-primary" disabled={busy}>
                Save {kind}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
