"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, ExternalLink, Plus, Search } from "lucide-react";
import { brand } from "@herbal/config";
import type { CrmTask } from "@herbal/types";
import { TaskStatusBadge } from "@/components/tasks/task-badges";
import { cn } from "@/lib/utils";

const types = { note: "Note", email: "Email", call: "Call", task: "Task", meeting: "Meeting" };

const month = new Intl.DateTimeFormat("en-US", { timeZone: brand.timezone, month: "long", year: "numeric" });
const date = new Intl.DateTimeFormat("en-US", { timeZone: brand.timezone, dateStyle: "medium" });
const time = new Intl.DateTimeFormat("en-US", {
  timeZone: brand.timezone, hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset",
});

interface TimelineRow {
  id: string;
  type: keyof typeof types;
  subject: string;
  detail?: string;
  ownerName: string;
  date: string;
  dateOnly: boolean;
  relatedName?: string;
  mailStatus?: string;
  task?: CrmTask;
}

interface TimelineProps {
  rows: TimelineRow[];
  now?: string;
  companyName: string;
  search: string;
  onSearch: (value: string) => void;
  type: string;
  onType: (value: string) => void;
  owners: Map<string, string>;
  unassigned: boolean;
  owner: string;
  onOwner: (value: string) => void;
  error: string;
  onRetry: () => void;
  onLog: () => void;
}

export function CompanyTimeline({ rows, now, companyName, search, onSearch, type, onType,
  owners, unassigned, owner, onOwner, error, onRetry, onLog }: TimelineProps) {
  const [catchUp, setCatchUp] = useState(false);
  const [period, setPeriod] = useState("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const current = Date.parse(now ?? "");
  const timeline = rows.map((row) => {
    const timestamp = Date.parse(row.date);
    const upcoming = row.dateOnly
      ? date.format(timestamp) !== date.format(current) && timestamp > current
      : timestamp > current;
    return { ...row, timestamp, upcoming };
  }).filter(({ timestamp, upcoming }) => {
    if (period === "future") return upcoming;
    if (period === "past") return !upcoming;
    if (period === "today") return date.format(timestamp) === date.format(current);
    if (period === "month") return month.format(timestamp) === month.format(current);
    return true;
  }).sort((a, b) => {
    if (a.upcoming !== b.upcoming) return a.upcoming ? -1 : 1;
    return a.upcoming ? a.timestamp - b.timestamp : b.timestamp - a.timestamp;
  });
  const visible = timeline.slice(0, 3);
  const groups = new Map<string, typeof timeline>();
  for (const row of visible) {
    const key = row.upcoming ? "Upcoming" : catchUp ? "Recent interactions" : month.format(row.timestamp);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  const collapsed = visible.length > 0 && visible.every(({ id }) => closed.has(id));
  const filterStyle = "min-w-0 max-w-full cursor-pointer bg-transparent py-1 text-xs font-semibold text-ink focus-visible:outline-emerald";

  return (
    <section className="min-w-0 space-y-4" aria-label="Company activities">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex min-w-48 flex-1 overflow-hidden rounded-t-lg border border-line bg-paper">
          {["Catch-up", "Activities"].map((label, index) => (
            <button key={label} type="button" aria-pressed={catchUp === (index === 0)}
              onClick={() => setCatchUp(index === 0)}
              className={cn("flex-1 cursor-pointer py-4 text-sm leading-6 first:border-r first:border-line",
                catchUp === (index === 0) ? "bg-surface font-semibold text-blue-900" : "text-muted hover:bg-mint")}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="btn-primary cursor-pointer" disabled={!now} onClick={onLog}>
          <Plus className="size-4" /> Log activity
        </button>
      </div>
      <div className="@container flex flex-wrap border-b border-line" aria-label="Activity categories">
        {[["", "All activities"], ...Object.entries(types).map(([key, label]) => [key, label + "s"])].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={type === key} onClick={() => onType(key)}
            className={cn("relative cursor-pointer px-2 py-3 text-sm @min-[36rem]:px-3.5 @lg:py-4",
              type === key ? "font-semibold text-blue-900 after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:rounded-full after:bg-blue-900" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-36 max-w-64 flex-1">
          <input type="search" className="input w-full rounded-full pr-9 text-sm" aria-label="Search activities"
            placeholder="Search activities" value={search} onChange={(event) => onSearch(event.target.value)} />
          {!search && <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />}
        </div>
        <button type="button" disabled={!visible.length} className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-forest disabled:opacity-50"
          onClick={() => setClosed(new Set(collapsed ? [] : visible.map(({ id }) => id)))}>
          {collapsed ? "Expand all" : "Collapse all"} <ChevronDown className="size-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <select className={filterStyle} value={type} onChange={(event) => onType(event.target.value)} aria-label="Activity type">
          <option value="">Activity</option>
          {Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}s</option>)}
        </select>
        <select className={filterStyle} value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Activity date">
          <option value="">Activity date</option>
          <option value="today">Today</option>
          <option value="month">This month</option>
          <option value="future">Upcoming</option>
          <option value="past">Past</option>
        </select>
        <select className={filterStyle} value={owner} onChange={(event) => onOwner(event.target.value)} aria-label="Activity assigned to">
          <option value="">Activity assigned to</option>
          {[...owners].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          {unassigned && <option value="unassigned">Unassigned</option>}
        </select>
        {(type || period || owner || search) && <button className="cursor-pointer text-xs text-forest underline"
          onClick={() => { onSearch(""); onType(""); onOwner(""); setPeriod(""); }}>Clear filters</button>}
      </div>
      {error && <p role="alert" className="text-sm text-clay">{error} <button className="underline" onClick={onRetry}>Retry</button></p>}
      {!error && !visible.length && <p className="card p-5 text-sm text-muted">{now ? "No matching activities for this company." : "Loading activities..."}</p>}
      {[...groups].map(([heading, items]) => (
        <div key={heading} className="space-y-2">
          <h2 className="text-lg font-medium text-ink">{heading}</h2>
          {items.map((row) => (
            <article key={row.id} className="card p-4 text-sm [overflow-wrap:anywhere]">
              <div className="flex items-start gap-2">
                <button type="button" aria-expanded={!closed.has(row.id)}
                  aria-label={`${closed.has(row.id) ? "Expand" : "Collapse"} ${row.subject}`}
                  onClick={() => {
                    const next = new Set(closed);
                    if (next.has(row.id)) next.delete(row.id);
                    else next.add(row.id);
                    setClosed(next);
                  }} className="-m-1 shrink-0 cursor-pointer rounded p-1 hover:bg-mint">
                  <ChevronRight className={cn("mt-0.5 size-4 text-muted", !closed.has(row.id) && "rotate-90")} />
                </button>
                <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-1">
                  <Link href={{ pathname: "/activity/all", query: { activity: row.id } }} target="_blank" rel="noopener"
                    className="cursor-pointer font-semibold text-forest hover:underline">
                    {types[row.type]} · {row.subject} <ExternalLink aria-hidden="true" className="inline size-3.5" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </Link>
                  <time className="text-xs text-muted" dateTime={row.date}>{date.format(row.timestamp)}
                    {!row.dateOnly && ` at ${time.format(row.timestamp)}`}
                  </time>
                </div>
              </div>
              {!closed.has(row.id) && (
                <div className="mt-3 space-y-2 pl-6">
                  {row.detail && <p className="whitespace-pre-wrap text-ink-soft">{row.detail}</p>}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {row.task ? <TaskStatusBadge status={row.task.status} /> : row.mailStatus}
                    <span>{row.ownerName}</span>
                    {row.relatedName && row.relatedName !== companyName && <span>· {row.relatedName}</span>}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      ))}
      <Link href="/activity/all" target="_blank" rel="noopener"
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-forest hover:underline">
        View all Activities
        <ExternalLink aria-hidden="true" className="size-4" />
        <span className="sr-only"> (opens in a new tab)</span>
      </Link>
    </section>
  );
}
