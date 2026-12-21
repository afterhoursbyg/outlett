import { sql } from "drizzle-orm";
import { db } from "@outlett/database";
import type { MenuDetails } from "@outlett/types/menu";

export function findDineInMenu(tableId: string) {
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
    return { table, rows };
  });
}
