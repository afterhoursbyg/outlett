import { guestOrderingStatus } from "../../billing/services/dine-in-ordering";
import { findDineInMenu, findDineInOrdering } from "../repositories/dine-in-menu";
import { and, eq } from "drizzle-orm";
import { auditLog, diningTables, subOutlets } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { authorize, ServiceError, type RequestContext } from "@outlett/auth/context";
import { isMenuVariantActive, menuAreaKey, menuOptions, type DineInMenu } from "@outlett/types/menu";

export async function setDineInQr(ctx: RequestContext, enabled: boolean) {
  authorize(ctx, "item:write");
  if (ctx.role !== "OWNER" && ctx.role !== "MANAGER") throw new ServiceError("Only an owner or manager can change Dine-in QR settings.");
  return withOutlet(ctx, async (tx) => {
    const [location] = await tx.update(subOutlets).set({ dineInQrEnabled: enabled })
      .where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.outletStock, false), eq(subOutlets.active, true)))
      .returning({ id: subOutlets.id });
    if (!location) throw new ServiceError("Choose an active dining location.");
    if (!enabled) await tx.update(diningTables).set({ dineInOrdering: null }).where(and(eq(diningTables.outletId, ctx.outletId), eq(diningTables.subOutletId, location.id)));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu.dine_in_qr_updated", entityType: "sub_outlet", entityId: location.id, after: { enabled }, adminAction: false });
  });
}

export async function getDineInMenu(tableId: string): Promise<DineInMenu | null> {
  const menu = await findDineInMenu(tableId);
  if (!menu) return null;
  const { table, rows } = menu;
  const area = menuAreaKey(table.area);
  const items = rows.map(({ details, ...item }) => {
    const options = menuOptions({ ...item, details }, area);
    const variants = (details.variants ?? []).filter(isMenuVariantActive).map((variant) => ({ ...variant, unavailableAreas: [] }));
    return {
      ...item, price: details.variants?.length ? null : item.price, options, available: options.length > 0,
      details: { displayName: details.displayName, description: details.description, dietary: details.dietary, spice: details.spice, tags: details.tags, descriptionTag: details.descriptionTag, variants },
    };
  });
  return { outlet: table.outlet, location: table.location, table: table.table, items };
}

export async function getDineInOrderingStatus(tableId: string) {
  const table = await findDineInOrdering(tableId);
  return table ? guestOrderingStatus(table.id, table.ordering, table.openOrderId) : null;
}
