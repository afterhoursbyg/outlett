import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { sql, eq } from "drizzle-orm";
import { db } from "@outlett/database";
import { diningTables, type DineInOrdering } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorizeBilling, ServiceError, type RequestContext } from "@outlett/auth/context";
import { DINE_IN_SESSION_MS, isGuestOrderingUnlocked, resolveGuestOrdering, menuAreaKey, menuOptions, type DineInOrderingStatus, type DineInRequest, type MenuDetails } from "@outlett/types/menu";
import { ApiProblem } from "../../../server/errors";
import { assertBillingLocation, sendKotInTransaction } from "./billing";

type GuestTable = { id: string; outletId: string; locationId: string; area: string; ordering: DineInOrdering | null; openOrderId?: string };
type GuestLine = { menuItemId: string; variantId?: string; qty: number };

function signSession(tableId: string, nonce: string) {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("Missing authentication secret for dine-in ordering.");
  return createHmac("sha256", secret).update(JSON.stringify(["dine-in", "session", tableId, nonce, ""])).digest("hex");
}

function matches(expected: string, candidate: string) {
  return expected.length === candidate.length && timingSafeEqual(Buffer.from(expected), Buffer.from(candidate));
}

async function tableForUpdate(tx: Tx, id: string, ctx?: RequestContext) {
  const { rows: [table] } = await tx.execute<GuestTable>(sql`
    select t.id, t.outlet_id as "outletId", t.sub_outlet_id as "locationId", t.area, t.dine_in_ordering as ordering
    from dining_tables t
    join sub_outlets s on s.id = t.sub_outlet_id and s.outlet_id = t.outlet_id
    join outlets o on o.id = t.outlet_id
    where t.id = ${id} and t.active and s.active and not s.outlet_stock
      and s.dine_in_enabled and s.dine_in_qr_enabled and o.status = 'ACTIVE'
      ${ctx ? sql`and t.outlet_id = ${ctx.outletId} and t.sub_outlet_id = ${ctx.subOutletId}` : sql``}
    for update of t`);
  if (!table) return undefined;
  // A settings update may have committed while the table row was locked by another request.
  const { rows: [enabled] } = await tx.execute<{ openOrderId: string | null }>(sql`
    select (select r.id from orders r where r.table_id = ${table.id}
      and r.outlet_id = ${table.outletId} and r.sub_outlet_id = s.id and r.status = 'OPEN') as "openOrderId"
    from sub_outlets s join outlets o on o.id = s.outlet_id
    where s.id = ${table.locationId} and s.active and not s.outlet_stock and s.dine_in_enabled and s.dine_in_qr_enabled and o.status = 'ACTIVE'`);
  return enabled ? { ...table, openOrderId: enabled.openOrderId ?? undefined } : undefined;
}

const save = (tx: Tx, id: string, ordering: DineInOrdering | null) =>
  tx.update(diningTables).set({ dineInOrdering: ordering }).where(eq(diningTables.id, id));

function withGuestTable<T>(id: string, run: (tx: Tx, table: GuestTable, ordering: DineInOrdering) => Promise<T>) {
  return db.transaction(async (tx) => {
    // Only the lookup of this enabled table needs to cross RLS. Guest writes run with its tenant scope.
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const table = await tableForUpdate(tx, id);
    const ordering = table && resolveGuestOrdering(table.ordering, table.openOrderId);
    if (!table || !ordering || !isGuestOrderingUnlocked(ordering)) {
      throw new ApiProblem(401, "Ask a staff member to unlock ordering for this table.");
    }
    await tx.execute(sql`select set_config('app.outlet_ids', ${table.outletId}, true), set_config('app.is_platform_admin', 'false', true)`);
    return run(tx, table, ordering);
  });
}

export function guestOrderingStatus(tableId: string, stored: DineInOrdering | null, openOrderId?: string): DineInOrderingStatus {
  const ordering = resolveGuestOrdering(stored, openOrderId);
  return {
    session: ordering && isGuestOrderingUnlocked(ordering)
      ? { token: signSession(tableId, ordering.nonce), expiresAt: ordering.expiresAt }
      : null,
    awaitingReview: !!stored?.pending,
  };
}

export function submitGuestRequest(id: string, token: string, requestId: string, items: GuestLine[]) {
  return withGuestTable(id, async (tx, table, ordering) => {
    if (!matches(signSession(table.id, ordering.nonce), token)) {
      throw new ApiProblem(401, "Ordering access changed. Refresh the table menu and try again.");
    }
    if (ordering.submittedIds.includes(requestId)) return { outletId: table.outletId };
    if (ordering.pending) throw new ApiProblem(409, "A request is already awaiting staff review.");
    if (ordering.submittedIds.length >= 100) throw new ApiProblem(409, "Ask a staff member to lock and reopen ordering for this table.");
    const ids = [...new Set(items.map((item) => item.menuItemId))];
    const menu = await tx.execute<{ id: string; name: string; price: string | null; details: MenuDetails }>(sql`
      select id, name, price::text, details from menu_items
      where outlet_id = ${table.outletId} and sub_outlet_id = ${table.locationId} and active
        and id in (${sql.join(ids.map((itemId) => sql`${itemId}::uuid`), sql`, `)})`);
    const byId = new Map(menu.rows.map((item) => [item.id, item]));
    const area = menuAreaKey(table.area);
    const pending: DineInRequest = {
      id: requestId,
      items: items.map((line) => {
        const item = byId.get(line.menuItemId);
        const option = item && menuOptions(item, area).find((choice) => choice.id === line.variantId);
        if (!option) throw new ApiProblem(409, "An item is unavailable for this table. Refresh the menu and choose again.");
        return { ...line, name: option.name, price: option.price };
      }),
    };
    await save(tx, table.id, { ...ordering, pending, submittedIds: [...ordering.submittedIds, requestId] });
    return { outletId: table.outletId };
  });
}

export function setGuestOrdering(ctx: RequestContext, id: string, unlock: boolean) {
  authorizeBilling(ctx, "order:take");
  return withOutlet(ctx, async (tx) => {
    const table = await tableForUpdate(tx, id, ctx);
    if (!table) throw new ServiceError("Dine-in QR is unavailable for this table.");
    const current = resolveGuestOrdering(table.ordering, table.openOrderId);
    if (unlock && isGuestOrderingUnlocked(current)) return;
    const pending = table.ordering?.pending ?? null;
    if (!unlock && !pending && !table.openOrderId) {
      await save(tx, id, null);
      return;
    }
    await save(tx, id, {
      version: 2,
      nonce: randomUUID(),
      ...(table.openOrderId && { orderId: table.openOrderId, locked: !unlock }),
      expiresAt: unlock ? Date.now() + DINE_IN_SESSION_MS : 0,
      pending,
      submittedIds: pending ? [pending.id] : [],
    });
  });
}

export function reviewGuestRequest(ctx: RequestContext, id: string, requestId: string, approve: boolean) {
  authorizeBilling(ctx, "order:take");
  return withOutlet(ctx, async (tx) => {
    await assertBillingLocation(tx, ctx);
    const runningOrder = (lock: boolean) => tx.execute<{ id: string; status: string }>(sql`
      select id, status::text from orders where table_id = ${id} and outlet_id = ${ctx.outletId}
        and sub_outlet_id = ${ctx.subOutletId} and status in ('OPEN', 'BILLED')
      ${lock ? sql`for update` : sql``}`).then((result) => result.rows[0]);
    // Settlement and table shifts lock the existing order before touching the table.
    const before = approve ? await runningOrder(true) : undefined;
    const table = await tableForUpdate(tx, id, ctx);
    const ordering = table?.ordering;
    if (!ordering || ordering.pending?.id !== requestId) {
      throw new ServiceError("This request is no longer awaiting review.");
    }
    if (!approve) {
      await save(tx, id, { ...ordering, pending: null });
      return null;
    }
    const current = await runningOrder(false);
    if (before?.id !== current?.id) throw new ServiceError("The table’s order changed. Review this request again.");
    if (current?.status === "BILLED") throw new ServiceError("This table has a printed bill. Review it before sending more items.");
    const result = await sendKotInTransaction(tx, ctx, { type: "DINE_IN", orderId: current?.id, tableId: id, items: ordering.pending.items }, ordering.pending.items);
    await save(tx, id, { ...ordering, pending: null });
    return result;
  });
}
