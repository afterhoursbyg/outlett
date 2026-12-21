import { registerRows, saveSnapshots } from "../repositories/closing";
export type { RegisterRow } from "../repositories/closing";
import { and, eq, sql } from "drizzle-orm";

import { auditLog, subOutlets } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { authorize, authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import { canAny } from "@outlett/auth/permissions";

export async function getDailyRegister(ctx: RequestContext, date: string) {
  if (!canAny(ctx.role, ["closing:submit", "reports:read"])) throw new ServiceError("You do not have permission to view closing.");
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const [area] = await tx.select({ name: subOutlets.name, lock: subOutlets.closingLockDate }).from(subOutlets).where(eq(subOutlets.id, ctx.subOutletId)).limit(1);
    const rows = await registerRows(tx, ctx, date);
    return { rows, subOutletName: area?.name ?? "", lockedThrough: area?.lock ?? null, closed: !!area?.lock && area.lock >= date };
  });
}

/**
 * Closes the day: saves the closing snapshot and locks the date (and every
 * earlier date) so no entry can be back-dated into it.
 */
export async function closeDay(ctx: RequestContext, date: string) {
  authorize(ctx, "closing:submit");
  return withOutlet(ctx, async (tx) => {
    const today = (await tx.execute<{ d: string }>(sql`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
    if (date > today) throw new ServiceError("You can't close a day that hasn't happened yet.");
    const locked = await tx.execute<{ name: string; lock: string | null }>(sql`select name, closing_lock_date::text as lock from sub_outlets where id = ${ctx.subOutletId} and outlet_id = ${ctx.outletId} for update`);
    const area = locked.rows[0];
    if (!area) throw new ServiceError("Sub-outlet not found.");
    if (area.lock && area.lock >= date) throw new ServiceError(`${area.name} is already closed through ${area.lock}.`);

    const rows = await registerRows(tx, ctx, date);
    await saveSnapshots(tx, ctx, date, rows);
    await tx.update(subOutlets).set({ closingLockDate: date }).where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId)));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "closing.closed", entityType: "sub_outlet", entityId: ctx.subOutletId, before: { lockedThrough: area.lock }, after: { lockedThrough: date, items: rows.length }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { name: area.name, items: rows.length };
  });
}

/** Owner only: reopens a closed day (and every later closed day) for corrections. */
export async function reopenDay(ctx: RequestContext, date: string) {
  authorize(ctx, "closing:unlock");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ name: string; lock: string | null }>(sql`select name, closing_lock_date::text as lock from sub_outlets where id = ${ctx.subOutletId} and outlet_id = ${ctx.outletId} for update`);
    const area = res.rows[0];
    if (!area?.lock || area.lock < date) throw new ServiceError("That day is not closed.");
    const previous = (await tx.execute<{ d: string }>(sql`select (${date}::date - 1)::text as d`)).rows[0].d;
    await tx.update(subOutlets).set({ closingLockDate: previous }).where(eq(subOutlets.id, ctx.subOutletId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "closing.reopened", entityType: "sub_outlet", entityId: ctx.subOutletId, before: { lockedThrough: area.lock }, after: { lockedThrough: previous }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { name: area.name };
  });
}
