import { sql } from "drizzle-orm";

import { formatQty, humanize } from "@core/lib/format";
import { authorizeRead, type RequestContext } from "@outlett/auth/context";
import { withOutlet } from "@outlett/database/with-outlet";
import type { RecordLog } from "@outlett/types/record-logs";
import type { MovementName } from "./stock";

const titles: Partial<Record<MovementName, string>> = {
  ADJUSTMENT: "Stock adjusted",
  CONSUMPTION: "Recipe usage",
  KITCHEN_ISSUE: "Kitchen usage",
  OPENING: "Opening stock",
  TRANSFER_IN: "Stock received",
  TRANSFER_OUT: "Stock sent",
  TRANSIT_RETURN: "Stock returned",
};

export async function getStockLogs(ctx: RequestContext, itemId: string): Promise<RecordLog[]> {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const { rows } = await tx.execute<{
      id: string; type: MovementName; at: string; actor: string; unit: string; qty: string;
      before_qty: string | null; after_qty: string | null; order_no: number | null;
    }>(sql`
      select m.id, m.type, m.created_at::text as at, u.name as actor, units.symbol as unit,
        m.qty_base::text as qty, a.before->>'qtyOnHand' as before_qty, a.after->>'qtyOnHand' as after_qty,
        o.order_no
      from stock_movements m
      join items i on i.id = m.item_id
      join units on units.id = i.base_unit_id
      join users u on u.id = m.created_by
      left join audit_log a on a.outlet_id = m.outlet_id and a.entity_id = m.id
        and a.entity_type = 'stock_movement' and a.action = 'stock.movement.posted'
      left join orders o on m.source_type = 'order' and o.id = m.source_id
        and o.outlet_id = m.outlet_id and o.sub_outlet_id = m.sub_outlet_id
      where m.outlet_id = ${ctx.outletId} and m.sub_outlet_id = ${ctx.subOutletId} and m.item_id = ${itemId}
      order by m.created_at desc, m.id desc limit 200`);

    return rows.map((row) => ({
      id: row.id,
      tone: row.type === "ADJUSTMENT" ? "edited" : "status",
      title: row.order_no ? `Recipe usage · Bill #${row.order_no}` : titles[row.type] ?? humanize(row.type),
      actor: row.actor,
      at: row.at,
      reason: null,
      changes: [
        { label: "Movement", to: `${Number(row.qty) > 0 ? "+" : ""}${formatQty(row.qty, row.unit)}` },
        ...(row.before_qty !== null && row.after_qty !== null ? [{
          label: "On hand", from: formatQty(row.before_qty, row.unit), to: formatQty(row.after_qty, row.unit),
        }] : []),
      ],
    }));
  });
}
