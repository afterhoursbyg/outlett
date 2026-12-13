import { requireOutletContext, requirePermission } from "../../session";
import { listMenu, listRecipeIngredients } from "@outlett/services/menu";

export async function loadRecipesData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);

  if (subOutlet.outletStock) {
    return { view: "restricted" as const, subOutlet };
  }

  const [rows, ingredients] = await Promise.all([listMenu(ctx), listRecipeIngredients(ctx)]);
  return { view: "main" as const, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, subOutlet, rows, outletSlug, ingredients };
}

export type RecipesData = Awaited<ReturnType<typeof loadRecipesData>>;
