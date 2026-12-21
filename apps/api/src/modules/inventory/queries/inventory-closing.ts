import { todayIST } from "@core/lib/format";
import { isCalendarDate } from "@outlett/validators/dates";

import { requireOutletContext, requirePermission } from "../../auth/session";
import { getDailyRegister } from "../services/closing";
import { searchRecord } from "../../../server/search";

export async function loadClosingData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const today = todayIST();
  const date = isCalendarDate(sp.date) && sp.date <= today ? sp.date : today;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["closing:submit", "reports:read"]);
  const register = await getDailyRegister(ctx, date);
  return { subOutlet, sp, register, outletSlug, date, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, today };
}

export type ClosingData = Awaited<ReturnType<typeof loadClosingData>>;
