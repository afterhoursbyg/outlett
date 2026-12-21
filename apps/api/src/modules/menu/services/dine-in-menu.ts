import { findDineInMenu } from "../repositories/dine-in-menu";
import { and, eq } from "drizzle-orm";
import { auditLog, subOutlets } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { authorize, ServiceError, type RequestContext } from "@outlett/auth/context";
import { menuAreaKey, type DineInMenu } from "@outlett/types/menu";

export async function setDineInQr(ctx: RequestContext, enabled: boolean) {
  authorize(ctx, "item:write");
  if (ctx.role !== "OWNER" && ctx.role !== "MANAGER") throw new ServiceError("Only an owner or manager can change Dine-in QR settings.");
  return withOutlet(ctx, async (tx) => {
    const [location] = await tx.update(subOutlets).set({ dineInQrEnabled: enabled })
      .where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.outletStock, false), eq(subOutlets.active, true)))
      .returning({ id: subOutlets.id });
    if (!location) throw new ServiceError("Choose an active dining location.");
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu.dine_in_qr_updated", entityType: "sub_outlet", entityId: location.id, after: { enabled }, adminAction: false });
  });
}

export async function getDineInMenu(tableId: string): Promise<DineInMenu | null> {
  const menu = await findDineInMenu(tableId);
  if (!menu) return null;
  const { table, rows } = menu;
  const area = menuAreaKey(table.area);
  const items = rows.flatMap(({ details, ...item }) => {
    const variants = (details.variants ?? []).filter((v) => v.active && !v.unavailableAreas.includes(area));
    const price = details.unavailableAreas?.includes(area) ? null : item.price;
    if (price === null && variants.length === 0) return [];
    return [{ ...item, price, details: { displayName: details.displayName, description: details.description, dietary: details.dietary, spice: details.spice, tags: details.tags, descriptionTag: details.descriptionTag, variants } }];
  });
  return { outlet: table.outlet, location: table.location, table: table.table, items };
}
