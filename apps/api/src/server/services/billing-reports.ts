import { sql, type SQL } from "drizzle-orm";

import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import { findReport, type ReportDef } from "@core/lib/report-catalog";

/** Bills use the Indian business day, like sales and closing. */
const today = sql`(now() at time zone 'Asia/Kolkata')::date`;

export type ReportRow = Record<string, string | number | null>;
export type ReportResult = { report: ReportDef; from: string; to: string; rows: ReportRow[]; /** True when the result was cut at the row limit. */ truncated: boolean };

const LIMIT = 5000;
const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

type Scope = {
  /** Orders of the period, this sub-outlet only. Use with `orders o`. */
  mine: SQL;
  /** Orders of the period in every sub-outlet of the outlet. */
  all: SQL;
  ctx: RequestContext;
  from: SQL;
  to: SQL;
};

const typeLabel = sql`case o.type when 'DINE_IN' then 'Dine In' when 'TAKEAWAY' then 'Pick Up' else 'Delivery' end`;
const statusLabel = sql`case o.status when 'OPEN' then 'Running' when 'BILLED' then 'Bill printed' when 'SETTLED' then 'Settled' else 'Cancelled' end`;
const paidBy = sql`nullif(concat_ws(', ', case when o.cash > 0 then 'Cash' end, case when o.upi > 0 then 'UPI' end, case when o.card > 0 then 'Card' end, case when o.other > 0 then 'Other' end), '')`;
const category = sql`coalesce(c.name, 'Uncategorised')`;
/** Sold lines of settled bills, with their menu category. */
const soldLines = sql`order_items oi join orders o on o.id = oi.order_id left join menu_items mi on mi.id = oi.menu_item_id left join menu_categories c on c.id = mi.category_id`;
const salesColumns = sql`count(*)::int as bills, coalesce(sum(o.subtotal), 0)::text as gross, coalesce(sum(o.discount), 0)::text as discount, coalesce(sum(o.total), 0)::text as net, coalesce(sum(o.tip), 0)::text as tip,
  coalesce(sum(o.cash), 0)::text as cash, coalesce(sum(o.upi), 0)::text as upi, coalesce(sum(o.card), 0)::text as card, coalesce(sum(o.other), 0)::text as other`;

/** One query per report in the catalog. Sales figures count settled bills only. */
const queries: Record<string, (s: Scope) => SQL> = {
  "restaurant-sales": (s) => sql`
    select so.name as "subOutlet", ${salesColumns} from orders o join sub_outlets so on so.id = o.sub_outlet_id
    where ${s.all} and o.status = 'SETTLED' group by so.name order by sum(o.total) desc`,
  "outlet-item": (s) => sql`
    select so.name as "subOutlet", oi.name as item, ${category} as category, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount
    from ${soldLines} join sub_outlets so on so.id = o.sub_outlet_id
    where ${s.all} and o.status = 'SETTLED' and not oi.cancelled group by so.name, oi.name, ${category} order by so.name, sum(round(oi.price * oi.qty, 2)) desc`,
  "outlet-category": (s) => sql`
    select so.name as "subOutlet", ${category} as category, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount
    from ${soldLines} join sub_outlets so on so.id = o.sub_outlet_id
    where ${s.all} and o.status = 'SETTLED' and not oi.cancelled group by so.name, ${category} order by so.name, sum(round(oi.price * oi.qty, 2)) desc`,
  "daily-sales": (s) => sql`
    select o.business_date::text as date, ${salesColumns} from orders o where ${s.mine} and o.status = 'SETTLED' group by o.business_date order by o.business_date`,

  orders: (s) => sql`
    select o.business_date::text as date, o.order_no as "billNo", ${typeLabel} as type, t.name as "table", concat_ws(' · ', o.customer_name, o.customer_phone) as customer, u.name as "takenBy",
      (select coalesce(sum(qty), 0)::int from order_items oi where oi.order_id = o.id and not oi.cancelled) as items,
      o.subtotal::text as gross, o.discount::text as discount, o.total::text as net, o.tip::text as tip, ${paidBy} as "paidBy", ${statusLabel} as status
    from orders o join users u on u.id = o.created_by left join dining_tables t on t.id = o.table_id
    where ${s.mine} order by o.business_date, o.order_no`,
  "order-type": (s) => sql`
    select ${typeLabel} as type, count(*)::int as bills, sum(o.total)::text as net, round(avg(o.total), 2)::text as average
    from orders o where ${s.mine} and o.status = 'SETTLED' group by o.type order by sum(o.total) desc`,
  "payment-mode": (s) => sql`
    select m.mode, count(*) filter (where m.amount > 0)::int as bills, coalesce(sum(m.amount), 0)::text as amount
    from orders o cross join lateral (values ('Cash', o.cash), ('UPI', o.upi), ('Card', o.card), ('Other', o.other)) as m(mode, amount)
    where ${s.mine} and o.status = 'SETTLED' group by m.mode order by sum(m.amount) desc`,
  "table-wise": (s) => sql`
    select t.area, t.name as "table", count(*)::int as bills, coalesce(sum(o.persons), 0)::int as persons, sum(o.total)::text as net
    from orders o join dining_tables t on t.id = o.table_id where ${s.mine} and o.status = 'SETTLED' group by t.area, t.name order by sum(o.total) desc`,
  hourly: (s) => sql`
    select to_char(date_trunc('hour', o.settled_at at time zone 'Asia/Kolkata'), 'HH12 AM') || ' – ' || to_char(date_trunc('hour', o.settled_at at time zone 'Asia/Kolkata') + interval '1 hour', 'HH12 AM') as hour,
      count(*)::int as bills, sum(o.total)::text as net
    from orders o where ${s.mine} and o.status = 'SETTLED' and o.settled_at is not null
    group by extract(hour from o.settled_at at time zone 'Asia/Kolkata'), 1 order by extract(hour from o.settled_at at time zone 'Asia/Kolkata')`,
  staff: (s) => sql`
    select u.name, count(*)::int as bills, sum(o.total)::text as net, sum(o.discount)::text as discount
    from orders o join users u on u.id = o.created_by where ${s.mine} and o.status = 'SETTLED' group by u.name order by sum(o.total) desc`,
  "cancelled-orders": (s) => sql`
    select o.business_date::text as date, o.order_no as "billNo", ${typeLabel} as type, t.name as "table", o.total::text as amount, o.cancel_reason as reason, cu.name as "cancelledBy", o.cancelled_at::text as "cancelledAt"
    from orders o left join users cu on cu.id = o.cancelled_by left join dining_tables t on t.id = o.table_id
    where ${s.mine} and o.status = 'CANCELLED' order by o.business_date, o.order_no`,

  items: (s) => sql`
    select oi.name as item, ${category} as category, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount
    from ${soldLines} where ${s.mine} and o.status = 'SETTLED' and not oi.cancelled group by oi.name, ${category} order by sum(round(oi.price * oi.qty, 2)) desc, oi.name`,
  "cancelled-items": (s) => sql`
    select o.business_date::text as date, o.order_no as "billNo", oi.name as item, oi.qty::float8 as qty, round(oi.price * oi.qty, 2)::text as amount, oi.kot_no as "kotNo", u.name as "takenBy"
    from order_items oi join orders o on o.id = oi.order_id join users u on u.id = oi.created_by
    where ${s.mine} and oi.cancelled order by o.business_date, o.order_no, oi.name`,
  "unsold-items": (s) => sql`
    select mi.name as item, ${category} as category, mi.price::text as price, case when mi.active then 'On menu' else 'Off menu' end as status
    from menu_items mi left join menu_categories c on c.id = mi.category_id
    where mi.outlet_id = ${s.ctx.outletId} and mi.sub_outlet_id = ${s.ctx.subOutletId}
      and not exists (select 1 from order_items oi join orders o on o.id = oi.order_id where oi.menu_item_id = mi.id and not oi.cancelled and o.status = 'SETTLED' and ${s.mine})
    order by mi.position, lower(mi.name)`,

  categories: (s) => sql`
    select ${category} as category, count(distinct oi.name)::int as items, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount
    from ${soldLines} where ${s.mine} and o.status = 'SETTLED' and not oi.cancelled group by ${category} order by sum(round(oi.price * oi.qty, 2)) desc`,
  "category-daily": (s) => sql`
    select o.business_date::text as date, ${category} as category, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount
    from ${soldLines} where ${s.mine} and o.status = 'SETTLED' and not oi.cancelled group by o.business_date, ${category} order by o.business_date, sum(round(oi.price * oi.qty, 2)) desc`,

  customers: (s) => sql`
    select max(o.customer_name) as customer, o.customer_phone as phone, count(*)::int as bills, sum(o.total)::text as net, max(o.business_date)::text as "lastVisit"
    from orders o where ${s.mine} and o.status = 'SETTLED' and (o.customer_name is not null or o.customer_phone is not null)
    group by coalesce(o.customer_phone, lower(o.customer_name)), o.customer_phone order by sum(o.total) desc`,
  "customer-orders": (s) => sql`
    select o.business_date::text as date, o.order_no as "billNo", o.customer_name as customer, o.customer_phone as phone, ${typeLabel} as type, o.total::text as net
    from orders o where ${s.mine} and o.status = 'SETTLED' and (o.customer_name is not null or o.customer_phone is not null) order by o.business_date, o.order_no`,

  discounts: (s) => sql`
    select o.business_date::text as date, o.order_no as "billNo", ${typeLabel} as type, o.subtotal::text as gross, o.discount::text as discount, o.total::text as net, su.name as "settledBy"
    from orders o left join users su on su.id = o.settled_by where ${s.mine} and o.status = 'SETTLED' and o.discount > 0 order by o.business_date, o.order_no`,
  "discount-daily": (s) => sql`
    select o.business_date::text as date, count(*)::int as bills, sum(o.subtotal)::text as gross, sum(o.discount)::text as discount
    from orders o where ${s.mine} and o.status = 'SETTLED' and o.discount > 0 group by o.business_date order by o.business_date`,

  tips: (s) => sql`
    select o.business_date::text as date, o.order_no as "billNo", ${typeLabel} as type, o.total::text as net, o.tip::text as tip, u.name as "takenBy"
    from orders o join users u on u.id = o.created_by where ${s.mine} and o.status = 'SETTLED' and o.tip > 0 order by o.business_date, o.order_no`,
  kots: (s) => sql`
    select o.business_date::text as date, count(*)::int as orders, coalesce(sum(o.kot_count), 0)::int as kots,
      coalesce(sum((select sum(qty) from order_items oi where oi.order_id = o.id)), 0)::int as items
    from orders o where ${s.mine} group by o.business_date order by o.business_date`,
  covers: (s) => sql`
    select o.business_date::text as date, count(*)::int as bills, coalesce(sum(o.persons), 0)::int as persons, sum(o.total)::text as net,
      case when coalesce(sum(o.persons), 0) > 0 then round(sum(o.total) filter (where o.persons is not null) / sum(o.persons), 2)::text end as "perPerson"
    from orders o where ${s.mine} and o.status = 'SETTLED' and o.type = 'DINE_IN' group by o.business_date order by o.business_date`,
};

async function range(tx: Tx, from?: string, to?: string) {
  const f = isDate(from) ? sql`${from}::date` : today;
  const t = isDate(to) ? sql`${to}::date` : today;
  // Whichever way round they were typed, and never more than a year in one go.
  const row = (await tx.execute<{ from: string; to: string }>(sql`select least(${f}, ${t})::text as "from", least(greatest(${f}, ${t}), least(${f}, ${t}) + 366)::text as "to"`)).rows[0];
  return row;
}

/** Runs one catalog report for a date range (today when no dates are given). */
export async function runBillingReport(ctx: RequestContext, key: string, from?: string, to?: string): Promise<ReportResult> {
  authorizeRead(ctx, "reports:read");
  const report = findReport(key);
  const query = queries[key];
  if (!report || !query) throw new ServiceError("That report does not exist.");
  return withOutlet(ctx, async (tx) => {
    const r = await range(tx, from, to);
    const period = sql`o.business_date between ${r.from}::date and ${r.to}::date`;
    const all = sql`o.outlet_id = ${ctx.outletId} and ${period}`;
    const scope: Scope = { ctx, from: sql`${r.from}::date`, to: sql`${r.to}::date`, all, mine: sql`${all} and o.sub_outlet_id = ${ctx.subOutletId}` };
    const rows = (await tx.execute<ReportRow>(sql`select * from (${query(scope)}) report limit ${LIMIT + 1}`)).rows;
    return { report, from: r.from, to: r.to, rows: rows.slice(0, LIMIT), truncated: rows.length > LIMIT };
  });
}

export type DayEnd = {
  date: string;
  totals: { settled: number; running: number; cancelled: number; cancelledAmount: string; gross: string; discount: string; net: string; tip: string; collected: string; cash: string; upi: string; card: string; other: string; persons: number; kots: number };
  types: { type: string; bills: number; net: string }[];
  staff: { name: string; bills: number; net: string }[];
  categories: { category: string; qty: number; amount: string }[];
  items: { item: string; qty: number; amount: string }[];
  /** Orders still open at the end of the day: these are not in the sales yet. */
  open: { billNo: number; type: string; table: string | null; status: string; net: string; takenBy: string }[];
};

/** Everything an owner checks when the day closes, for one sub-outlet and one business day. */
export async function getDayEnd(ctx: RequestContext, date?: string): Promise<DayEnd> {
  authorizeRead(ctx, "reports:read");
  return withOutlet(ctx, async (tx) => {
    const r = await range(tx, date, date);
    const mine = sql`o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId} and o.business_date = ${r.from}::date`;
    const settled = sql`${mine} and o.status = 'SETTLED'`;
    const totals = (await tx.execute<DayEnd["totals"]>(sql`
      select count(*) filter (where o.status = 'SETTLED')::int as settled, count(*) filter (where o.status in ('OPEN', 'BILLED'))::int as running,
        count(*) filter (where o.status = 'CANCELLED')::int as cancelled, coalesce(sum(o.total) filter (where o.status = 'CANCELLED'), 0)::text as "cancelledAmount",
        coalesce(sum(o.subtotal) filter (where o.status = 'SETTLED'), 0)::text as gross, coalesce(sum(o.discount) filter (where o.status = 'SETTLED'), 0)::text as discount,
        coalesce(sum(o.total) filter (where o.status = 'SETTLED'), 0)::text as net, coalesce(sum(o.tip) filter (where o.status = 'SETTLED'), 0)::text as tip,
        coalesce(sum(o.cash + o.upi + o.card + o.other) filter (where o.status = 'SETTLED'), 0)::text as collected,
        coalesce(sum(o.cash) filter (where o.status = 'SETTLED'), 0)::text as cash, coalesce(sum(o.upi) filter (where o.status = 'SETTLED'), 0)::text as upi,
        coalesce(sum(o.card) filter (where o.status = 'SETTLED'), 0)::text as card, coalesce(sum(o.other) filter (where o.status = 'SETTLED'), 0)::text as other,
        coalesce(sum(o.persons) filter (where o.status = 'SETTLED'), 0)::int as persons, coalesce(sum(o.kot_count), 0)::int as kots
      from orders o where ${mine}`)).rows[0];
    const types = (await tx.execute<DayEnd["types"][number]>(sql`select ${typeLabel} as type, count(*)::int as bills, sum(o.total)::text as net from orders o where ${settled} group by o.type order by sum(o.total) desc`)).rows;
    const staff = (await tx.execute<DayEnd["staff"][number]>(sql`select u.name, count(*)::int as bills, sum(o.total)::text as net from orders o join users u on u.id = o.created_by where ${settled} group by u.name order by sum(o.total) desc`)).rows;
    const categories = (await tx.execute<DayEnd["categories"][number]>(sql`select ${category} as category, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount from ${soldLines} where ${settled} and not oi.cancelled group by ${category} order by sum(round(oi.price * oi.qty, 2)) desc`)).rows;
    const items = (await tx.execute<DayEnd["items"][number]>(sql`select oi.name as item, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount from ${soldLines} where ${settled} and not oi.cancelled group by oi.name order by sum(round(oi.price * oi.qty, 2)) desc, oi.name limit 10`)).rows;
    const open = (await tx.execute<DayEnd["open"][number]>(sql`
      select o.order_no as "billNo", ${typeLabel} as type, t.name as "table", ${statusLabel} as status, o.total::text as net, u.name as "takenBy"
      from orders o join users u on u.id = o.created_by left join dining_tables t on t.id = o.table_id where ${mine} and o.status in ('OPEN', 'BILLED') order by o.order_no`)).rows;
    return { date: r.from, totals, types, staff, categories, items, open };
  });
}
