import type { InventoryInsights } from "@outlett/types/inventory-insights";
export type { InventoryInsights } from "@outlett/types/inventory-insights";
import { sql, type SQL } from "drizzle-orm";
import type { QueryResultRow } from "pg";

import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeRead, type RequestContext } from "@outlett/auth/context";

const OUT_KINDS: Record<string, string> = {
  KITCHEN_ISSUE: "Archived kitchen use",
  CONSUMPTION: "Consumption",
  TRANSFER_OUT: "Sent to sub-outlets",
  WASTAGE: "Wastage",
  PURCHASE_RETURN: "Returned to vendor",
};

/** Charts and insights for the Inventory overview page (current sub-outlet, Asia/Kolkata dates). */
export async function getInventoryInsights(ctx: RequestContext): Promise<InventoryInsights> {
  authorizeRead(ctx, "stock:read");
  const so = ctx.subOutletId;
  return withOutlet(ctx, async (tx) => {
    const q = async <T extends QueryResultRow>(query: SQL): Promise<T[]> => ((await tx.execute<T>(query)) as unknown as { rows: T[] }).rows;
    const today = sql`(now() at time zone 'Asia/Kolkata')::date`;

    const [head] = await q<{ today: string; stock_value: string; last_closing: string | null; incoming: number; wastage30: string; purchases30: string }>(sql`
      select ${today}::text as today,
        (select coalesce(round(sum(qty_on_hand * avg_cost), 2), 0)::text from stock_balances where sub_outlet_id = ${so} and qty_on_hand > 0) as stock_value,
        (select closing_lock_date::text from sub_outlets where id = ${so}) as last_closing,
        (select count(*)::int from transfers where to_sub_outlet_id = ${so} and status = 'DISPATCHED') as incoming,
        m.wastage30, m.purchases30
      from (
        select
          coalesce(round(sum(-qty_base * unit_cost) filter (where type = 'WASTAGE'), 2), 0)::text as wastage30,
          coalesce(round(sum(qty_base * unit_cost) filter (where type = 'PURCHASE'), 2), 0)::text as purchases30
        from stock_movements
        where sub_outlet_id = ${so} and type in ('WASTAGE', 'PURCHASE') and occurred_on > ${today} - 30
      ) m`);

    // Value at the end of day d = value now minus everything that moved after d.
    const valueTrend = await q<{ day: string; value: string }>(sql`
      with days as (select generate_series(${today} - 29, ${today}, interval '1 day')::date as day),
      moved as (select occurred_on, sum(qty_base * unit_cost) as v from stock_movements where sub_outlet_id = ${so} and occurred_on > ${today} - 30 group by occurred_on)
      select d.day::text as day,
        greatest(round(${head.stock_value}::numeric - coalesce((select sum(v) from moved where occurred_on > d.day), 0), 2), 0)::text as value
      from days d order by d.day`);

    const flow = await q<{ day: string; inflow: string; outflow: string }>(sql`
      with days as (select generate_series(${today} - 13, ${today}, interval '1 day')::date as day)
      select d.day::text as day,
        coalesce(round(sum(m.qty_base * m.unit_cost) filter (where m.qty_base > 0), 2), 0)::text as inflow,
        coalesce(round(sum(-m.qty_base * m.unit_cost) filter (where m.qty_base < 0), 2), 0)::text as outflow
      from days d left join stock_movements m on m.sub_outlet_id = ${so} and m.occurred_on = d.day
      group by d.day order by d.day`);

    const outRows = await q<{ type: string; value: string }>(sql`
      select type::text, round(sum(-qty_base * unit_cost), 2)::text as value from stock_movements
      where sub_outlet_id = ${so} and qty_base < 0 and occurred_on > ${today} - 30 group by type`);
    const outMap = new Map<string, number>();
    for (const r of outRows) {
      const label = OUT_KINDS[r.type] ?? "Adjustments";
      outMap.set(label, (outMap.get(label) ?? 0) + Number(r.value));
    }
    const outflowByKind = [...outMap].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([label, v]) => ({ label, value: v.toFixed(2) }));

    const byCategory = await q<{ label: string; value: string }>(sql`
      select c.name as label, round(sum(b.qty_on_hand * b.avg_cost), 2)::text as value
      from stock_balances b join items i on i.id = b.item_id join categories c on c.id = i.category_id
      where b.sub_outlet_id = ${so} and b.qty_on_hand > 0 and i.deleted_at is null
      group by c.name having sum(b.qty_on_hand * b.avg_cost) > 0 order by sum(b.qty_on_hand * b.avg_cost) desc`);

    const byItem = await q<{ label: string; value: string; hint: string; category: string }>(sql`
      select c.name as category, i.name as label, round(b.qty_on_hand * b.avg_cost, 2)::text as value, trim(to_char(b.qty_on_hand, 'FM999999990.###')) || ' ' || u.symbol as hint
      from stock_balances b join items i on i.id = b.item_id join units u on u.id = i.base_unit_id join categories c on c.id = i.category_id
      where b.sub_outlet_id = ${so} and b.qty_on_hand > 0 and i.deleted_at is null and i.kind = 'RAW_MATERIAL' and b.qty_on_hand * b.avg_cost > 0
      order by b.qty_on_hand * b.avg_cost desc, i.name`);

    // Every active raw material with its average daily use over the last 14 days.
    const live = await q<{ id: string; code: string; name: string; unit: string; qty: string; alert: string; par: string | null; daily_use: string; value: string; last_out: string | null }>(sql`
      select i.id, i.code, i.name, u.symbol as unit,
        coalesce(b.qty_on_hand, 0)::text as qty, i.low_stock_alert::text as alert, i.par_level::text as par,
        coalesce((select round(sum(-m.qty_base) / 14.0, 3) from stock_movements m
          where m.sub_outlet_id = ${so} and m.item_id = i.id and m.qty_base < 0 and m.type in ('KITCHEN_ISSUE', 'CONSUMPTION', 'TRANSFER_OUT')
          and m.occurred_on > ${today} - 14), 0)::text as daily_use,
        coalesce(round(b.qty_on_hand * b.avg_cost, 2), 0)::text as value,
        (select max(m.occurred_on)::text from stock_movements m where m.sub_outlet_id = ${so} and m.item_id = i.id and m.qty_base < 0) as last_out
      from items i join units u on u.id = i.base_unit_id
      left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so}
      where i.outlet_id = ${ctx.outletId} and i.active and i.deleted_at is null and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock))`);

    const health = { inStock: 0, low: 0, out: 0 };
    const attention: InventoryInsights["attention"] = [];
    const idleRows: { name: string; value: number }[] = [];
    const idleSince = new Date(`${head.today}T00:00:00Z`);
    idleSince.setUTCDate(idleSince.getUTCDate() - 14);
    const idleCutoff = idleSince.toISOString().slice(0, 10);

    for (const r of live) {
      const qty = Number(r.qty);
      const alert = Number(r.alert);
      const use = Number(r.daily_use);
      const daysCover = use > 0 ? qty / use : null;
      const status = qty <= 0 ? "out" : alert > 0 && qty <= alert ? "low" : daysCover !== null && daysCover < 3 ? "soon" : null;
      if (qty <= 0) health.out++;
      else if (alert > 0 && qty <= alert) health.low++;
      else health.inStock++;
      if (status) attention.push({ id: r.id, code: r.code, name: r.name, unit: r.unit, qty: r.qty, alert: r.alert, par: r.par, dailyUse: r.daily_use, daysCover, status });
      if (qty > 0 && (!r.last_out || r.last_out < idleCutoff)) idleRows.push({ name: r.name, value: Number(r.value) });
    }
    const rank = { out: 0, low: 1, soon: 2 } as const;
    attention.sort((a, b) => rank[a.status] - rank[b.status] || (a.daysCover ?? Infinity) - (b.daysCover ?? Infinity));
    idleRows.sort((a, b) => b.value - a.value);

    return {
      today: head.today,
      stockValue: head.stock_value,
      valueTrend,
      flow,
      outflowByKind,
      byCategory,
      byItem,
      health,
      attention: attention.slice(0, 8),
      idle: { count: idleRows.length, value: idleRows.reduce((s, r) => s + r.value, 0).toFixed(2), names: idleRows.slice(0, 3).map((r) => r.name) },
      wastage30: head.wastage30,
      purchases30: head.purchases30,
      lastClosing: head.last_closing,
      incoming: head.incoming,
    };
  });
}
