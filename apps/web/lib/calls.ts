import type { CallOutcome, SalesActivityEntry } from "@herbal/types";
import { activityTimestamp } from "./sales-activity";
import { localDay } from "./tasks";

export const callOutcomeLabels: Record<CallOutcome, string> = {
  scheduled: "Scheduled",
  connected: "Connected",
  voicemail: "Voicemail",
  "no-answer": "No answer",
  "demo-booked": "Demo booked",
  other: "Other",
};

export function callOutcome(entry: SalesActivityEntry): CallOutcome {
  if (entry.call) return entry.call.outcome;
  if (entry.kind === "call-connected") return "connected";
  if (entry.kind === "call-no-answer") return "no-answer";
  return "other";
}

export function callDuration(seconds: number) {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

export function summarizeCalls(entries: SalesActivityEntry[], now: Date) {
  const today = localDay(now);
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 29);
  const firstDay = localDay(cutoff);
  let todayCount = 0;
  let attempted = 0;
  let connected = 0;
  let demos = 0;
  let timed = 0;
  let seconds = 0;
  for (const entry of entries) {
    const outcome = callOutcome(entry);
    const time = new Date(activityTimestamp(entry));
    if (outcome === "scheduled" || time > now) continue;
    const day = localDay(time);
    if (day === today) todayCount++;
    if (day < firstDay) continue;
    attempted++;
    if (outcome === "demo-booked") demos++;
    if (outcome !== "connected" && outcome !== "demo-booked") continue;
    connected++;
    if (entry.call?.durationSeconds !== undefined) {
      timed++;
      seconds += entry.call.durationSeconds;
    }
  }
  return { todayCount, rate: attempted ? Math.round(100 * connected / attempted) : null, average: timed ? Math.round(seconds / timed) : null, demos };
}
