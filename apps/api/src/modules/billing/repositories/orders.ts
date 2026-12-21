import { sql } from "drizzle-orm";
import type { RequestContext } from "@outlett/auth/context";
import type { Tx } from "@outlett/database/with-outlet";
import type { OrderDetail, OrderLine } from "@outlett/types/billing";

const orderSelect = sql`
  o.id, o.order_no as "orderNo", o.business_date::text as "businessDate", o.type::text as type, o.status::text as status,
  o.table_id as "tableId", t.name as "tableName", t.area, o.customer_name as "customerName", o.customer_phone as "customerPhone", o.persons, o.note,
  o.kot_count as "kotCount", o.subtotal::text, o.discount::text, o.packing_charge::text as "packingCharge", o.tax::text, o.round_off::text as "roundOff", o.tip::text, o.total::text, o.cash::text, o.upi::text, o.card::text, o.other::text,
  o.cancel_reason as "cancelReason", o.created_at::text as "createdAt", u.name as "createdByName", o.billed_at::text as "billedAt", o.settled_at::text as "settledAt"`;

export async function loadOrder(tx: Tx, ctx: RequestContext, orderId: string): Promise<OrderDetail | null> {
  const res = await tx.execute<Omit<OrderDetail, "items">>(sql`
    select ${orderSelect} from orders o join users u on u.id = o.created_by left join dining_tables t on t.id = o.table_id
    where o.id = ${orderId} and o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId} limit 1`);
  const order = res.rows[0];
  if (!order) return null;
  const items = await tx.execute<OrderLine>(sql`
    select id, name, price::text, tax_percent::text as "taxPercent", qty::float8 as qty, note, kot_no as "kotNo", cancelled, round(price * qty, 2)::text as amount, created_at::text as "createdAt"
    from order_items where order_id = ${orderId} order by kot_no, created_at, name`);
  return { ...order, items: items.rows };
}
