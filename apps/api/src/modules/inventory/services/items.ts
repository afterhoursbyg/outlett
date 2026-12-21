import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { auditLog, categories, items, stockBalances, subOutlets, units } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { todayIST } from "@core/lib/format";
import { authorize, authorizeReadAny, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { ItemInput, ItemUpdateInput } from "@outlett/validators/inventory";

import { ensureBalanceInTx, postMovementInTx } from "./stock";

export type ItemRow = {
  id: string;
  code: string;
  kind: "RAW_MATERIAL" | "PRODUCT";
  name: string;
  categoryId: string;
  category: string;
  baseUnitId: string;
  baseUnit: string;
  lowStockAlert: string;
  parLevel: string | null;
  active: boolean;
  qtyOnHand: string;
  avgCost: string;
  value: string;
  status: "OUT" | "LOW" | "OK";
  /** True once any stock movement exists: base unit is then locked and the item cannot be deleted. */
  hasMovements: boolean;
  stocked: boolean;
};

/** The outlet's shared items with the current sub-outlet's stock. Deleted items are never listed. */
export async function listItems(ctx: RequestContext, opts: { activeOnly?: boolean; kind?: "RAW_MATERIAL" | "PRODUCT" } = {}): Promise<ItemRow[]> {
  authorizeReadAny(ctx, ["stock:read", "purchase:post", "supplier:write", "purchase:read", "supplier:read"]);
  return withOutlet(ctx, async (tx) => {
    const rows = await tx
      .select({
        id: items.id,
        code: items.code,
        kind: items.kind,
        name: items.name,
        categoryId: items.categoryId,
        category: categories.name,
        baseUnitId: items.baseUnitId,
        baseUnit: units.symbol,
        lowStockAlert: items.lowStockAlert,
        parLevel: items.parLevel,
        active: items.active,
        qtyOnHand: sql<string>`coalesce(${stockBalances.qtyOnHand}, 0)::text`,
        avgCost: sql<string>`coalesce(${stockBalances.avgCost}, 0)::text`,
        value: sql<string>`round(coalesce(${stockBalances.qtyOnHand} * ${stockBalances.avgCost}, 0), 2)::text`,
        status: sql<"OUT" | "LOW" | "OK">`case
          when coalesce(${stockBalances.qtyOnHand}, 0) <= 0 then 'OUT'
          when coalesce(${stockBalances.qtyOnHand}, 0) <= ${items.lowStockAlert} then 'LOW'
          else 'OK' end`,
        hasMovements: sql<boolean>`exists (select 1 from stock_movements m where m.item_id = ${items.id})`,
        /** True when this sub-outlet has ever held the item (it has a stock balance here). */
        stocked: sql<boolean>`${stockBalances.itemId} is not null`,
      })
      .from(items)
      .innerJoin(categories, eq(categories.id, items.categoryId))
      .innerJoin(units, eq(units.id, items.baseUnitId))
      .leftJoin(stockBalances, and(eq(stockBalances.itemId, items.id), eq(stockBalances.subOutletId, ctx.subOutletId)))
      .where(and(eq(items.outletId, ctx.outletId), isNull(items.deletedAt), opts.activeOnly ? eq(items.active, true) : undefined, opts.kind ? eq(items.kind, opts.kind) : undefined))
      .orderBy(asc(sql`lower(${categories.name})`), asc(items.name));
    return rows;
  });
}

/** Products carry no category of their own, so they share one default "Products" category per outlet. */
async function productCategoryId(tx: Tx, ctx: RequestContext) {
  const [existing] = await tx.select({ id: categories.id }).from(categories).where(and(eq(categories.outletId, ctx.outletId), sql`lower(${categories.name}) = 'products'`)).limit(1);
  if (existing) return existing.id;
  const [created] = await tx.insert(categories).values({ outletId: ctx.outletId, name: "Products", createdBy: ctx.userId }).returning({ id: categories.id });
  return created.id;
}

/** Products can only be created where the owner has turned product-level stock on. */
export async function assertProductStockOn(tx: Tx, subOutletId: string) {
  const [row] = await tx.select({ on: subOutlets.productStockEnabled, store: subOutlets.outletStock }).from(subOutlets).where(eq(subOutlets.id, subOutletId)).limit(1);
  if (row?.store) throw new ServiceError("Outlet Store holds raw materials only. Switch to a sub-outlet with product stock to add products.");
  if (!row?.on) throw new ServiceError("Product stock is switched off for this sub-outlet. An owner can turn it on on the Sub-outlets page.");
}

async function assertCatalogRefs(tx: Tx, outletId: string, categoryId: string, baseUnitId: string) {
  const [cat] = await tx.select({ id: categories.id }).from(categories).where(and(eq(categories.id, categoryId), eq(categories.outletId, outletId))).limit(1);
  if (!cat) throw new ServiceError("Choose a category from the list.");
  const [unit] = await tx.select({ id: units.id }).from(units).where(and(eq(units.id, baseUnitId), eq(units.outletId, outletId))).limit(1);
  if (!unit) throw new ServiceError("Choose a base unit from the list.");
}

/** The outlet's Outlet Store: where purchases and opening stock land and issues start. */
export async function outletStoreId(tx: Tx, outletId: string) {
  const [row] = await tx.select({ id: subOutlets.id }).from(subOutlets).where(and(eq(subOutlets.outletId, outletId), eq(subOutlets.outletStock, true))).limit(1);
  if (!row) throw new ServiceError("This outlet has no Outlet Store.");
  return row.id;
}

const codePrefix = { RAW_MATERIAL: "RM", PRODUCT: "P" } as const;

/**
 * Next item code for an outlet: RM001, RM002, … for raw materials and P001, P002, … for products.
 * Numbers have no upper limit: after RM999 comes RM1000 (the padding is only a minimum width).
 * A transaction-level advisory lock per outlet means two people adding
 * items at the same moment can never get the same code.
 */
export async function nextItemCode(tx: Tx, outletId: string, kind: "RAW_MATERIAL" | "PRODUCT" = "RAW_MATERIAL") {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`item-code:${outletId}`}))`);
  const prefix = codePrefix[kind];
  const res = await tx.execute<{ n: number }>(sql`
    select coalesce(max(substring(code from ${`^${prefix}([0-9]+)$`})::bigint), 0) + 1 as n
    from items where outlet_id = ${outletId}`);
  return `${prefix}${String(res.rows[0].n).padStart(3, "0")}`;
}

export async function createItem(ctx: RequestContext, input: ItemInput) {
  authorize(ctx, "item:write");
  if (input.openingQty && Number(input.openingQty) > 0 && !input.openingCost) {
    throw new ServiceError("Enter a unit cost for the opening stock.");
  }
  return withOutlet(ctx, async (tx) => {
    const isProduct = input.kind === "PRODUCT";
    if (isProduct) await assertProductStockOn(tx, ctx.subOutletId);
    else if (!input.categoryId) throw new ServiceError("Choose a category.");
    const categoryId = isProduct ? await productCategoryId(tx, ctx) : input.categoryId!;
    await assertCatalogRefs(tx, ctx.outletId, categoryId, input.baseUnitId);
    const code = await nextItemCode(tx, ctx.outletId, input.kind);

    const [item] = await tx.insert(items).values({
      outletId: ctx.outletId,
      code,
      kind: input.kind,
      name: input.name,
      categoryId,
      baseUnitId: input.baseUnitId,
      // Products only track a count and an amount: no alert or par level.
      lowStockAlert: isProduct ? "0" : input.lowStockAlert,
      parLevel: isProduct ? undefined : input.parLevel,
      createdBy: ctx.userId,
    }).returning({ id: items.id });

    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "item.created", entityType: "item", entityId: item.id, after: { ...input, code }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });

    // A product belongs to the sub-outlet that makes it: list it on that
    // sub-outlet's Stock tab straight away, even before any stock is entered.
    if (isProduct) await ensureBalanceInTx(tx, ctx.outletId, ctx.subOutletId, item.id);

    // The item is available in every sub-outlet. A raw material's opening stock
    // lands in Outlet Store, which then issues it on. Outlet Store holds no
    // products, so a product's opening stock stays in the sub-outlet creating it.
    if (input.openingQty && Number(input.openingQty) > 0) {
      await postMovementInTx(tx, ctx, {
        itemId: item.id,
        subOutletId: isProduct ? ctx.subOutletId : await outletStoreId(tx, ctx.outletId),
        type: "OPENING",
        qtyBase: input.openingQty,
        unitCost: input.openingCost,
        occurredOn: todayIST(),
        sourceType: "item_opening",
        sourceId: item.id,
        idempotencyKey: `opening:${item.id}`,
      });
    }
    return { itemId: item.id, code };
  });
}

/** Edits the item master. The code never changes; the base unit cannot change once any stock movement exists. */
export async function updateItem(ctx: RequestContext, itemId: string, input: ItemUpdateInput) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const [before] = await tx.select().from(items).where(and(eq(items.id, itemId), eq(items.outletId, ctx.outletId), isNull(items.deletedAt))).limit(1);
    if (!before) throw new ServiceError("Raw material not found.");
    const isProduct = before.kind === "PRODUCT";
    const categoryId = isProduct ? before.categoryId : input.categoryId;
    if (!categoryId) throw new ServiceError("Choose a category.");
    await assertCatalogRefs(tx, ctx.outletId, categoryId, input.baseUnitId);

    if (input.baseUnitId !== before.baseUnitId) {
      const moved = await tx.execute<{ n: number }>(sql`select count(*)::int as n from stock_movements where item_id = ${itemId}`);
      if (moved.rows[0].n > 0) throw new ServiceError("The base unit can't change after stock has moved for this raw material. Create a new one instead.");
    }

    await tx.update(items).set({
      name: input.name,
      categoryId,
      baseUnitId: input.baseUnitId,
      lowStockAlert: isProduct ? "0" : input.lowStockAlert,
      parLevel: isProduct ? null : (input.parLevel ?? null),
    }).where(eq(items.id, itemId));

    await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: "item.updated", entityType: "item", entityId: itemId,
      before: { code: before.code, name: before.name, categoryId: before.categoryId, baseUnitId: before.baseUnitId, lowStockAlert: before.lowStockAlert, parLevel: before.parLevel },
      after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent,
    });
  });
}

export async function setItemActive(ctx: RequestContext, itemId: string, active: boolean) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const updated = await tx.update(items).set({ active }).where(and(eq(items.id, itemId), eq(items.outletId, ctx.outletId))).returning({ id: items.id });
    if (!updated[0]) throw new ServiceError("Raw material not found.");
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: active ? "item.activated" : "item.deactivated", entityType: "item", entityId: itemId, before: { active: !active }, after: { active }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/**
 * Deletes an item. Never-used items are removed outright. An item with stock
 * history must be deactivated first and have zero stock;
 * it is then marked deleted (hidden everywhere) so past purchases, transfers
 * and closings still add up.
 */
export async function deleteItem(ctx: RequestContext, itemId: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ name: string; active: boolean; used: number; on_hand: string; in_transit: number }>(sql`
      select i.name, i.active,
        ((select count(*) from stock_movements where item_id = i.id)
         + (select count(*) from purchase_lines where item_id = i.id)
         + (select count(*) from wastage_entries where item_id = i.id)
         + (select count(*) from adjustments where item_id = i.id)
         + (select count(*) from stock_count_lines where item_id = i.id)
         + (select count(*) from transfer_lines where item_id = i.id))::int as used,
        coalesce((select sum(abs(qty_on_hand)) from stock_balances where item_id = i.id), 0)::text as on_hand,
        (select count(*)::int from transfer_lines l join transfers t on t.id = l.transfer_id where l.item_id = i.id and t.status = 'DISPATCHED') as in_transit
      from items i where i.id = ${itemId} and i.outlet_id = ${ctx.outletId} and i.deleted_at is null for update`);
    const row = res.rows[0];
    if (!row) throw new ServiceError("Raw material not found.");

    if (row.used === 0) {
      await tx.execute(sql`delete from stock_balances where item_id = ${itemId}`);
      await tx.execute(sql`delete from alert_state where item_id = ${itemId}`);
      await tx.execute(sql`delete from supplier_items where item_id = ${itemId}`);
      await tx.delete(items).where(eq(items.id, itemId));
      await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "item.deleted", entityType: "item", entityId: itemId, before: { name: row.name }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
      return { mode: "removed" as const };
    }

    if (row.active) throw new ServiceError(`Deactivate "${row.name}" first. It has stock history, so it can only be deleted once it is inactive.`);
    if (Number(row.on_hand) !== 0) throw new ServiceError(`"${row.name}" still has stock in one of the sub-outlets. Bring it to zero everywhere (wastage or issue) before deleting.`);
    if (row.in_transit > 0) throw new ServiceError(`"${row.name}" is on a transfer that has not been accepted yet.`);

    await tx.update(items).set({ deletedAt: new Date() }).where(eq(items.id, itemId));
    await tx.execute(sql`delete from supplier_items where item_id = ${itemId}`);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "item.archived", entityType: "item", entityId: itemId, before: { name: row.name }, after: { deleted: true }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { mode: "archived" as const };
  });
}
