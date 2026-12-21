import { canDecideWastage } from "@outlett/auth/permissions";
import { wastageSpec } from "@core/lib/wastage-list";
import { and, asc, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";

import { auditLog, items, outletSettings, stockBalances, subOutlets, users, wastageEntries } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import { can, canAny, isSubOutletRole } from "@outlett/auth/permissions";
import { likeTerm, pageOf, type ListState } from "@core/lib/list-params";
import type { WastageInput } from "@outlett/validators/inventory";

import { assertProductStockOn } from "./items";
import { claimIdempotencyKey, postMovementInTx } from "./stock";

/** Billers, waiters and staff see only the wastage they logged themselves; everyone else sees the whole sub-outlet's. */
function scope(ctx: RequestContext): SQL[] {
  const conds: SQL[] = [eq(wastageEntries.outletId, ctx.outletId), eq(wastageEntries.subOutletId, ctx.subOutletId)];
  if (!ctx.isPlatformAdmin && isSubOutletRole(ctx.role)) conds.push(eq(wastageEntries.createdBy, ctx.userId));
  return conds;
}

export async function listWastage(ctx: RequestContext, limit = 50) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, (tx) =>
    tx
      .select({
        id: wastageEntries.id,
        itemName: items.name,
        itemCode: items.code,
        baseUnit: sql<string>`(select symbol from units bu where bu.id = ${items.baseUnitId})`,
        qtyBase: wastageEntries.qtyBase,
        reason: wastageEntries.reason,
        note: wastageEntries.note,
        status: wastageEntries.status,
        occurredOn: wastageEntries.occurredOn,
        value: sql<string>`round(${wastageEntries.qtyBase} * ${wastageEntries.costSnapshot}, 2)::text`,
        createdByName: users.name,
        createdAt: wastageEntries.createdAt,
        staffRequest: wastageEntries.staffRequest,
        subOutletName: subOutlets.name,
      })
      .from(wastageEntries)
      .innerJoin(items, eq(wastageEntries.itemId, items.id))
      .innerJoin(users, eq(wastageEntries.createdBy, users.id))
      .innerJoin(subOutlets, eq(subOutlets.id, wastageEntries.subOutletId))
      .where(and(...scope(ctx)))
      .orderBy(desc(wastageEntries.occurredOn), desc(wastageEntries.createdAt))
      .limit(limit),
  );
}


/** One page of the wastage log with search, status/reason filters and sorting done in the database. */
export async function listWastagePage(ctx: RequestContext, state: ListState<(typeof wastageSpec.sorts)[number]>) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const conds: (SQL | undefined)[] = scope(ctx);
    if (state.filters.status) conds.push(eq(wastageEntries.status, state.filters.status as "POSTED"));
    if (state.filters.reason) conds.push(eq(wastageEntries.reason, state.filters.reason as "OTHER"));
    if (state.q) conds.push(or(ilike(items.name, likeTerm(state.q)), ilike(items.code, likeTerm(state.q)), ilike(users.name, likeTerm(state.q)), ilike(wastageEntries.note, likeTerm(state.q))));
    const where = and(...conds);
    const base = tx.select({ n: sql<number>`count(*)::int` }).from(wastageEntries).innerJoin(items, eq(wastageEntries.itemId, items.id)).innerJoin(users, eq(wastageEntries.createdBy, users.id)).where(where);
    const total = (await base)[0]?.n ?? 0;
    const size = state.size;
    const page = Math.min(state.page, Math.max(1, Math.ceil(total / size)));
    const value = sql`${wastageEntries.qtyBase} * ${wastageEntries.costSnapshot}`;
    const col = { date: wastageEntries.occurredOn, item: items.name, reason: wastageEntries.reason, qty: wastageEntries.qtyBase, value, status: wastageEntries.status }[state.sort];
    const dir = state.dir === "asc" ? asc : desc;
    const rows = await tx
      .select({
        id: wastageEntries.id,
        itemName: items.name,
        itemCode: items.code,
        baseUnit: sql<string>`(select symbol from units bu where bu.id = ${items.baseUnitId})`,
        qtyBase: wastageEntries.qtyBase,
        reason: wastageEntries.reason,
        note: wastageEntries.note,
        status: wastageEntries.status,
        occurredOn: wastageEntries.occurredOn,
        value: sql<string>`round(${wastageEntries.qtyBase} * ${wastageEntries.costSnapshot}, 2)::text`,
        createdByName: users.name,
      })
      .from(wastageEntries)
      .innerJoin(items, eq(wastageEntries.itemId, items.id))
      .innerJoin(users, eq(wastageEntries.createdBy, users.id))
      .where(where)
      .orderBy(dir(col), desc(wastageEntries.createdAt), desc(wastageEntries.id))
      .limit(size)
      .offset((page - 1) * size);
    return pageOf(rows, total, page, size);
  });
}

/**
 * Entries waiting for approval at this sub-outlet (or Outlet Store); always
 * shown in full. Each location keeps its own wastage, so approvers switch to a
 * location to see and decide its entries.
 */
export async function listPendingWastage(ctx: RequestContext) {
  const all = await listWastage(ctx, 500);
  return all.filter((r) => r.status === "PENDING_APPROVAL");
}

/** Who may decide an entry: staff reports by inventory managers, managers and owners; large write-offs by the owner. */


/**
 * Logs wastage with the average cost snapshotted now. Staff reports always
 * wait for an inventory manager, manager or owner; anyone else's entry above
 * the outlet's approval threshold waits for an owner. Nothing leaves stock
 * until an entry is approved.
 */
export async function logWastage(ctx: RequestContext, input: WastageInput) {
  if (!canAny(ctx.role, ["wastage:write", "wastage:request"])) throw new ServiceError("You do not have permission to do that.");
  if (ctx.isPlatformAdmin) throw new ServiceError("Platform admins cannot log wastage.");
  const staffRequest = !can(ctx.role, "wastage:write");
  return withOutlet(ctx, async (tx) => {
    if (!(await claimIdempotencyKey(tx, ctx, input.idempotencyKey, "wastage.log"))) return { wastageId: null, status: "DUPLICATE" as const };

    const [item] = await tx.select({ id: items.id, kind: items.kind }).from(items).where(and(eq(items.id, input.itemId), eq(items.outletId, ctx.outletId), eq(items.active, true), isNull(items.deletedAt))).limit(1);
    if (!item) throw new ServiceError("Choose an active item.");
    // Wastage belongs to the location it is logged at: products only where that location keeps product stock.
    if (item.kind === "PRODUCT") await assertProductStockOn(tx, ctx.subOutletId);
    const qtyBase = input.qty;

    const [snapshot] = await tx.select({
      avgCost: sql<string>`coalesce(${stockBalances.avgCost}, 0)::text`,
      needsApproval: sql<boolean>`coalesce(${outletSettings.wastageApprovalThreshold}, 0) > 0 and ${qtyBase}::numeric * coalesce(${stockBalances.avgCost}, 0) > ${outletSettings.wastageApprovalThreshold}`,
    }).from(outletSettings)
      .leftJoin(stockBalances, and(eq(stockBalances.subOutletId, ctx.subOutletId), eq(stockBalances.itemId, input.itemId)))
      .where(eq(outletSettings.outletId, ctx.outletId)).limit(1);

    const status = staffRequest || snapshot?.needsApproval ? "PENDING_APPROVAL" : "POSTED";
    const [entry] = await tx.insert(wastageEntries).values({
      outletId: ctx.outletId,
      subOutletId: ctx.subOutletId,
      itemId: input.itemId,
      qtyBase,
      reason: input.reason,
      note: input.note,
      costSnapshot: snapshot?.avgCost ?? "0",
      status,
      staffRequest,
      occurredOn: input.occurredOn,
      createdBy: ctx.userId,
    }).returning({ id: wastageEntries.id });

    if (status === "POSTED") {
      await postMovementInTx(tx, ctx, { itemId: input.itemId, type: "WASTAGE", qtyBase: `-${qtyBase}`, occurredOn: input.occurredOn, sourceType: "wastage", sourceId: entry.id, idempotencyKey: `wastage:${entry.id}` });
    }
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: status === "POSTED" ? "wastage.posted" : staffRequest ? "wastage.requested" : "wastage.submitted", entityType: "wastage_entry", entityId: entry.id, after: { ...input, status }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { wastageId: entry.id, status, staffRequest };
  });
}

export async function decideWastage(ctx: RequestContext, wastageId: string, approve: boolean) {
  if (!canAny(ctx.role, ["wastage:write", "approval:approve"])) throw new ServiceError("You do not have permission to do that.");
  return withOutlet(ctx, async (tx) => {
    // Lock the row and only act if it is still pending, so two clicks cannot post twice.
    const locked = await tx.execute<{ id: string; item_id: string; sub_outlet_id: string; qty_base: string; occurred_on: string; cost_snapshot: string; staff_request: boolean }>(sql`
      select id, item_id, sub_outlet_id, qty_base::text, occurred_on::text, cost_snapshot::text, staff_request from ${wastageEntries}
      where id = ${wastageId} and outlet_id = ${ctx.outletId} and status = 'PENDING_APPROVAL' for update`);
    const entry = locked.rows[0];
    if (!entry) throw new ServiceError("This entry is no longer waiting for approval.");
    if (ctx.isPlatformAdmin || !canDecideWastage(ctx.role, entry.staff_request)) {
      throw new ServiceError(entry.staff_request ? "Staff wastage is approved by an inventory manager, manager or owner." : "Only an owner can approve wastage above the threshold.");
    }

    if (approve) {
      await postMovementInTx(tx, ctx, { itemId: entry.item_id, type: "WASTAGE", qtyBase: `-${entry.qty_base}`, unitCost: entry.cost_snapshot, occurredOn: entry.occurred_on, subOutletId: entry.sub_outlet_id, sourceType: "wastage", sourceId: entry.id, idempotencyKey: `wastage:${entry.id}` });
    }
    await tx.update(wastageEntries).set({ status: approve ? "POSTED" : "CANCELLED", approvedBy: ctx.userId, approvedAt: new Date() }).where(eq(wastageEntries.id, entry.id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: approve ? "wastage.approved" : "wastage.rejected", entityType: "wastage_entry", entityId: entry.id, before: { status: "PENDING_APPROVAL" }, after: { status: approve ? "POSTED" : "CANCELLED" }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

