import type { SaleRow, SaleRequestRow } from "@outlett/types/sales";
export type { SaleRow, SaleRequestRow } from "@outlett/types/sales";
import { and, eq, sql } from "drizzle-orm";

import { auditLog, saleEditRequests, sales, subOutlets } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { SaleInput } from "@outlett/validators/sales";

/**
 * Daily sales per sub-outlet, split by payment method. The first save for a
 * day records the sale directly. After that the figures are locked: any change
 * becomes an edit request that only the accountant can approve. Every save,
 * request and decision is written to the audit log, so the Logs panel shows
 * who changed what.
 */

const figures = (s: { cash: string; upi: string; card: string; other: string; note?: string | null }) => ({ cash: s.cash, upi: s.upi, card: s.card, other: s.other, note: s.note ?? null });
const total = (s: { cash: string; upi: string; card: string; other: string }) => (Number(s.cash) + Number(s.upi) + Number(s.card) + Number(s.other)).toFixed(2);
const sameFigures = (a: ReturnType<typeof figures>, b: ReturnType<typeof figures>) =>
  (["cash", "upi", "card", "other"] as const).every((k) => Number(a[k]) === Number(b[k])) && (a.note ?? "") === (b.note ?? "");

async function todayIST(tx: Tx) {
  return (await tx.execute<{ d: string }>(sql`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
}

/** Sales are recorded where things are sold: ordinary sub-outlets, never Outlet Store. */
async function sellingSubOutlet(tx: Tx, ctx: RequestContext) {
  const [row] = await tx.select({ name: subOutlets.name, store: subOutlets.outletStock }).from(subOutlets).where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId))).limit(1);
  if (!row) throw new ServiceError("Sub-outlet not found.");
  if (row.store) throw new ServiceError("Outlet Store doesn't sell. Switch to a sub-outlet to record its sales.");
  return row;
}

/**
 * Saves the day's sale for the current sub-outlet. New day: recorded at once.
 * Day already saved: a change request goes to the accountant instead.
 */
export async function saveSale(ctx: RequestContext, input: SaleInput) {
  authorize(ctx, "sale:write");
  return withOutlet(ctx, async (tx) => {
    const where = await sellingSubOutlet(tx, ctx);
    if (input.saleDate > (await todayIST(tx))) throw new ServiceError("A sale can't be dated in the future.");
    const proposed = figures(input);

    const [existing] = await tx.select().from(sales).where(and(eq(sales.subOutletId, ctx.subOutletId), eq(sales.saleDate, input.saleDate))).for("update").limit(1);
    if (!existing) {
      const [row] = await tx.insert(sales).values({ outletId: ctx.outletId, subOutletId: ctx.subOutletId, saleDate: input.saleDate, ...proposed, createdBy: ctx.userId }).returning({ id: sales.id });
      await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "sale.recorded", entityType: "sale", entityId: row.id, after: { saleDate: input.saleDate, ...proposed, total: total(proposed) }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
      return { mode: "recorded" as const, total: total(proposed), where: where.name };
    }

    const current = figures(existing);
    if (sameFigures(current, proposed)) throw new ServiceError("Nothing changed: these are already the saved figures.");
    const [open] = await tx.select({ id: saleEditRequests.id }).from(saleEditRequests).where(and(eq(saleEditRequests.saleId, existing.id), eq(saleEditRequests.status, "PENDING"))).limit(1);
    if (open) throw new ServiceError("A change to this day's sale is already waiting for the accountant. It can be changed again once that is decided.");
    const [request] = await tx.insert(saleEditRequests).values({ outletId: ctx.outletId, saleId: existing.id, ...proposed, requestedBy: ctx.userId }).returning({ id: saleEditRequests.id });
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "sale.edit_requested", entityType: "sale", entityId: existing.id, before: { ...current, total: total(current) }, after: { ...proposed, total: total(proposed), requestId: request.id }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
    return { mode: "requested" as const, total: total(proposed), where: where.name };
  });
}

/** The current sub-outlet's sales for one month (YYYY-MM), newest first, with any change waiting for approval. */
export async function listSales(ctx: RequestContext, month: string) {
  authorizeRead(ctx, "sale:read");
  return withOutlet(ctx, async (tx) => {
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
    const rows = res.rows;
    const sum = (k: "cash" | "upi" | "card" | "other" | "total") => rows.reduce((t, r) => t + Number(r[k]), 0);
    return {
      rows,
      summary: { total: sum("total"), cash: sum("cash"), upi: sum("upi"), card: sum("card"), other: sum("other"), days: rows.length, pending: rows.filter((r) => r.pending).length },
    };
  });
}

/** Sale changes waiting for the accountant, across every sub-outlet (accountant) or for this sub-outlet (everyone else). */
export async function listSaleRequests(ctx: RequestContext) {
  authorizeRead(ctx, "sale:read");
  const everywhere = ctx.role === "ACCOUNTANT" || ctx.role === "PLATFORM_ADMIN";
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<SaleRequestRow>(sql`
      select r.id, s.id as sale_id, so.name as sub_outlet, s.sale_date::text,
        json_build_object('cash', s.cash::text, 'upi', s.upi::text, 'card', s.card::text, 'other', s.other::text, 'total', (s.cash + s.upi + s.card + s.other)::text, 'note', s.note) as before,
        json_build_object('cash', r.cash::text, 'upi', r.upi::text, 'card', r.card::text, 'other', r.other::text, 'total', (r.cash + r.upi + r.card + r.other)::text, 'note', r.note) as after,
        ru.name as requested_by, r.created_at::text as requested_at
      from sale_edit_requests r join sales s on s.id = r.sale_id join sub_outlets so on so.id = s.sub_outlet_id join users ru on ru.id = r.requested_by
      where r.outlet_id = ${ctx.outletId} and r.status = 'PENDING' ${everywhere ? sql`` : sql`and s.sub_outlet_id = ${ctx.subOutletId}`}
      order by r.created_at`);
    return res.rows;
  });
}

/** The accountant approves (the sale takes the requested figures) or rejects (with a reason) a change. */
export async function decideSaleRequest(ctx: RequestContext, requestId: string, approve: boolean, note?: string) {
  authorize(ctx, "sale:approve");
  if (!approve && !note?.trim()) throw new ServiceError("Give a reason for rejecting the change.");
  return withOutlet(ctx, async (tx) => {
    const [request] = await tx.select().from(saleEditRequests).where(and(eq(saleEditRequests.id, requestId), eq(saleEditRequests.outletId, ctx.outletId))).for("update").limit(1);
    if (!request || request.status !== "PENDING") throw new ServiceError("This change is no longer waiting. Someone may have already decided it.");
    const [sale] = await tx.select().from(sales).where(eq(sales.id, request.saleId)).for("update").limit(1);
    if (!sale) throw new ServiceError("That sale no longer exists.");
    const before = figures(sale);
    const after = figures(request);
    await tx.update(saleEditRequests).set({ status: approve ? "APPROVED" : "REJECTED", decidedBy: ctx.userId, decidedAt: new Date(), decisionNote: note?.trim() || null }).where(eq(saleEditRequests.id, requestId));
    if (approve) {
      await tx.update(sales).set({ ...after, updatedBy: ctx.userId, updatedAt: new Date() }).where(eq(sales.id, sale.id));
    }
    await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: approve ? "sale.edit_approved" : "sale.edit_rejected", entityType: "sale", entityId: sale.id,
      before: { ...before, total: total(before) }, after: approve ? { ...after, total: total(after) } : { requested: { ...after, total: total(after) } },
      reason: note?.trim() || ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent,
    });
    return { saleDate: sale.saleDate };
  });
}

/** How many sale changes are waiting for the accountant (for the sidebar badge). */
export async function countPendingSaleRequests(tx: Tx, outletId: string) {
  const res = await tx.execute<{ n: number }>(sql`select count(*)::int as n from sale_edit_requests where outlet_id = ${outletId} and status = 'PENDING'`);
  return res.rows[0]?.n ?? 0;
}
