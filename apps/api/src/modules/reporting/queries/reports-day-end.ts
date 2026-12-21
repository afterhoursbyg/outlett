import { requireOutletContext, requirePermission } from "../../auth/session";
import { getDayEnd } from "../services/billing-reports";

import { searchRecord } from "../../../server/search";

export async function loadDayEndData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["reports:read"]);
  const d = await getDayEnd(ctx, typeof sp.date === "string" ? sp.date : undefined);
  return { d, subOutlet, outletSlug };
}

export type DayEndData = Awaited<ReturnType<typeof loadDayEndData>>;
