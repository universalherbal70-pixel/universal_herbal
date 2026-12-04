import { brand } from "@herbal/config";
import type { SalesActivityEntry, SalesActivityKind } from "@herbal/types";

export const activityTypes = [
  { key: "call", label: "Calls", metric: "Calls made", color: "#3978ae" },
  { key: "email", label: "Emails", metric: "Emails sent", color: "#b57725" },
  { key: "meeting", label: "Meetings", metric: "Meetings held", color: "#2f7a54" },
  { key: "task", label: "Tasks", metric: "Tasks completed", color: "#7659a7" },
] as const;

export const callOutcomes = [
  { key: "call-connected", label: "Connected", color: "#2f7a54" },
  { key: "call-no-answer", label: "No answer", color: "#b57725" },
  { key: "call-other", label: "Other", color: "#3978ae" },
] as const;

export function activityType(kind: SalesActivityKind): (typeof activityTypes)[number]["key"] | "note" {
  if (kind === "email" || kind === "meeting" || kind === "task" || kind === "note") return kind;
  return "call";
}

export function activityTimestamp(entry: SalesActivityEntry) {
  return entry.call?.when ?? entry.meeting?.startsAt ?? entry.createdAt;
}

const dayLabel = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, day: "numeric", month: "short" });
const dayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: brand.timezone, dateStyle: "short" });
const weekday = new Intl.DateTimeFormat("en-IN", { timeZone: brand.timezone, weekday: "short" });
const hour = new Intl.DateTimeFormat("en-GB", { timeZone: brand.timezone, hour: "2-digit", hourCycle: "h23" });
export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const hours = Array.from({ length: 24 }, (_, index) => index);

const emptyCounts = () => ({ call: 0, email: 0, meeting: 0, task: 0, note: 0 });

export function summarizeActivity(entries: SalesActivityEntry[], now: string) {
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(Date.parse(now) - (29 - index) * 86_400_000);
    return { key: dayKey.format(date), label: dayLabel.format(date), total: 0, counts: emptyCounts() };
  });
  const byDay = new Map(days.map((day) => [day.key, day]));
  const counts = emptyCounts();
  const reps = new Map<string, { id: string; name: string; total: number; counts: ReturnType<typeof emptyCounts> }>();
  const heatmap = weekdays.map(() => hours.map(() => 0));
  const outcomes = { "call-connected": 0, "call-no-answer": 0, "call-other": 0 };
  const feed = [];

  for (const entry of [...entries].sort((a, b) => activityTimestamp(b).localeCompare(activityTimestamp(a)))) {
    const date = new Date(activityTimestamp(entry));
    const day = byDay.get(dayKey.format(date));
    if (!day) continue;
    feed.push(entry);
    const type = activityType(entry.kind);
    day.counts[type]++;
    day.total++;
    counts[type]++;
    if (entry.kind in outcomes && type === "call") outcomes[entry.kind as keyof typeof outcomes]++;
    const rep = reps.get(entry.actorId) ?? { id: entry.actorId, name: entry.actor, total: 0, counts: emptyCounts() };
    rep.counts[type]++;
    rep.total++;
    reps.set(entry.actorId, rep);
    heatmap[weekdays.indexOf(weekday.format(date))][Number(hour.format(date))]++;
  }

  return { days, counts, reps: [...reps.values()].sort((a, b) => b.total - a.total), heatmap, outcomes, feed };
}

export function weeklyActivity(days: ReturnType<typeof summarizeActivity>["days"]) {
  const weeks = [];
  for (let end = days.length; end > 0; end -= 7) {
    const window = days.slice(Math.max(0, end - 7), end);
    const counts = emptyCounts();
    let total = 0;
    for (const day of window) {
      total += day.total;
      for (const { key } of activityTypes) counts[key] += day.counts[key];
    }
    weeks.unshift({ key: window[0].key, label: `${window[0].label} – ${window.at(-1)?.label}`, total, counts });
  }
  return weeks;
}
