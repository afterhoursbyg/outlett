import type { SalesDateRange } from "@outlett/types/billing";

const calendarFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const calendarYearFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const day = (date: string) => new Date(`${date}T00:00:00Z`);

export function shiftDay(date: string, days: number) {
  const value = day(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function dayDifference(from: string, to: string) {
  return (day(to).getTime() - day(from).getTime()) / 86_400_000;
}

export function salesPeriodLabel(range: SalesDateRange, withYear = false) {
  const format = withYear || range.from.slice(0, 4) !== range.to.slice(0, 4) ? calendarYearFormat : calendarFormat;
  return format.formatRange(day(range.from), day(range.to));
}

export function salesPresets(today: string) {
  const monthStart = `${today.slice(0, 7)}-01`;
  const previousMonthEnd = shiftDay(monthStart, -1);
  const yesterday = shiftDay(today, -1);

  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: yesterday, to: yesterday },
    { label: "Last 7 Days", from: shiftDay(today, -6), to: today },
    { label: "Last 30 Days", from: shiftDay(today, -29), to: today },
    { label: "This Month", from: monthStart, to: today },
    { label: "Last Month", from: `${previousMonthEnd.slice(0, 7)}-01`, to: previousMonthEnd },
  ];
}
