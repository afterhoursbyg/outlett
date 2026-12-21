import { requireOutletContext, requirePermission } from "../../auth/session";

export async function loadOtherReportsData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["reports:read"]);
  return { outletSlug };
}

export type OtherReportsData = Awaited<ReturnType<typeof loadOtherReportsData>>;
