import { and, eq, sql } from "drizzle-orm";

import { auditLog, subOutlets } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { SubOutletInput } from "@outlett/validators/inventory";

import { seedDefaultUnits } from "./catalog";

export async function listSubOutlets(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; name: string; active: boolean; product_stock: boolean; created_at: string; updated_at: string | null }>(sql`
      select s.id, s.name, s.active, s.product_stock_enabled as product_stock, s.created_at::text, s.updated_at::text
      from sub_outlets s where s.outlet_id = ${ctx.outletId} and not s.outlet_stock
      order by s.active desc, s.created_at, lower(s.name)`);
    return res.rows.map((r) => ({ id: r.id, name: r.name, active: r.active, productStock: r.product_stock, createdAt: r.created_at, updatedAt: r.updated_at }));
  });
}

async function assertNameFree(tx: Tx, outletId: string, name: string, exceptId?: string) {
  const res = await tx.execute<{ id: string }>(sql`select id from sub_outlets where outlet_id = ${outletId} and lower(name) = lower(${name}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`A sub-outlet called "${name}" already exists.`);
}

/** Used when creating an outlet: its first sub-outlets, plus the outlet's shared default units. */
export async function createSubOutletsInTx(tx: Tx, outletId: string, names: string[], userId: string) {
  const unique = [...new Map(names.map((n) => [n.trim().toLowerCase(), n.trim()])).values()].filter((n) => n.length >= 2);
  const list = ["Main Sub Outlet", ...unique.filter((name) => !["main sub outlet", "outlet store"].includes(name.toLowerCase()))];
  await tx.insert(subOutlets).values(list.map((name) => ({ outletId, name, createdBy: userId })));
  await tx.insert(subOutlets).values({ outletId, name: "Outlet Store", outletStock: true, createdBy: userId });
  await seedDefaultUnits(tx, outletId, userId);
  return list;
}

export async function createSubOutlet(ctx: RequestContext, input: SubOutletInput) {
  authorize(ctx, "suboutlet:manage");
  return withOutlet(ctx, async (tx) => {
    await assertNameFree(tx, ctx.outletId, input.name);
    const [row] = await tx.insert(subOutlets).values({ outletId: ctx.outletId, name: input.name, createdBy: ctx.userId }).returning({ id: subOutlets.id });
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "sub_outlet.created", entityType: "sub_outlet", entityId: row.id, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return row;
  });
}

export async function renameSubOutlet(ctx: RequestContext, subOutletId: string, input: SubOutletInput) {
  authorize(ctx, "suboutlet:manage");
  return withOutlet(ctx, async (tx) => {
    const [before] = await tx.select({ name: subOutlets.name }).from(subOutlets).where(and(eq(subOutlets.id, subOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.outletStock, false))).limit(1);
    if (!before) throw new ServiceError("Sub-outlet not found.");
    await assertNameFree(tx, ctx.outletId, input.name, subOutletId);
    await tx.update(subOutlets).set({ name: input.name, updatedAt: new Date() }).where(eq(subOutlets.id, subOutletId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "sub_outlet.renamed", entityType: "sub_outlet", entityId: subOutletId, before, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** Owner setting: whether this sub-outlet keeps a separate stock of products next to its raw materials. */
export async function setProductStockEnabled(ctx: RequestContext, subOutletId: string, enabled: boolean) {
  authorize(ctx, "suboutlet:manage");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ name: string; on: boolean; stock: number; pending: number }>(sql`
      select s.name, s.product_stock_enabled as on,
        (select count(*)::int from stock_balances b join items i on i.id = b.item_id where b.sub_outlet_id = s.id and i.kind = 'PRODUCT' and b.qty_on_hand <> 0) as stock,
        (select count(*)::int from transfers t join transfer_lines l on l.transfer_id = t.id join items i on i.id = l.item_id
          where t.status = 'DISPATCHED' and i.kind = 'PRODUCT' and (t.from_sub_outlet_id = s.id or t.to_sub_outlet_id = s.id)) as pending
      from sub_outlets s where s.id = ${subOutletId} and s.outlet_id = ${ctx.outletId} and not s.outlet_stock for update`);
    const row = res.rows[0];
    if (!row) throw new ServiceError("Sub-outlet not found.");
    if (!enabled) {
      if (row.stock > 0) throw new ServiceError(`${row.name} still holds stock in ${row.stock} product${row.stock === 1 ? "" : "s"}. Move or write it off before turning product stock off.`);
      if (row.pending > 0) throw new ServiceError(`${row.name} has product transfers waiting to be accepted.`);
    }
    await tx.update(subOutlets).set({ productStockEnabled: enabled, updatedAt: new Date() }).where(eq(subOutlets.id, subOutletId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "sub_outlet.product_stock", entityType: "sub_outlet", entityId: subOutletId, before: { productStockEnabled: row.on }, after: { productStockEnabled: enabled }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** A sub-outlet can be deactivated only when it holds no stock, has no pending transfers and is not the last active one. */
export async function setSubOutletActive(ctx: RequestContext, subOutletId: string, active: boolean) {
  authorize(ctx, "suboutlet:manage");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ name: string; others: number; stock: number; pending: number }>(sql`
      select s.name,
        (select count(*)::int from sub_outlets o where o.outlet_id = s.outlet_id and o.active and not o.outlet_stock and o.id <> s.id) as others,
        (select count(*)::int from stock_balances b where b.sub_outlet_id = s.id and b.qty_on_hand <> 0) as stock,
        (select count(*)::int from transfers t where (t.from_sub_outlet_id = s.id or t.to_sub_outlet_id = s.id) and t.status = 'DISPATCHED') as pending
      from sub_outlets s where s.id = ${subOutletId} and s.outlet_id = ${ctx.outletId} and not s.outlet_stock for update`);
    const row = res.rows[0];
    if (!row) throw new ServiceError("Sub-outlet not found.");
    if (!active) {
      if (row.others === 0) throw new ServiceError("An outlet needs at least one active sub-outlet.");
      if (row.stock > 0) throw new ServiceError(`${row.name} still holds stock in ${row.stock} item${row.stock === 1 ? "" : "s"}. Transfer it out first.`);
      if (row.pending > 0) throw new ServiceError(`${row.name} has ${row.pending} transfer${row.pending === 1 ? "" : "s"} waiting to be accepted.`);
    }
    await tx.update(subOutlets).set({ active, updatedAt: new Date() }).where(eq(subOutlets.id, subOutletId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: active ? "sub_outlet.activated" : "sub_outlet.deactivated", entityType: "sub_outlet", entityId: subOutletId, after: { active }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/**
 * Permanently deletes a sub-outlet, only when it has no history: no stock
 * movements, purchases, transfers, wastage, adjustments, counts or closed
 * days, no pending transfers, and it is not the last active sub-outlet.
 * Its (unused) catalog of items, vendors, categories and units goes with it.
 * Otherwise it must be deactivated instead, which keeps the records.
 */
export async function deleteSubOutlet(ctx: RequestContext, subOutletId: string) {
  authorize(ctx, "suboutlet:manage");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<Record<string, string | number | null>>(sql`
      select s.name, s.active, s.closing_lock_date::text as lock,
        (select count(*)::int from sub_outlets o where o.outlet_id = s.outlet_id and o.active and not o.outlet_stock and o.id <> s.id) as others,
        (select count(*)::int from stock_balances b where b.sub_outlet_id = s.id and b.qty_on_hand <> 0) as stock,
        (select count(*)::int from transfers t where (t.from_sub_outlet_id = s.id or t.to_sub_outlet_id = s.id) and t.status = 'DISPATCHED') as pending,
        (select count(*)::int from transfers t where t.from_sub_outlet_id = s.id or t.to_sub_outlet_id = s.id) as transfers,
        (select count(*)::int from purchases p where p.sub_outlet_id = s.id) as purchases,
        (select count(*)::int from wastage_entries w where w.sub_outlet_id = s.id) as wastage,
        (select count(*)::int from adjustments a where a.sub_outlet_id = s.id) as adjustments,
        (select count(*)::int from stock_counts c where c.sub_outlet_id = s.id) as counts,
        (select count(*)::int from stock_movements m where m.sub_outlet_id = s.id) as movements
      from sub_outlets s where s.id = ${subOutletId} and s.outlet_id = ${ctx.outletId} and not s.outlet_stock for update`);
    const row = res.rows[0];
    if (!row) throw new ServiceError("Sub-outlet not found.");
    const name = String(row.name);
    const n = (k: string) => Number(row[k]);
    if (row.active && n("others") === 0) throw new ServiceError("An outlet needs at least one active sub-outlet, so the last one cannot be deleted.");
    if (!row.active && n("others") === 0) throw new ServiceError("Activate another sub-outlet before deleting this one.");
    if (n("stock") > 0) throw new ServiceError(`${name} still holds stock in ${n("stock")} item${n("stock") === 1 ? "" : "s"}. Transfer it out first.`);
    if (n("pending") > 0) throw new ServiceError(`${name} has ${n("pending")} transfer${n("pending") === 1 ? "" : "s"} waiting to be accepted.`);
    const history = [
      ["purchase", "purchases"], ["transfer", "transfers"], ["wastage entry", "wastage"], ["adjustment", "adjustments"], ["stock count", "counts"], ["stock movement", "movements"],
    ].filter(([, k]) => n(k) > 0).map(([label, k]) => `${n(k)} ${label}${n(k) === 1 ? "" : "s"}`);
    if (row.lock) history.push("closed days");
    if (history.length) throw new ServiceError(`${name} has history (${history.join(", ")}), so it cannot be deleted. Deactivate it instead to keep the records.`);

    const id = subOutletId;
    await tx.execute(sql`delete from alert_state where sub_outlet_id = ${id}`);
    await tx.execute(sql`delete from stock_snapshots_daily where sub_outlet_id = ${id}`);
    await tx.execute(sql`delete from stock_balances where sub_outlet_id = ${id}`);
    await tx.delete(subOutlets).where(eq(subOutlets.id, id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "sub_outlet.deleted", entityType: "sub_outlet", entityId: id, before: { name }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}
