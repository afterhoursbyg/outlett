import { randomUUID } from "node:crypto";
import { todayIST } from "@core/lib/format";
import { postOrderStockUsage } from "./stock-usage";
import { loadOrder } from "../repositories/orders";
import { isGuestOrderingUnlocked, resolveGuestOrdering, menuAreaKey, menuOptions, type DineInRequestLine, type MenuDetails } from "@outlett/types/menu";
import type { OrderType, OrderStatus, BillingMenu, RunningOrder, FloorTable, TableRow, OrderRow, OrderLog, BillRow, DashboardOrderRow, SalesDateRange, SalesSummary, LiveOrder, ReportRow, DayReports, AvailabilityItem } from "@outlett/types/billing";
export type { OrderType, OrderStatus, BillingMenu, RunningOrder, FloorTable, TableRow, OrderLine, OrderDetail, OrderRow, OrderLog, BillRow, SalesSummary, LiveOrder, ReportRow, DayReports, AvailabilityItem } from "@outlett/types/billing";
import { and, eq, inArray, sql } from "drizzle-orm";

import { auditLog, diningTables, orderItems, orders, type DineInOrdering } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { pageOf, type Page } from "@core/lib/list-params";
import { ORDER_TYPE_PERMISSION } from "@outlett/auth/billing-permissions";
import { authorize, authorizeBilling, authorizeRead, canBill, ServiceError, type RequestContext } from "@outlett/auth/context";
import type { BillEditInput, BillItemsInput, KotInput, OrderDetailsInput, OrderSearchInput, SettleInput, TableInput } from "@outlett/validators/billing";

/** Bills use the Indian business day, like sales and closing. */
const today = sql`(now() at time zone 'Asia/Kolkata')::date`;

const dineInOnly = (ctx: RequestContext) => !canBill(ctx, "order:pickup") && !canBill(ctx, "order:delivery");

function orderTypeScope(ctx: RequestContext, typeColumn: ReturnType<typeof sql>) {
  if (ctx.dineInEnabled === false) return sql`${typeColumn} <> 'DINE_IN'`;
  return dineInOnly(ctx) ? sql`${typeColumn} = 'DINE_IN'` : sql`true`;
}

function assertCanBill(ctx: RequestContext) {
  if (!canBill(ctx)) throw new ServiceError("Ask the owner to grant app access in Dashboard → Billing.");
}

/** Billing happens in sub-outlets: Outlet Store only holds raw materials. */
export async function assertBillingLocation(tx: Tx, ctx: RequestContext) {
  const res = await tx.execute<{ name: string; store: boolean; dineInEnabled: boolean; pickupEnabled: boolean; deliveryEnabled: boolean }>(sql`
    select name, outlet_stock as store, dine_in_enabled as "dineInEnabled", pickup_enabled as "pickupEnabled", delivery_enabled as "deliveryEnabled"
    from sub_outlets where id = ${ctx.subOutletId} and outlet_id = ${ctx.outletId} for share`);
  const loc = res.rows[0];
  if (!loc) throw new ServiceError("Sub-outlet not found.");
  if (loc.store) throw new ServiceError(`${loc.name} does not take orders. Switch to a sub-outlet.`);
  return loc;
}

const audit = (tx: Tx, ctx: RequestContext, action: string, orderId: string, data: { before?: unknown; after?: unknown; reason?: string }) =>
  tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action, entityType: "order", entityId: orderId, before: data.before ?? null, after: data.after ?? null, reason: data.reason, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent, adminAction: false });

/* Menu for the order screen ------------------------------------------------------ */

/** What can be ordered here: this sub-outlet's menu items that are on the menu. */
export async function getBillingMenu(ctx: RequestContext): Promise<BillingMenu> {
  assertCanBill(ctx);
  return withOutlet(ctx, async (tx) => {
    const categories = await tx.execute<{ id: string; name: string }>(sql`
      select c.id, c.name from menu_categories c
      where c.outlet_id = ${ctx.outletId} and c.sub_outlet_id = ${ctx.subOutletId}
        and exists (select 1 from menu_items mi where mi.category_id = c.id and mi.active)
      order by c.position, lower(c.name)`);
    const items = await tx.execute<BillingMenu["items"][number]>(sql`
      select id, name, price::text, tax_percent::text as "taxPercent", short_code as "shortCode", category_id as "categoryId", details from menu_items
      where outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId} and active
      order by position, lower(name)`);
    return { categories: categories.rows, items: items.rows };
  });
}

/* Floor: tables and running orders ---------------------------------------------- */

/** Every active table with its running order, plus running takeaway and delivery orders. */
export async function getFloor(ctx: RequestContext): Promise<{ tables: FloorTable[]; others: RunningOrder[] }> {
  assertCanBill(ctx);
  return withOutlet(ctx, async (tx) => {
    const running = (await tx.execute<RunningOrder>(sql`
      select o.id, o.order_no as "orderNo", o.type::text as type, o.status::text as status, o.total::text, o.created_at::text as "createdAt",
        floor(extract(epoch from now() - o.created_at) / 60)::int as minutes,
        o.customer_name as "customerName", o.table_id as "tableId",
        (select coalesce(sum(qty), 0)::int from order_items oi where oi.order_id = o.id and not oi.cancelled) as items
      from orders o
      where o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId} and o.status in ('OPEN', 'BILLED')
      and ${orderTypeScope(ctx, sql`o.type`)}
      order by o.created_at`)).rows;
    if (ctx.dineInEnabled === false) return { tables: [], others: running };
    const canManageGuests = (ctx.role === "STAFF" || ctx.role === "WAITER" || ctx.role === "BILLER") && ctx.billingPermissions?.includes("order:take");
    const tables = (await tx.execute<{ id: string; area: string; name: string; enabled: boolean; ordering: DineInOrdering | null }>(sql`
      select t.id, t.area, t.name, s.dine_in_qr_enabled as enabled,
        ${canManageGuests ? sql`t.dine_in_ordering` : sql`null`} as ordering
      from dining_tables t join sub_outlets s on s.id = t.sub_outlet_id
      where t.outlet_id = ${ctx.outletId} and t.sub_outlet_id = ${ctx.subOutletId} and t.active
      order by lower(t.area), length(t.name), lower(t.name)`)).rows;
    const byTable = new Map(running.filter((o) => o.tableId).map((o) => [o.tableId!, o]));
    return { tables: tables.map(({ id, area, name, enabled, ordering }) => {
      const order = byTable.get(id) ?? null;
      const session = resolveGuestOrdering(ordering, order?.status === "OPEN" ? order.id : undefined);
      const expiresAt = session && isGuestOrderingUnlocked(session) ? session.expiresAt : null;
      return {
        id, area, name, order,
        ...(canManageGuests && enabled && { dineIn: { expiresAt, pending: ordering?.pending ?? null } }),
      };
    }), others: running.filter((o) => !o.tableId) };
  });
}

/* Table setup (dashboard) -------------------------------------------------------- */

export async function listTables(ctx: RequestContext): Promise<TableRow[]> {
  authorizeRead(ctx, "item:write");
  return withOutlet(ctx, async (tx) => (await tx.execute<TableRow>(sql`
    select t.id, t.area, t.name, t.active
    from dining_tables t where t.outlet_id = ${ctx.outletId} and t.sub_outlet_id = ${ctx.subOutletId}
    order by lower(t.area), length(t.name), lower(t.name)`)).rows);
}

async function assertTableNameFree(tx: Tx, ctx: RequestContext, input: TableInput, exceptId?: string) {
  const res = await tx.execute<Record<string, unknown>>(sql`select 1 from dining_tables where sub_outlet_id = ${ctx.subOutletId} and lower(area) = lower(${input.area}) and lower(name) = lower(${input.name}) ${exceptId ? sql`and id <> ${exceptId}` : sql``} limit 1`);
  if (res.rows[0]) throw new ServiceError(`${input.area} already has a table called "${input.name}".`);
}

async function lockTable(tx: Tx, ctx: RequestContext, id: string) {
  const [table] = await tx.select({ name: diningTables.name, area: diningTables.area, active: diningTables.active, subOutletId: diningTables.subOutletId })
    .from(diningTables)
    .where(and(eq(diningTables.id, id), eq(diningTables.outletId, ctx.outletId), eq(diningTables.subOutletId, ctx.subOutletId)))
    .for("update");
  if (!table) throw new ServiceError("Table not found in this sub-outlet.");
  return table;
}

type TableSnapshot = Awaited<ReturnType<typeof lockTable>>;

function auditTable(tx: Tx, ctx: RequestContext, id: string, action: string, before: TableSnapshot | null, after: TableSnapshot | null) {
  return tx.insert(auditLog).values({
    outletId: ctx.outletId, actorId: ctx.userId, action, entityType: "dining_table", entityId: id,
    before, after, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent, adminAction: ctx.isPlatformAdmin,
  });
}

export async function createTable(ctx: RequestContext, input: TableInput) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    await assertBillingLocation(tx, ctx);
    await assertTableNameFree(tx, ctx, input);
    const [table] = await tx.insert(diningTables).values({ outletId: ctx.outletId, subOutletId: ctx.subOutletId, area: input.area, name: input.name, createdBy: ctx.userId }).returning({ id: diningTables.id });
    await auditTable(tx, ctx, table.id, "dining_table.created", null, { name: input.name, area: input.area, active: true, subOutletId: ctx.subOutletId });
  });
}

export async function updateTable(ctx: RequestContext, id: string, input: TableInput) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const table = await lockTable(tx, ctx, id);
    if (table.name === input.name && table.area === input.area) return;
    await assertTableNameFree(tx, ctx, input, id);
    await tx.update(diningTables).set({ area: input.area, name: input.name, dineInOrdering: null }).where(eq(diningTables.id, id));
    await auditTable(tx, ctx, id, "dining_table.updated", table, { ...table, name: input.name, area: input.area });
  });
}

export async function setTableActive(ctx: RequestContext, id: string, active: boolean) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const table = await lockTable(tx, ctx, id);
    if (table.active === active) return table.name;
    if (!active) {
      const busy = await tx.execute<Record<string, unknown>>(sql`select 1 from orders where table_id = ${id} and status in ('OPEN', 'BILLED') limit 1`);
      if (busy.rows[0]) throw new ServiceError("This table has a running order. Settle or cancel it first.");
    }
    await tx.update(diningTables).set({ active, dineInOrdering: null }).where(eq(diningTables.id, id));
    await auditTable(tx, ctx, id, active ? "dining_table.activated" : "dining_table.deactivated", table, { ...table, active });
    return table.name;
  });
}

/** Tables that have ever held an order are kept for the bills' sake: turn them off instead. */
export async function deleteTable(ctx: RequestContext, id: string) {
  authorize(ctx, "item:write");
  return withOutlet(ctx, async (tx) => {
    const table = await lockTable(tx, ctx, id);
    const used = await tx.execute<Record<string, unknown>>(sql`select 1 from orders where table_id = ${id} limit 1`);
    if (used.rows[0]) throw new ServiceError("This table has bills against it, so it can't be deleted. Turn it off instead.");
    await tx.delete(diningTables).where(eq(diningTables.id, id));
    await auditTable(tx, ctx, id, "dining_table.deleted", table, null);
    return table.name;
  });
}

/* Orders ------------------------------------------------------------------------- */

export async function getOrder(ctx: RequestContext, orderId: string) {
  assertCanBill(ctx);
  return withOutlet(ctx, async (tx) => {
    const order = await loadOrder(tx, ctx, orderId);
    if (order?.type === "DINE_IN" && ctx.dineInEnabled === false) return null;
    return dineInOnly(ctx) && order?.type !== "DINE_IN" ? null : order;
  });
}

type Locked = { id: string; type: OrderType; tableId?: string | null; status: OrderStatus; orderNo: number; kotCount: number; subtotal: string; discount: string; packingCharge: string; tip: string; total: string };

async function lockOrder(tx: Tx, ctx: RequestContext, orderId: string): Promise<Locked> {
  const res = await tx.execute<Locked>(sql`
    select id, type, table_id as "tableId", status::text as status, order_no as "orderNo", kot_count as "kotCount", subtotal::text, discount::text, packing_charge::text as "packingCharge", tip::text, total::text
    from orders where id = ${orderId} and outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId}
      and ${orderTypeScope(ctx, sql`type`)} for update`);
  const row = res.rows[0];
  if (!row) throw new ServiceError("Order not found in this sub-outlet.");
  return row;
}

function assertRunning(order: Locked) {
  if (order.status === "SETTLED") throw new ServiceError(`Order #${order.orderNo} is already settled.`);
  if (order.status === "CANCELLED") throw new ServiceError(`Order #${order.orderNo} was cancelled.`);
}

/**
 * Totals always come from the lines. A discount can never exceed the subtotal; tax is each line's
 * percent on its discounted amount; the bill is then rounded to the nearest rupee.
 */
async function recompute(tx: Tx, orderId: string) {
  await tx.execute<Record<string, unknown>>(sql`
    update orders o set subtotal = b.subtotal, discount = b.discount, tax = b.tax,
      round_off = round(b.subtotal - b.discount + o.packing_charge + b.tax) - (b.subtotal - b.discount + o.packing_charge + b.tax),
      total = round(b.subtotal - b.discount + o.packing_charge + b.tax)
    from (
      select s.subtotal, least(o2.discount, s.subtotal) as discount,
        case when s.subtotal > 0 then round(s.tax_before_discount * (1 - least(o2.discount, s.subtotal) / s.subtotal), 2) else 0 end as tax
      from orders o2, (select coalesce(sum(round(price * qty, 2)), 0) as subtotal, coalesce(sum(price * qty * tax_percent / 100), 0) as tax_before_discount from order_items where order_id = ${orderId} and not cancelled) s
      where o2.id = ${orderId}
    ) b
    where o.id = ${orderId}`);
}

/** A printed bill that changes goes back to "running": the bill must be printed again. Needs the edit permission. */
async function reopenIfBilled(tx: Tx, ctx: RequestContext, order: Locked) {
  if (order.status !== "BILLED") return;
  authorizeBilling(ctx, "bill:edit");
  await tx.update(orders).set({ status: "OPEN", billedAt: null, billedBy: null }).where(eq(orders.id, order.id));
  await audit(tx, ctx, "order.reopened", order.id, { before: { status: "BILLED" }, after: { status: "OPEN" } });
}

/** Existing orders keep their general order-taking access and also accept their own type grant. */
function authorizeExistingOrder(ctx: RequestContext, order: Locked) {
  authorizeBilling(ctx, canBill(ctx, "order:take") ? "order:take" : ORDER_TYPE_PERMISSION[order.type]);
}

/**
 * Sends new items to the kitchen as one KOT. Without `orderId` it opens the order first:
 * dine-in on a free table, or a takeaway/delivery order.
 */
export async function sendKot(ctx: RequestContext, input: KotInput) {
  assertCanBill(ctx);
  return withOutlet(ctx, (tx) => sendKotInTransaction(tx, ctx, input));
}

/** Shares the approval transaction so a guest request can create at most one KOT. */
export async function sendKotInTransaction(tx: Tx, ctx: RequestContext, input: KotInput, reviewedItems?: readonly DineInRequestLine[]) {
  return addOrderItems(tx, ctx, input, true, reviewedItems);
}

export async function billOrderItems(ctx: RequestContext, input: BillItemsInput) {
  authorizeBilling(ctx, "bill:generate");
  return withOutlet(ctx, async (tx) => {
    const { orderId, orderNo } = await addOrderItems(tx, ctx, input, false);
    if (input.discount !== undefined) await applyOrderDiscount(tx, ctx, orderId, input.discount);
    await generateBillInTransaction(tx, ctx, orderId);
    return { orderId, orderNo };
  });
}

async function addOrderItems(tx: Tx, ctx: RequestContext, input: KotInput, sendToKitchen: boolean, reviewedItems?: readonly DineInRequestLine[]) {
  const locationSettings = await assertBillingLocation(tx, ctx);
  if (!locationSettings.dineInEnabled && input.type === "DINE_IN") throw new ServiceError("Dine-in is turned off for this sub-outlet.");
  if (sendToKitchen !== locationSettings.dineInEnabled) {
    throw new ServiceError(sendToKitchen ? "Kitchen order tickets are turned off for this sub-outlet." : "Send items to the kitchen before billing.");
  }
  if (!input.orderId) {
    if (input.type === "TAKEAWAY" && !locationSettings.pickupEnabled) throw new ServiceError("Pickup is turned off for this sub-outlet.");
    if (input.type === "DELIVERY" && !locationSettings.deliveryEnabled) throw new ServiceError("Delivery is turned off for this sub-outlet.");
    authorizeBilling(ctx, ORDER_TYPE_PERMISSION[input.type]);
  }
  const ids = [...new Set(input.items.map((i) => i.menuItemId))];
  const menu = (await tx.execute<{ id: string; name: string; price: string | null; taxPercent: string; details: MenuDetails }>(sql`
    select id, name, price::text, tax_percent::text as "taxPercent", details from menu_items
    where outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId} and active and id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`)).rows;
  const byId = new Map(menu.map((m) => [m.id, m]));
  let order: Locked;
  if (input.orderId) {
    order = await lockOrder(tx, ctx, input.orderId);
    if (!locationSettings.dineInEnabled && order.type === "DINE_IN") throw new ServiceError("Dine-in is turned off for this sub-outlet.");
    authorizeExistingOrder(ctx, order);
    assertRunning(order);
    await reopenIfBilled(tx, ctx, order);
  } else {
    const packingCharge = input.packingCharge ?? "0";
    const tip = input.tip ?? "0";
    if (Number(tip) > 0) authorizeBilling(ctx, "bill:settle");
    let tableId: string | null = null;
    if (input.type === "DINE_IN") {
      if (!input.tableId) throw new ServiceError("Choose a table for a dine-in order.");
      const table = (await tx.execute<{ id: string; name: string }>(sql`select id, name from dining_tables where id = ${input.tableId} and sub_outlet_id = ${ctx.subOutletId} and active for update`)).rows[0];
      if (!table) throw new ServiceError("That table is not available here.");
      const busy = await tx.execute<Record<string, unknown>>(sql`select 1 from orders where table_id = ${table.id} and status in ('OPEN', 'BILLED') limit 1`);
      if (busy.rows[0]) throw new ServiceError(`Table ${table.name} already has a running order. Open it from the tables screen.`);
      tableId = table.id;
    }
    // One at a time per sub-outlet and day, so two phones never get the same order number.
    await tx.execute<Record<string, unknown>>(sql`select pg_advisory_xact_lock(hashtext(${`order-no:${ctx.subOutletId}`}))`);
    const created = await tx.execute<{ id: string; orderNo: number }>(sql`
      insert into orders (outlet_id, sub_outlet_id, business_date, order_no, type, table_id, customer_name, customer_phone, persons, note, packing_charge, tip, created_by)
      select ${ctx.outletId}, ${ctx.subOutletId}, ${today}, coalesce(max(order_no), 0) + 1, ${input.type}::order_type, ${tableId}, ${input.customerName ?? null}, ${input.customerPhone ?? null}, ${input.persons ?? null}, ${input.orderNote ?? null}, ${packingCharge}, ${tip}, ${ctx.userId}
      from orders where sub_outlet_id = ${ctx.subOutletId} and business_date = ${today}
      returning id, order_no as "orderNo"`);
    order = { id: created.rows[0].id, type: input.type, orderNo: created.rows[0].orderNo, status: "OPEN", kotCount: 0, subtotal: "0", discount: "0", packingCharge, tip, total: "0" };
    if (Number(packingCharge) > 0) await audit(tx, ctx, "order.packing_charge", order.id, { before: { packingCharge: "0" }, after: { packingCharge } });
    if (Number(tip) > 0) await audit(tx, ctx, "order.tip", order.id, { before: { tip: "0" }, after: { tip } });
  }

  const { rows: [location] } = await tx.execute<{ type: OrderType; area: string | null }>(sql`
    select o.type::text as type, t.area
    from orders o left join dining_tables t on t.id = o.table_id where o.id = ${order.id}`);
  const area = location.type === "DINE_IN" ? (location.area ? menuAreaKey(location.area) : undefined) : location.type.toLowerCase();
  const kotNo = sendToKitchen ? order.kotCount + 1 : 0;
  const added = await tx.insert(orderItems).values(input.items.map((line, index) => {
    const item = byId.get(line.menuItemId);
    if (!item) throw new ServiceError("An item is no longer on the menu. Refresh and try again.");
    const option = menuOptions(item, area).find((choice) => choice.id === line.variantId);
    if (!option) throw new ServiceError(`${item.name} is unavailable for this order. Refresh the menu and choose an available option.`);
    const reviewed = reviewedItems?.[index];
    if (reviewed && (reviewed.name !== option.name || Number(reviewed.price) !== Number(option.price))) {
      throw new ServiceError(`${item.name} changed after the guest sent the request. Reject it and ask them to refresh the menu.`);
    }
    return { outletId: ctx.outletId, orderId: order.id, menuItemId: item.id, name: option.name, price: option.price, taxPercent: item.taxPercent, qty: line.qty, note: line.note ?? null, kotNo, createdBy: ctx.userId };
  })).returning({ name: orderItems.name, qty: orderItems.qty });
  if (sendToKitchen) await tx.update(orders).set({ kotCount: kotNo }).where(eq(orders.id, order.id));
  await recompute(tx, order.id);
  await audit(tx, ctx, sendToKitchen ? "order.kot_sent" : "order.items_billed", order.id, {
    after: { ...(sendToKitchen && { kotNo }), items: added.map((item) => `${item.qty} × ${item.name}`).join(", ") },
  });
  return { orderId: order.id, orderNo: order.orderNo, kotNo };
}

/** Changes the quantity of a line already sent to the kitchen; 0 removes it from the bill (it stays on record). */
/** Customer, number of persons and the order note can be filled in or corrected while the order is running. */
export async function updateOrderDetails(ctx: RequestContext, orderId: string, input: OrderDetailsInput) {
  assertCanBill(ctx);
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    authorizeExistingOrder(ctx, order);
    assertRunning(order);
    const [before] = await tx.select({ customerName: orders.customerName, customerPhone: orders.customerPhone, persons: orders.persons, note: orders.note }).from(orders).where(eq(orders.id, order.id));
    const next = { customerName: input.customerName ?? null, customerPhone: input.customerPhone ?? null, persons: input.persons ?? null, note: input.note ?? null };
    const labels = { customerName: "Customer name", customerPhone: "Customer phone", persons: "Guest count", note: "Order note" } as const;
    const changed = (Object.keys(labels) as (keyof typeof labels)[]).filter((key) => before[key] !== next[key]);
    if (changed.length) {
      await tx.update(orders).set(next).where(eq(orders.id, order.id));
      await audit(tx, ctx, "order.details_updated", order.id, { after: { changedFields: changed.map((key) => labels[key]).join(", ") } });
    }
    return { orderNo: order.orderNo };
  });
}

/** Moves a running dine-in order to another free table: the guests changed seats, the order stays the same. */
export async function shiftTable(ctx: RequestContext, orderId: string, tableId: string) {
  authorizeBilling(ctx, "order:take");
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    assertRunning(order);
    const current = (await tx.execute<{ tableId: string | null; name: string | null }>(sql`select o.table_id as "tableId", t.name from orders o left join dining_tables t on t.id = o.table_id where o.id = ${order.id}`)).rows[0];
    if (!current?.tableId) throw new ServiceError("Only a dine-in order can be moved to another table.");
    if (current.tableId === tableId) return { orderNo: order.orderNo, tableName: current.name ?? "" };
    const table = (await tx.execute<{ id: string; name: string }>(sql`select id, name from dining_tables where id = ${tableId} and sub_outlet_id = ${ctx.subOutletId} and active for update`)).rows[0];
    if (!table) throw new ServiceError("That table is not available here.");
    const busy = await tx.execute<Record<string, unknown>>(sql`select 1 from orders where table_id = ${table.id} and status in ('OPEN', 'BILLED') limit 1`);
    if (busy.rows[0]) throw new ServiceError(`Table ${table.name} already has a running order.`);
    await tx.update(orders).set({ tableId: table.id }).where(eq(orders.id, order.id));
    const ordering: DineInOrdering = {
      version: 2, orderId: order.id, nonce: randomUUID(), expiresAt: 0, pending: null, submittedIds: [],
    };
    await tx.update(diningTables)
      .set({ dineInOrdering: sql`case when ${diningTables.id} = ${table.id} then ${JSON.stringify(ordering)}::jsonb else null end` })
      .where(inArray(diningTables.id, [current.tableId, table.id]));
    await audit(tx, ctx, "order.table_shifted", order.id, { before: { table: current.name }, after: { table: table.name } });
    return { orderNo: order.orderNo, tableName: table.name };
  });
}

export async function changeOrderItem(ctx: RequestContext, orderId: string, itemId: string, qty: number) {
  authorizeBilling(ctx, "bill:edit");
  if (!Number.isFinite(qty) || qty < 0 || qty > 999 || Math.abs(qty * 1000 - Math.round(qty * 1000)) > 1e-6) throw new ServiceError("Enter a quantity from 0 to 999, with at most 3 decimals.");
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    assertRunning(order);
    const line = (await tx.execute<{ id: string; name: string; qty: number; cancelled: boolean }>(sql`select id, name, qty::float8 as qty, cancelled from order_items where id = ${itemId} and order_id = ${orderId} for update`)).rows[0];
    if (!line || line.cancelled) throw new ServiceError("That item is not on this order any more.");
    await reopenIfBilled(tx, ctx, order);
    if (qty === 0) await tx.update(orderItems).set({ cancelled: true }).where(eq(orderItems.id, itemId));
    else await tx.update(orderItems).set({ qty }).where(eq(orderItems.id, itemId));
    await recompute(tx, orderId);
    await audit(tx, ctx, qty === 0 ? "order.item_removed" : "order.item_changed", orderId, { before: { item: line.name, qty: line.qty }, after: { item: line.name, qty } });
    return line.name;
  });
}

export async function setOrderDiscount(ctx: RequestContext, orderId: string, discount: string) {
  authorizeBilling(ctx, "bill:discount");
  return withOutlet(ctx, (tx) => applyOrderDiscount(tx, ctx, orderId, discount));
}

async function applyOrderDiscount(tx: Tx, ctx: RequestContext, orderId: string, discount: string) {
  authorizeBilling(ctx, "bill:discount");
  const order = await lockOrder(tx, ctx, orderId);
  assertRunning(order);
  if (Number(discount) > Number(order.subtotal)) throw new ServiceError("The discount can't be more than the bill amount.");
  if (Number(discount) !== Number(order.discount)) await reopenIfBilled(tx, ctx, order);
  await tx.update(orders).set({ discount }).where(eq(orders.id, orderId));
  await recompute(tx, orderId);
  await audit(tx, ctx, "order.discount", orderId, { before: { discount: order.discount }, after: { discount } });
}

/** A flat charge for packing, added to the bill before tax rounding. */
export async function setOrderPackingCharge(ctx: RequestContext, orderId: string, packingCharge: string) {
  assertCanBill(ctx);
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    authorizeExistingOrder(ctx, order);
    assertRunning(order);
    if (Number(packingCharge) !== Number(order.packingCharge)) await reopenIfBilled(tx, ctx, order);
    await tx.update(orders).set({ packingCharge }).where(eq(orders.id, orderId));
    await recompute(tx, orderId);
    await audit(tx, ctx, "order.packing_charge", orderId, { before: { packingCharge: order.packingCharge }, after: { packingCharge } });
  });
}

/** A tip is collected with the payment, on top of the bill. It never counts as sales. */
export async function setOrderTip(ctx: RequestContext, orderId: string, tip: string) {
  authorizeBilling(ctx, "bill:settle");
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    assertRunning(order);
    await tx.update(orders).set({ tip }).where(eq(orders.id, orderId));
    await audit(tx, ctx, "order.tip", orderId, { before: { tip: order.tip }, after: { tip } });
  });
}

/** Marks the bill as printed: the table shows as waiting for payment. */
export async function generateBill(ctx: RequestContext, orderId: string) {
  authorizeBilling(ctx, "bill:generate");
  return withOutlet(ctx, (tx) => generateBillInTransaction(tx, ctx, orderId));
}

async function generateBillInTransaction(tx: Tx, ctx: RequestContext, orderId: string) {
  const order = await lockOrder(tx, ctx, orderId);
  assertRunning(order);
  const lines = await tx.execute<Record<string, unknown>>(sql`select 1 from order_items where order_id = ${orderId} and not cancelled limit 1`);
  if (!lines.rows[0]) throw new ServiceError("There is nothing on this order to bill.");
  if (order.status === "OPEN") {
    await tx.update(orders).set({ status: "BILLED", billedBy: ctx.userId, billedAt: new Date() }).where(eq(orders.id, orderId));
    await audit(tx, ctx, "order.bill_generated", orderId, {});
  } else {
    await audit(tx, ctx, "order.bill_print_requested", orderId, {});
  }
  if (order.tableId) {
    // Retain requests already awaiting review while closing the guest ordering window.
    await tx.update(diningTables)
      .set({ dineInOrdering: sql`coalesce(${diningTables.dineInOrdering}, '{"pending":null,"submittedIds":[]}'::jsonb)
        || ${JSON.stringify({ version: 2, orderId: order.id, nonce: randomUUID(), expiresAt: 0 })}::jsonb` })
      .where(eq(diningTables.id, order.tableId));
  }
  return order.orderNo;
}

/** Takes payment and closes the bill. The four amounts must add up to the bill plus any tip, exactly: never more, never less. */
export async function settleOrder(ctx: RequestContext, orderId: string, pay: SettleInput) {
  authorizeBilling(ctx, "bill:settle");
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    assertRunning(order);
    const lines = await tx.execute<Record<string, unknown>>(sql`select 1 from order_items where order_id = ${orderId} and not cancelled limit 1`);
    if (!lines.rows[0]) throw new ServiceError("There is nothing on this order to settle. Cancel it instead.");
    const tip = pay.tip ?? order.tip;
    const paid = (await tx.execute<{ paid: string; ok: boolean }>(sql`
      select (${pay.cash}::numeric + ${pay.upi}::numeric + ${pay.card}::numeric + ${pay.other}::numeric)::text as paid,
        (${pay.cash}::numeric + ${pay.upi}::numeric + ${pay.card}::numeric + ${pay.other}::numeric) = ${order.total}::numeric + ${tip}::numeric as ok`)).rows[0];
    const due = Number(order.total) + Number(tip);
    if (!paid.ok) throw new ServiceError(`Payments add up to ₹${Number(paid.paid).toFixed(2)} but the amount to settle is ₹${due.toFixed(2)}${Number(tip) > 0 ? ` (bill ₹${Number(order.total).toFixed(2)} + tip ₹${Number(tip).toFixed(2)})` : ""}.`);
    const now = new Date();
    await postOrderStockUsage(tx, ctx, orderId, todayIST());
    await tx.update(orders).set({
      status: "SETTLED", tip, cash: pay.cash, upi: pay.upi, card: pay.card, other: pay.other, settledBy: ctx.userId, settledAt: now,
      ...(order.status === "OPEN" ? { billedBy: ctx.userId, billedAt: now } : {}),
    }).where(eq(orders.id, orderId));
    if (order.tableId) await tx.update(diningTables).set({ dineInOrdering: null }).where(eq(diningTables.id, order.tableId));
    await audit(tx, ctx, "order.settled", orderId, { after: { total: order.total, ...pay, tip } });
    return order.orderNo;
  });
}

export async function cancelOrder(ctx: RequestContext, orderId: string, reason: string) {
  authorizeBilling(ctx, "bill:cancel");
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    assertRunning(order);
    await tx.update(orders).set({ status: "CANCELLED", cancelReason: reason, cancelledBy: ctx.userId, cancelledAt: new Date() }).where(eq(orders.id, orderId));
    if (order.tableId) await tx.update(diningTables).set({ dineInOrdering: null }).where(eq(diningTables.id, order.tableId));
    await audit(tx, ctx, "order.cancelled", orderId, { before: { status: order.status, total: order.total }, reason });
    return order.orderNo;
  });
}

/**
 * Corrects a settled bill: the discount and the payment modes only, never the items.
 * The new payments must again add up to the bill plus its tip.
 */
export async function editSettledBill(ctx: RequestContext, orderId: string, input: BillEditInput) {
  authorizeBilling(ctx, "bill:edit");
  return withOutlet(ctx, async (tx) => {
    const order = await lockOrder(tx, ctx, orderId);
    if (order.status !== "SETTLED") throw new ServiceError(`Order #${order.orderNo} is not settled yet. Open it to change it.`);
    const before = (await tx.execute<Record<string, string>>(sql`select discount::text, total::text, cash::text, upi::text, card::text, other::text from orders where id = ${orderId}`)).rows[0];
    if (Number(input.discount) !== Number(order.discount)) {
      authorizeBilling(ctx, "bill:discount");
      if (Number(input.discount) > Number(order.subtotal)) throw new ServiceError("The discount can't be more than the bill amount.");
      await tx.update(orders).set({ discount: input.discount }).where(eq(orders.id, orderId));
      await recompute(tx, orderId);
    }
    const check = (await tx.execute<{ total: string; paid: string; ok: boolean }>(sql`
      select total::text, (${input.cash}::numeric + ${input.upi}::numeric + ${input.card}::numeric + ${input.other}::numeric)::text as paid,
        (${input.cash}::numeric + ${input.upi}::numeric + ${input.card}::numeric + ${input.other}::numeric) = total + tip as ok
      from orders where id = ${orderId}`)).rows[0];
    const due = Number(check.total) + Number(order.tip);
    if (!check.ok) throw new ServiceError(`Payments add up to ₹${Number(check.paid).toFixed(2)} but the bill is now ₹${due.toFixed(2)}${Number(order.tip) > 0 ? ` (including tip ₹${Number(order.tip).toFixed(2)})` : ""}.`);
    await tx.update(orders).set({ cash: input.cash, upi: input.upi, card: input.card, other: input.other }).where(eq(orders.id, orderId));
    await audit(tx, ctx, "order.settled_edit", orderId, { before, after: { ...input, total: check.total } });
    return order.orderNo;
  });
}

/* Orders screen ------------------------------------------------------------------ */

/**
 * One page of the Orders screen. Only orders whose bill was printed are listed (printed, paid or
 * cancelled); a running order with no bill yet stays on the tables. Without a date range it covers
 * the last three business days.
 */
export async function searchOrders(ctx: RequestContext, f: OrderSearchInput): Promise<Page<OrderRow>> {
  if (!canBill(ctx, "bill:reports")) throw new ServiceError("You do not have permission to view the orders list.");
  return withOutlet(ctx, async (tx) => {
    const where = [sql`o.outlet_id = ${ctx.outletId}`, sql`o.sub_outlet_id = ${ctx.subOutletId}`, sql`o.status <> 'OPEN'`];
    where.push(orderTypeScope(ctx, sql`o.type`));
    if (f.from) where.push(sql`o.created_at >= (${f.from}::timestamp at time zone 'Asia/Kolkata')`);
    if (f.to) where.push(sql`o.created_at < (${f.to}::timestamp at time zone 'Asia/Kolkata') + interval '1 minute'`);
    if (!f.from && !f.to) where.push(sql`o.business_date >= ${today} - 2`);
    if (f.billNo) where.push(sql`o.order_no = ${f.billNo}`);
    if (f.table) where.push(sql`t.name ilike ${`%${f.table}%`}`);
    if (f.customerName) where.push(sql`o.customer_name ilike ${`%${f.customerName}%`}`);
    if (f.mobile) where.push(sql`o.customer_phone ilike ${`%${f.mobile}%`}`);
    if (f.status !== "all") where.push(sql`o.status::text = ${f.status}`);
    if (f.type !== "all") where.push(sql`o.type::text = ${f.type}`);
    const modes = sql`((o.cash > 0)::int + (o.upi > 0)::int + (o.card > 0)::int + (o.other > 0)::int)`;
    if (f.payment === "part") where.push(sql`o.status = 'SETTLED' and ${modes} > 1`);
    else if (f.payment !== "all") where.push(sql`o.status = 'SETTLED' and ${modes} = 1 and ${{ cash: sql`o.cash`, upi: sql`o.upi`, card: sql`o.card`, other: sql`o.other` }[f.payment]} > 0`);
    if (f.total) where.push(sql`o.total ${{ eq: sql`=`, gt: sql`>`, lt: sql`<` }[f.totalOp]} ${f.total}::numeric`);
    const order = {
      latest: sql`o.created_at desc`, oldest: sql`o.created_at`,
      billHigh: sql`o.order_no desc, o.created_at desc`, billLow: sql`o.order_no, o.created_at desc`,
      totalHigh: sql`o.total desc, o.created_at desc`, totalLow: sql`o.total, o.created_at desc`,
    }[f.sort];
    const from = sql`from orders o left join dining_tables t on t.id = o.table_id where ${sql.join(where, sql` and `)}`;
    const total = (await tx.execute<{ n: number }>(sql`select count(*)::int as n ${from}`)).rows[0].n;
    // A page past the end (after a cancel or a narrower search) falls back to the last one.
    const page = Math.min(f.page, Math.max(1, Math.ceil(total / f.size)));
    const rows = (await tx.execute<OrderRow>(sql`
      select o.id, o.order_no as "orderNo", o.type::text as type, o.status::text as status, t.name as "tableName", t.area,
        o.customer_name as "customerName", o.customer_phone as "customerPhone", o.subtotal::text,
        o.tax::text, o.discount::text, o.total::text, o.cash::text, o.upi::text, o.card::text, o.other::text,
        to_char(o.created_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS') as "createdAt"
      ${from} order by ${order} limit ${f.size} offset ${(page - 1) * f.size}`)).rows;
    return pageOf(rows, total, page, f.size);
  });
}

const LOG_TITLES: Record<string, [string, OrderLog["tone"]]> = {
  "order.settled": ["Bill settled", "status"],
  "order.kot_sent": ["KOT sent", "status"],
  "order.items_billed": ["Items added to bill", "status"],
  "order.details_updated": ["Order details changed", "edited"],
  "order.bill_generated": ["Bill generated", "status"],
  "order.bill_print_requested": ["Bill print requested", "status"],
  "order.item_changed": ["Order quantity changed", "edited"],
  "order.item_removed": ["Item removed from order", "deleted"],
  "order.settled_edit": ["Paid bill edited", "edited"],
  "order.cancelled": ["Bill cancelled", "deleted"],
  "order.discount": ["Discount changed", "edited"],
  "order.packing_charge": ["Packing charge changed", "edited"],
  "order.tip": ["Tip changed", "edited"],
  "order.reopened": ["Printed bill reopened", "status"],
  "order.table_shifted": ["Table shifted", "edited"],
};
const LOG_FIELDS: Record<string, [string, "money" | "text"]> = {
  changedFields: ["Fields changed", "text"], kotNo: ["KOT number", "text"], items: ["Items", "text"], item: ["Item", "text"], qty: ["Quantity", "text"],
  discount: ["Discount", "money"], total: ["Grand total", "money"], tip: ["Tip", "money"], packingCharge: ["Packing charge", "money"],
  cash: ["Cash", "money"], upi: ["UPI", "money"], card: ["Card", "money"], other: ["Other", "money"], status: ["Status", "text"], table: ["Table", "text"],
};

/** Before/after values of one log entry as readable lines. Only what changed is listed; amounts that stay zero are left out. */
function logChanges(before: unknown, after: unknown): OrderLog["changes"] {
  const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === "object" ? after : {}) as Record<string, unknown>;
  const isMoney = (key: string) => LOG_FIELDS[key]?.[1] === "money";
  const show = (key: string, v: unknown) => (isMoney(key) ? `₹${Number(v).toFixed(2)}` : String(v));
  const out: OrderLog["changes"] = [];
  for (const key of new Set([...Object.keys(b), ...Object.keys(a)])) {
    const label = LOG_FIELDS[key]?.[0] ?? key;
    const hasB = b[key] != null, hasA = a[key] != null;
    if (hasB && hasA) {
      const same = isMoney(key) ? Number(b[key]) === Number(a[key]) : b[key] === a[key];
      if (!same) out.push({ label, from: show(key, b[key]), to: show(key, a[key]) });
    } else if (hasA || hasB) {
      const v = hasA ? a[key] : b[key];
      if (typeof v === "object" || (isMoney(key) && Number(v) === 0)) continue;
      out.push(hasA ? { label, to: show(key, v) } : { label, from: show(key, v) });
    }
  }
  return out;
}

/** The history of one order, newest first: when it was opened and printed, and every change made to the bill since. */
export async function getOrderLogs(ctx: RequestContext, orderId: string): Promise<OrderLog[]> {
  if (!canBill(ctx, "bill:reports")) throw new ServiceError("You do not have permission to view order logs.");
  return withOutlet(ctx, async (tx) => {
    const o = (await tx.execute<{ createdAt: string; createdBy: string; billedAt: string | null; billedBy: string | null; tableName: string | null }>(sql`
      select o.created_at::text as "createdAt", cu.name as "createdBy", o.billed_at::text as "billedAt", bu.name as "billedBy", t.name as "tableName"
      from orders o join users cu on cu.id = o.created_by left join users bu on bu.id = o.billed_by left join dining_tables t on t.id = o.table_id
      where o.id = ${orderId} and o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId}
      and ${orderTypeScope(ctx, sql`o.type`)} limit 1`)).rows[0];
    if (!o) throw new ServiceError("Order not found in this sub-outlet.");
    const rows = (await tx.execute<{ id: string; at: string; actor: string; action: string; reason: string | null; before: unknown; after: unknown }>(sql`
      select a.id, a.created_at::text as at, u.name as actor, a.action, a.reason, a.before, a.after
      from audit_log a join users u on u.id = a.actor_id
      where a.outlet_id = ${ctx.outletId} and a.entity_type = 'order' and a.entity_id = ${orderId}
      order by a.created_at desc, a.id desc`)).rows;
    const logs: OrderLog[] = rows.map((r) => {
      const [title, tone] = LOG_TITLES[r.action] ?? [r.action, "edited"];
      return { id: r.id, at: r.at, actor: r.actor, title, tone, reason: r.reason, changes: logChanges(r.before, r.after) };
    });
    // Older bills carry their first billing event on the order itself.
    if (o.billedAt && !rows.some((r) => r.action === "order.bill_generated")) {
      logs.push({ id: "billed", at: o.billedAt, actor: o.billedBy ?? "—", title: "Bill generated", tone: "status", reason: null, changes: [] });
    }
    logs.push({ id: "opened", at: o.createdAt, actor: o.createdBy, title: "Order opened", tone: "created", reason: null, changes: o.tableName ? [{ label: "Table", to: o.tableName }] : [] });
    return logs.sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime());
  });
}

/* Sales by business date --------------------------------------------------------- */

function readSalesBills(tx: Tx, ctx: RequestContext, range: SalesDateRange, details: true): Promise<DashboardOrderRow[]>;
function readSalesBills(tx: Tx, ctx: RequestContext, range: SalesDateRange, details?: false): Promise<BillRow[]>;
async function readSalesBills(tx: Tx, ctx: RequestContext, range: SalesDateRange, details = false) {
  return (await tx.execute<BillRow>(sql`
      select o.id, o.order_no as "orderNo", o.business_date::text as "businessDate",
        o.type::text as type, o.status::text as status, t.name as "tableName", o.customer_name as "customerName",
        (select coalesce(sum(qty), 0)::int from order_items oi where oi.order_id = o.id and not oi.cancelled) as items,
        o.subtotal::text, o.discount::text, o.total::text, o.cash::text, o.upi::text, o.card::text, o.other::text,
        to_char(o.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
        to_char(o.settled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "settledAt",
        u.name as "createdByName"
        ${details ? sql`, o.tax::text, coalesce((
          select jsonb_agg(jsonb_build_object('name', oi.name, 'qty', oi.qty::text) order by oi.kot_no, oi.created_at, oi.id)
          from order_items oi where oi.order_id = o.id and not oi.cancelled
        ), '[]'::jsonb) as lines` : sql``}
      from orders o join users u on u.id = o.created_by left join dining_tables t on t.id = o.table_id
      where o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId}
        and o.business_date between ${range.from}::date and ${range.to}::date
      order by o.business_date desc, o.order_no desc`)).rows;
}

export async function listDashboardOrders(ctx: RequestContext, range: SalesDateRange) {
  authorizeRead(ctx, "sale:read");
  return withOutlet(ctx, (tx) => readSalesBills(tx, ctx, range, true));
}

export async function getSalesSummary(ctx: RequestContext, range: SalesDateRange): Promise<SalesSummary> {
  authorizeRead(ctx, "sale:read");
  return withOutlet(ctx, async (tx) => {
    const bills = await readSalesBills(tx, ctx, range);
    const settled = bills.filter((b) => b.status === "SETTLED");
    const sum = (key: "total" | "discount" | "cash" | "upi" | "card" | "other") => settled.reduce((s, b) => s + Math.round(Number(b[key]) * 100), 0) / 100;
    return {
      range,
      bills,
      settled: settled.length,
      running: bills.filter((b) => b.status === "OPEN" || b.status === "BILLED").length,
      cancelled: bills.filter((b) => b.status === "CANCELLED").length,
      sales: sum("total").toFixed(2), discount: sum("discount").toFixed(2),
      cash: sum("cash").toFixed(2), upi: sum("upi").toFixed(2), card: sum("card").toFixed(2), other: sum("other").toFixed(2),
    };
  });
}

/* Counter tools ------------------------------------------------------------------ */

/** Finds a bill by its number: today's first, otherwise the latest bill that had that number. */
export async function findOrderByNo(ctx: RequestContext, orderNo: number) {
  assertCanBill(ctx);
  if (!Number.isInteger(orderNo) || orderNo < 1) return null;
  return withOutlet(ctx, async (tx) => (await tx.execute<{ id: string }>(sql`
    select id from orders where outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId} and order_no = ${orderNo}
    and ${orderTypeScope(ctx, sql`type`)}
    order by business_date desc limit 1`)).rows[0]?.id ?? null);
}

/** Running orders with what is on them, oldest first: the live view for the counter and kitchen. */
export async function getLiveOrders(ctx: RequestContext): Promise<LiveOrder[]> {
  assertCanBill(ctx);
  return withOutlet(ctx, async (tx) => (await tx.execute<LiveOrder>(sql`
    select o.id, o.order_no as "orderNo", o.type::text as type, o.status::text as status, t.name as "tableName", o.customer_name as "customerName",
      floor(extract(epoch from now() - o.created_at) / 60)::int as minutes, o.total::text, u.name as "takenBy",
      coalesce((select json_agg(json_build_object('name', oi.name, 'qty', oi.qty, 'kotNo', oi.kot_no, 'note', oi.note) order by oi.kot_no, oi.created_at)
        from order_items oi where oi.order_id = o.id and not oi.cancelled), '[]'::json) as lines
    from orders o join users u on u.id = o.created_by left join dining_tables t on t.id = o.table_id
    where o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId} and o.status in ('OPEN', 'BILLED')
    and ${orderTypeScope(ctx, sql`o.type`)}
    order by o.created_at`)).rows);
}

/** Item, category, staff and order-type summaries of one business day's settled bills (before bill-level discounts for items and categories). */
export async function getDayReports(ctx: RequestContext, date?: string): Promise<DayReports> {
  // Reports are for the manager and owner only, whatever billing permissions a biller or waiter holds.
  if (ctx.role !== "OWNER" && ctx.role !== "MANAGER" && !ctx.isPlatformAdmin) throw new ServiceError("Only the manager or owner can view reports.");
  return withOutlet(ctx, async (tx) => {
    const day = date ? sql`${date}::date` : today;
    const settled = sql`o.outlet_id = ${ctx.outletId} and o.sub_outlet_id = ${ctx.subOutletId} and o.business_date = ${day} and o.status = 'SETTLED'`;
    const items = (await tx.execute<ReportRow & { category: string }>(sql`
      select oi.name, coalesce(c.name, 'Uncategorised') as category, sum(oi.qty)::float8 as qty, sum(round(oi.price * oi.qty, 2))::text as amount
      from order_items oi join orders o on o.id = oi.order_id left join menu_items mi on mi.id = oi.menu_item_id left join menu_categories c on c.id = mi.category_id
      where ${settled} and not oi.cancelled group by oi.name, coalesce(c.name, 'Uncategorised') order by sum(round(oi.price * oi.qty, 2)) desc, oi.name`)).rows;
    const staff = (await tx.execute<{ name: string; orders: number; amount: string }>(sql`
      select u.name, count(*)::int as orders, sum(o.total)::text as amount from orders o join users u on u.id = o.created_by
      where ${settled} group by u.name order by sum(o.total) desc`)).rows;
    const types = (await tx.execute<{ type: OrderType; orders: number; amount: string }>(sql`
      select o.type::text as type, count(*)::int as orders, sum(o.total)::text as amount from orders o where ${settled} group by o.type order by sum(o.total) desc`)).rows;
    const dayText = (await tx.execute<{ day: string }>(sql`select ${day}::text as day`)).rows[0].day;
    const byCategory = new Map<string, { qty: number; paise: number }>();
    for (const i of items) {
      const c = byCategory.get(i.category) ?? { qty: 0, paise: 0 };
      byCategory.set(i.category, { qty: c.qty + i.qty, paise: c.paise + Math.round(Number(i.amount) * 100) });
    }
    const categories = [...byCategory].map(([name, c]) => ({ name, qty: Math.round(c.qty * 1000) / 1000, amount: (c.paise / 100).toFixed(2) })).sort((a, b) => Number(b.amount) - Number(a.amount));
    return { date: dayText, items, categories, staff, types };
  });
}

/** Every menu item of this sub-outlet with whether it can be ordered right now. */
export async function listItemAvailability(ctx: RequestContext): Promise<AvailabilityItem[]> {
  if (!canBill(ctx, "menu:onoff")) throw new ServiceError("You do not have permission to turn menu items on or off.");
  return withOutlet(ctx, async (tx) => (await tx.execute<AvailabilityItem>(sql`
    select mi.id, mi.name, mi.price::text, c.name as category, mi.active from menu_items mi left join menu_categories c on c.id = mi.category_id
    where mi.outlet_id = ${ctx.outletId} and mi.sub_outlet_id = ${ctx.subOutletId} order by lower(coalesce(c.name, 'zzz')), lower(mi.name)`)).rows);
}

export async function setItemAvailability(ctx: RequestContext, menuItemId: string, active: boolean) {
  authorizeBilling(ctx, "menu:onoff");
  return withOutlet(ctx, async (tx) => {
    const row = (await tx.execute<{ name: string; active: boolean }>(sql`select name, active from menu_items where id = ${menuItemId} and outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId} for update`)).rows[0];
    if (!row) throw new ServiceError("Menu item not found in this sub-outlet.");
    await tx.execute<Record<string, unknown>>(sql`update menu_items set active = ${active}, updated_at = now() where id = ${menuItemId}`);
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: active ? "menu_item.activated" : "menu_item.deactivated", entityType: "menu_item", entityId: menuItemId, before: { active: row.active }, after: { active }, adminAction: false });
    return row.name;
  });
}
