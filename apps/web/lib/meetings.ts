import type { MeetingOutcome } from "@herbal/types";

export const meetingOutcomes: Record<MeetingOutcome, string> = {
  scheduled: "Scheduled", completed: "Completed", rescheduled: "Rescheduled",
  "no-show": "No show", cancelled: "Cancelled",
};
