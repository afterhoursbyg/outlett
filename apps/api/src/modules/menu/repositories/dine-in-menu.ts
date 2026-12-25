import { sql } from "drizzle-orm";
import { db } from "@outlett/database";
import type { DineInOrdering } from "@outlett/database/schema";
import type { Tx } from "@outlett/database/with-outlet";
import type { MenuDetails } from "@outlett/types/menu";

async function findDineInTable(tx: Tx, tableId: string) {
  // The public lookup is bounded to an active table whose location has QR ordering enabled.
  await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
  const { rows: [table] } = await tx.execute<{ id: string; outlet: string; location: string; table: string; area: string; outletId: string; locationId: string; ordering: DineInOrdering | null; openOrderId: string | null }>(sql`
    select t.id, o.name as outlet, s.name as location, t.name as "table", t.area, o.id as "outletId", s.id as "locationId", t.dine_in_ordering as ordering,
      (select r.id from orders r where r.table_id = t.id and r.outlet_id = t.outlet_id
        and r.sub_outlet_id = t.sub_outlet_id and r.status = 'OPEN') as "openOrderId"
    from dining_tables t
    join sub_outlets s on s.id = t.sub_outlet_id and s.outlet_id = t.outlet_id
    join outlets o on o.id = t.outlet_id
    where t.id = ${tableId} and t.active and s.active and not s.outlet_stock and s.dine_in_enabled and s.dine_in_qr_enabled and o.status = 'ACTIVE'`);
  return table;
}

export function findDineInOrdering(tableId: string) {
  return db.transaction(async (tx) => {
    const table = await findDineInTable(tx, tableId);
    return table ? { id: table.id, ordering: table.ordering, openOrderId: table.openOrderId ?? undefined } : null;
  });
}

export function findDineInMenu(tableId: string) {
  return db.transaction(async (tx) => {
    const table = await findDineInTable(tx, tableId);
    if (!table) return null;
    const { rows } = await tx.execute<{ id: string; name: string; price: string | null; category: string | null; details: MenuDetails }>(sql`
      select m.id, m.name, m.price::text, c.name as category, m.details
      from menu_items m
      left join menu_categories c on c.id = m.category_id and c.sub_outlet_id = m.sub_outlet_id
      where m.outlet_id = ${table.outletId} and m.sub_outlet_id = ${table.locationId} and m.active
      order by c.position nulls last, m.position, lower(m.name)`);
    return { table, rows };
  });
}
