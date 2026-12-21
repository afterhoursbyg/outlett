import type { AppNotification } from "@outlett/types/notifications";
export type { NotificationKind, AppNotification } from "@outlett/types/notifications";
import { sql, type SQL } from "drizzle-orm";
import type { QueryResultRow } from "pg";

import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeReadAny, type RequestContext } from "@outlett/auth/context";
import { can } from "@outlett/auth/permissions";

/**
 * Live "needs attention" list for the current sub-outlet, filtered by what
 * the user's role can act on. Built from current state, so an entry
 * disappears once it is dealt with.
 */
export async function getNotifications(ctx: RequestContext): Promise<AppNotification[]> {
  authorizeReadAny(ctx, ["stock:read", "salary:approve"]);
  const so = ctx.subOutletId;
  const role = ctx.role;
  return withOutlet(ctx, async (tx) => {
    const q = async <T extends QueryResultRow>(query: SQL): Promise<T[]> => ((await tx.execute<T>(query)) as unknown as { rows: T[] }).rows;
    const list: AppNotification[] = [];

    if (can(role, "transfer:accept")) {
      const incoming = await q<{ id: string; no: string; from_name: string; lines: number; value: string; at: string }>(sql`
        select t.id, t.transfer_no as no, s.name as from_name, count(l.id)::int as lines,
          coalesce(round(sum(l.qty * l.unit_cost), 2), 0)::text as value, coalesce(t.dispatched_at, t.created_at)::text as at
        from transfers t join sub_outlets s on s.id = t.from_sub_outlet_id left join transfer_lines l on l.transfer_id = t.id
        where t.to_sub_outlet_id = ${so} and t.status = 'DISPATCHED'
          -- An Outlet Store issue addressed to a named person is theirs to accept, not everyone's.
          and (t.receiver_id is null or t.receiver_id = ${ctx.userId})
        group by t.id, s.name order by at desc limit 10`);
      for (const t of incoming) {
        list.push({ id: `tin-${t.id}`, kind: "transfer_in", tone: "action", title: `${t.no} from ${t.from_name}`, body: `${t.lines} item${t.lines === 1 ? "" : "s"} worth ₹${Number(t.value).toLocaleString("en-IN")} waiting for you to accept.`, href: "/inventory/transfers", at: t.at });
      }
    }

    // Billers, waiters and staff: Outlet Store issues sent to them by name. Quantities only, never values.
    if (!can(role, "transfer:accept")) {
      const mine = await q<{ id: string; no: string; from_name: string; lines: number; at: string }>(sql`
        select t.id, t.transfer_no as no, s.name as from_name, count(l.id)::int as lines, coalesce(t.dispatched_at, t.created_at)::text as at
        from transfers t join sub_outlets s on s.id = t.from_sub_outlet_id left join transfer_lines l on l.transfer_id = t.id
        where t.outlet_id = ${ctx.outletId} and t.receiver_id = ${ctx.userId} and t.to_sub_outlet_id = ${so} and t.status = 'DISPATCHED'
        group by t.id, s.name order by at desc limit 10`);
      for (const t of mine) {
        list.push({ id: `tin-${t.id}`, kind: "transfer_in", tone: "action", title: `${t.no} from ${t.from_name}`, body: `${t.lines} item${t.lines === 1 ? "" : "s"} sent to you. Check them and accept or reject.`, href: "/inventory/stock", at: t.at });
      }
    }

    if (can(role, "transfer:send")) {
      const returns = await q<{ id: string; no: string; from_name: string; who: string | null; at: string }>(sql`
        select t.id, t.transfer_no as no, d.name as from_name, rv.name as who, t.responded_at::text as at
        from transfers t join sub_outlets d on d.id = t.to_sub_outlet_id left join users rv on rv.id = t.receiver_id
        where t.outlet_id = ${ctx.outletId} and t.return_status = 'PENDING' order by t.responded_at desc limit 10`);
      for (const r of returns) {
        list.push({ id: `ret-${r.id}`, kind: "transfer_in", tone: "action", title: `Return to check: ${r.no}`, body: `${r.who ?? "The receiver"} at ${r.from_name} sent items back. Confirm once they are in Outlet Store.`, href: "/inventory/transfers", at: r.at });
      }

      const rejected = await q<{ id: string; no: string; to_name: string; reason: string | null; at: string }>(sql`
        select t.id, t.transfer_no as no, s.name as to_name, t.rejection_reason as reason, t.responded_at::text as at
        from transfers t join sub_outlets s on s.id = t.to_sub_outlet_id
        where t.from_sub_outlet_id = ${so} and t.status = 'REJECTED' and t.responded_at > now() - interval '7 days'
        order by t.responded_at desc limit 5`);
      for (const t of rejected) {
        list.push({ id: `trej-${t.id}`, kind: "transfer_rejected", tone: "warning", title: `${t.no} rejected by ${t.to_name}`, body: t.reason ? `“${t.reason}”. The stock came back here.` : "The stock came back here.", href: "/inventory/transfers", at: t.at });
      }

      const [waiting] = await q<{ n: number; oldest: string | null }>(sql`
        select count(*)::int as n, min(coalesce(dispatched_at, created_at))::text as oldest from transfers
        where from_sub_outlet_id = ${so} and type = 'SUB_OUTLET' and status = 'DISPATCHED'`);
      if (waiting.n > 0) {
        list.push({ id: "tout", kind: "transfer_out", tone: "info", title: `${waiting.n} sent transfer${waiting.n === 1 ? "" : "s"} not accepted yet`, body: "The other sub-outlet has not accepted them. Stock is in transit.", href: "/inventory/transfers", at: waiting.oldest });
      }
    }

    // Wastage to approve at this sub-outlet only (each location keeps its own wastage): staff reports for
    // inventory managers, managers and owners; large write-offs for the owner.
    if (can(role, "wastage:write") || can(role, "approval:approve")) {
      const pending = await q<{ id: string; name: string; unit: string; qty: string; value: string; reason: string; at: string }>(sql`
        select w.id, i.name, u.symbol as unit, w.qty_base::text as qty, round(w.qty_base * w.cost_snapshot, 2)::text as value, w.reason::text as reason, w.created_at::text as at
        from wastage_entries w join items i on i.id = w.item_id join units u on u.id = i.base_unit_id
        where w.outlet_id = ${ctx.outletId} and w.sub_outlet_id = ${so} and w.status = 'PENDING_APPROVAL'
          and ((w.staff_request and ${can(role, "wastage:write")}) or (not w.staff_request and ${can(role, "approval:approve")}))
        order by w.created_at desc limit 10`);
      for (const w of pending) {
        list.push({ id: `w-${w.id}`, kind: "wastage_approval", tone: "action", title: `Approve wastage: ${w.name}`, body: `${Number(w.qty)} ${w.unit} · ₹${Number(w.value).toLocaleString("en-IN")} · ${w.reason.toLowerCase().replace("_", " ")}`, href: "/inventory/wastage", at: w.at });
      }
    }

    if (can(role, "sale:approve")) {
      const saleChanges = await q<{ id: string; sub: string; day: string; by: string; at: string }>(sql`
        select r.id, so.name as sub, s.sale_date::text as day, u.name as by, r.created_at::text as at
        from sale_edit_requests r join sales s on s.id = r.sale_id join sub_outlets so on so.id = s.sub_outlet_id join users u on u.id = r.requested_by
        where r.outlet_id = ${ctx.outletId} and r.status = 'PENDING' order by r.created_at desc limit 10`);
      for (const r of saleChanges) {
        list.push({ id: `sr-sale-${r.id}`, kind: "salary_request", tone: "action", title: `Sale change: ${r.sub}`, body: `${r.day} · requested by ${r.by}`, href: "/sales", at: r.at });
      }
    }

    if (can(role, "salary:approve")) {
      const waiting = await q<{ id: string; kind: string; staff: string; by: string; month: string | null; amount: string | null; at: string }>(sql`
        select r.id, r.kind::text as kind, s.name as staff, b.name as by, r.month::text as month,
          coalesce(r.payload->>'monthlySalary', r.payload->>'amount', r.payload->>'total', r.snapshot->>'amount') as amount, r.created_at::text as at
        from salary_requests r join users s on s.id = r.user_id join users b on b.id = r.requested_by
        where r.outlet_id = ${ctx.outletId} and r.status = 'PENDING' order by r.created_at desc limit 10`);
      for (const r of waiting) {
        const money = `₹${Number(r.amount).toLocaleString("en-IN")}`;
        const title = r.kind === "SALARY_PAY" ? `Approve salary payment for ${r.staff}` : r.kind === "SALARY_SET" ? `Approve salary for ${r.staff}` : r.kind === "ADVANCE_ADD" ? `Approve new advance for ${r.staff}` : r.kind === "ADVANCE_EDIT" ? `Approve advance edit for ${r.staff}` : `Approve advance removal for ${r.staff}`;
        const what = r.kind === "SALARY_PAY" ? `Marked paid for ${r.month ? new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${r.month.slice(0, 7)}-01T00:00:00Z`)) : "the month"}: ${money} in total` : r.kind === "SALARY_SET" ? `New monthly salary ${money}` : r.kind === "ADVANCE_ADD" ? `New advance ${money}` : r.kind === "ADVANCE_EDIT" ? `Advance changed to ${money}` : `Remove the ${money} advance`;
        list.push({ id: `sr-${r.id}`, kind: "salary_request", tone: "action", title, body: `${what} · requested by ${r.by}`, href: "/salaries#approvals", at: r.at });
      }
    }

    // Accountants have no stock, so they get no stock alerts.
    const stock = !can(role, "stock:read") ? [] : await q<{ id: string; name: string; unit: string; qty: string; alert: string }>(sql`
      select i.id, i.name, u.symbol as unit, coalesce(b.qty_on_hand, 0)::text as qty, i.low_stock_alert::text as alert
      from items i join units u on u.id = i.base_unit_id left join stock_balances b on b.item_id = i.id and b.sub_outlet_id = ${so}
      where i.outlet_id = ${ctx.outletId} and i.active and i.deleted_at is null and (b.item_id is not null or exists (select 1 from sub_outlets s where s.id = ${so} and s.outlet_stock))
        and (coalesce(b.qty_on_hand, 0) <= 0 or (i.low_stock_alert > 0 and coalesce(b.qty_on_hand, 0) <= i.low_stock_alert))
      order by coalesce(b.qty_on_hand, 0) <= 0 desc, coalesce(b.qty_on_hand, 0) / nullif(i.low_stock_alert, 0) nulls first, i.name
      limit 12`);
    for (const s of stock) {
      const out = Number(s.qty) <= 0;
      list.push({ id: `s-${s.id}`, kind: out ? "out_of_stock" : "low_stock", tone: out ? "critical" : "warning", title: out ? `${s.name} is out of stock` : `${s.name} is running low`, body: out ? "Nothing on hand." : `${Number(s.qty)} ${s.unit} left · alert at ${Number(s.alert)} ${s.unit}.`, href: "/inventory/stock", at: null });
    }

    if (can(role, "closing:submit")) {
      const [c] = await q<{ last: string | null; yesterday: string }>(sql`
        select closing_lock_date::text as last, ((now() at time zone 'Asia/Kolkata')::date - 1)::text as yesterday from sub_outlets where id = ${so}`);
      if (!c.last || c.last < c.yesterday) {
        list.push({ id: "closing", kind: "closing", tone: "warning", title: "Yesterday is not closed", body: c.last ? `Last closed day was ${c.last}. Close the missing days so openings carry forward.` : "This sub-outlet has never been closed.", href: "/inventory/closing", at: c.yesterday });
      }
    }

    return list;
  });
}
