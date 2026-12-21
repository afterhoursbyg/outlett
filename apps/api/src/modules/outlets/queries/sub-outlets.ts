import { redirectTo } from "../../../server/http";

import { can } from "@outlett/auth/permissions";
import { requireOutletContext } from "../../auth/session";
import { listSubOutlets } from "../services/sub-outlets";

export async function loadSubOutletsData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx } = await requireOutletContext(outletSlug);
  if (ctx.isPlatformAdmin || !can(access.role, "suboutlet:manage")) redirectTo(`/outlet/${outletSlug}`);
  const rows = await listSubOutlets(ctx);
  return { access, outletSlug, rows };
}

export type SubOutletsData = Awaited<ReturnType<typeof loadSubOutletsData>>;
