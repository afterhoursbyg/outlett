import { requireOutletContext, requirePermission } from "../../session";
import { listUnits } from "@outlett/services/catalog";

export async function loadUnitsData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);
  const units = await listUnits(ctx);
  return { ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, outletSlug, units };
}

export type UnitsData = Awaited<ReturnType<typeof loadUnitsData>>;
