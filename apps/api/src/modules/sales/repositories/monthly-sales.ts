import { sql } from "drizzle-orm";
import type { Tx } from "@outlett/database/with-outlet";
import type { RequestContext } from "@outlett/auth/context";
import type { SaleRow } from "@outlett/types/sales";

export async function selectMonthlySales(tx: Tx, ctx: RequestContext, month: string) {
  const start = `${month}-01`;
  const res = await tx.execute<SaleRow>(sql`
    select s.id, s.sale_date::text, s.cash::text, s.upi::text, s.card::text, s.other::text, (s.cash + s.upi + s.card + s.other)::text as total, s.note,
      cu.name as recorded_by, uu.name as updated_by,
      (select json_build_object('id', r.id, 'cash', r.cash::text, 'upi', r.upi::text, 'card', r.card::text, 'other', r.other::text,
          'total', (r.cash + r.upi + r.card + r.other)::text, 'note', r.note, 'requested_by', ru.name, 'requested_at', r.created_at::text)
        from sale_edit_requests r join users ru on ru.id = r.requested_by where r.sale_id = s.id and r.status = 'PENDING') as pending
    from sales s join users cu on cu.id = s.created_by left join users uu on uu.id = s.updated_by
    where s.outlet_id = ${ctx.outletId} and s.sub_outlet_id = ${ctx.subOutletId}
      and s.sale_date >= ${start}::date and s.sale_date < (${start}::date + interval '1 month')
    order by s.sale_date desc`);
  return res.rows;
}
