import { requireOutletContext, requirePermission } from "../../session";
import { listMenuCategories } from "@outlett/services/menu";

export async function loadMenuCategoriesData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);

  if (subOutlet.outletStock) {
    return { view: "restricted" as const, subOutlet };
  }
  const categories = await listMenuCategories(ctx);
  return { view: "main" as const, subOutlet, outletSlug, categories, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access };
}

export type MenuCategoriesData = Awaited<ReturnType<typeof loadMenuCategoriesData>>;
