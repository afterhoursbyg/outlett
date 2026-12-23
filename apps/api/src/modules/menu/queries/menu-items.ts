import { eq } from "drizzle-orm";
import { subOutlets } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { listTables } from "../../billing/services/billing";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listMenu, listMenuCategories, listMenuTaxes, listMenuVariants } from "../services/menu";

export async function loadMenuItemsData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);

  if (subOutlet.outletStock) {
    return { view: "restricted" as const, subOutlet };
  }

  const [rows, categories, variants, taxes, tables, qr] = await Promise.all([
    listMenu(ctx), listMenuCategories(ctx), listMenuVariants(ctx), listMenuTaxes(ctx), listTables(ctx),
    withOutlet(ctx, async (tx) => (await tx.select({ enabled: subOutlets.dineInQrEnabled }).from(subOutlets).where(eq(subOutlets.id, ctx.subOutletId)))[0]?.enabled ?? false),
  ]);
  return { view: "main" as const, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, outletSlug, subOutlet, rows, categories, variants, taxes, tables, qr };
}

export type MenuItemsData = Awaited<ReturnType<typeof loadMenuItemsData>>;
