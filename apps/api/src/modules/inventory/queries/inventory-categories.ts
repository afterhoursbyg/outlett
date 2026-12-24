import { requireOutletContext, requirePermission } from "../../auth/session";
import { listCategories } from "../services/catalog";

export async function loadCategoriesData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["inventory:catalog:write"]);
  const categories = await listCategories(ctx);
  return { ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, outletSlug, categories };
}

export type CategoriesData = Awaited<ReturnType<typeof loadCategoriesData>>;
