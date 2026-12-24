import { and, eq, sql } from "drizzle-orm";

import { auditLog, idempotencyKeys, outletSettings, stockBalances, stockMovements, subOutlets, type movementType } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { Permission } from "@outlett/auth/permissions";

export type MovementName = (typeof movementType.enumValues)[number];

export type PostMovementInput = {
  itemId: string;
  type: MovementName;
  /** Signed base-unit quantity as a decimal string: inflows positive, outflows negative. */
  qtyBase: string;
  /** Incoming unit cost for inflows. Omit for outflows to use the current average cost. */
  unitCost?: string;
  /** Original total entered for first stock, before rounding the unit cost. */
  initialTotalCost?: string;
  occurredOn: string;
  sourceType: string;
  sourceId: string;
  reason?: string;
  idempotencyKey: string;
  reversesId?: string;
  /** Defaults to the request's sub-outlet. A transfer acceptance posts into the receiving sub-outlet. */
  subOutletId?: string;
};

export const permissionsByMovement: Partial<Record<MovementName, Permission>> = {
  OPENING: "item:write",
  PURCHASE: "purchase:post",
  PURCHASE_RETURN: "purchase:post",
  TRANSFER_OUT: "transfer:send",
  TRANSFER_IN: "transfer:accept",
  TRANSIT_RETURN: "transfer:accept",
  WASTAGE: "wastage:write",
  ADJUSTMENT: "approval:approve",
  COUNT_VARIANCE: "count:submit",
  CONSUMPTION: "purchase:post",
};

/** Floor used for outlets that allow negative stock. */
const NEGATIVE_FLOOR = "-1000000";

/**
 * The only code that writes stock_movements. Must run inside a transaction
 * opened by withOutlet(). Locks the balance row, posts the movement, updates
 * the balance and writes the audit row. All arithmetic happens in Postgres
 * numeric so no value ever passes through floating point.
 */
/** Makes sure the item has a stock row in the sub-outlet, with the outlet's negative-stock floor. */
export async function ensureBalanceInTx(tx: Tx, outletId: string, subOutletId: string, itemId: string) {
  const [settings] = await tx.select({ allowNegativeStock: outletSettings.allowNegativeStock }).from(outletSettings).where(eq(outletSettings.outletId, outletId)).limit(1);
  await tx.insert(stockBalances).values({ outletId, subOutletId, itemId, floorQty: settings?.allowNegativeStock ? NEGATIVE_FLOOR : "0" }).onConflictDoNothing();
}

export async function postMovementInTx(tx: Tx, ctx: RequestContext, input: PostMovementInput) {
  const outletId = ctx.outletId;
  const subOutletId = input.subOutletId ?? ctx.subOutletId;

  const [existing] = await tx.select({ id: stockMovements.id, unitCost: stockMovements.unitCost }).from(stockMovements).where(and(eq(stockMovements.outletId, outletId), eq(stockMovements.idempotencyKey, input.idempotencyKey))).limit(1);
  if (existing) return { movementId: existing.id, unitCost: existing.unitCost, duplicate: true };

  const [area] = await tx.select({ name: subOutlets.name, closingLockDate: subOutlets.closingLockDate }).from(subOutlets).where(and(eq(subOutlets.id, subOutletId), eq(subOutlets.outletId, outletId))).limit(1);
  if (!area) throw new ServiceError("That sub-outlet does not belong to this outlet.");
  if (area.closingLockDate && input.occurredOn <= area.closingLockDate) {
    throw new ServiceError(`${area.name} is closed up to ${area.closingLockDate}. Ask an owner to reopen the day first.`);
  }
  await ensureBalanceInTx(tx, outletId, subOutletId, input.itemId);
  const locked = await tx.execute<{ qty_on_hand: string; avg_cost: string; breaches: boolean }>(sql`
    select qty_on_hand, avg_cost, (qty_on_hand + ${input.qtyBase}::numeric) < floor_qty as breaches
    from ${stockBalances}
    where ${stockBalances.subOutletId} = ${subOutletId} and ${stockBalances.itemId} = ${input.itemId}
    for update`);
  const before = locked.rows[0];
  if (!before) throw new ServiceError("Unable to lock the stock balance.");
  if (before.breaches) throw new ServiceError(`Not enough stock on hand in ${area.name} for this movement.`);

  const unitCost = input.unitCost ?? before.avg_cost;
  const [movement] = await tx.insert(stockMovements).values({
    outletId,
    subOutletId,
    itemId: input.itemId,
    type: input.type,
    qtyBase: input.qtyBase,
    unitCost,
    occurredOn: input.occurredOn,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    idempotencyKey: input.idempotencyKey,
    reversesId: input.reversesId,
    createdBy: ctx.userId,
  }).returning({ id: stockMovements.id });

  // Postgres evaluates every SET expression against the old row, so avg_cost
  // uses the pre-movement quantity as the weighted-average formula requires.
  const updated = await tx.execute<{ qty_on_hand: string; avg_cost: string }>(sql`
    update ${stockBalances} set
      avg_cost = case
        when ${input.qtyBase}::numeric > 0 and qty_on_hand + ${input.qtyBase}::numeric > 0
          then round((greatest(qty_on_hand, 0) * avg_cost + ${input.qtyBase}::numeric * ${unitCost}::numeric) / (greatest(qty_on_hand, 0) + ${input.qtyBase}::numeric), 4)
        else avg_cost end,
      qty_on_hand = qty_on_hand + ${input.qtyBase}::numeric,
      updated_at = now()
    where ${stockBalances.subOutletId} = ${subOutletId} and ${stockBalances.itemId} = ${input.itemId}
    returning qty_on_hand, avg_cost`);
  const after = updated.rows[0];

  await tx.insert(auditLog).values({
    outletId,
    actorId: ctx.userId,
    action: "stock.movement.posted",
    entityType: "stock_movement",
    entityId: movement.id,
    reason: ctx.adminReason ?? input.reason,
    before: { qtyOnHand: before.qty_on_hand, avgCost: before.avg_cost },
    after: { subOutletId, qtyOnHand: after?.qty_on_hand, avgCost: after?.avg_cost, type: input.type, qtyBase: input.qtyBase, initialTotalCost: input.initialTotalCost },
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    adminAction: ctx.isPlatformAdmin,
  });

  return { movementId: movement.id, unitCost, duplicate: false };
}

/** Standalone posting: one movement, one transaction. */
export async function postStockMovement(ctx: RequestContext, input: PostMovementInput) {
  const permission = permissionsByMovement[input.type];
  if (!permission) throw new ServiceError("This movement type is historical and cannot be posted.");
  authorize(ctx, permission);
  return withOutlet(ctx, (tx) => postMovementInTx(tx, ctx, input));
}

/**
 * Claims a client-supplied idempotency key for a document action. Returns
 * false if the key was already used, so a double tap or retry does nothing.
 */
export async function claimIdempotencyKey(tx: Tx, ctx: RequestContext, key: string, operation: string) {
  const inserted = await tx.insert(idempotencyKeys).values({
    key: `${ctx.outletId}:${key}`,
    outletId: ctx.outletId,
    operation,
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
  }).onConflictDoNothing().returning({ key: idempotencyKeys.key });
  return inserted.length > 0;
}
