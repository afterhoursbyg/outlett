import { todayIST } from "@core/lib/format";

import { requireOutletContext, requirePermission } from "../../session";
import { getDailyRegister } from "@outlett/services/closing";
import { searchRecord } from "../search";

export async function loadClosingData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const today = todayIST();
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) && sp.date <= today ? sp.date : today;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["closing:submit", "reports:read"]);
  const register = await getDailyRegister(ctx, date);
  return { subOutlet, sp, register, outletSlug, date, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, today };
}

export type ClosingData = Awaited<ReturnType<typeof loadClosingData>>;
