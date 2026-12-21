import { z } from "zod";

const calendarDate = z.iso.date().refine((date) => !date.startsWith("0000-"));

export function isCalendarDate(value: unknown): value is string {
  return calendarDate.safeParse(value).success;
}
