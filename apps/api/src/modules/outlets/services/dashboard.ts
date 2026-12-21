import { sql, type SQL } from "drizzle-orm";
import type { QueryResultRow } from "pg";

import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeRead, type RequestContext } from "@outlett/auth/context";
import { can } from "@outlett/auth/permissions";

export type DashboardData = {
  stockValue: string;
  /** Raw materials and products are stocked separately; products only when the sub-outlet turns that on. */
  rawStock: { value: string; items: number };
  productStock: { enabled: boolean; value: string; items: number };
  itemCount: number;
  purchasesWeek: string;
  purchasesMonth: string;
  wastageWeek: string;
  wastageMonth: string;
  inTransitOut: { count: number; value: string };
  inTransitIn: { count: number; value: string };
  pendingApprovals: number;
  draftPurchases: number;
  wastageToday: number;
  lastClosingDate: string | null;
  daily: { day: string; purchases: string; wastage: string }[];
  byCategory: { category: string; value: string }[];
  wastageByReason: { reason: string; value: string }[];
  lowStock: { id: string; code: string; name: string; baseUnit: string; qtyOnHand: string; level: string }[];
  recent: { id: string; type: string; itemName: string; baseUnit: string; qtyBase: string; value: string; occurredOn: string; createdAt: string; userName: string }[];
};

/** Owner and manager dashboard figures for the current sub-outlet. Dates are Asia/Kolkata business dates. */
export async function getOutletDashboard(ctx: RequestContext): Promise<DashboardData> {
  authorizeRead(ctx, "stock:read");
  const so = ctx.subOutletId;
  return withOutlet(ctx, async (tx) => {
    const q = async <T extends QueryResultRow>(query: SQL): Promise<T[]> => ((await tx.execute<T>(query)) as unknown as { rows: T[] }).rows;
    const today = sql`(now() at time zone 'Asia/Kolkata')::date`;

    const [summary] = await q<{
      stock_value: string; item_count: number; purchases_week: string; purchases_month: string; wastage_week: string; wastage_month: string;
      pending_approvals: number; draft_purchases: number; wastage_today: number; last_closing: string | null;
      raw_value: string; raw_items: number; product_value: string; product_items: number; product_enabled: boolean;
      out_count: number; out_value: string; in_count: number; in_value: string;
    }>(sql`
      select
        (select coalesce(round(sum(b.qty_on_hand * b.avg_cost), 2), 0)::text from stock_balances b join items i on i.id = b.item_id where b.sub_outlet_id = ${so} and b.qty_on_hand > 0 and i.kind = 'RAW_MATERIAL') as raw_value,
        (select count(*)::int from items i left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so} where i.outlet_id = ${ctx.outletId} and i.active and i.deleted_at is null and i.kind = 'RAW_MATERIAL' and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock))) as raw_items,
        (select coalesce(round(sum(b.qty_on_hand * b.avg_cost), 2), 0)::text from stock_balances b join items i on i.id = b.item_id where b.sub_outlet_id = ${so} and b.qty_on_hand > 0 and i.kind = 'PRODUCT') as product_value,
        (select count(*)::int from items i left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so} where i.outlet_id = ${ctx.outletId} and i.active and i.deleted_at is null and i.kind = 'PRODUCT' and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock))) as product_items,
        (select product_stock_enabled from sub_outlets where id = ${so}) as product_enabled,
        (select coalesce(round(sum(qty_on_hand * avg_cost), 2), 0)::text from stock_balances where sub_outlet_id = ${so} and qty_on_hand > 0) as stock_value,
        (select count(*)::int from items i left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so} where i.outlet_id = ${ctx.outletId} and i.active and i.deleted_at is null and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock))) as item_count,
        (select coalesce(sum(grand_total), 0)::text from purchases where outlet_id = ${ctx.outletId} and status = 'POSTED' and invoice_date >= date_trunc('week', ${today})::date) as purchases_week,
        (select coalesce(sum(grand_total), 0)::text from purchases where outlet_id = ${ctx.outletId} and status = 'POSTED' and invoice_date >= date_trunc('month', ${today})::date) as purchases_month,
        (select coalesce(round(sum(qty_base * cost_snapshot), 2), 0)::text from wastage_entries where sub_outlet_id = ${so} and status = 'POSTED' and occurred_on >= date_trunc('week', ${today})::date) as wastage_week,
        (select coalesce(round(sum(qty_base * cost_snapshot), 2), 0)::text from wastage_entries where sub_outlet_id = ${so} and status = 'POSTED' and occurred_on >= date_trunc('month', ${today})::date) as wastage_month,
        (select (select count(*) from wastage_entries where sub_outlet_id = ${so} and status = 'PENDING_APPROVAL') + (select count(*) from adjustments where sub_outlet_id = ${so} and status = 'PENDING_APPROVAL'))::int as pending_approvals,
        (select count(*)::int from purchases where outlet_id = ${ctx.outletId} and status = 'DRAFT') as draft_purchases,
        (select count(*)::int from wastage_entries where sub_outlet_id = ${so} and occurred_on = ${today}) as wastage_today,
        (select closing_lock_date::text from sub_outlets where id = ${so}) as last_closing,
        (select count(*)::int from transfers where from_sub_outlet_id = ${so} and type = 'SUB_OUTLET' and status = 'DISPATCHED') as out_count,
        (select coalesce(round(sum(l.qty * l.unit_cost), 2), 0)::text from transfers t join transfer_lines l on l.transfer_id = t.id where t.from_sub_outlet_id = ${so} and t.type = 'SUB_OUTLET' and t.status = 'DISPATCHED') as out_value,
        (select count(*)::int from transfers where to_sub_outlet_id = ${so} and status = 'DISPATCHED') as in_count,
        (select coalesce(round(sum(l.qty * l.unit_cost), 2), 0)::text from transfers t join transfer_lines l on l.transfer_id = t.id where t.to_sub_outlet_id = ${so} and t.status = 'DISPATCHED') as in_value
    `);

    const daily = await q<{ day: string; purchases: string; wastage: string }>(sql`
      select d::date::text as day,
        coalesce((select sum(p.grand_total) from purchases p where p.outlet_id = ${ctx.outletId} and p.status = 'POSTED' and p.invoice_date = d::date), 0)::text as purchases,
        coalesce((select round(sum(-qty_base * unit_cost), 2) from stock_movements m where m.sub_outlet_id = ${so} and m.type = 'WASTAGE' and m.occurred_on = d::date), 0)::text as wastage
      from generate_series(${today} - 13, ${today}, interval '1 day') d
      order by d`);

    const byCategory = await q<{ category: string; value: string }>(sql`
      select c.name as category, round(sum(b.qty_on_hand * b.avg_cost), 2)::text as value
      from stock_balances b join items i on i.id = b.item_id join categories c on c.id = i.category_id
      where b.sub_outlet_id = ${so} and b.qty_on_hand > 0
      group by c.name order by sum(b.qty_on_hand * b.avg_cost) desc limit 8`);

    const wastageByReason = await q<{ reason: string; value: string }>(sql`
      select reason::text, round(sum(qty_base * cost_snapshot), 2)::text as value
      from wastage_entries where sub_outlet_id = ${so} and status = 'POSTED' and occurred_on >= ${today} - 29
      group by reason order by sum(qty_base * cost_snapshot) desc`);

    const lowStock = await q<{ id: string; code: string; name: string; base_unit: string; qty_on_hand: string; level: string }>(sql`
      select i.id, i.code, i.name, (select symbol from units bu where bu.id = i.base_unit_id) as base_unit, coalesce(b.qty_on_hand, 0)::text as qty_on_hand, i.low_stock_alert::text as level
      from items i left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so}
      where i.outlet_id = ${ctx.outletId} and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock)) and i.deleted_at is null and i.active and i.low_stock_alert > 0
        and coalesce(b.qty_on_hand, 0) <= i.low_stock_alert
      order by coalesce(b.qty_on_hand, 0) / i.low_stock_alert limit 8`);

    const recent = await q<{ id: string; type: string; item_name: string; base_unit: string; qty_base: string; value: string; occurred_on: string; created_at: string; user_name: string }>(sql`
      select m.id, m.type::text, i.name as item_name, (select symbol from units bu where bu.id = i.base_unit_id) as base_unit, m.qty_base::text, round(abs(m.qty_base) * m.unit_cost, 2)::text as value,
        m.occurred_on::text, m.created_at::text, u.name as user_name
      from stock_movements m join items i on i.id = m.item_id join users u on u.id = m.created_by
      where m.sub_outlet_id = ${so} order by m.created_at desc limit 8`);

    return {
      stockValue: summary.stock_value,
      rawStock: { value: summary.raw_value, items: summary.raw_items },
      productStock: { enabled: summary.product_enabled, value: summary.product_value, items: summary.product_items },
      itemCount: summary.item_count,
      purchasesWeek: summary.purchases_week,
      purchasesMonth: summary.purchases_month,
      wastageWeek: summary.wastage_week,
      wastageMonth: summary.wastage_month,
      inTransitOut: { count: summary.out_count, value: summary.out_value },
      inTransitIn: { count: summary.in_count, value: summary.in_value },
      pendingApprovals: summary.pending_approvals,
      draftPurchases: summary.draft_purchases,
      wastageToday: summary.wastage_today,
      lastClosingDate: summary.last_closing,
      daily,
      byCategory,
      wastageByReason,
      lowStock: lowStock.map((r) => ({ id: r.id, code: r.code, name: r.name, baseUnit: r.base_unit, qtyOnHand: r.qty_on_hand, level: r.level })),
      recent: recent.map((r) => ({ id: r.id, type: r.type, itemName: r.item_name, baseUnit: r.base_unit, qtyBase: r.qty_base, value: r.value, occurredOn: r.occurred_on, createdAt: r.created_at, userName: r.user_name })),
    };
  });
}

/** Small counts for the navigation badges. */
export async function getNavCounts(ctx: RequestContext) {
  const so = ctx.subOutletId;
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ incoming: number; returns: number; approvals: number; low: number; requests: number; sales: number }>(sql`
      select
        (select count(*)::int from transfers where outlet_id = ${ctx.outletId} and return_status = 'PENDING') as returns,
        (select count(*)::int from transfers where to_sub_outlet_id = ${so} and status = 'DISPATCHED') as incoming,
        (select count(*)::int from wastage_entries where sub_outlet_id = ${so} and status = 'PENDING_APPROVAL') as approvals,
        (select count(*)::int from items i left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so}
          where i.outlet_id = ${ctx.outletId} and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock)) and i.deleted_at is null and i.active and i.low_stock_alert > 0 and coalesce(b.qty_on_hand, 0) <= i.low_stock_alert) as low,
        (select count(*)::int from salary_requests where outlet_id = ${ctx.outletId} and status = 'PENDING') as requests,
        (select count(*)::int from sale_edit_requests where outlet_id = ${ctx.outletId} and status = 'PENDING') as sales`);
    const row = res.rows[0] ?? { incoming: 0, returns: 0, approvals: 0, low: 0, requests: 0, sales: 0 };
    // Only the accountant acts on salary and sale change requests, so only they get those badges.
    // Returns to check count towards the Transfers badge for the people who check them.
    const { returns, ...counts } = row;
    return { ...counts, incoming: counts.incoming + (can(ctx.role, "transfer:send") ? returns : 0), requests: can(ctx.role, "salary:approve") ? counts.requests : 0, sales: can(ctx.role, "sale:approve") ? counts.sales : 0 };
  });
}
