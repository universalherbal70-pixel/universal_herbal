"use client";
import { useOptions } from "@/components/ui/api-options";
import { getSalesActivity } from "@/lib/api";
import { activityTimestamp } from "@/lib/sales-activity";
import { useEffect, useState } from "react";
import type { QuickFilters } from "@/components/ui/directory-tabs";

type Rule = NonNullable<QuickFilters["stage"]>;

type Option = [string, string];

export function useLeadStatusOptions(): Option[] {
  return useOptions("linkedStage").map(({ value, label }) => [value, label]);
}

type ActivityDates = Record<"company" | "contact" | "lead" | "deal", Map<string, string>>;

export function keepLatest(dates: Map<string, string>, id: string, when?: string) {
  if (!when) return;
  const previous = dates.get(id);
  const time = Date.parse(when);
  if (time <= Date.now() && (!previous || time > Date.parse(previous))) dates.set(id, when);
}

export function useDirectoryActivity(kind: "contact" | "company", userId?: string) {
  const [dates, setDates] = useState<ActivityDates>();
  const [activityError, setActivityError] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let current = true;
    getSalesActivity(true).then(({ entries }) => {
      const latest: ActivityDates = { company: new Map(), contact: new Map(), lead: new Map(), deal: new Map() };
      for (const entry of entries) {
        const recordKind = entry.link?.kind ?? entry.recordKind;
        const id = entry.link?.id ?? entry.recordId;
        if (recordKind && id) keepLatest(latest[recordKind], id, activityTimestamp(entry));
      }
      if (current) setDates(latest);
    }).catch(() => { if (current) setActivityError(true); });
    return () => { current = false; };
  }, [kind, userId]);
  return { activity: dates?.[kind], dates, activityError };
}

export function matchesValues(rule: Rule | undefined, values: string[]) {
  return !rule?.values?.length || values.some(value => rule.values?.includes(value)) !== !!rule.exclude;
}

function dateBounds(preset: string, now: Date) {
  const year = now.getFullYear(), month = now.getMonth(), day = now.getDate();
  const days = (start: number, length: number) =>
    [new Date(year, month, day + start), new Date(year, month, day + start + length)];
  if (preset === "Today") return days(0, 1);
  if (preset === "Yesterday") return days(-1, 1);
  if (preset === "Tomorrow") return days(1, 1);
  const rolling = /^Last ([1-9]\d*) days$/.exec(preset);
  if (rolling) return days(1 - Number(rolling[1]), Number(rolling[1]));
  const calendar = /^(This|Last) (week|month|year)$/.exec(preset);
  if (!calendar) return;
  const offset = calendar[1] === "Last" ? -1 : 0;
  if (calendar[2] === "week") return days(7 * offset - (now.getDay() + 6) % 7, 7);
  if (calendar[2] === "month") return [new Date(year, month + offset, 1), new Date(year, month + offset + 1, 1)];
  return [new Date(year + offset, 0, 1), new Date(year + offset + 1, 0, 1)];
}

export function matchesDate(rule: Rule | undefined, value?: string, now = new Date()) {
  if (rule?.preset) {
    const bounds = dateBounds(rule.preset, now);
    if (!bounds || !value) return false;
    const date = new Date(value);
    return (date >= bounds[0] && date < bounds[1]) !== !!rule.exclude;
  }
  if (!rule?.from && !rule?.to) return true;
  if (!value) return false;
  const date = new Date(value);
  const day = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return (!rule.from || day >= rule.from) && (!rule.to || day <= rule.to);
}



export const directorySelect = "select w-auto min-w-0 max-w-full truncate py-2 text-[11.5px] max-sm:min-h-11 max-sm:flex-[1_1_9rem] sm:max-w-44";

export function CompanyFilter({ label, options, presets, single, rule = {}, change }: {
  label: string; options?: Option[]; presets?: boolean; single?: boolean; rule?: Rule; change: (value: Rule) => void;
}) {
  const dates = useOptions("directoryDate");
  const custom = presets && (rule.from !== undefined || rule.to !== undefined);
  const selected = rule.values ?? [];
  const saved = !!rule.exclude || selected.length > 1;
  const value = saved ? "__saved" : custom ? "__range" : rule.preset ?? selected[0] ?? "";
  const placeholder = label === "Customer type" ? "All types" : label;
  return <>
    <select aria-label={label} title={label} className={directorySelect} disabled={single && !options?.length} value={value}
      onChange={event => {
        const next = event.target.value;
        if (!next) change({});
        else if (next === "__range") change({ from: "", to: "" });
        else if (presets) change({ preset: next });
        else change({ values: [next] });
      }}>
      {(!single || !options?.length) && <option value="" disabled={single}>{placeholder}</option>}
      {saved && <option value="__saved" disabled>{label} ({rule.exclude ? "excluding " : ""}{rule.preset ?? selected.length})</option>}
      {options?.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      {presets && dates.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </select>
    {custom && <>
      <input aria-label={label + " from"} type="date" className="input w-auto max-w-full text-xs" value={rule.from ?? ""}
        max={rule.to || undefined} onChange={event => change({ ...rule, from: event.target.value })} />
      <input aria-label={label + " through"} type="date" className="input w-auto max-w-full text-xs" value={rule.to ?? ""}
        min={rule.from || undefined} onChange={event => change({ ...rule, to: event.target.value })} />
    </>}
  </>;
}
