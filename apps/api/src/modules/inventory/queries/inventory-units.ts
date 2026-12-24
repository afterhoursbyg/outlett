import { requireOutletContext, requirePermission } from "../../auth/session";
import { listUnits } from "../services/catalog";

export async function loadUnitsData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["inventory:catalog:write"]);
  const units = await listUnits(ctx);
  return { ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, outletSlug, units };
}

export type UnitsData = Awaited<ReturnType<typeof loadUnitsData>>;
