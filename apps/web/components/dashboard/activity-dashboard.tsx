"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, ClipboardCheck, Mail, Phone, Plus, SlidersHorizontal } from "lucide-react";
import type { SalesActivityKind } from "@herbal/types";
import { AreaChart } from "@/components/charts/area-chart";
import { DonutChart } from "@/components/charts/donut-chart";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { useCrm } from "@/lib/crm-store";
import { getSalesActivity, logSalesActivity } from "@/lib/api";
import { activityType, activityTypes, callOutcomes, hours, summarizeActivity, weekdays, weeklyActivity } from "@/lib/sales-activity";
import { cn, formatOptionalDateTime } from "@/lib/utils";

type ActivityData = Awaited<ReturnType<typeof getSalesActivity>>;
type ActivityFilter = "all" | ReturnType<typeof activityType>;
const icons = { call: Phone, email: Mail, meeting: CalendarDays, task: ClipboardCheck };
const count = (value: number) => value.toLocaleString("en-IN");

function ActivityCard({ title, action, children, className }: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("card min-w-0 overflow-hidden", className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="section-title">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export function ActivityDashboard() {
  const { user } = useCrm();
  const [data, setData] = useState<ActivityData>();
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [scope, setScope] = useState("team");
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [weekly, setWeekly] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    getSalesActivity().then((result) => {
      if (current) setData(result);
    }).catch((error: unknown) => {
      if (current) setLoadError(error instanceof Error ? error.message : "Could not load CRM activity.");
    });
    return () => { current = false; };
  }, [reload, user?.id]);

  const summary = data ? summarizeActivity(data.entries.filter((entry) =>
    (scope !== "mine" || entry.actorId === user?.id) &&
    (filter === "all" || activityType(entry.kind) === filter),
  ), data.now) : null;
  const periods = summary ? (weekly ? weeklyActivity(summary.days) : summary.days) : [];
  const maxVolume = Math.max(1, ...periods.map(({ total }) => total));
  const maxHeat = summary ? Math.max(1, ...summary.heatmap.flat()) : 1;
  const feed = summary ? summary.feed.slice(0, showAll ? undefined : 6) : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Dashboard"
        title="Activity Dashboard"
        description="Track calls, emails, meetings, and completed tasks over the last 30 days."
        actions={
          <>
            {user?.role === "admin" ? (
              <select aria-label="Activity scope" className="select w-auto" value={scope} onChange={(event) => setScope(event.target.value)}>
                <option value="team">Whole team</option>
                <option value="mine">My activity</option>
              </select>
            ) : null}
            <button type="button" className="btn-secondary" aria-expanded={showFilters} aria-controls="activity-dashboard-filters" onClick={() => setShowFilters(!showFilters)}>
              <SlidersHorizontal aria-hidden="true" className="size-4" /> Filters
            </button>
            <button type="button" className="btn-primary" disabled={!data} onClick={() => setLogOpen(true)}>
              <Plus aria-hidden="true" className="size-4" /> Log Activity
            </button>
          </>
        }
      />

      <div id="activity-dashboard-filters" hidden={!showFilters}>
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <label htmlFor="activity-type-filter" className="text-sm font-semibold text-ink">Activity type</label>
          <select id="activity-type-filter" className="select w-auto" value={filter} onChange={(event) => setFilter(event.target.value as ActivityFilter)}>
            <option value="all">All activities</option>
            {activityTypes.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4 text-sm text-clay">
          {loadError}
          <button type="button" className="btn-secondary" onClick={() => { setLoadError(""); setReload((value) => value + 1); }}>Retry</button>
        </div>
      ) : !summary ? <p role="status" className="text-sm text-muted">Loading activity…</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {activityTypes.map(({ key, metric, color }) => {
              const Icon = icons[key];
              return (
                <div key={key} className="card flex items-start justify-between gap-3 p-4">
                  <div>
                    <h2 className="text-sm font-semibold text-ink-soft">{metric}</h2>
                    <p className="mt-1 text-3xl font-bold tabular-nums text-ink">{count(summary.counts[key])}</p>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${color}18`, color }}>
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <ActivityCard title="Activity volume" action={
              <div className="flex gap-1 rounded-xl bg-paper p-1" aria-label="Volume grouping">
                {[false, true].map((value) => (
                  <button type="button" key={String(value)} aria-pressed={weekly === value} onClick={() => setWeekly(value)}
                    className={cn("rounded-lg px-3 py-1.5 text-sm font-semibold", weekly === value ? "bg-surface text-forest shadow-sm" : "text-muted hover:text-ink")}>
                    {value ? "Weekly" : "Daily"}
                  </button>
                ))}
              </div>
            }>
              <div className="p-5">
                <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
                  {activityTypes.map(({ key, color, label }) => (
                    <li key={key} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ backgroundColor: color }} />{label}</li>
                  ))}
                </ul>
                <div className="overflow-x-auto">
                  <div className={cn("flex h-48 items-end gap-1.5 border-b border-line", !weekly && "min-w-[25rem]")}>
                    {periods.map((period) => (
                      <div key={period.key} className="flex h-full min-w-0 flex-1 items-end justify-center" title={`${period.label}: ${period.total} activities`}>
                        <div role="img" aria-label={`${period.label}: ${period.total} activities`} className="flex w-full max-w-12 flex-col-reverse overflow-hidden rounded-t-md bg-paper-deep"
                          style={{ height: period.total ? `${period.total / maxVolume * 100}%` : 2 }}>
                          {activityTypes.map(({ key, color }) => (
                            <div key={key} style={{ flexGrow: period.counts[key], backgroundColor: color }} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className={cn("mt-2 flex justify-between gap-2 text-xs text-muted", !weekly && "min-w-[25rem]")}>
                    {(weekly ? periods : periods.filter((_, index) => index % 7 === 0 || index === periods.length - 1)).map(({ key, label }) => <span key={key}>{label}</span>)}
                  </div>
                </div>
              </div>
            </ActivityCard>
            <ActivityCard title="Activity mix">
              <DonutChart className="p-5 sm:flex-col" centerLabel="Activities" centerValue={count(summary.feed.length)}
                data={activityTypes.map(({ key, color, label }) => ({ label, value: summary.counts[key], accent: color }))} />
            </ActivityCard>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <ActivityCard title="Activity by rep">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[32rem] text-sm">
                  <thead className="border-b border-line bg-paper/50 text-ink-soft"><tr>
                    <th scope="col" className="px-4 py-3 text-left">Rep</th>
                    {activityTypes.map(({ label }) => <th scope="col" key={label} className="px-2 py-3 text-right">{label}</th>)}
                    <th scope="col" className="px-4 py-3 text-right">Total</th>
                  </tr></thead>
                  <tbody className="divide-y divide-line">
                    {summary.reps.map((rep) => <tr key={rep.id}>
                      <th scope="row" className="px-4 py-3 text-left font-semibold">{rep.name}</th>
                      {activityTypes.map(({ key }) => <td key={key} className="px-2 py-3 text-right tabular-nums">{count(rep.counts[key])}</td>)}
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{count(rep.total)}</td>
                    </tr>)}
                    {!summary.reps.length ? <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No activity logged for this view.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </ActivityCard>
            <ActivityCard title="Activity heatmap" action={<span className="text-xs text-muted">Logged activity · IST</span>}>
              <div className="overflow-x-auto p-4">
                <table className="w-full min-w-[36rem] border-separate border-spacing-0.5 text-xs text-muted">
                  <thead><tr><td />{hours.map((hour) => <th scope="col" key={hour} className="text-center font-medium">{hour}</th>)}</tr></thead>
                  <tbody>{weekdays.map((day, index) => (
                    <tr key={day}>
                      <th scope="row" className="pr-2 text-left font-medium">{day}</th>
                      {summary.heatmap[index].map((value, hour) => (
                        <td key={hour} className="h-6 rounded-sm text-center text-transparent" title={`${day} ${hour}:00 IST · ${value} activities`}
                          style={{ backgroundColor: `rgba(47, 122, 84, ${value ? 0.22 + 0.78 * value / maxHeat : 0.07})` }}>
                          <span className="sr-only">{value}</span>
                        </td>
                      ))}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </ActivityCard>
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <ActivityCard title="Recent activity" action={summary.feed.length > 6 ? (
              <button type="button" className="btn-ghost" onClick={() => setShowAll(!showAll)}>{showAll ? "Show recent" : "View all"}</button>
            ) : undefined}>
              {feed.length ? (
                <ol className="divide-y divide-line px-5">
                  {feed.map((entry) => {
                    const Icon = icons[activityType(entry.kind)];
                    return <li key={entry.id} className="flex gap-3 py-4">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-mint text-forest"><Icon aria-hidden="true" className="size-4" /></span>
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="break-words font-semibold text-ink">{entry.title}</p>
                        {entry.detail ? <p className="mt-1 break-words text-ink-soft">{entry.detail}</p> : null}
                        <p className="mt-1 text-xs text-muted">{entry.actor} · {formatOptionalDateTime(entry.createdAt)}</p>
                      </div>
                    </li>;
                  })}
                </ol>
              ) : <p className="p-5 text-sm text-muted">No activity logged for this view.</p>}
            </ActivityCard>
            <div className="grid content-start gap-4">
              <ActivityCard title="Email performance">
                <dl className="grid grid-cols-2 gap-3 p-5 text-sm">
                  <div><dt className="text-muted">Sent in 30 days</dt><dd className="mt-1 text-xl font-semibold">{count(summary.counts.email)}</dd></div>
                  <div><dt className="text-muted">Sent in last 7 days</dt><dd className="mt-1 text-xl font-semibold">{count(summary.days.slice(-7).reduce((total, day) => total + day.counts.email, 0))}</dd></div>
                </dl>
                {summary.counts.email > 0 ? (
                  <div className="px-4 pb-4">
                    <AreaChart
                      data={summary.days.slice(-14).map(({ label, counts }) => ({ label, value: counts.email }))}
                      height={145}
                      color="#b57725"
                      formatValue={count}
                    />
                  </div>
                ) : null}
              </ActivityCard>
              <ActivityCard title="Call outcomes">
                <DonutChart className="p-5" centerLabel="Calls" centerValue={count(summary.counts.call)}
                  data={callOutcomes.map(({ key, color, label }) => ({ label, value: summary.outcomes[key], accent: color }))} />
              </ActivityCard>
            </div>
          </div>
        </>
      )}

      {logOpen ? <LogActivityModal onClose={() => setLogOpen(false)} onSaved={(entry) => {
        setData((previous) => previous && ({ entries: [entry, ...previous.entries], now: entry.createdAt }));
        setLogOpen(false);
      }} /> : null}
    </div>
  );
}

function LogActivityModal({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (entry: Awaited<ReturnType<typeof logSalesActivity>>) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      const entry = await logSalesActivity({
        kind: fields.get("kind") as SalesActivityKind,
        title: String(fields.get("title") ?? "").trim(),
        detail: String(fields.get("detail") ?? "").trim(),
      });
      onSaved(entry);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not log activity.");
      setSaving(false);
    }
  }

  return (
    <Modal open title="Log Activity" onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <label className="block"><span className="label">Activity</span>
          <select name="kind" className="select">
            {callOutcomes.map(({ key, label }) => <option key={key} value={key}>Call · {label}</option>)}
            <option value="email">Email sent</option>
            <option value="meeting">Meeting held</option>
            <option value="task">Task completed</option>
          </select>
        </label>
        <label className="block"><span className="label">Title</span><input name="title" className="input" required maxLength={140} autoFocus /></label>
        <label className="block"><span className="label">Notes</span><textarea name="detail" className="textarea" maxLength={1000} /></label>
        {error ? <p className="text-sm text-clay" role="alert">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save activity"}</button>
        </div>
      </form>
    </Modal>
  );
}
