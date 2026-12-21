import { isCalendarDate } from "@outlett/validators/dates";
import { requireOutletContext } from "../../auth/session";
import { closeDay, reopenDay } from "../services/closing";
import { runAction } from "../../../server/action-state";

export async function closeDayAction(outletSlug: string, date: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!isCalendarDate(date)) return { ok: false, message: "Pick a valid date.", at: Date.now() };
  return runAction(async () => {
    const result = await closeDay(ctx, date);
    return `${result.name} closed for ${date}. Tomorrow opens with today's closing stock.`;
  });
}

export async function reopenDayAction(outletSlug: string, date: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!isCalendarDate(date)) return { ok: false, message: "Pick a valid date.", at: Date.now() };
  return runAction(async () => {
    const result = await reopenDay(ctx, date);
    return `${result.name} reopened from ${date}.`;
  });
}
