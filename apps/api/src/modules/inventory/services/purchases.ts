import type { DayLine, LogLine, LogChange, PurchaseLog } from "@outlett/types/purchases";
export type { DayLine, LogLine, LogChange, PurchaseLog } from "@outlett/types/purchases";
import { purchaseSpec } from "@core/lib/purchases-list";
import { randomUUID } from "node:crypto";

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { auditLog, items, memberships, purchaseLines, purchases, subOutlets, units, users } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeReadAny, ServiceError, type RequestContext } from "@outlett/auth/context";
import { likeTerm, pageOf, type ListState } from "@core/lib/list-params";
import { roleLabel } from "@outlett/auth/permissions";
import type { PurchaseDayEditInput, PurchaseInput } from "@outlett/validators/inventory";

import { claimIdempotencyKey, postMovementInTx } from "./stock";
import { issueFromStoreInTx } from "./transfers";

/** "Meena Iyer (Inventory Manager)": a person's name with their role in this outlet. */
const withRole = (name: string, role: string | null) => (role ? `${name} (${roleLabel(role)})` : name);


export async function listPurchaseArchives(ctx: RequestContext) {
  authorizeReadAny(ctx, ["purchase:read", "purchase:post", "stock:read"]);
  return withOutlet(ctx, async (tx) => (await tx.execute<{ id: string; name: string }>(sql`
    select s.id, s.name from sub_outlets s
    where s.outlet_id = ${ctx.outletId} and not s.outlet_stock
      and exists (select 1 from purchases p where p.outlet_id = s.outlet_id and p.sub_outlet_id = s.id and p.status = 'POSTED')
    order by s.name`)).rows);
}

async function requirePurchasingStock(tx: Tx, ctx: RequestContext) {
  const [location] = await tx.select({ id: subOutlets.id }).from(subOutlets)
    .where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.outletStock, true), eq(subOutlets.active, true)));
  if (!location) throw new ServiceError("Purchases can only be posted or edited in Outlet Store.");
}

/** First day of the month `back` months before `today` (YYYY-MM-DD). */
function monthStartBack(today: string, back: number) {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - back);
  return d.toISOString().slice(0, 10);
}

/**
 * One row per purchase day for the current sub-outlet. Search, period filter,
 * sorting and paging all happen in the database, so a sub-outlet with years of
 * purchases only ever loads one page.
 */
export async function listPurchaseDays(ctx: RequestContext, state: ListState<(typeof purchaseSpec.sorts)[number]>, today: string) {
  authorizeReadAny(ctx, ["stock:read", "purchase:post", "supplier:write", "purchase:read", "supplier:read"]);
  return withOutlet(ctx, async (tx) => {
    const period = state.filters.period;
    const range =
      period === "month" ? sql`and p.invoice_date >= ${monthStartBack(today, 0)}::date`
      : period === "last-month" ? sql`and p.invoice_date >= ${monthStartBack(today, 1)}::date and p.invoice_date < ${monthStartBack(today, 0)}::date`
      : period === "90d" ? sql`and p.invoice_date >= (${today}::date - 90)`
      : sql``;
    const search = state.q
      ? sql`and (p.invoice_date::text ilike ${likeTerm(state.q)}
          or exists (select 1 from purchase_lines s join items si on si.id = s.item_id where s.purchase_id = p.id and si.name ilike ${likeTerm(state.q)})
          or exists (select 1 from purchase_lines s join users su on su.id = s.created_by where s.purchase_id = p.id and su.name ilike ${likeTerm(state.q)}))`
      : sql``;
    const where = sql`p.outlet_id = ${ctx.outletId} and p.sub_outlet_id = ${ctx.subOutletId} and p.status = 'POSTED' ${range} ${search}`;
    // A purchase day exists only while it has lines, so every grouped count is over joined lines.
    const total = Number((await tx.execute<{ n: number }>(sql`select count(distinct p.invoice_date)::int as n from purchases p join purchase_lines pl on pl.purchase_id = p.id where ${where}`)).rows[0]?.n ?? 0);
    const size = state.size;
    const page = Math.min(state.page, Math.max(1, Math.ceil(total / size)));
    const dir = state.dir === "asc" ? sql`asc` : sql`desc`;
    const order = state.sort === "total" ? sql`sum(pl.qty * pl.rate) ${dir}, p.invoice_date desc` : state.sort === "items" ? sql`count(distinct pl.item_id) ${dir}, p.invoice_date desc` : sql`p.invoice_date ${dir}`;
    const res = await tx.execute<{ date: string; total: string; items: number; people: { name: string; role: string | null }[] }>(sql`
      select p.invoice_date::text as date,
        coalesce(round(sum(pl.qty * pl.rate), 2), 0)::text as total,
        -- Distinct items: the same item bought on two lines (or two purchases that day) counts once.
        count(distinct pl.item_id)::int as items,
        jsonb_agg(distinct jsonb_build_object('name', u.name, 'role', coalesce(m.role::text, case when u.platform_admin then 'PLATFORM_ADMIN' end))) as people
      from purchases p
      join purchase_lines pl on pl.purchase_id = p.id
      join users u on u.id = pl.created_by
      left join memberships m on m.user_id = u.id and m.outlet_id = p.outlet_id
      where ${where}
      group by p.invoice_date
      order by ${order}
      limit ${size} offset ${(page - 1) * size}`);
    const month = (await tx.execute<{ total: string; days: number }>(sql`
      select coalesce(round(sum(pl.qty * pl.rate), 2), 0)::text as total, count(distinct p.invoice_date)::int as days
      from purchases p join purchase_lines pl on pl.purchase_id = p.id
      where p.outlet_id = ${ctx.outletId} and p.sub_outlet_id = ${ctx.subOutletId} and p.status = 'POSTED' and p.invoice_date >= ${monthStartBack(today, 0)}::date`)).rows[0];
    const rows = res.rows.map((r) => ({ date: r.date, total: r.total, items: r.items, createdBy: r.people.map((x) => withRole(x.name, x.role)).join(", ") }));
    return { page: pageOf(rows, total, page, size), month: { total: month?.total ?? "0", days: month?.days ?? 0 } };
  });
}

/** Everything bought on one day, merged per item (weighted average rate), for the day's invoice. */
export async function getPurchaseDayInvoice(ctx: RequestContext, date: string) {
  authorizeReadAny(ctx, ["stock:read", "purchase:post", "supplier:write", "purchase:read", "supplier:read"]);
  return withOutlet(ctx, async (tx) => {
    const [sub] = await tx.select({ name: subOutlets.name }).from(subOutlets).where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId))).limit(1);
    const rows = await tx
      .select({
        itemName: items.name,
        itemCode: items.code,
        unit: units.symbol,
        qty: sql<string>`sum(${purchaseLines.qty})`,
        amount: sql<string>`round(sum(${purchaseLines.qty} * ${purchaseLines.rate}), 2)`,
      })
      .from(purchaseLines)
      .innerJoin(purchases, eq(purchaseLines.purchaseId, purchases.id))
      .innerJoin(items, eq(purchaseLines.itemId, items.id))
      .innerJoin(units, eq(purchaseLines.unitId, units.id))
      .where(and(eq(purchases.outletId, ctx.outletId), eq(purchases.subOutletId, ctx.subOutletId), eq(purchases.status, "POSTED"), eq(purchases.invoiceDate, date)))
      .groupBy(items.id, items.name, items.code, units.symbol)
      .orderBy(sql`length(${items.code})`, items.code);
    if (!sub || rows.length === 0) return null;
    const createdBy = await tx
      .selectDistinct({ name: users.name, role: memberships.role, admin: users.platformAdmin })
      .from(purchaseLines)
      .innerJoin(purchases, eq(purchaseLines.purchaseId, purchases.id))
      .innerJoin(users, eq(purchaseLines.createdBy, users.id))
      .leftJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.outletId, purchases.outletId)))
      .where(and(eq(purchases.outletId, ctx.outletId), eq(purchases.subOutletId, ctx.subOutletId), eq(purchases.invoiceDate, date)));
    const lines = rows.map((r) => ({ name: r.itemName, unit: r.unit, qty: r.qty, amount: r.amount, rate: Number(r.qty) > 0 ? String(Number(r.amount) / Number(r.qty)) : "0" }));
    const grandTotal = rows.reduce((t, r) => t + Number(r.amount), 0).toFixed(2);
    return { subOutletName: sub.name, date, createdBy: createdBy.map((c) => withRole(c.name, c.role ?? (c.admin ? "PLATFORM_ADMIN" : null))), lines, grandTotal };
  });
}

/** Outlet Store buys raw materials only; products never enter it. */
function assertRawMaterials(list: { name: string; kind: "RAW_MATERIAL" | "PRODUCT" }[]) {
  const product = list.find((i) => i.kind === "PRODUCT");
  if (product) throw new ServiceError(`"${product.name}" is a product. Outlet Store buys raw materials only.`);
}

/**
 * Creates and posts a purchase in one transaction: header, lines, one
 * PURCHASE movement per line (weighted average updated) and totals. The
 * a double submit is stopped by the idempotency key.
 */
export async function createAndPostPurchase(ctx: RequestContext, input: PurchaseInput) {
  authorize(ctx, "purchase:post");
  if (input.issueToSubOutletId) authorize(ctx, "transfer:send");
  return withOutlet(ctx, async (tx) => {
    await requirePurchasingStock(tx, ctx);
    if (!(await claimIdempotencyKey(tx, ctx, input.idempotencyKey, "purchase.post"))) return { purchaseId: null, duplicate: true };

    const itemIds = [...new Set(input.lines.map((l) => l.itemId))];
    const found = await tx.select({ id: items.id, name: items.name, kind: items.kind, active: items.active, baseUnitId: items.baseUnitId }).from(items).where(and(eq(items.outletId, ctx.outletId), isNull(items.deletedAt), inArray(items.id, itemIds)));
    if (found.length !== itemIds.length || found.some((i) => !i.active)) throw new ServiceError("One of the items is missing or inactive.");
    assertRawMaterials(found);
    const itemById = new Map(found.map((i) => [i.id, i]));

    const [purchase] = await tx.insert(purchases).values({
      outletId: ctx.outletId,
      subOutletId: ctx.subOutletId,
      invoiceDate: input.invoiceDate,
      notes: input.notes,
      status: "POSTED",
      postedAt: new Date(),
      createdBy: ctx.userId,
    }).returning({ id: purchases.id });

    // Quantities and rates are always in the item's base unit.
    const lines = input.lines.map((line) => ({
      id: randomUUID(),
      outletId: ctx.outletId,
      purchaseId: purchase.id,
      itemId: line.itemId,
      unitId: itemById.get(line.itemId)!.baseUnitId,
      qty: line.qty,
      qtyBase: line.qty,
      rate: line.rate,
      createdBy: ctx.userId,
    }));
    const batchSize = 1_000;
    for (let start = 0; start < lines.length; start += batchSize) {
      await tx.insert(purchaseLines).values(lines.slice(start, start + batchSize));
    }

    // Apply movements in input order to preserve weighted-average rounding.
    for (const line of lines) {
      await postMovementInTx(tx, ctx, {
        itemId: line.itemId,
        type: "PURCHASE",
        qtyBase: line.qtyBase,
        unitCost: line.rate,
        occurredOn: input.invoiceDate,
        sourceType: "purchase",
        sourceId: purchase.id,
        idempotencyKey: `purchase:${purchase.id}:${line.id}`,
      });
    }

    await tx.execute(sql`
      update ${purchases} p set
        grand_total = t.total
      from (
        select round(sum(qty * rate), 2) as total
        from ${purchaseLines} where purchase_id = ${purchase.id}
      ) t
      where p.id = ${purchase.id}`);

    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "purchase.posted", entityType: "purchase", entityId: purchase.id, after: input, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });

    // "Issue purchase": the full quantity bought is issued on to the chosen
    // sub-outlet in the same transaction, so either both post or neither does.
    // Like any issue it waits for the named receiver there to accept it.
    if (input.issueToSubOutletId) {
      const qtyByItem = new Map<string, number>();
      for (const l of input.lines) qtyByItem.set(l.itemId, (qtyByItem.get(l.itemId) ?? 0) + Number(l.qty));
      const issued = await issueFromStoreInTx(tx, ctx, {
        toSubOutletId: input.issueToSubOutletId,
        receiverId: input.issueToUserId,
        occurredOn: input.invoiceDate,
        note: "Issued with purchase",
        idempotencyKey: `${input.idempotencyKey}:issue`,
        lines: [...qtyByItem].map(([itemId, qty]) => ({ itemId, qty: String(Number(qty.toFixed(3))) })),
      });
      return { purchaseId: purchase.id, duplicate: false, issued };
    }
    return { purchaseId: purchase.id, duplicate: false, issued: null };
  });
}

/** The individual lines of one purchase day, for the owner's editor. */
export async function getPurchaseDayLines(ctx: RequestContext, date: string): Promise<DayLine[]> {
  authorize(ctx, "purchase:edit");
  return withOutlet(ctx, (tx) =>
    tx
      .select({ id: purchaseLines.id, itemId: purchaseLines.itemId, itemName: items.name, qty: purchaseLines.qty, rate: purchaseLines.rate })
      .from(purchaseLines)
      .innerJoin(purchases, eq(purchaseLines.purchaseId, purchases.id))
      .innerJoin(items, eq(purchaseLines.itemId, items.id))
      .where(and(eq(purchases.outletId, ctx.outletId), eq(purchases.subOutletId, ctx.subOutletId), eq(purchases.status, "POSTED"), eq(purchases.invoiceDate, date)))
      .orderBy(asc(purchaseLines.createdAt), asc(purchaseLines.id)),
  );
}

const same = (a: string, b: string) => Number(a) === Number(b);

/**
 * Owner-only edit of everything bought on one day. The submitted list replaces
 * the day's lines: changed lines are re-posted (new stock in first, then the old
 * quantity reversed), removed lines are reversed, new lines are added. Closed
 * days and stock that was already used up are refused by the stock rules.
 */
export async function editPurchaseDay(ctx: RequestContext, input: PurchaseDayEditInput) {
  authorize(ctx, "purchase:edit");
  return withOutlet(ctx, async (tx) => {
    await requirePurchasingStock(tx, ctx);
    const headers = await tx.select({ id: purchases.id }).from(purchases).where(and(eq(purchases.outletId, ctx.outletId), eq(purchases.subOutletId, ctx.subOutletId), eq(purchases.status, "POSTED"), eq(purchases.invoiceDate, input.date))).orderBy(asc(purchases.createdAt));
    if (headers.length === 0) throw new ServiceError("There are no purchases on that day.");
    const headerIds = headers.map((h) => h.id);
    const existing = await tx.select({ id: purchaseLines.id, purchaseId: purchaseLines.purchaseId, itemId: purchaseLines.itemId, qty: purchaseLines.qty, rate: purchaseLines.rate }).from(purchaseLines).where(inArray(purchaseLines.purchaseId, headerIds)).orderBy(asc(purchaseLines.createdAt), asc(purchaseLines.id));
    const byId = new Map(existing.map((l) => [l.id, l]));

    const submittedIds = input.lines.map((l) => l.id).filter((id): id is string => !!id);
    if (new Set(submittedIds).size !== submittedIds.length || submittedIds.some((id) => !byId.has(id))) throw new ServiceError("These purchases changed since you opened them. Close the editor and try again.");

    const removed = existing.filter((l) => !submittedIds.includes(l.id));
    const changed = input.lines.filter((l) => { const o = l.id ? byId.get(l.id) : null; return o && (o.itemId !== l.itemId || !same(o.qty, l.qty) || !same(o.rate, l.rate)); }) as (typeof input.lines[number] & { id: string })[];
    const added = input.lines.filter((l) => !l.id);
    if (!removed.length && !changed.length && !added.length) return { changed: false };

    const wanted = [...new Set(input.lines.map((l) => l.itemId))];
    const found = await tx.select({ id: items.id, name: items.name, kind: items.kind, active: items.active, deletedAt: items.deletedAt, baseUnitId: items.baseUnitId }).from(items).where(and(eq(items.outletId, ctx.outletId), inArray(items.id, wanted)));
    const itemById = new Map(found.map((i) => [i.id, i]));
    // Only items being newly put on the day are checked, so old lines stay editable.
    const newItemIds = new Set(input.lines.filter((l) => !l.id || byId.get(l.id)?.itemId !== l.itemId).map((l) => l.itemId));
    assertRawMaterials(found.filter((i) => newItemIds.has(i.id)));
    for (const l of input.lines) {
      const item = itemById.get(l.itemId);
      const unchangedItem = l.id && byId.get(l.id)?.itemId === l.itemId;
      if (!item || (!unchangedItem && (!item.active || item.deletedAt))) throw new ServiceError("One of the items is missing or inactive.");
    }

    const currentMovement = async (purchaseId: string, lineId: string) => {
      const res = await tx.execute<{ id: string; qty_base: string }>(sql`
        select m.id, m.qty_base from stock_movements m
        where m.source_type = 'purchase' and m.source_id = ${purchaseId} and m.type = 'PURCHASE' and m.idempotency_key like ${`purchase:${purchaseId}:${lineId}%`}
          and not exists (select 1 from stock_movements r where r.reverses_id = m.id)
        order by m.created_at desc limit 1`);
      return res.rows[0] ?? null;
    };
    const reverse = async (purchaseId: string, lineId: string, itemId: string) => {
      const mv = await currentMovement(purchaseId, lineId);
      if (!mv) return;
      await postMovementInTx(tx, ctx, { itemId, type: "PURCHASE_RETURN", qtyBase: String(-Number(mv.qty_base)).replace(/^-0$/, "0"), occurredOn: input.date, sourceType: "purchase", sourceId: purchaseId, idempotencyKey: `purchase:${purchaseId}:${lineId}:rev:${randomUUID()}`, reversesId: mv.id });
    };
    const lastHeader = headerIds[headerIds.length - 1];
    const addedIds = new Map<object, string>();

    // New stock first so a quantity increase never trips the stock floor, then the reversals.
    for (const l of changed) {
      const o = byId.get(l.id)!;
      await postMovementInTx(tx, ctx, { itemId: l.itemId, type: "PURCHASE", qtyBase: l.qty, unitCost: l.rate, occurredOn: input.date, sourceType: "purchase", sourceId: o.purchaseId, idempotencyKey: `purchase:${o.purchaseId}:${l.id}:v:${randomUUID()}` });
    }
    for (const l of added) {
      const [row] = await tx.insert(purchaseLines).values({ outletId: ctx.outletId, purchaseId: lastHeader, itemId: l.itemId, unitId: itemById.get(l.itemId)!.baseUnitId, qty: l.qty, qtyBase: l.qty, rate: l.rate, createdBy: ctx.userId }).returning({ id: purchaseLines.id });
      addedIds.set(l, row.id);
      await postMovementInTx(tx, ctx, { itemId: l.itemId, type: "PURCHASE", qtyBase: l.qty, unitCost: l.rate, occurredOn: input.date, sourceType: "purchase", sourceId: lastHeader, idempotencyKey: `purchase:${lastHeader}:${row.id}:v:${randomUUID()}` });
    }
    for (const l of changed) {
      const o = byId.get(l.id)!;
      await reverse(o.purchaseId, l.id, o.itemId);
      await tx.update(purchaseLines).set({ itemId: l.itemId, unitId: itemById.get(l.itemId)!.baseUnitId, qty: l.qty, qtyBase: l.qty, rate: l.rate }).where(eq(purchaseLines.id, l.id));
    }
    for (const o of removed) {
      await reverse(o.purchaseId, o.id, o.itemId);
      await tx.delete(purchaseLines).where(eq(purchaseLines.id, o.id));
    }

    await tx.execute(sql`
      update ${purchases} p set grand_total = coalesce((select round(sum(qty * rate), 2) from ${purchaseLines} where purchase_id = p.id), 0)
      where p.id in (${sql.join(headerIds.map((id) => sql`${id}`), sql`, `)})`);

    const snapshot = (rows: { id?: string; itemId: string; qty: string; rate: string }[]) => rows.map((r) => ({ lineId: r.id, itemId: r.itemId, qty: r.qty, rate: r.rate }));
    await tx.insert(auditLog).values({
      outletId: ctx.outletId, actorId: ctx.userId, action: "purchase.edited", entityType: "purchase", entityId: lastHeader,
      before: { date: input.date, lines: snapshot(existing) },
      after: { date: input.date, lines: snapshot(input.lines.map((l) => ({ ...l, id: l.id ?? addedIds.get(l) }))) },
      reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent,
    });
    return { changed: true };
  });
}

type RawLine = { lineId?: string; itemId: string; qty: string; rate: string };

/** Who created and who edited the purchases of one day, newest first, with what changed. */
export async function getPurchaseDayLogs(ctx: RequestContext, date: string): Promise<PurchaseLog[]> {
  authorizeReadAny(ctx, ["stock:read", "purchase:post", "purchase:read", "purchase:edit"]);
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; action: string; created_at: string; actor: string; role: string | null; before: { lines?: RawLine[] } | null; after: { lines?: RawLine[]; notes?: string } | null }>(sql`
      select a.id, a.action, a.created_at::text, u.name as actor, coalesce(m.role::text, case when u.platform_admin then 'PLATFORM_ADMIN' end) as role, a.before, a.after
      from audit_log a join users u on u.id = a.actor_id
      left join memberships m on m.user_id = u.id and m.outlet_id = a.outlet_id
      where a.outlet_id = ${ctx.outletId} and a.entity_type = 'purchase' and a.action in ('purchase.posted', 'purchase.edited')
        and a.entity_id in (select id from purchases where outlet_id = ${ctx.outletId} and sub_outlet_id = ${ctx.subOutletId} and invoice_date = ${date})
      order by a.created_at desc, a.id desc`);
    const itemIds = new Set<string>();
    for (const r of res.rows) for (const l of [...(r.before?.lines ?? []), ...(r.after?.lines ?? [])]) itemIds.add(l.itemId);
    const names = new Map<string, string>();
    if (itemIds.size) for (const i of await tx.select({ id: items.id, name: items.name }).from(items).where(inArray(items.id, [...itemIds]))) names.set(i.id, i.name);
    const line = (l: RawLine): LogLine => ({ name: names.get(l.itemId) ?? "Unknown item", qty: l.qty, rate: l.rate, amount: (Number(l.qty) * Number(l.rate)).toFixed(2) });

    return res.rows.map((r): PurchaseLog => {
      const at = new Date(r.created_at).toISOString();
      if (r.action === "purchase.posted") {
        const lines = (r.after?.lines ?? []).map(line);
        return { id: r.id, kind: "created", actor: withRole(r.actor, r.role), at, notes: r.after?.notes, lines, total: lines.reduce((t, l) => t + Number(l.amount), 0).toFixed(2) };
      }
      const before = r.before?.lines ?? [], after = r.after?.lines ?? [];
      const prior = new Map(before.map((l) => [l.lineId, l]));
      const kept = new Set<string | undefined>();
      const changes: LogChange[] = [];
      for (const l of after) {
        const o = prior.get(l.lineId);
        if (!o) { changes.push({ type: "added", name: line(l).name, to: line(l) }); continue; }
        kept.add(l.lineId);
        if (o.itemId !== l.itemId || Number(o.qty) !== Number(l.qty) || Number(o.rate) !== Number(l.rate)) changes.push({ type: "changed", name: line(l).name, from: line(o), to: line(l) });
      }
      for (const o of before) if (!kept.has(o.lineId)) changes.push({ type: "removed", name: line(o).name, from: line(o) });
      return { id: r.id, kind: "edited", actor: withRole(r.actor, r.role), at, changes };
    });
  });
}

