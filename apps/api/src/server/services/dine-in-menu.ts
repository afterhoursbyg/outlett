import { and, eq, sql } from "drizzle-orm";
import { db } from "@outlett/database";
import { auditLog, subOutlets } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { authorize, ServiceError, type RequestContext } from "@outlett/auth/context";
import { menuAreaKey, type DineInMenu, type MenuDetails } from "@outlett/types/menu";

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
  return db.transaction(async (tx) => {
    // Guest reads have no staff session. The lookup is bounded to one enabled table and its own public fields.
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const { rows: [table] } = await tx.execute<{ outlet: string; location: string; table: string; area: string; outletId: string; locationId: string }>(sql`
      select o.name as outlet, s.name as location, t.name as "table", t.area, o.id as "outletId", s.id as "locationId"
      from dining_tables t
      join sub_outlets s on s.id = t.sub_outlet_id and s.outlet_id = t.outlet_id
      join outlets o on o.id = t.outlet_id
      where t.id = ${tableId} and t.active and s.active and not s.outlet_stock and s.dine_in_qr_enabled and o.status = 'ACTIVE'
      for share of t, s, o`);
    if (!table) return null;
    const { rows } = await tx.execute<{ id: string; name: string; price: string | null; category: string | null; details: MenuDetails }>(sql`
      select m.id, m.name, m.price::text, c.name as category, m.details
      from menu_items m
      left join menu_categories c on c.id = m.category_id and c.sub_outlet_id = m.sub_outlet_id
      where m.outlet_id = ${table.outletId} and m.sub_outlet_id = ${table.locationId} and m.active
      order by c.position nulls last, m.position, lower(m.name)`);
    const area = menuAreaKey(table.area);
    const items = rows.flatMap(({ details, ...item }) => {
      const variants = (details.variants ?? []).filter((v) => v.active && !v.unavailableAreas.includes(area));
      const price = details.unavailableAreas?.includes(area) ? null : item.price;
      if (price === null && variants.length === 0) return [];
      return [{ ...item, price, details: { displayName: details.displayName, description: details.description, dietary: details.dietary, spice: details.spice, tags: details.tags, descriptionTag: details.descriptionTag, variants } }];
    });
    return { outlet: table.outlet, location: table.location, table: table.table, items };
  });
}
