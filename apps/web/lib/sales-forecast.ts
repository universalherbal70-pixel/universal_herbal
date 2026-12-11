import type { ForecastPeriod } from "@herbal/types";

const businessDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function businessDate(date: Date) {
  const parts = businessDateFormat.formatToParts(date);
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}

export function forecastPeriod(period: ForecastPeriod, now: Date) {
  const [year, month] = businessDate(now).split("-").map(Number);
  const monthIndex = period === "month" ? month - 1 : Math.floor((month - 1) / 3) * 3;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + (period === "month" ? 1 : 3), 1));
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    label: period === "month"
      ? new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(start)
      : `Q${monthIndex / 3 + 1} ${year}`,
  };
}
