import { sql } from "drizzle-orm";

import { ServiceError, type RequestContext } from "@outlett/auth/context";
import type { Tx } from "@outlett/database/with-outlet";
import { postMovementInTx } from "../../inventory/services/stock";

/** Post recipe usage in the same transaction as the locked order's settlement. */
export async function postOrderStockUsage(tx: Tx, ctx: RequestContext, orderId: string, date: string) {
  const { rows } = await tx.execute<{ item_id: string; name: string; qty: string }>(sql`
    select r.item_id, i.name, (-round(sum(r.qty * oi.qty), 3))::text as qty
    from order_items oi
    join recipe_lines r on r.menu_item_id = oi.menu_item_id and r.outlet_id = ${ctx.outletId}
    join items i on i.id = r.item_id and i.outlet_id = r.outlet_id and i.kind = 'RAW_MATERIAL'
    where oi.order_id = ${orderId} and not oi.cancelled
    group by r.item_id, i.name
    having round(sum(r.qty * oi.qty), 3) > 0
    order by r.item_id`);
  if (!rows.length) return;

  // Keep settlement usage and the daily closing snapshot from crossing each other.
  await tx.execute(sql`select 1 from sub_outlets where id = ${ctx.subOutletId} and outlet_id = ${ctx.outletId} for share`);
  for (const line of rows) {
    try {
      await postMovementInTx(tx, ctx, {
        itemId: line.item_id,
        type: "CONSUMPTION",
        qtyBase: line.qty,
        occurredOn: date,
        sourceType: "order",
        sourceId: orderId,
        idempotencyKey: `order-usage:${orderId}:${line.item_id}`,
      });
    } catch (error) {
      if (error instanceof ServiceError) throw new ServiceError(`${line.name}: ${error.message}`);
      throw error;
    }
  }
}
