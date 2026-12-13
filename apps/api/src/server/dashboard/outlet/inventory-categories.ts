import { requireOutletContext, requirePermission } from "../../session";
import { listCategories } from "@outlett/services/catalog";

export async function loadCategoriesData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);
  const categories = await listCategories(ctx);
  return { ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, outletSlug, categories };
}

export type CategoriesData = Awaited<ReturnType<typeof loadCategoriesData>>;
