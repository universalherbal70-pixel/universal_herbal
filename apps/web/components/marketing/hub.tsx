"use client";
import { hasAdminAccess } from "@herbal/types";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
  useMutation,
} from "@tanstack/react-query";
import { io } from "socket.io-client";
import { Plus, CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { useCrm } from "@/lib/crm-store";
import {
  api,
  channels,
  sections,
  date,
  money,
  pathFor,
  type Catalogue,
  type Row,
  type Report,
} from "./model";
import { CampaignDetail } from "./detail";
import { Audiences } from "./audiences";
import { Editor } from "./editor";
import { Tabs } from "@/components/ui/tabs";
import { SearchFilters } from "@/components/ui/search-filters";
import { Performance, CampaignOverviewCards } from "./performance";
import type { Run } from "./connections";

type Section = keyof typeof sections;
const presets: Partial<Record<Section, string>> = {
  "email-marketing": "Email",
  "whatsapp-marketing": "WhatsApp",
  events: "Exhibition",
};
export function MarketingHub({ section }: { section: Section }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 10000 } } }),
  );
  const { user } = useCrm();
  return user ? (
    <QueryClientProvider client={client}>
      <Workspace key={section + user.id} section={section} />
    </QueryClientProvider>
  ) : (
    <p role="status">Loading marketing…</p>
  );
}
function EmailConnection({ configured }: { configured: boolean }) {
  const cache = useQueryClient();
  const check = useMutation({
    mutationFn: () => api<{ issues: string[] }>("email/check", {}),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["marketing", "catalogue"] }),
  });
  return (
    <section className="card space-y-3 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">
            {configured ? "Email delivery configured" : "Email setup required"}
          </h2>
          <p className="text-muted">Check SMTP and the public unsubscribe page without sending a message.</p>
        </div>
        <button className="btn-secondary" disabled={check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? "Checking?" : "Check email connection"}
        </button>
      </div>
      {check.error && (
        <p role="alert" className="text-clay">
          {check.error.message}
        </p>
      )}
      {check.data &&
        (check.data.issues.length ? (
          <ul role="status" className="list-disc space-y-1 pl-5 text-clay">
            {check.data.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-forest">
            SMTP and the unsubscribe page passed verification. Delivery is enabled.
          </p>
        ))}
    </section>
  );
}

function Workspace({ section }: { section: Section }) {
  const params = useSearchParams(),
    router = useRouter(),
    cache = useQueryClient();
  const { user } = useCrm(),
    admin = hasAdminAccess(user?.role);
  const { toast } = useToast();
  const id = params.get("campaign");
  const [editor, edit] = useState<Row | null | undefined>(params.get("new") === "1" ? null : undefined);
  const catalogue = useQuery({
    queryKey: ["marketing", "catalogue"],
    queryFn: () => api<Catalogue>("catalogue"),
    refetchInterval: 60000,
  });
  const report = useQuery({
    queryKey: ["marketing", "report"],
    queryFn: () => api<Report>("report"),
    refetchInterval: 30000,
  });
  useEffect(() => {
    const url =
      process.env.NEXT_PUBLIC_MARKETING_SOCKET_URL ||
      (window.location.hostname === "localhost" ? "http://localhost:4000" : window.location.origin);
    const socket = io(url, {
      path: "/marketing-live",
      transports: ["websocket"],
      auth: (done) => {
        void api<{ token: string }>("live")
          .then(done)
          .catch(() => done({}));
      },
      reconnectionAttempts: 3,
    });
    let timer: ReturnType<typeof setTimeout>;
    socket.on("marketing:changed", () => {
      clearTimeout(timer);
      timer = setTimeout(() => void cache.invalidateQueries({ queryKey: ["marketing"] }), 400);
    });
    return () => {
      clearTimeout(timer);
      socket.disconnect();
    };
  }, [cache]);
  const mutation = useMutation({
    mutationFn: ({ task }: { task: () => Promise<unknown>; message: string }) => task(),
    onSuccess: async (_, variables) => {
      await cache.invalidateQueries({ queryKey: ["marketing"] });
      toast({ title: variables.message });
    },
    onError: (e) => toast({ title: e.message, tone: "error" }),
  });
  const run: Run = (task, message = "Campaign updated") => mutation.mutate({ task, message });
  const busy = mutation.isPending;
  const data = catalogue.data,
    summary = report.data;
  if (catalogue.error || report.error)
    return (
      <p role="alert" className="card p-4 text-clay">
        {catalogue.error?.message ?? report.error?.message}{" "}
        <button className="underline" onClick={() => void cache.invalidateQueries()}>
          Retry
        </button>
      </p>
    );
  if (!summary || !data) return <p role="status">Loading marketing records…</p>;
  const rows = summary.campaigns.filter((r) => r.status !== "Archived");
  const preset = presets[section];
  const close = () => {
    edit(undefined);
    mutation.reset();
    if (params.has("new")) router.replace("/marketing/campaigns");
  };
  return (
    <div className="space-y-5">
      {id ? (
        <CampaignDetail
          key={id}
          id={id}
          admin={admin}
          report={summary}
          data={data}
          busy={busy}
          run={run}
          edit={edit}
        />
      ) : (
        <>
          <PageHeader
            eyebrow="Marketing"
            title={sections[section]}
            actions={
              <>
                {section !== "campaigns" && (
                  <Link className="btn-secondary" href="/marketing/campaigns">
                    All campaigns
                  </Link>
                )}
                {admin && (
                  <button
                    className="btn-primary"
                    onClick={() => {
                      mutation.reset();
                      edit(null);
                    }}
                  >
                    <Plus className="size-4" />
                    Create campaign
                  </button>
                )}
              </>
            }
          />
          {!["audience", "lead-generation"].includes(section) && (
            <CampaignOverviewCards rows={preset ? rows.filter((r) => r.channel === preset) : rows} />
          )}
          {admin && preset === "Email" && <EmailConnection configured={data.ready.Email} />}
          {preset === "WhatsApp" && data.ready[preset] === false && (
            <p className="card p-4 text-sm text-clay">
              {preset} delivery is disabled. You can prepare drafts and collect approval. Connect an
              authorized provider and unsubscribe URL before scheduling.
            </p>
          )}
          {section === "reports" && <Performance data={data} rows={rows} />}
          {section === "audience" ? (
            <Audiences
              admin={admin}
              busy={busy}
              data={data}
              change={(body) => run(() => api("consent", body), "Consent updated")}
            />
          ) : section === "lead-generation" ? (
            <Leads data={data} rows={rows} />
          ) : section === "automation" ? (
            <Automation rows={rows} report={summary} />
          ) : (
            <Listing
              data={data}
              rows={summary.campaigns}
              preset={preset}
              showCalendar={params.get("view") === "calendar"}
              status={params.get("status") ?? ""}
            />
          )}
          {section === "dashboard" && <Performance data={data} rows={rows} />}
        </>
      )}
      {editor !== undefined && admin && (
        <Editor
          row={editor ?? undefined}
          channel={preset ?? "Email"}
          data={data}
          close={close}
          busy={busy}
          error={mutation.error?.message ?? ""}
          save={(plan) =>
            run(async () => {
              const result = await api<{ id: string }>(
                editor ? "campaigns/" + encodeURIComponent(editor.id) : "campaigns",
                { plan, revision: editor?.version },
                editor ? "PATCH" : "POST",
              );
              edit(undefined);
              router.replace(pathFor(result.id));
            }, "Draft saved")
          }
        />
      )}
    </div>
  );
}
function Listing({
  data,
  rows,
  preset,
  status: initial,
  showCalendar,
}: {
  data: Catalogue;
  rows: Row[];
  preset?: string;
  status: string;
  showCalendar: boolean;
}) {
  const [status, filter] = useState(initial),
    [channel, select] = useState(preset ?? ""),
    [q, search] = useState(""),
    [page, setPage] = useState(1),
    [calendar, toggle] = useState(showCalendar);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const query = useQuery({
    queryKey: ["marketing", "list", q, status, channel, page],
    queryFn: () =>
      api<{ total: number; rows: Row[] }>(
        "campaigns?" + new URLSearchParams({ q, status, channel, page: String(page) }),
      ),
    refetchInterval: 30000,
  });
  const total = query.data?.total ?? 0;
  const candidates = rows.filter(
    (r) =>
      (!channel || r.channel === channel) &&
      r.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (!calendar || (r.startAt && r.endAt && r.startAt.slice(0, 7) <= month && r.endAt.slice(0, 7) >= month)),
  );
  const upcoming = candidates.filter((r) => (status ? r.status === status : r.status !== "Archived"));
  return (
    <section className="card overflow-hidden" aria-label="Campaign list">
      <div className="flex flex-col gap-3 border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters
          label="Search campaigns"
          placeholder="Search campaigns"
          search={q}
          onSearch={(value) => {
            search(value);
            setPage(1);
          }}
        >
          {!preset && (
            <select
              className="select w-auto py-2 text-[11.5px]"
              aria-label="Channel"
              value={channel}
              onChange={(e) => {
                select(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {channels.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
          <button className="btn-secondary" onClick={() => toggle(!calendar)}>
            <CalendarDays className="size-4" />
            {calendar ? "List view" : "Campaign calendar"}
          </button>
        </SearchFilters>
        <Tabs
          className="max-w-full"
          layoutId="marketing-status"
          value={status}
          onChange={(next) => {
            filter(next);
            setPage(1);
          }}
          items={["", "Draft", "Pending", "Approved", "Scheduled", "Active", "Completed", "Archived"].map(
            (id) => ({
              id,
              label: id || "All campaigns",
              count: candidates.filter((r) => (id ? r.status === id : r.status !== "Archived")).length,
            }),
          )}
        />
      </div>
      {calendar ? (
        <div className="space-y-3 p-4">
          <input
            type="month"
            aria-label="Calendar month"
            className="input max-w-52"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          {upcoming.map((r) => (
            <Link key={r.id} className="block border-t border-line py-3 text-sm" href={pathFor(r.id)}>
              <strong>
                {date(r.startAt)} – {date(r.endAt)}
              </strong>{" "}
              · {r.name} · {r.plan?.venue} · {r.status}
            </Link>
          ))}
          {!upcoming.length && <p className="text-sm text-muted">No matching campaigns this month.</p>}
        </div>
      ) : (
        <>
          <div role="region" aria-label="Campaigns" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-forest">
            <table className="data-table min-w-[760px] [&_tbody_td]:px-3 [&_tbody_td]:py-2.5 [&_thead_th]:px-3">
              <thead>
                <tr>
                  {["Campaign", "Type", "Status", "Owner", "Start", "End", "Spend"].map((h) => (
                    <th key={h} className="eyebrow whitespace-nowrap px-3 py-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {query.data?.rows.map((r) => (
                  <tr className="border-t border-line hover:bg-mint/20" key={r.id}>
                    <td className="min-w-44 p-3">
                      <Link className="font-bold text-ink hover:text-emerald" href={pathFor(r.id)}>
                        {r.name}
                      </Link>
                      {r.plan?.venue && <p className="text-xs text-muted">{r.plan.venue}</p>}
                    </td>
                    <td className="p-3">{r.channel}</td>
                    <td className="p-3">
                      <span
                        className={`chip ${r.status === "Active" ? "bg-emerald-50 text-emerald-800" : r.status === "Pending" ? "bg-amber-50 text-amber-900" : r.status === "Scheduled" ? "bg-mint text-forest" : "bg-paper text-ink-soft"}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    {[
                      data.owners.find((o) => o.id === r.plan?.ownerId)?.name ?? "—",
                      date(r.startAt),
                      date(r.endAt),
                      money(r.spend30d),
                    ].map((v, i) => (
                      <td className="whitespace-nowrap p-3" key={i}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!query.data?.rows.length && (
            <p className="p-4 text-sm text-muted">
              {query.error?.message ?? (query.isLoading ? "Loading…" : "No matching campaigns.")}
            </p>
          )}
          <Pagination
            label="Campaigns"
            page={page}
            pageCount={Math.ceil(total / 20)}
            start={(page - 1) * 20 + 1}
            end={Math.min(page * 20, total)}
            total={total}
            onPageChange={setPage}
          />
        </>
      )}
    </section>
  );
}
function Leads({ data, rows }: { data: Catalogue; rows: Row[] }) {
  const [q, search] = useState("");
  const links = new Map(
    rows.flatMap((r) => r.links.filter((l) => l.kind === "lead").map((l) => [l.recordId, r] as const)),
  );
  const pages = usePagination(
    data.leads.filter((l) =>
      [l.name, l.source, l.company, l.stage, links.get(l.id)?.name]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
    ),
    q,
  );
  return (
    <section className="card overflow-hidden text-sm">
      <div className="border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters
          label="Search leads"
          placeholder="Search leads, source or campaign"
          search={q}
          onSearch={search}
        >
          <Link className="btn-secondary" href="/deals">
            Deals pipeline
          </Link>
        </SearchFilters>
      </div>
      <p className="px-4 py-3 text-xs text-muted">Create or link leads from the Leads tab of a campaign.</p>
      {pages.items.map((l) => {
        const row = links.get(l.id);
        return (
          <div key={l.id} className="flex flex-wrap justify-between gap-2 border-t border-line px-4 py-3">
            <span>
              {l.name} · {l.company} · {l.source} · {l.stage}
            </span>
            {row ? (
              <Link className="underline" href={pathFor(row.id)}>
                {row.name}
              </Link>
            ) : (
              <span className="text-muted">Unattributed</span>
            )}
          </div>
        );
      })}
      <Pagination label="Leads" {...pages} />
    </section>
  );
}
function Automation({ rows, report }: { rows: Row[]; report: Report }) {
  const work = rows.filter(
    (r) => r.plan && ["Scheduled", "Approved", "Active", "Completed"].includes(r.status),
  );
  return (
    <section className="card space-y-4 p-5 text-sm">
      <h2 className="font-semibold">Campaign execution</h2>
      <p>
        Schedule an approved campaign to start and finish automatically. Email and WhatsApp require consent.
        Open Content for delivery attempts and errors.
      </p>
      {work.map((r) => (
        <Link className="block border-t border-line py-2" key={r.id} href={pathFor(r.id)}>
          <strong>{r.name}</strong> · {r.status} · {date(r.startAt)} – {date(r.endAt)}
          <p className="text-muted">
            {report.deliveries
              .filter((d) => d.campaignId === r.id)
              .map((d) => d.status + " " + d._count)
              .join(" · ")}
          </p>
        </Link>
      ))}
      {!work.length && <p className="text-muted">No approved campaigns yet.</p>}
      <Link className="btn-secondary" href="/automation/workflows">
        CRM workflows
      </Link>
    </section>
  );
}
