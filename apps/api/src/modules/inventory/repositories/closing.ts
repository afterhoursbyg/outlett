import { sql } from "drizzle-orm";
import type { RequestContext } from "@outlett/auth/context";
import type { Tx } from "@outlett/database/with-outlet";

export type RegisterRow = {
  item_id: string;
  code: string;
  name: string;
  unit: string;
  opening: string;
  purchases: string;
  /** Outlet Store: stock issued out to sub-outlets, net of confirmed returns. Sub-outlet: stock received from Outlet Store. */
  issues: string;
  /** Products received from another sub-outlet (never at Outlet Store). */
  transfers_in: string;
  /** Products sent to another sub-outlet, net of rejected transfers that came back (never at Outlet Store). */
  transfers_out: string;
  wastage: string;
  usage: string;
  /** Everything without its own column, so each row still adds up. See the closing page for what lands here. */
  other: string;
  closing: string;
  avg_cost: string;
  closing_value: string;
};

/**
 * Daily stock register for one location, computed from the ledger:
 *   Outlet Store: closing = opening + purchased − issues − wastage − usage ± other
 *   Sub-outlet:   closing = opening + issues + transfer in − transfer out − wastage − usage ± other
 * Opening is everything before the day, so tomorrow's opening is always today's closing.
 * An "issue" is a transfer sent from Outlet Store; a "transfer" moves products between sub-outlets.
 */
export async function registerRows(tx: Tx, ctx: RequestContext, date: string) {
  const res = await tx.execute<RegisterRow>(sql`
    with loc as (
      select coalesce((select outlet_stock from sub_outlets where id = ${ctx.subOutletId}), false) as store
    ),
    m as (
      select sm.item_id, sm.type, sm.qty_base, sm.occurred_on, coalesce(fs.outlet_stock, false) as issue
      from stock_movements sm
      left join transfers t on sm.occurred_on = ${date} and sm.source_type = 'transfer' and t.id = sm.source_id
      left join sub_outlets fs on fs.id = t.from_sub_outlet_id
      where sm.sub_outlet_id = ${ctx.subOutletId} and sm.occurred_on <= ${date}
    ),
    r as (
      select i.id as item_id, i.code, i.name, u.symbol as unit, b.avg_cost,
        coalesce(sum(m.qty_base) filter (where m.occurred_on < ${date}), 0) as opening,
        coalesce(sum(m.qty_base) filter (where m.occurred_on = ${date}), 0) as day_total,
        coalesce(sum(m.qty_base) filter (where m.occurred_on = ${date} and m.type in ('PURCHASE', 'PURCHASE_RETURN')), 0) as purchases,
        coalesce(sum(m.qty_base) filter (where m.occurred_on = ${date} and m.issue and m.type in ('TRANSFER_OUT', 'TRANSIT_RETURN', 'TRANSFER_IN')), 0) as issues_net,
        coalesce(sum(m.qty_base) filter (where m.occurred_on = ${date} and not m.issue and m.type = 'TRANSFER_IN'), 0) as transfers_in,
        coalesce(-sum(m.qty_base) filter (where m.occurred_on = ${date} and not m.issue and m.type in ('TRANSFER_OUT', 'TRANSIT_RETURN')), 0) as transfers_out,
        coalesce(-sum(m.qty_base) filter (where m.occurred_on = ${date} and m.type = 'WASTAGE'), 0) as wastage,
        coalesce(-sum(m.qty_base) filter (where m.occurred_on = ${date} and m.type in ('CONSUMPTION', 'KITCHEN_ISSUE')), 0) as usage,
        coalesce(sum(m.qty_base), 0) as closing
      from items i
      join units u on u.id = i.base_unit_id
      left join m on m.item_id = i.id
      left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${ctx.subOutletId}
      where i.outlet_id = ${ctx.outletId} and i.deleted_at is null and (b.item_id is not null or (select store from loc))
      group by i.id, i.code, i.name, u.symbol, b.avg_cost, i.active
      having i.active or count(m.item_id) > 0
    )
    select r.item_id, r.code, r.name, r.unit,
      r.opening::text,
      (case when loc.store then r.purchases else 0 end)::text as purchases,
      (case when loc.store then -r.issues_net else r.issues_net end)::text as issues,
      (case when loc.store then 0 else r.transfers_in end)::text as transfers_in,
      (case when loc.store then 0 else r.transfers_out end)::text as transfers_out,
      r.wastage::text,
      r.usage::text,
      (case when loc.store
        then r.day_total - r.purchases - r.issues_net + r.wastage + r.usage
        else r.day_total - r.issues_net - r.transfers_in + r.transfers_out + r.wastage + r.usage end)::text as other,
      r.closing::text,
      coalesce(r.avg_cost, 0)::text as avg_cost,
      round(r.closing * coalesce(r.avg_cost, 0), 2)::text as closing_value
    from r cross join loc
    order by length(r.code), r.code`);
  return res.rows;
}

export async function saveSnapshots(tx: Tx, ctx: RequestContext, date: string, rows: RegisterRow[]) {
  const snapshots = rows.map(({ item_id, opening, closing, avg_cost, closing_value }) => ({ item_id, opening, closing, avg_cost, closing_value }));
  await tx.execute(sql`
    insert into stock_snapshots_daily (outlet_id, sub_outlet_id, item_id, snapshot_date, opening_qty, closing_qty, avg_cost, value)
    select ${ctx.outletId}::uuid, ${ctx.subOutletId}::uuid, item_id, ${date}::date, opening, closing, avg_cost, closing_value
    from jsonb_to_recordset(${JSON.stringify(snapshots)}::jsonb)
      as snapshot(item_id uuid, opening numeric, closing numeric, avg_cost numeric, closing_value numeric)
    on conflict (sub_outlet_id, item_id, snapshot_date) do update
      set opening_qty = excluded.opening_qty, closing_qty = excluded.closing_qty, avg_cost = excluded.avg_cost, value = excluded.value`);
}
