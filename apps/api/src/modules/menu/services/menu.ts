import { isDeepStrictEqual } from "node:util";
import type { RecipeLine, MenuItemRow, MenuCategoryRow, MenuDetails, MenuVariant, MenuVariantOption } from "@outlett/types/menu";
export type { RecipeLine, MenuItemRow, MenuCategoryRow } from "@outlett/types/menu";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { auditLog, items, menuCategories, menuItemAdditionalTaxes, menuItems, menuTaxes, menuVariants, recipeLines, subOutlets } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { MenuItemInput, MenuTaxChange, MenuVariantChange, RecipeInput } from "@outlett/validators/inventory";

import { ApiProblem } from "../../../server/errors";

/** Menus belong to sub-outlets: Outlet Store only holds and issues raw materials. */
async function assertMenuLocation(tx: Tx, ctx: RequestContext, lock = false) {
  const query = tx.select({ name: subOutlets.name, store: subOutlets.outletStock }).from(subOutlets).where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId))).limit(1);
  const [loc] = await (lock ? query.for("update") : query);
  if (!loc) throw new ServiceError("Sub-outlet not found.");
  if (loc.store) throw new ServiceError(`${loc.name} has no menu. Switch to a sub-outlet to manage its menu.`);
  return loc;
}

async function lockMenuItem(tx: Tx, ctx: RequestContext, menuItemId: string) {
  const res = await tx.execute<{ id: string; name: string; price: string | null; shortCode: string | null; categoryId: string; taxId: string | null; taxPercent: string; active: boolean; details: MenuDetails; updatedAt: string | null }>(sql`
    select id, name, price::text, short_code as "shortCode", category_id as "categoryId", tax_id as "taxId", tax_percent::text as "taxPercent", active, details, updated_at::text as "updatedAt" from menu_items
    where id = ${menuItemId} and outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId} for update`);
  const row = res.rows[0];
  if (!row) throw new ServiceError("Menu item not found in this sub-outlet.");
  return row;
}

async function assertCategory(tx: Tx, ctx: RequestContext, categoryId: string) {
  const [c] = await tx.select({ id: menuCategories.id }).from(menuCategories).where(and(eq(menuCategories.id, categoryId), eq(menuCategories.subOutletId, ctx.subOutletId), eq(menuCategories.outletId, ctx.outletId))).for("key share");
  if (!c) throw new ServiceError("That category is not on this menu.");
}

async function assertShortCodeFree(tx: Tx, ctx: RequestContext, code?: string, exceptId?: string) {
  if (!code) return;
  const res = await tx.execute<{ name: string }>(sql`select name from menu_items where sub_outlet_id = ${ctx.subOutletId} and lower(short_code) = lower(${code}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`Short code "${code}" is already used by ${res.rows[0].name}.`);
}

async function assertNameFree(tx: Tx, ctx: RequestContext, name: string, exceptId?: string) {
  const res = await tx.execute<{ id: string }>(sql`select id from menu_items where sub_outlet_id = ${ctx.subOutletId} and lower(name) = lower(${name}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`"${name}" is already on this menu.`);
}

/**
 * The current sub-outlet's menu with each item's recipe. Ingredient cost uses
 * this sub-outlet's average cost, falling back to Outlet Store's for items it
 * has not received yet.
 */
export async function listMenu(ctx: RequestContext) {
  authorizeRead(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; name: string; price: string | null; tax_percent: string; tax_id: string | null; tax_ids: string[]; short_code: string | null; category_id: string; active: boolean; created_at: string; updated_at: string | null; details: MenuItemRow["details"]; lines: RecipeLine[] }>(sql`
      with store as (select id from sub_outlets where outlet_id = ${ctx.outletId} and outlet_stock limit 1)
      select mi.id, mi.name, mi.price::text, mi.tax_percent::text, mi.tax_id, mi.short_code, mi.category_id, mi.active, mi.created_at::text, mi.updated_at::text, mi.details,
        array_remove(array[mi.tax_id], null) || array(
          select mt.tax_id from menu_item_additional_taxes mt
          where mt.menu_item_id = mi.id and mt.outlet_id = mi.outlet_id order by mt.tax_id
        ) as tax_ids,
        coalesce((
          select json_agg(json_build_object(
            'itemId', i.id, 'code', i.code, 'name', i.name, 'unit', u.symbol, 'kind', i.kind, 'qty', rl.qty::text,
            'cost', round(rl.qty * coalesce(nullif(b.avg_cost, 0), nullif(sb.avg_cost, 0)), 2)::text
          ) order by lower(i.name))
          from recipe_lines rl join items i on i.id = rl.item_id join units u on u.id = i.base_unit_id
          left join stock_balances b on b.sub_outlet_id = ${ctx.subOutletId} and b.item_id = i.id
          left join stock_balances sb on sb.sub_outlet_id = (select id from store) and sb.item_id = i.id
          where rl.menu_item_id = mi.id
        ), '[]'::json) as lines
      from menu_items mi
      where mi.outlet_id = ${ctx.outletId} and mi.sub_outlet_id = ${ctx.subOutletId}
      order by mi.position, lower(mi.name)`);
    return res.rows.map((r): MenuItemRow => {
      const costs = r.lines.map((l) => l.cost);
      const recipeCost = r.lines.length === 0 ? null : costs.reduce((s, c) => s + Number(c ?? 0), 0).toFixed(2);
      return { id: r.id, name: r.name, price: r.price, taxPercent: r.tax_percent, taxId: r.tax_id, taxIds: r.tax_ids, shortCode: r.short_code, categoryId: r.category_id, active: r.active, createdAt: r.created_at, updatedAt: r.updated_at, lines: r.lines, details: r.details, recipeCost };
    });
  });
}

/** Active catalog items that can go into a recipe: raw materials, plus products where this sub-outlet keeps product stock. */
export async function listRecipeIngredients(ctx: RequestContext) {
  authorizeRead(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; code: string; name: string; unit: string; kind: "RAW_MATERIAL" | "PRODUCT" }>(sql`
      select i.id, i.code, i.name, u.symbol as unit, i.kind::text as kind
      from items i join units u on u.id = i.base_unit_id
      where i.outlet_id = ${ctx.outletId} and i.active and i.deleted_at is null
        and (i.kind = 'RAW_MATERIAL' or exists (select 1 from sub_outlets s where s.id = ${ctx.subOutletId} and s.product_stock_enabled))
      order by i.kind, lower(i.name)`);
    return res.rows;
  });
}

export async function listMenuTaxes(ctx: RequestContext) {
  authorizeRead(ctx, "item:write");
  return withOutlet(ctx, (tx) => tx.select({ id: menuTaxes.id, name: menuTaxes.name, percent: menuTaxes.percent })
    .from(menuTaxes).where(eq(menuTaxes.outletId, ctx.outletId)).orderBy(asc(sql`lower(${menuTaxes.name})`)));
}

// Keep rate updates and menu item assignments in the same outlet serialized.
function lockMenuTaxCatalog(tx: Tx, outletId: string) {
  return tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`outlett:menu-taxes:${outletId}`}, 0))`);
}

export async function createMenuTax(ctx: RequestContext, input: { name: string; percent: string }) {
  authorize(ctx, "item:write");
  await withOutlet(ctx, async (tx) => {
    await lockMenuTaxCatalog(tx, ctx.outletId);
    const [row] = await tx.insert(menuTaxes).values({ ...input, outletId: ctx.outletId })
      .onConflictDoNothing().returning({ id: menuTaxes.id });
    if (!row) throw new ServiceError("A tax with this name already exists.");
    await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: "menu_tax.created", entityType: "menu_tax",
      entityId: row.id, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin,
    });
  });
}

export async function changeMenuTax(ctx: RequestContext, change: MenuTaxChange) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    await lockMenuTaxCatalog(tx, ctx.outletId);
    const scope = and(eq(menuTaxes.outletId, ctx.outletId), eq(menuTaxes.id, change.id));
    const [before] = await tx.select().from(menuTaxes).where(scope).for("update");
    if (!before) throw new ApiProblem(404, "Tax not found in this outlet.");
    const attached = and(eq(menuItems.outletId, ctx.outletId), sql`(
      ${menuItems.taxId} = ${before.id} or exists (
        select 1 from menu_item_additional_taxes extra
        where extra.menu_item_id = ${menuItems.id} and extra.outlet_id = ${ctx.outletId} and extra.tax_id = ${before.id}
      )
    )`);
    let after: { name: string; percent: string } | null = null;
    if (change.kind === "delete") {
      const [item] = await tx.select({ id: menuItems.id }).from(menuItems).where(attached).limit(1);
      if (item) throw new ApiProblem(409, "This tax is in use. Remove it from all menu items before deleting it.");
      await tx.delete(menuTaxes).where(scope);
    } else {
      const [duplicate] = await tx.select({ id: menuTaxes.id }).from(menuTaxes)
        .where(and(eq(menuTaxes.outletId, ctx.outletId), sql`lower(${menuTaxes.name}) = lower(${change.name})`));
      if (duplicate && duplicate.id !== before.id) throw new ApiProblem(409, "A tax with this name already exists.");
      after = { name: change.name, percent: change.percent };
      await tx.update(menuTaxes).set(after).where(scope);
      if (Number(before.percent) !== Number(after.percent)) {
        const newTotal = sql`${menuItems.taxPercent} + ${after.percent}::numeric - ${before.percent}::numeric`;
        const [overflow] = await tx.select({ id: menuItems.id }).from(menuItems)
          .where(and(attached, sql`(${newTotal}) > 999.99`)).limit(1);
        if (overflow) throw new ServiceError("The combined tax on a menu item would exceed 999.99%.");
        await tx.update(menuItems).set({ taxPercent: newTotal, updatedAt: new Date() }).where(attached);
      }
    }
    await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: after ? "menu_tax.updated" : "menu_tax.deleted",
      entityType: "menu_tax", entityId: before.id, before: { name: before.name, percent: before.percent }, after,
      reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin,
    });
    return after ? "Tax updated." : "Tax deleted.";
  });
}

async function resolveMenuTaxes(tx: Tx, ctx: RequestContext, input: MenuItemInput, previousIds: string[] = []) {
  const requested = input.taxIds ?? (input.taxId === undefined ? previousIds : input.taxId ? [input.taxId] : []);
  const taxIds = [...new Set(requested.map((id) => id.toLowerCase()))].sort();
  const taxId = taxIds[0] ?? null;
  if (!taxId) return { taxIds, taxId, taxPercent: input.taxPercent };
  const rates = await tx.select({ percent: menuTaxes.percent }).from(menuTaxes)
    .where(and(eq(menuTaxes.outletId, ctx.outletId), inArray(menuTaxes.id, taxIds)));
  if (rates.length !== taxIds.length) throw new ServiceError("Choose taxes from this outlet.");
  const total = rates.reduce((sum, rate) => sum + Math.round(Number(rate.percent) * 100), 0);
  if (total > 99999) throw new ServiceError("Combined tax cannot exceed 999.99%.");
  return { taxIds, taxId, taxPercent: (total / 100).toFixed(2) };
}

async function saveAdditionalTaxes(tx: Tx, ctx: RequestContext, menuItemId: string, taxIds: string[]) {
  if (taxIds.length) {
    await tx.insert(menuItemAdditionalTaxes).values(taxIds.map((taxId) => ({ outletId: ctx.outletId, menuItemId, taxId })));
  }
}

export async function createMenuItem(ctx: RequestContext, input: MenuItemInput) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    await lockMenuTaxCatalog(tx, ctx.outletId);
    await assertMenuLocation(tx, ctx, true);
    const details = await resolveAttachments(tx, ctx, input.details);
    await assertNameFree(tx, ctx, input.name);
    await assertCategory(tx, ctx, input.categoryId);
    await assertShortCodeFree(tx, ctx, input.shortCode);
    const { taxIds, ...tax } = await resolveMenuTaxes(tx, ctx, input);
    const [row] = await tx.insert(menuItems).values({ outletId: ctx.outletId, subOutletId: ctx.subOutletId, name: input.name, price: input.price ?? null, ...tax, shortCode: input.shortCode ?? null, categoryId: input.categoryId, details, createdBy: ctx.userId }).returning({ id: menuItems.id });
    await saveAdditionalTaxes(tx, ctx, row.id, taxIds.slice(1));
    // New items go to the end of the list.
    await tx.execute<Record<string, unknown>>(sql`update menu_items set position = (select coalesce(max(position), 0) + 1 from menu_items where sub_outlet_id = ${ctx.subOutletId}) where id = ${row.id}`);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_item.created", entityType: "menu_item", entityId: row.id, after: { ...input, ...tax, taxIds }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    await logVariantChanges(tx, ctx, [], details?.variants ?? []);
    return row;
  });
}

async function logVariantChanges(tx: Tx, ctx: RequestContext, previous: MenuVariant[], current: MenuVariant[]) {
  const ids = new Set([...previous, ...current].map(({ id }) => id));
  const changes = [...ids].flatMap((id) => {
    const before = previous.find((variant) => variant.id === id);
    const after = current.find((variant) => variant.id === id);
    if (isDeepStrictEqual(before, after)) return [];
    let action = "updated";
    if (!before) action = "created";
    else if (!after) action = "deleted";
    else if (isDeepStrictEqual({ ...before, active: after.active }, after)) action = after.active ? "activated" : "deactivated";
    return [{
      outletId: ctx.outletId, actorId: ctx.userId, action: `menu_item_variant.${action}`,
      entityType: "menu_item_variant", entityId: id, before, after, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin,
    }];
  });
  if (changes.length) await tx.insert(auditLog).values(changes);
}

const variantScope = (ctx: RequestContext) => and(eq(menuVariants.outletId, ctx.outletId), eq(menuVariants.subOutletId, ctx.subOutletId));

export function listMenuVariants(ctx: RequestContext) {
  authorizeRead(ctx, "item:write");
  return withOutlet(ctx, (tx) => tx.select({
    id: menuVariants.id, name: menuVariants.name, active: menuVariants.active,
    updatedAt: sql<string>`coalesce(${menuVariants.updatedAt}, ${menuVariants.createdAt})::text`,
  }).from(menuVariants).where(variantScope(ctx)).orderBy(asc(sql`lower(${menuVariants.name})`)));
}

async function resolveAttachments(tx: Tx, ctx: RequestContext, details?: MenuDetails, previous: MenuVariant[] = []) {
  if (!details?.variants?.length) return details;
  const ids = [...new Set(details.variants.flatMap((entry) => entry.catalogId ? [entry.catalogId] : []))];
  const options = ids.length ? await tx.select().from(menuVariants).where(and(variantScope(ctx), inArray(menuVariants.id, ids))) : [];
  const byId = new Map<string, MenuVariantOption>(options.map((entry) => [entry.id, entry]));
  const variants = details.variants.map((entry) => {
    const before = previous.find(({ id }) => id === entry.id);
    const catalogId = entry.catalogId ?? before?.catalogId;
    if (!catalogId && before) return entry;
    const option = catalogId && byId.get(catalogId);
    if (!option) throw new ServiceError("Choose a variant from this menu’s catalog.");
    if (!option.active && before?.catalogId !== option.id) throw new ServiceError(`${option.name} is inactive.`);
    return { ...entry, catalogId: option.id, catalogActive: option.active, name: option.name };
  });
  return { ...details, variants };
}

export async function changeMenuVariant(ctx: RequestContext, change: MenuVariantChange) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    await assertMenuLocation(tx, ctx, true);
    const [before] = change.id ? await tx.select().from(menuVariants).where(and(variantScope(ctx), eq(menuVariants.id, change.id))) : [];
    if (change.id && !before) throw new ServiceError("This variant no longer exists.");
    const attached = before && and(
      eq(menuItems.outletId, ctx.outletId), eq(menuItems.subOutletId, ctx.subOutletId),
      sql`${menuItems.details}->'variants' @> ${JSON.stringify([{ catalogId: before.id }])}::jsonb`,
    );

    if (change.kind === "save") {
      const [duplicate] = await tx.select({ id: menuVariants.id }).from(menuVariants)
        .where(and(variantScope(ctx), sql`lower(${menuVariants.name}) = lower(${change.name})`));
      if (duplicate && duplicate.id !== before?.id) throw new ServiceError("A variant with this name already exists.");
    }

    let after;
    if (change.kind === "delete" && before && attached) {
      const [used] = await tx.select({ id: menuItems.id }).from(menuItems).where(attached).limit(1);
      if (used) throw new ServiceError("Detach this variant from its menu items before deleting it.");
      await tx.delete(menuVariants).where(eq(menuVariants.id, before.id));
    } else if (before && attached) {
      const patch = change.kind === "save" ? { name: change.name } : change.kind === "status" ? { active: change.active } : {};
      const now = new Date();
      [after] = await tx.update(menuVariants).set({ ...patch, updatedAt: now }).where(eq(menuVariants.id, before.id)).returning();
      await tx.update(menuItems).set({
        updatedAt: now,
        details: sql`jsonb_set(${menuItems.details}, '{variants}', (
          select jsonb_agg(case when entry->>'catalogId' = ${after.id} then entry || ${JSON.stringify({ name: after.name, catalogActive: after.active })}::jsonb else entry end order by position)
          from jsonb_array_elements(${menuItems.details}->'variants') with ordinality as v(entry, position)
        ))`,
      }).where(attached);
    } else if (change.kind === "save") {
      [after] = await tx.insert(menuVariants).values({ outletId: ctx.outletId, subOutletId: ctx.subOutletId, name: change.name }).returning();
    }

    const id = after?.id ?? before?.id;
    const action = !before ? "created" : !after ? "deleted" : change.kind === "status" ? (change.active ? "activated" : "deactivated") : "updated";
    await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: `menu_variant.${action}`, entityType: "menu_variant", entityId: id,
      before: before && { name: before.name, active: before.active }, after: after && { name: after.name, active: after.active },
      reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin,
    });
  });
}

export async function updateMenuItem(ctx: RequestContext, menuItemId: string, input: MenuItemInput, expectedUpdate?: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    await lockMenuTaxCatalog(tx, ctx.outletId);
    await assertMenuLocation(tx, ctx, true);
    const before = await lockMenuItem(tx, ctx, menuItemId);
    const details = await resolveAttachments(tx, ctx, input.details, before.details.variants);
    if (expectedUpdate !== undefined && expectedUpdate !== (before.updatedAt ?? "")) {
      throw new ServiceError("This item changed while you were editing it. Refresh the page before editing again.");
    }
    await assertNameFree(tx, ctx, input.name, menuItemId);
    await assertCategory(tx, ctx, input.categoryId);
    await assertShortCodeFree(tx, ctx, input.shortCode, menuItemId);
    const extra = await tx.select({ taxId: menuItemAdditionalTaxes.taxId }).from(menuItemAdditionalTaxes)
      .where(eq(menuItemAdditionalTaxes.menuItemId, menuItemId)).orderBy(menuItemAdditionalTaxes.taxId);
    const previousTaxIds = [...(before.taxId ? [before.taxId] : []), ...extra.map(({ taxId }) => taxId)];
    const { taxIds, ...tax } = await resolveMenuTaxes(tx, ctx, input, previousTaxIds);
    await tx.update(menuItems).set({ name: input.name, price: input.price ?? null, ...tax, shortCode: input.shortCode ?? null, categoryId: input.categoryId, details, updatedAt: new Date() }).where(eq(menuItems.id, menuItemId));
    await tx.delete(menuItemAdditionalTaxes).where(eq(menuItemAdditionalTaxes.menuItemId, menuItemId));
    await saveAdditionalTaxes(tx, ctx, menuItemId, taxIds.slice(1));
    if (details) await logVariantChanges(tx, ctx, before.details.variants ?? [], details.variants ?? []);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_item.updated", entityType: "menu_item", entityId: menuItemId, before: { name: before.name, shortCode: before.shortCode, price: before.price, categoryId: before.categoryId, taxIds: previousTaxIds, taxPercent: before.taxPercent }, after: { shortCode: null, ...input, ...tax, taxIds }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

export async function setMenuItemActive(ctx: RequestContext, menuItemId: string, active: boolean) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const before = await lockMenuItem(tx, ctx, menuItemId);
    await tx.update(menuItems).set({ active, updatedAt: new Date() }).where(eq(menuItems.id, menuItemId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: active ? "menu_item.activated" : "menu_item.deactivated", entityType: "menu_item", entityId: menuItemId, before: { active: before.active }, after: { active }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return before.name;
  });
}

/** Removes the menu item and its recipe. Nothing in stock refers to a menu item, so this never touches history. */
export async function deleteMenuItem(ctx: RequestContext, menuItemId: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const before = await lockMenuItem(tx, ctx, menuItemId);
    await tx.delete(menuItems).where(eq(menuItems.id, menuItemId));
    await logVariantChanges(tx, ctx, before.details.variants ?? [], []);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_item.deleted", entityType: "menu_item", entityId: menuItemId, before: { name: before.name, shortCode: before.shortCode, price: before.price, categoryId: before.categoryId }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return before.name;
  });
}

/** Replaces a menu item's whole recipe with `input.lines` (an empty list clears it). */
export async function saveRecipe(ctx: RequestContext, menuItemId: string, input: RecipeInput) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const menuItem = await lockMenuItem(tx, ctx, menuItemId);
    const ids = input.lines.map((l) => l.itemId);
    if (new Set(ids).size !== ids.length) throw new ServiceError("Each ingredient can appear only once in a recipe.");
    if (ids.length) {
      const [loc] = await tx.select({ productStock: subOutlets.productStockEnabled }).from(subOutlets).where(eq(subOutlets.id, ctx.subOutletId)).limit(1);
      const found = await tx.select({ id: items.id, kind: items.kind }).from(items).where(and(eq(items.outletId, ctx.outletId), eq(items.active, true), isNull(items.deletedAt), inArray(items.id, ids)));
      if (found.length !== ids.length) throw new ServiceError("One of the ingredients is missing or inactive.");
      if (!loc?.productStock && found.some((i) => i.kind === "PRODUCT")) throw new ServiceError("This sub-outlet does not keep product stock, so recipes here use raw materials only.");
    }
    const before = await tx.select({ itemId: recipeLines.itemId, qty: recipeLines.qty }).from(recipeLines).where(eq(recipeLines.menuItemId, menuItemId));
    await tx.delete(recipeLines).where(eq(recipeLines.menuItemId, menuItemId));
    if (input.lines.length) await tx.insert(recipeLines).values(input.lines.map((l) => ({ outletId: ctx.outletId, menuItemId, itemId: l.itemId, qty: l.qty, createdBy: ctx.userId })));
    await tx.update(menuItems).set({ updatedAt: new Date() }).where(eq(menuItems.id, menuItemId));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_item.recipe_saved", entityType: "menu_item", entityId: menuItemId, before: { lines: before }, after: { lines: input.lines }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { name: menuItem.name, lines: input.lines.length };
  });
}

/* Menu categories --------------------------------------------------------------- */

/** This sub-outlet's categories with how many menu items each holds, in their drag-and-drop order. */
export async function listMenuCategories(ctx: RequestContext) {
  authorizeRead(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; name: string; count: number }>(sql`
      select c.id, c.name, (select count(*)::int from menu_items mi where mi.category_id = c.id) as count
      from menu_categories c where c.outlet_id = ${ctx.outletId} and c.sub_outlet_id = ${ctx.subOutletId}
      order by c.position, lower(c.name)`);
    return res.rows as MenuCategoryRow[];
  });
}

async function assertCategoryNameFree(tx: Tx, ctx: RequestContext, name: string, exceptId?: string) {
  const res = await tx.execute<{ id: string }>(sql`select id from menu_categories where sub_outlet_id = ${ctx.subOutletId} and lower(name) = lower(${name}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`"${name}" already exists.`);
}

export async function createMenuCategory(ctx: RequestContext, name: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    await assertMenuLocation(tx, ctx);
    await assertCategoryNameFree(tx, ctx, name);
    const [row] = await tx.insert(menuCategories).values({ outletId: ctx.outletId, subOutletId: ctx.subOutletId, name, createdBy: ctx.userId }).returning({ id: menuCategories.id });
    await tx.execute<Record<string, unknown>>(sql`update menu_categories set position = (select coalesce(max(position), 0) + 1 from menu_categories where sub_outlet_id = ${ctx.subOutletId}) where id = ${row.id}`);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_category.created", entityType: "menu_category", entityId: row.id, after: { name }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

export async function renameMenuCategory(ctx: RequestContext, id: string, name: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const [before] = await tx.select({ name: menuCategories.name }).from(menuCategories).where(and(eq(menuCategories.id, id), eq(menuCategories.subOutletId, ctx.subOutletId))).limit(1);
    if (!before) throw new ServiceError("Category not found on this menu.");
    await assertCategoryNameFree(tx, ctx, name, id);
    await tx.update(menuCategories).set({ name }).where(eq(menuCategories.id, id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_category.renamed", entityType: "menu_category", entityId: id, before, after: { name }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** Items must be moved before their category can be deleted. */
export async function deleteMenuCategory(ctx: RequestContext, id: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const [before] = await tx.select({ name: menuCategories.name }).from(menuCategories).where(and(eq(menuCategories.id, id), eq(menuCategories.subOutletId, ctx.subOutletId))).for("update");
    if (!before) throw new ServiceError("Category not found on this menu.");
    const [used] = await tx.select({ id: menuItems.id }).from(menuItems).where(eq(menuItems.categoryId, id)).limit(1);
    if (used) throw new ServiceError("Move all menu items to another category before deleting this one.");
    await tx.delete(menuCategories).where(eq(menuCategories.id, id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "menu_category.deleted", entityType: "menu_category", entityId: id, before, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return before.name;
  });
}

/* Order ------------------------------------------------------------------------- */

/**
 * Saves a drag-and-drop order: `ids` is the whole list, first to last. The billing app shows
 * categories and items in this order. Ids from another sub-outlet are ignored.
 */
export async function reorderMenu(ctx: RequestContext, kind: "items" | "categories", ids: string[]) {
  authorize(ctx, "item:write");
  if (ids.length === 0) return;
  return withOutlet(ctx, async (tx) => {
    await assertMenuLocation(tx, ctx);
    const values = sql.join(ids.map((id, i) => sql`(${id}::uuid, ${i + 1}::int)`), sql`, `);
    const table = kind === "items" ? sql`menu_items` : sql`menu_categories`;
    const { rows: changed } = await tx.execute<{ id: string }>(sql`
      update ${table} t set position = v.pos from (values ${values}) as v(id, pos)
      where t.id = v.id and t.outlet_id = ${ctx.outletId} and t.sub_outlet_id = ${ctx.subOutletId}
        and t.position <> v.pos returning t.id`);
    if (changed.length) await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: `menu.${kind}_reordered`,
      entityType: "sub_outlet", entityId: ctx.subOutletId, after: { entries: changed.length },
      reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin,
    });
  });
}
