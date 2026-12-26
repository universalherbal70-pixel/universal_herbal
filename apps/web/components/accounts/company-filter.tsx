"use client";

import { leadStages } from "@herbal/types";
import { getSalesActivity } from "@/lib/api";
import { activityTimestamp } from "@/lib/sales-activity";
import { useEffect, useState } from "react";

import type { QuickFilters } from "@/components/ui/directory-tabs";

type Rule = NonNullable<QuickFilters["stage"]>;

type Option = [string, string];

export const leadStatusOptions: Option[] = [["new", "Lead In"], ...leadStages.filter(({ id }) => id !== "new" && id !== "contacted").map(({ id, label }): [string, string] => [id, label]), ["lost", "Lost"], ["none", "No linked lead"]];

export function useDirectoryActivity(kind: "contact" | "company", userId?: string) {
  const [activity, setActivity] = useState<Map<string, string>>();
  const [activityError, setActivityError] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    getSalesActivity(true).then(({ entries }) => {
      const latest = new Map<string, string>();
      for (const entry of entries) {
        if ((entry.link?.kind ?? entry.recordKind) !== kind) continue;
        const id = entry.link?.id ?? entry.recordId;
        const when = activityTimestamp(entry);
        if (id && Date.parse(when) <= Date.now() && (!latest.has(id) || Date.parse(when) > Date.parse(latest.get(id)!))) latest.set(id, when);
      }
      if (current) setActivity(latest);
    }).catch(() => { if (current) setActivityError(true); });
    return () => { current = false; };
  }, [kind, userId]);
  return { activity, activityError };
}

export function matchesValues(rule: Rule | undefined, values: string[]) {
  return !rule?.values?.length || values.some(value => rule.values?.includes(value)) !== !!rule.exclude;
}

const periods: [string, string, number, number][] = [
  ["Today", "All of today", 0, 1],
  ["Yesterday", "The previous calendar day", -1, 0],
  ["Tomorrow", "The next calendar day", 1, 2],
  ["This week", "Monday through Sunday", 0, 7],
  ["Last week", "The previous Monday through Sunday", -7, 0],
  ["Last 7 days", "Today and the previous 6 days", -6, 1],
  ["Last 30 days", "Today and the previous 29 days", -29, 1],
  ["This month", "The current calendar month", 0, 1],
  ["Last month", "The previous calendar month", -1, 0],
  ["This year", "The current calendar year", 0, 1],
  ["Last year", "The previous calendar year", -1, 0],
];

export function matchesDate(rule: Rule | undefined, value?: string, now = new Date()) {
  if (rule?.preset) {
    const period = periods.find(([name]) => name === rule.preset);
    if (!period || !value) return false;
    const [name, , start, end] = period;
    const boundary = (offset: number) => {
      const year = now.getFullYear(), month = now.getMonth();
      if (name.endsWith("year")) return new Date(year + offset, 0, 1);
      if (name.endsWith("month")) return new Date(year, month + offset, 1);
      const weekday = name.endsWith("week") ? (now.getDay() + 6) % 7 : 0;
      return new Date(year, month, now.getDate() - weekday + offset);
    };
    const date = new Date(value);
    return (date >= boundary(start) && date < boundary(end)) !== !!rule.exclude;
  }
  if (!rule?.from && !rule?.to) return true;
  if (!value) return false;
  const date = new Date(value);
  const day = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return (!rule.from || day >= rule.from) && (!rule.to || day <= rule.to);
}


export const directorySelect = "select w-auto min-w-0 max-w-full truncate py-2 text-[11.5px] max-sm:min-h-11 max-sm:flex-1 sm:max-w-44";

export function CompanyFilter({ label, options, presets, single, rule = {}, change }: {
  label: string; options?: Option[]; presets?: boolean; single?: boolean; rule?: Rule; change: (value: Rule) => void;
}) {
  const custom = presets && (rule.from !== undefined || rule.to !== undefined);
  const selected = rule.values ?? [];
  const saved = !!rule.exclude || selected.length > 1;
  const value = saved ? "__saved" : custom ? "__range" : rule.preset ?? selected[0] ?? "";
  const placeholder = label === "Customer type" ? "All types" : label;
  return <>
    <select aria-label={label} title={label} className={directorySelect} value={value}
      onChange={event => {
        const next = event.target.value;
        if (!next) change({});
        else if (next === "__range") change({ from: "", to: "" });
        else if (presets) change({ preset: next });
        else change({ values: [next] });
      }}>
      {!single && <option value="">{placeholder}</option>}
      {saved && <option value="__saved" disabled>{label} ({rule.exclude ? "excluding " : ""}{rule.preset ?? selected.length})</option>}
      {options?.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      {presets && <>
        {periods.map(([name]) => <option key={name} value={name}>{name}</option>)}
        <option value="__range">Custom date range</option>
      </>}
    </select>
    {custom && <>
      <input aria-label={label + " from"} type="date" className="input w-auto max-w-full text-xs" value={rule.from ?? ""}
        max={rule.to || undefined} onChange={event => change({ ...rule, from: event.target.value })} />
      <input aria-label={label + " through"} type="date" className="input w-auto max-w-full text-xs" value={rule.to ?? ""}
        min={rule.from || undefined} onChange={event => change({ ...rule, to: event.target.value })} />
    </>}
  </>;
}
