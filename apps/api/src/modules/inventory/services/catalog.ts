import { and, asc, eq, sql } from "drizzle-orm";

import { auditLog, categories, items, units } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { CategoryInput, UnitInput } from "@outlett/validators/inventory";

/* ----------------------------------------------------------------------------
 * Default units: every new outlet starts with these.
 * ------------------------------------------------------------------------- */

const DEFAULT_UNITS = [
  { name: "Kilogram", symbol: "kg" },
  { name: "Gram", symbol: "gm" },
  { name: "Litre", symbol: "ltr" },
  { name: "Millilitre", symbol: "ml" },
  { name: "Piece", symbol: "pcs" },
  { name: "Packet", symbol: "pkt" },
] as const;

/** Every new outlet starts with these units, shared by all its sub-outlets. */
export async function seedDefaultUnits(tx: Tx, outletId: string, userId: string) {
  await tx.insert(units).values(DEFAULT_UNITS.map((u) => ({ ...u, outletId, createdBy: userId }))).onConflictDoNothing();
}

/* ----------------------------------------------------------------------------
 * Units
 * ------------------------------------------------------------------------- */

export async function listUnits(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; name: string; symbol: string; created_at: string; updated_at: string | null; item_count: number; document_count: number }>(sql`
      select u.id, u.name, u.symbol, u.created_at::text, u.updated_at::text,
        (select count(*)::int from items i where i.base_unit_id = u.id) as item_count,
        (select count(*)::int from purchase_lines pl where pl.unit_id = u.id) as document_count
      from units u where u.outlet_id = ${ctx.outletId}
      order by lower(u.symbol)`);
    return res.rows.map((r) => ({ id: r.id, name: r.name, symbol: r.symbol, createdAt: r.created_at, updatedAt: r.updated_at, itemCount: r.item_count, documentCount: r.document_count }));
  });
}

async function assertSymbolFree(tx: Tx, outletId: string, symbol: string, exceptId?: string) {
  const res = await tx.execute<{ id: string }>(sql`select id from units where outlet_id = ${outletId} and lower(symbol) = lower(${symbol}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`A unit with the symbol "${symbol}" already exists.`);
}

export async function createUnit(ctx: RequestContext, input: UnitInput) {
  authorize(ctx, "inventory:catalog:write");
  return withOutlet(ctx, async (tx) => {
    await assertSymbolFree(tx, ctx.outletId, input.symbol);
    const [row] = await tx.insert(units).values({ outletId: ctx.outletId, name: input.name, symbol: input.symbol, createdBy: ctx.userId }).returning({ id: units.id });
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "unit.created", entityType: "unit", entityId: row.id, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return row;
  });
}

export async function updateUnit(ctx: RequestContext, unitId: string, input: UnitInput) {
  authorize(ctx, "inventory:catalog:write");
  return withOutlet(ctx, async (tx) => {
    const [before] = await tx.select({ name: units.name, symbol: units.symbol }).from(units).where(and(eq(units.id, unitId), eq(units.outletId, ctx.outletId))).limit(1);
    if (!before) throw new ServiceError("Unit not found.");
    await assertSymbolFree(tx, ctx.outletId, input.symbol, unitId);
    await tx.update(units).set({ name: input.name, symbol: input.symbol, updatedAt: new Date() }).where(eq(units.id, unitId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "unit.updated", entityType: "unit", entityId: unitId, before, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** Blocked while any item uses the unit as its base unit or any posted purchase line recorded it. */
export async function deleteUnit(ctx: RequestContext, unitId: string) {
  authorize(ctx, "inventory:catalog:write");
  return withOutlet(ctx, async (tx) => {
    const usage = await tx.execute<{ symbol: string; items: number; docs: number }>(sql`
      select u.symbol,
        (select count(*)::int from items i where i.base_unit_id = u.id) as items,
        (select count(*)::int from purchase_lines pl where pl.unit_id = u.id) as docs
      from units u where u.id = ${unitId} and u.outlet_id = ${ctx.outletId} for update`);
    const row = usage.rows[0];
    if (!row) throw new ServiceError("Unit not found.");
    if (row.items > 0) throw new ServiceError(`Can't delete "${row.symbol}": ${row.items} raw material${row.items === 1 ? " uses" : "s use"} it as the base unit.`);
    if (row.docs > 0) throw new ServiceError(`Can't delete "${row.symbol}": it was used on ${row.docs} posted purchase line${row.docs === 1 ? "" : "s"}.`);
    await tx.delete(units).where(eq(units.id, unitId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "unit.deleted", entityType: "unit", entityId: unitId, before: { symbol: row.symbol }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/* ----------------------------------------------------------------------------
 * Categories
 * ------------------------------------------------------------------------- */

export async function listCategories(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, (tx) =>
    tx
      .select({
        id: categories.id,
        name: categories.name,
        createdAt: sql<string>`${categories.createdAt}::text`,
        updatedAt: sql<string | null>`${categories.updatedAt}::text`,
        itemCount: sql<number>`count(${items.id})::int`,
        activeCount: sql<number>`count(${items.id}) filter (where ${items.active})::int`,
      })
      .from(categories)
      .leftJoin(items, and(eq(items.categoryId, categories.id), sql`${items.deletedAt} is null`))
      .where(eq(categories.outletId, ctx.outletId))
      .groupBy(categories.id)
      .orderBy(asc(sql`lower(${categories.name})`)),
  );
}

async function assertCategoryNameFree(tx: Tx, outletId: string, name: string, exceptId?: string) {
  const res = await tx.execute<{ id: string }>(sql`select id from categories where outlet_id = ${outletId} and lower(name) = lower(${name}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`A category called "${name}" already exists.`);
}

export async function createCategory(ctx: RequestContext, input: CategoryInput) {
  authorize(ctx, "inventory:catalog:write");
  return withOutlet(ctx, async (tx) => {
    await assertCategoryNameFree(tx, ctx.outletId, input.name);
    const [row] = await tx.insert(categories).values({ outletId: ctx.outletId, name: input.name, createdBy: ctx.userId }).returning({ id: categories.id });
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "category.created", entityType: "category", entityId: row.id, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return row;
  });
}

export async function renameCategory(ctx: RequestContext, categoryId: string, input: CategoryInput) {
  authorize(ctx, "inventory:catalog:write");
  return withOutlet(ctx, async (tx) => {
    const [before] = await tx.select({ name: categories.name }).from(categories).where(and(eq(categories.id, categoryId), eq(categories.outletId, ctx.outletId))).limit(1);
    if (!before) throw new ServiceError("Category not found.");
    await assertCategoryNameFree(tx, ctx.outletId, input.name, categoryId);
    await tx.update(categories).set({ name: input.name, updatedAt: new Date() }).where(eq(categories.id, categoryId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "category.renamed", entityType: "category", entityId: categoryId, before, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** Blocked while any item (active or not) is in the category. */
export async function deleteCategory(ctx: RequestContext, categoryId: string) {
  authorize(ctx, "inventory:catalog:write");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ name: string; items: number }>(sql`
      select c.name, (select count(*)::int from items i where i.category_id = c.id) as items
      from categories c where c.id = ${categoryId} and c.outlet_id = ${ctx.outletId} for update`);
    const row = res.rows[0];
    if (!row) throw new ServiceError("Category not found.");
    if (row.items > 0) throw new ServiceError(`Can't delete "${row.name}": ${row.items} raw material${row.items === 1 ? " is" : "s are"} in it. Move or delete those first.`);
    await tx.delete(categories).where(eq(categories.id, categoryId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "category.deleted", entityType: "category", entityId: categoryId, before: { name: row.name }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

