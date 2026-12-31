"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tabs } from "@/components/ui/tabs";
import { Pagination } from "@/components/ui/pagination";
import { PageHeader } from "@/components/ui/page-header";
import { documentFileUrl } from "@/lib/api";
import { Performance } from "./performance";
import { Connections, type Run, type Change } from "./connections";
import { api, date, money, tabs, type Catalogue, type Detail, type Row, type Report } from "./model";
const actions: Record<string, string[]> = {
  Draft: ["submit", "archive"],
  Pending: ["approve", "reject", "archive"],
  Approved: ["schedule", "revise", "archive"],
  Scheduled: ["cancel", "archive"],
  Active: ["complete", "archive"],
  Completed: ["archive"],
};
const labels: Record<string, string> = {
  submit: "Submit for approval",
  reject: "Return to draft",
  cancel: "Cancel schedule",
  revise: "Revise draft",
};
export function CampaignDetail({
  id,
  data,
  admin,
  busy,
  run,
  edit,
  report,
}: {
  id: string;
  data: Catalogue;
  admin: boolean;
  busy: boolean;
  run: Run;
  edit: (r: Row) => void;
  report: Report;
}) {
  const [tab, select] = useState("Overview"),
    [page, setPage] = useState(1);
  const path = "campaigns/" + encodeURIComponent(id);
  const query = useQuery({
    queryKey: ["marketing", id, page],
    queryFn: () => api<Detail>(path + "?page=" + page),
    refetchInterval: 30000,
  });
  const r = query.data;
  if (!r) return <p role="status">{query.error?.message ?? "Loading campaign…"}</p>;
  const p = r.plan;
  const change: Change = (endpoint, value, method) => run(() => api(path + "/" + endpoint, value, method));
  const editable = admin && r.status !== "Archived";
  const props = {
    row: r,
    data,
    admin: editable,
    busy,
    run,
    change,
    link: (kind: string, recordId: string) => api(path + "/links", { kind, recordId }),
  };
  return (
    <>
      <Link className="text-sm text-forest underline" href="/marketing/campaigns">
        All campaigns
      </Link>
      <PageHeader
        eyebrow={r.channel + " · " + r.status}
        title={r.name}
        description={p?.objective}
        actions={
          editable && (
            <>
              {r.status === "Draft" && (
                <button className="btn-secondary" onClick={() => edit(r)}>
                  Edit campaign
                </button>
              )}
              {(actions[r.status] ?? [])
                .filter((a) => p || a === "archive" || a === "complete")
                .map((a) => (
                  <button
                    key={a}
                    disabled={busy || (a === "schedule" && data.ready[r.channel] === false)}
                    className={a === "archive" ? "btn-secondary" : "btn-primary"}
                    onClick={() => {
                      if (
                        ["archive", "complete", "schedule"].includes(a) &&
                        !window.confirm(
                          a === "schedule"
                            ? "Schedule this approved campaign for execution?"
                            : a === "archive"
                              ? "Archive this campaign and stop queued deliveries?"
                              : "Mark this campaign complete?",
                        )
                      )
                        return;
                      change("action", { action: a, revision: r.version });
                    }}
                  >
                    {labels[a] ?? a[0].toUpperCase() + a.slice(1)}
                  </button>
                ))}
            </>
          )
        }
      />
      <Tabs
        items={tabs.map((id) => ({ id, label: id }))}
        value={tab}
        onChange={select}
        layoutId="campaign-tabs"
      />
      {tab === "Overview" && (
        <div className="card space-y-4 p-5 text-sm">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {Object.entries({
              Owner: data.owners.find((o) => o.id === p?.ownerId)?.name,
              Start: r.startAt && new Date(r.startAt).toLocaleString(),
              End: date(r.endAt),
              Venue: p?.venue,
              "Audience size": p?.audience.length ?? r.reach,
              "Lead target": p?.target,
              "Customer target": p?.conversion,
              "Planned budget": p && money(p.budget),
              "Expected revenue": p && money(p.expected),
            }).map(([k, v]) => (
              <div key={k}>
                <dt className="eyebrow">{k}</dt>
                <dd className="mt-1 font-semibold">{v || v === 0 ? v : "—"}</dd>
              </div>
            ))}
          </dl>
          {!p && <p>Historical campaign. Planning details were not recorded.</p>}
          {p && (
            <p className="text-muted">
              Admin approval is required before scheduling. Editing an approved plan returns it to draft.
            </p>
          )}
          {data.ready[r.channel] === false && (
            <p className="text-clay">
              {r.channel === "Email" ? <Link className="underline" href="/marketing/email-marketing">Check email setup before scheduling.</Link> : "Configure WhatsApp delivery before scheduling."}
            </p>
          )}
        </div>
      )}
      {tab === "Audience" && (
        <section className="card space-y-3 p-5 text-sm">
          <h3 className="font-semibold">Selected contacts and accounts</h3>
          {data.customers
            .filter((c) => p?.audience.includes(c.id))
            .map((c) => (
              <p key={c.id}>
                {c.name} · {c.company} · {c.email} · {c.phone}
              </p>
            ))}
          {data.accounts
            .filter((c) => p?.accounts.includes(c.id))
            .map((c) => (
              <p key={c.id}>
                {c.name} · {c.industry}
              </p>
            ))}
          <Link className="block underline" href="/marketing/audience">
            Review consent and suppressions
          </Link>
        </section>
      )}
      {tab === "Products" && (
        <section className="card space-y-3 p-5 text-sm">
          <h3 className="font-semibold">Ingredients & inventory</h3>
          {data.products
            .filter((o) => p?.products.includes(o.id))
            .map((o) => (
              <div key={o.id} className="border-b border-line pb-3">
                <strong>
                  {o.name} · {o.sku}
                </strong>
                <p>
                  INCI {o.inciName || "—"} · {o.category} · {o.stock} in stock · {o.warehouse}
                </p>
                {/^https?:\/\//i.test(o.sdsUrl) && (
                  <a className="underline" href={o.sdsUrl} target="_blank" rel="noreferrer">
                    Safety data sheet
                  </a>
                )}
              </div>
            ))}
          <h3 className="font-semibold">Technical documents & brochures</h3>
          {data.documents
            .filter((o) => p?.documents.includes(o.id))
            .map((o) => (
              <a className="block underline" key={o.id} href={documentFileUrl(o.id)}>
                {o.name} · {o.category}
              </a>
            ))}
          <Link href="/inventory" className="block underline">
            Open inventory
          </Link>
        </section>
      )}
      {tab === "Content" && (
        <section className="card space-y-4 p-5">
          <strong>{p?.subject || "Campaign content"}</strong>
          <p className="whitespace-pre-wrap break-words text-sm">{p?.body || "No content saved."}</p>
          <p className="eyebrow">Delivery tracking · {r._count.deliveries}</p>
          {report.deliveries
            .filter((d) => d.campaignId === id)
            .map((d) => (
              <span className="chip mr-2" key={d.status}>
                {d.status} · {d._count}
              </span>
            ))}
          {r.deliveries.map((d) => (
            <p className="border-t border-line pt-2 text-sm" key={d.id}>
              {d.address} · {d.status} · Attempts {d.attempts} · {new Date(d.updatedAt).toLocaleString()}{" "}
              {d.error}
            </p>
          ))}
          <Pagination
            label="Deliveries"
            page={page}
            pageCount={Math.ceil(r._count.deliveries / 20)}
            start={(page - 1) * 20 + 1}
            end={Math.min(page * 20, r._count.deliveries)}
            total={r._count.deliveries}
            onPageChange={setPage}
          />
        </section>
      )}
      {tab === "Leads" && <Connections key="lead" kind="lead" {...props} />}
      {tab === "Samples" && (
        <>
          <Connections key="sample" kind="sample" {...props} />
          <p className="text-sm text-muted">
            Open a sample to approve it, record dispatch, enter trial feedback and update its conversion
            status.{" "}
            <Link className="underline" href="/logistics/sample-dispatch">
              Sample logistics
            </Link>
          </p>
        </>
      )}
      {tab === "Deals" && (
        <>
          {(["quote", "deal", "order"] as const).map((kind) => (
            <Connections key={kind} kind={kind} {...props} />
          ))}
          <div className="flex gap-2">
            <Link href="/finance" className="btn-secondary">
              Open Finance
            </Link>
            <Link className="btn-secondary" href="/logistics/sales-dispatch">
              Sales dispatch
            </Link>
          </div>
        </>
      )}
      {tab === "Budget" && (
        <div className="card space-y-4 p-5 text-sm">
          <p>
            Planned {money(p?.budget ?? 0)} · Spent {money(r.spend30d)} · Remaining{" "}
            {money((p?.budget ?? 0) - r.spend30d)}
          </p>
          {editable && p && (
            <form
              key={r.version}
              className="flex flex-wrap gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                change("expense", {
                  revision: r.version,
                  amount: Number(f.get("amount")),
                  reference: f.get("reference"),
                });
              }}
            >
              <input
                className="input max-w-48"
                type="number"
                name="amount"
                min={1}
                required
                aria-label="Expense ₹" placeholder="Expense ₹"
              />
              <input
                name="reference"
                className="input max-w-sm"
                required
                minLength={2}
                aria-label="Invoice reference or description" placeholder="Invoice reference or description"
              />
              <button disabled={busy} className="btn-primary">
                Add expense
              </button>
            </form>
          )}
          {r.events
            .filter((e) => e.action.startsWith("Expense"))
            .map((e) => (
              <p key={e.id}>
                {date(e.createdAt)} · {e.action}
              </p>
            ))}
        </div>
      )}
      {tab === "Analytics" && <Performance rows={[r]} data={data} />}
      {tab === "Activity" && (
        <div className="card divide-y divide-line p-5 text-sm">
          {r.events.length === 0 && "No activity recorded yet."}
          {r.events.map((e) => (
            <div className="py-3" key={e.id}>
              <strong>{e.action}</strong>
              <p className="text-muted">
                {e.actor} · {new Date(e.createdAt).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
