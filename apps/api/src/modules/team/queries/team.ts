import { getTeamMembers } from "../repositories/members";
import { requireOutletContext, requirePermission } from "../../auth/session";

import { searchRecord } from "../../../server/search";

export async function loadTeamData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["staff:manage"]);
  const { members, locations } = await getTeamMembers(ctx);
  return { locations, sp, members, access, outletSlug, subOutlet };
}

export type TeamData = Awaited<ReturnType<typeof loadTeamData>>;
