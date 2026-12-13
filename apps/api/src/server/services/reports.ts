import { ledgerSpec } from "@core/lib/reports-list";
import { sql } from "drizzle-orm";

import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeRead, type RequestContext } from "@outlett/auth/context";
import { likeTerm, pageOf, type ListState } from "@core/lib/list-params";

export type LedgerFilter = { from?: string; to?: string; type?: string };


/** One page of the movement ledger: date/type filters, search and sorting all run in the database. */
export async function getMovementLedger(ctx: RequestContext, filter: LedgerFilter, state: ListState<(typeof ledgerSpec.sorts)[number]>) {
  authorizeRead(ctx, "reports:read");
  return withOutlet(ctx, async (tx) => {
    const q = state.q ? likeTerm(state.q) : null;
    const where = sql`m.sub_outlet_id = ${ctx.subOutletId}
        ${filter.from ? sql`and m.occurred_on >= ${filter.from}` : sql``}
        ${filter.to ? sql`and m.occurred_on <= ${filter.to}` : sql``}
        ${filter.type ? sql`and m.type = ${filter.type}` : sql``}
        ${q ? sql`and (i.name ilike ${q} or i.code ilike ${q} or u.name ilike ${q} or coalesce(t.transfer_no, '') ilike ${q})` : sql``}`;
    const joins = sql`from stock_movements m join items i on i.id = m.item_id join users u on u.id = m.created_by
        left join transfers t on m.source_type = 'transfer' and t.id = m.source_id`;
    const total = Number((await tx.execute<{ n: number }>(sql`select count(*)::int as n ${joins} where ${where}`)).rows[0]?.n ?? 0);
    const size = state.size;
    const page = Math.min(state.page, Math.max(1, Math.ceil(total / size)));
    const dir = state.dir === "asc" ? sql`asc` : sql`desc`;
    const order = { date: sql`m.occurred_on ${dir}, m.created_at ${dir}`, type: sql`m.type::text ${dir}, m.occurred_on desc`, item: sql`i.name ${dir}, m.occurred_on desc`, qty: sql`m.qty_base ${dir}, m.occurred_on desc`, cost: sql`m.unit_cost ${dir}, m.occurred_on desc`, value: sql`(m.qty_base * m.unit_cost) ${dir}, m.occurred_on desc` }[state.sort];
    const res = await tx.execute<{ id: string; type: string; item_name: string; item_code: string; base_unit: string; qty_base: string; unit_cost: string; value: string; occurred_on: string; source_type: string; user_name: string; created_at: string; transfer_no: string | null; transfer_type: string | null; from_name: string | null; to_name: string | null }>(sql`
      select m.id, m.type::text, i.name as item_name, i.code as item_code, (select symbol from units bu where bu.id = i.base_unit_id) as base_unit, m.qty_base::text, m.unit_cost::text,
        round(m.qty_base * m.unit_cost, 2)::text as value, m.occurred_on::text, m.source_type, u.name as user_name, m.created_at::text,
        t.transfer_no, t.type::text as transfer_type, fso.name as from_name, tso.name as to_name
      from stock_movements m join items i on i.id = m.item_id join users u on u.id = m.created_by
        left join transfers t on m.source_type = 'transfer' and t.id = m.source_id
        left join sub_outlets fso on fso.id = t.from_sub_outlet_id
        left join sub_outlets tso on tso.id = t.to_sub_outlet_id
      where ${where}
      order by ${order}, m.id
      limit ${size} offset ${(page - 1) * size}`);
    return pageOf(res.rows, total, page, size);
  });
}

/** Movement totals by type for the period: the inputs to the phase-1 usage formula. */
export async function getMovementSummary(ctx: RequestContext, filter: LedgerFilter) {
  authorizeRead(ctx, "reports:read");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ type: string; movements: number; value: string }>(sql`
      select m.type::text, count(*)::int as movements, round(sum(m.qty_base * m.unit_cost), 2)::text as value
      from stock_movements m
      where m.sub_outlet_id = ${ctx.subOutletId}
        ${filter.from ? sql`and m.occurred_on >= ${filter.from}` : sql``}
        ${filter.to ? sql`and m.occurred_on <= ${filter.to}` : sql``}
      group by m.type order by m.type`);
    return res.rows;
  });
}

