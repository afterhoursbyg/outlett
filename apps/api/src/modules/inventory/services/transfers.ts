import type { PendingReturn, TransferRow } from "@outlett/types/transfers";
export type { PendingReturn, TransferRow } from "@outlett/types/transfers";
import { transferSpec } from "@core/lib/transfers-list";
import { and, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";

import { auditLog, items, subOutlets, transferLines, transfers } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeRead, authorizeReadAny, ServiceError, type RequestContext } from "@outlett/auth/context";
import { can, roleLabel } from "@outlett/auth/permissions";
import { likeTerm, pageOf, type ListState } from "@core/lib/list-params";
import type { SubOutletTransferInput } from "@outlett/validators/inventory";

import { claimIdempotencyKey, postMovementInTx } from "./stock";

/** Next number per outlet for issues and transfers. */
async function nextTransferNo(tx: Tx, outletId: string, prefix: "TR") {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`transfer-no:${outletId}`}))`);
  const res = await tx.execute<{ n: number }>(sql`
    select coalesce(max(substring(transfer_no from ${`^${prefix}-([0-9]+)$`})::bigint), 0) + 1 as n
    from transfers where outlet_id = ${outletId}`);
  return `${prefix}-${String(res.rows[0].n).padStart(4, "0")}`;
}

/** Items must be active and belong to this outlet's catalog. */
async function assertActiveItems(tx: Tx, outletId: string, itemIds: string[]) {
  const unique = [...new Set(itemIds)];
  if (unique.length !== itemIds.length) throw new ServiceError("Each item can appear only once per transfer.");
  const found = await tx.select({ id: items.id, kind: items.kind }).from(items).where(and(eq(items.outletId, outletId), eq(items.active, true), isNull(items.deletedAt), inArray(items.id, unique)));
  if (found.length !== unique.length) throw new ServiceError("One of the items is missing or inactive.");
  return found;
}

function assertDifferentTransferLocations(sourceId: string, destinationId: string) {
  if (sourceId.toLowerCase() === destinationId.toLowerCase()) {
    throw new ServiceError("Choose a different sub-outlet to send to.");
  }
}

/**
 * Issue outlet stock and post both sides of the movement in one transaction.
 */
export async function sendToSubOutlet(ctx: RequestContext, input: SubOutletTransferInput) {
  authorize(ctx, "transfer:send");
  return withOutlet(ctx, async (tx) => {
    if (!(await claimIdempotencyKey(tx, ctx, input.idempotencyKey, "stock.issue"))) return { transferNo: null, duplicate: true as const };
    return { ...(await issueFromStoreInTx(tx, ctx, input)), duplicate: false as const };
  });
}

/**
 * Issues stock from Outlet Store (the caller's sub-outlet) to a named Biller,
 * Waiter or Staff member of another sub-outlet, inside the caller's transaction.
 * The stock leaves Outlet Store now and waits in transit until that person
 * accepts it (it then joins their sub-outlet's stock) or rejects it (it goes
 * back to Outlet Store). The caller authorizes and handles idempotency.
 */
export async function issueFromStoreInTx(tx: Tx, ctx: RequestContext, input: SubOutletTransferInput) {
  assertDifferentTransferLocations(ctx.subOutletId, input.toSubOutletId);
  const [source] = await tx.select({ id: subOutlets.id }).from(subOutlets).where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, true)));
  if (!source) throw new ServiceError("Stock must be issued from Outlet Store.");
  const [dest] = await tx.select({ id: subOutlets.id, name: subOutlets.name }).from(subOutlets).where(and(eq(subOutlets.id, input.toSubOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).for("update");
  if (!dest) throw new ServiceError("Choose an active sub-outlet of this outlet.");
  const found = await assertActiveItems(tx, ctx.outletId, input.lines.map((l) => l.itemId));
  if (found.some((i) => i.kind === "PRODUCT")) throw new ServiceError("Outlet Store issues raw materials only. Products are not kept in Outlet Store.");
  if (!input.receiverId) throw new ServiceError(`Choose who at ${dest.name} receives this stock.`);
  const receiver = (await tx.execute<{ name: string }>(sql`
    select u.name from memberships m join users u on u.id = m.user_id
    where m.outlet_id = ${ctx.outletId} and m.user_id = ${input.receiverId} and m.status = 'ACTIVE' and u.status <> 'DISABLED'
      and m.role in ('BILLER', 'WAITER', 'STAFF') and m.sub_outlet_id = ${dest.id}`)).rows[0];
  if (!receiver) throw new ServiceError(`Choose a Biller, Waiter or Staff member who works at ${dest.name}.`);

  const transferNo = await nextTransferNo(tx, ctx.outletId, "TR");
  const [transfer] = await tx.insert(transfers).values({
    outletId: ctx.outletId, transferNo, type: "SUB_OUTLET", fromSubOutletId: ctx.subOutletId, toSubOutletId: dest.id, receiverId: input.receiverId, status: "DISPATCHED",
    occurredOn: input.occurredOn, note: input.note, dispatchedAt: new Date(), idempotencyKey: input.idempotencyKey, createdBy: ctx.userId,
  }).returning({ id: transfers.id });

  for (const line of input.lines) {
    // Out of Outlet Store now; into the sub-outlet only when the receiver accepts.
    const posted = await postMovementInTx(tx, ctx, { itemId: line.itemId, type: "TRANSFER_OUT", qtyBase: `-${line.qty}`, occurredOn: input.occurredOn, sourceType: "transfer", sourceId: transfer.id, idempotencyKey: `transfer-out:${transfer.id}:${line.itemId}` });
    await tx.insert(transferLines).values({ transferId: transfer.id, itemId: line.itemId, qty: line.qty, unitCost: posted.unitCost, createdBy: ctx.userId });
  }
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "stock.issued", entityType: "transfer", entityId: transfer.id, after: { transferNo, fromSubOutletId: source.id, to: dest.name, receiver: receiver.name, ...input }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
  return { transferId: transfer.id, transferNo, destination: dest.name, receiver: receiver.name };
}

/**
 * People who can receive an Outlet Store issue: active Billers, Waiters and
 * Staff, each with the sub-outlet they work in.
 */
export async function listIssueReceivers(ctx: RequestContext) {
  authorizeReadAny(ctx, ["transfer:send", "purchase:post"]);
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; name: string; role: string; sub_outlet_id: string }>(sql`
      select u.id, u.name, m.role::text as role, m.sub_outlet_id
      from memberships m join users u on u.id = m.user_id
      where m.outlet_id = ${ctx.outletId} and m.status = 'ACTIVE' and u.status <> 'DISABLED'
        and m.role in ('BILLER', 'WAITER', 'STAFF') and m.sub_outlet_id is not null
      order by lower(u.name)`);
    return res.rows.map((r) => ({ id: r.id, name: r.name, role: roleLabel(r.role), subOutletId: r.sub_outlet_id }));
  });
}

/**
 * Product transfer between two sub-outlets that keep product stock. Outlet
 * Store never takes part. Stock leaves the sender now at its average cost and
 * waits in transit: the receiver accepts (stock in) or rejects (stock back).
 */
export async function sendProductTransfer(ctx: RequestContext, input: SubOutletTransferInput) {
  authorize(ctx, "transfer:send");
  assertDifferentTransferLocations(ctx.subOutletId, input.toSubOutletId);
  return withOutlet(ctx, async (tx) => {
    if (!(await claimIdempotencyKey(tx, ctx, input.idempotencyKey, "product.transfer"))) return { transferNo: null, duplicate: true as const };
    const [source] = await tx.select({ id: subOutlets.id, name: subOutlets.name, store: subOutlets.outletStock, productStock: subOutlets.productStockEnabled }).from(subOutlets).where(and(eq(subOutlets.id, ctx.subOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.active, true)));
    if (!source || source.store) throw new ServiceError("Products are transferred between sub-outlets. Outlet Store holds no products.");
    if (!source.productStock) throw new ServiceError(`${source.name} does not keep product stock.`);
    const [dest] = await tx.select({ id: subOutlets.id, name: subOutlets.name, store: subOutlets.outletStock, productStock: subOutlets.productStockEnabled }).from(subOutlets).where(and(eq(subOutlets.id, input.toSubOutletId), eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.active, true))).for("update");
    if (!dest) throw new ServiceError("Choose an active sub-outlet of this outlet.");
    if (dest.store) throw new ServiceError(`${dest.name} holds raw materials only, so products can't be sent there.`);
    if (!dest.productStock) throw new ServiceError(`${dest.name} does not keep product stock. An owner can turn it on on the Sub-outlets page.`);
    const found = await assertActiveItems(tx, ctx.outletId, input.lines.map((l) => l.itemId));
    if (found.some((i) => i.kind !== "PRODUCT")) throw new ServiceError("Only products move between sub-outlets. Raw materials are issued from Outlet Store.");

    const transferNo = await nextTransferNo(tx, ctx.outletId, "TR");
    const [transfer] = await tx.insert(transfers).values({
      outletId: ctx.outletId, transferNo, type: "SUB_OUTLET", fromSubOutletId: source.id, toSubOutletId: dest.id, status: "DISPATCHED",
      occurredOn: input.occurredOn, note: input.note, dispatchedAt: new Date(), idempotencyKey: input.idempotencyKey, createdBy: ctx.userId,
    }).returning({ id: transfers.id });
    for (const line of input.lines) {
      const posted = await postMovementInTx(tx, ctx, { itemId: line.itemId, type: "TRANSFER_OUT", qtyBase: `-${line.qty}`, occurredOn: input.occurredOn, sourceType: "transfer", sourceId: transfer.id, idempotencyKey: `transfer-out:${transfer.id}:${line.itemId}` });
      await tx.insert(transferLines).values({ transferId: transfer.id, itemId: line.itemId, qty: line.qty, unitCost: posted.unitCost, createdBy: ctx.userId });
    }
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "transfer.dispatched", entityType: "transfer", entityId: transfer.id, after: { transferNo, from: source.name, to: dest.name, ...input }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
    return { transferNo, destination: dest.name, duplicate: false as const };
  });
}

/** Locks the transfer and only proceeds if it is still waiting, so two clicks cannot post twice. */
async function lockPending(tx: Tx, ctx: RequestContext, transferId: string) {
  const res = await tx.execute<{ id: string; transfer_no: string; from_sub_outlet_id: string; to_sub_outlet_id: string; receiver_id: string | null }>(sql`
    select id, transfer_no, from_sub_outlet_id, to_sub_outlet_id, receiver_id from transfers
    where id = ${transferId} and outlet_id = ${ctx.outletId} and type = 'SUB_OUTLET' and status = 'DISPATCHED' for update`);
  const t = res.rows[0];
  if (!t) throw new ServiceError("This transfer is no longer waiting. Someone may have already accepted or rejected it.");
  if (t.to_sub_outlet_id !== ctx.subOutletId) throw new ServiceError("Switch to the receiving sub-outlet to accept or reject this transfer.");
  // An Outlet Store issue is a request to one named person, and only that person can accept or reject it.
  // Other transfers (products between sub-outlets) are accepted by anyone allowed to accept transfers.
  const allowed = t.receiver_id ? t.receiver_id === ctx.userId : can(ctx.role, "transfer:accept");
  if (!allowed) throw new ServiceError(t.receiver_id ? "Only the person this stock was sent to can accept or reject it." : "You do not have permission to accept transfers.");
  const lines = await tx.select({ id: transferLines.id, itemId: transferLines.itemId, qty: transferLines.qty, unitCost: transferLines.unitCost }).from(transferLines).where(eq(transferLines.transferId, transferId));
  return { ...t, lines };
}

/**
 * Receiver accepts: the same item's stock enters the receiver at the sender's cost, so value moves unchanged.
 * `occurredOn` is only for back-filling history (the demo seed); people always accept "today".
 */
export async function acceptTransfer(ctx: RequestContext, transferId: string, opts: { occurredOn?: string } = {}) {
  return withOutlet(ctx, async (tx) => {
    const t = await lockPending(tx, ctx, transferId);
    const today = opts.occurredOn ?? (await tx.execute<{ d: string }>(sql`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
    for (const line of t.lines) {
      await postMovementInTx(tx, ctx, { itemId: line.itemId, type: "TRANSFER_IN", qtyBase: line.qty, unitCost: line.unitCost, occurredOn: today, subOutletId: t.to_sub_outlet_id, sourceType: "transfer", sourceId: t.id, idempotencyKey: `transfer-in:${t.id}:${line.id}` });
    }
    await tx.update(transfers).set({ status: "ACCEPTED", respondedAt: new Date(), respondedBy: ctx.userId }).where(eq(transfers.id, t.id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "transfer.accepted", entityType: "transfer", entityId: t.id, before: { status: "DISPATCHED" }, after: { status: "ACCEPTED" }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { transferNo: t.transfer_no };
  });
}

/**
 * The named receiver's answer to an Outlet Store issue: accept everything, or
 * reject some quantities (with a reason). Accepted quantities join the
 * receiver's stock now. Rejected ones wait as a return until an inventory
 * manager, manager or owner checks it (confirmReturn).
 */
export async function respondToIssue(ctx: RequestContext, transferId: string, rejects: { lineId: string; qty: string }[], reason?: string) {
  return withOutlet(ctx, async (tx) => {
    const t = await lockPending(tx, ctx, transferId);
    if (!t.receiver_id) throw new ServiceError("Only issues sent to a named person can be partly rejected.");
    return respondInTx(tx, ctx, t, rejects, reason);
  });
}

async function respondInTx(tx: Tx, ctx: RequestContext, t: Awaited<ReturnType<typeof lockPending>>, rejects: { lineId: string; qty: string }[], reason?: string) {
  const byLine = new Map<string, number>();
  for (const r of rejects) {
    const n = Number(r.qty);
    if (!Number.isFinite(n) || n < 0) throw new ServiceError("Enter a valid quantity to reject.");
    if (n > 0) byLine.set(r.lineId, (byLine.get(r.lineId) ?? 0) + n);
  }
  for (const [lineId, n] of byLine) {
    const line = t.lines.find((l) => l.id === lineId);
    if (!line) throw new ServiceError("One of the rejected items is not on this issue.");
    if (n > Number(line.qty) + 1e-9) throw new ServiceError("You can't reject more than was sent.");
  }
  const rejecting = byLine.size > 0;
  if (rejecting && (reason ?? "").trim().length < 3) throw new ServiceError("Give a reason for the items you are rejecting.");

  const today = (await tx.execute<{ d: string }>(sql`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
  let acceptedAny = false;
  const returned: { item: string; qty: string }[] = [];
  for (const line of t.lines) {
    const rejected = byLine.get(line.id) ?? 0;
    const accepted = Number(line.qty) - rejected;
    if (accepted > 1e-9) {
      acceptedAny = true;
      await postMovementInTx(tx, ctx, { itemId: line.itemId, type: "TRANSFER_IN", qtyBase: accepted.toFixed(3), unitCost: line.unitCost, occurredOn: today, subOutletId: t.to_sub_outlet_id, sourceType: "transfer", sourceId: t.id, idempotencyKey: `transfer-in:${t.id}:${line.id}` });
    }
    if (rejected > 0) {
      await tx.update(transferLines).set({ rejectedQty: rejected.toFixed(3) }).where(eq(transferLines.id, line.id));
      returned.push({ item: line.itemId, qty: rejected.toFixed(3) });
    }
  }
  await tx.update(transfers).set({
    status: acceptedAny ? "ACCEPTED" : "REJECTED", respondedAt: new Date(), respondedBy: ctx.userId,
    ...(rejecting ? { returnStatus: "PENDING" as const, rejectionReason: reason!.trim() } : {}),
  }).where(eq(transfers.id, t.id));
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: rejecting ? (acceptedAny ? "transfer.partly_rejected" : "transfer.rejected") : "transfer.accepted", entityType: "transfer", entityId: t.id, before: { status: "DISPATCHED" }, after: { returned, reason: reason?.trim() }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  return { transferNo: t.transfer_no, returned: returned.length, accepted: acceptedAny };
}

/**
 * An inventory manager, manager or owner checks a return. Confirm: the
 * rejected items are back, so they go into Outlet Store's stock. Decline (with
 * a reason): they did not come back, so the receiving sub-outlet keeps them.
 */
export async function confirmReturn(ctx: RequestContext, transferId: string, confirm: boolean, note?: string) {
  authorize(ctx, "transfer:send");
  if (!confirm && (note ?? "").trim().length < 3) throw new ServiceError("Give a reason for declining the return.");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; transfer_no: string; from_sub_outlet_id: string; to_sub_outlet_id: string }>(sql`
      select id, transfer_no, from_sub_outlet_id, to_sub_outlet_id from transfers
      where id = ${transferId} and outlet_id = ${ctx.outletId} and return_status = 'PENDING' for update`);
    const t = res.rows[0];
    if (!t) throw new ServiceError("This return is no longer waiting. Someone may have already checked it.");
    const lines = await tx.select({ id: transferLines.id, itemId: transferLines.itemId, rejectedQty: transferLines.rejectedQty, unitCost: transferLines.unitCost }).from(transferLines).where(eq(transferLines.transferId, t.id));
    const today = (await tx.execute<{ d: string }>(sql`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
    for (const line of lines) {
      if (Number(line.rejectedQty) <= 0) continue;
      await postMovementInTx(tx, ctx, confirm
        ? { itemId: line.itemId, type: "TRANSIT_RETURN", qtyBase: line.rejectedQty, unitCost: line.unitCost, occurredOn: today, subOutletId: t.from_sub_outlet_id, sourceType: "transfer", sourceId: t.id, idempotencyKey: `transfer-return:${t.id}:${line.id}` }
        : { itemId: line.itemId, type: "TRANSFER_IN", qtyBase: line.rejectedQty, unitCost: line.unitCost, occurredOn: today, subOutletId: t.to_sub_outlet_id, sourceType: "transfer", sourceId: t.id, idempotencyKey: `transfer-in-kept:${t.id}:${line.id}` });
    }
    await tx.update(transfers).set({ returnStatus: confirm ? "CONFIRMED" : "DECLINED", returnDecidedBy: ctx.userId, returnDecidedAt: new Date(), returnNote: note?.trim() || null }).where(eq(transfers.id, t.id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: confirm ? "transfer.return_confirmed" : "transfer.return_declined", entityType: "transfer", entityId: t.id, before: { returnStatus: "PENDING" }, after: { returnStatus: confirm ? "CONFIRMED" : "DECLINED", note: note?.trim() }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { transferNo: t.transfer_no };
  });
}

/** Returns waiting to be checked, across the outlet. */
export async function listPendingReturns(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<PendingReturn>(sql`
      select t.id, t.transfer_no, d.name as to_name, rv.name as receiver_name, t.rejection_reason as reason, t.responded_at::text,
        coalesce((select json_agg(json_build_object('name', i.name, 'unit', u.symbol, 'qty', l.rejected_qty::text) order by i.name)
          from transfer_lines l join items i on i.id = l.item_id join units u on u.id = i.base_unit_id where l.transfer_id = t.id and l.rejected_qty > 0), '[]'::json) as lines
      from transfers t join sub_outlets d on d.id = t.to_sub_outlet_id left join users rv on rv.id = t.receiver_id
      where t.outlet_id = ${ctx.outletId} and t.return_status = 'PENDING'
      order by t.responded_at`);
    return res.rows;
  });
}

/** Receiver rejects with a reason: the stock goes back to the sender. Nothing posts at the receiver. */
export async function rejectTransfer(ctx: RequestContext, transferId: string, reason: string) {
  if (reason.trim().length < 3) throw new ServiceError("Give a reason for rejecting the transfer.");
  return withOutlet(ctx, async (tx) => {
    const t = await lockPending(tx, ctx, transferId);
    // Named Outlet Store issues: a full rejection is a return that has to be checked, like a partial one.
    if (t.receiver_id) return respondInTx(tx, ctx, t, t.lines.map((l) => ({ lineId: l.id, qty: l.qty })), reason);
    const today = (await tx.execute<{ d: string }>(sql`select (now() at time zone 'Asia/Kolkata')::date::text as d`)).rows[0].d;
    for (const line of t.lines) {
      await postMovementInTx(tx, ctx, { itemId: line.itemId, type: "TRANSIT_RETURN", qtyBase: line.qty, unitCost: line.unitCost, occurredOn: today, subOutletId: t.from_sub_outlet_id, sourceType: "transfer", sourceId: t.id, idempotencyKey: `transfer-return:${t.id}:${line.itemId}` });
    }
    await tx.update(transfers).set({ status: "REJECTED", rejectionReason: reason.trim(), respondedAt: new Date(), respondedBy: ctx.userId }).where(eq(transfers.id, t.id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "transfer.rejected", entityType: "transfer", entityId: t.id, before: { status: "DISPATCHED" }, after: { status: "REJECTED", reason }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
    return { transferNo: t.transfer_no };
  });
}

async function queryTransfers(tx: Tx, ctx: RequestContext, where: SQL, order: SQL, limit: number, offset = 0) {
  const so = ctx.subOutletId;
  const res = await tx.execute<TransferRow>(sql`
    select t.id, t.transfer_no, t.type::text, t.status::text,
      case when t.type = 'KITCHEN' then 'KITCHEN' when t.from_sub_outlet_id = ${so} then 'OUT' else 'IN' end as direction,
      f.name as from_name, f.outlet_stock as outlet_issue, d.name as to_name, t.occurred_on::text, t.note, t.rejection_reason,
      cu.name as created_by_name, ru.name as responded_by_name, t.receiver_id, rv.name as receiver_name, t.return_status::text as return_status, t.return_note, t.created_at::text,
      (select coalesce(round(sum(l.qty * l.unit_cost), 2), 0)::text from transfer_lines l where l.transfer_id = t.id) as value,
      coalesce((select json_agg(json_build_object('id', l.id, 'name', i.name, 'code', i.code, 'unit', u.symbol, 'qty', l.qty::text, 'rejected', l.rejected_qty::text) order by i.name)
        from transfer_lines l join items i on i.id = l.item_id join units u on u.id = i.base_unit_id where l.transfer_id = t.id), '[]'::json) as lines
    from transfers t
    join sub_outlets f on f.id = t.from_sub_outlet_id
    left join sub_outlets d on d.id = t.to_sub_outlet_id
    join users cu on cu.id = t.created_by
    left join users ru on ru.id = t.responded_by
    left join users rv on rv.id = t.receiver_id
    where t.outlet_id = ${ctx.outletId} and (f.outlet_stock or t.from_sub_outlet_id = ${so} or t.to_sub_outlet_id = ${so}) and ${where}
    order by ${order}
    limit ${limit} offset ${offset}`);
  return res.rows;
}

/** Transfers still waiting to be accepted (incoming and outgoing); always shown in full. */
export async function listOpenTransfers(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  // Only this sub-outlet's own waiting transfers: other sub-outlets' pending issues from Outlet Store are not "incoming" here.
  return withOutlet(ctx, (tx) => queryTransfers(tx, ctx, sql`t.status = 'DISPATCHED' and (t.from_sub_outlet_id = ${ctx.subOutletId} or t.to_sub_outlet_id = ${ctx.subOutletId})`, sql`t.created_at desc`, 200));
}

/** Outlet Store issues waiting for the signed-in person to accept: quantities only, no prices. */
export async function listMyPendingIssues(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const res = await tx.execute<{ id: string; transfer_no: string; from_name: string; created_by_name: string; created_at: string; note: string | null; lines: { id: string; name: string; unit: string; qty: string }[] }>(sql`
      select t.id, t.transfer_no, f.name as from_name, cu.name as created_by_name, t.created_at::text, t.note,
        coalesce((select json_agg(json_build_object('id', l.id, 'name', i.name, 'unit', u.symbol, 'qty', l.qty::text) order by i.name)
          from transfer_lines l join items i on i.id = l.item_id join units u on u.id = i.base_unit_id where l.transfer_id = t.id), '[]'::json) as lines
      from transfers t join sub_outlets f on f.id = t.from_sub_outlet_id join users cu on cu.id = t.created_by
      where t.outlet_id = ${ctx.outletId} and t.status = 'DISPATCHED' and t.receiver_id = ${ctx.userId} and t.to_sub_outlet_id = ${ctx.subOutletId}
      order by t.created_at`);
    return res.rows;
  });
}

export async function getMonthlyOutletIssues(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const result = await tx.execute<{
      id: string; name: string; issues: number; value: string;
      items: { id: string; name: string; unit: string; qty: string }[];
    }>(sql`
      with issued as (
        select t.id, t.to_sub_outlet_id as destination, l.item_id, l.qty, l.unit_cost
        from transfers t
        join sub_outlets source on source.id = t.from_sub_outlet_id and source.outlet_stock
        join transfer_lines l on l.transfer_id = t.id
        where t.outlet_id = ${ctx.outletId} and t.status = 'ACCEPTED'
          and t.occurred_on >= date_trunc('month', now() at time zone 'Asia/Kolkata')::date
      ), totals as (
        select destination, count(distinct id)::int as issues, round(sum(qty * unit_cost), 2)::text as value
        from issued group by destination
      ), quantities as (
        select destination, i.id, i.name, u.symbol as unit, sum(issued.qty)::text as qty
        from issued join items i on i.id = issued.item_id join units u on u.id = i.base_unit_id
        group by destination, i.id, i.name, u.symbol
      )
      select dest.id, dest.name, totals.issues, totals.value,
        (select json_agg(json_build_object('id', q.id, 'name', q.name, 'unit', q.unit, 'qty', q.qty) order by q.name)
          from quantities q where q.destination = dest.id) as items
      from totals join sub_outlets dest on dest.id = totals.destination order by dest.name`);
    return result.rows;
  });
}

/** One page of completed transfers and kitchen issues, with search, filters and sorting in the database. */
export async function listTransferHistory(ctx: RequestContext, state: ListState<(typeof transferSpec.sorts)[number]>) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const so = ctx.subOutletId;
    const q = state.q ? likeTerm(state.q) : null;
    const where = sql`t.status <> 'DISPATCHED'
      ${state.filters.type ? sql`and t.type::text = ${state.filters.type}` : sql``}
      ${state.filters.status ? sql`and t.status::text = ${state.filters.status}` : sql``}
      ${q ? sql`and (t.transfer_no ilike ${q} or coalesce(t.note, '') ilike ${q} or t.occurred_on::text ilike ${q}
        or exists (select 1 from users su where su.id = t.created_by and su.name ilike ${q})
        or exists (select 1 from sub_outlets so2 where so2.id in (t.from_sub_outlet_id, t.to_sub_outlet_id) and so2.name ilike ${q})
        or exists (select 1 from transfer_lines l join items i on i.id = l.item_id where l.transfer_id = t.id and (i.name ilike ${q} or i.code ilike ${q})))` : sql``}`;
    const count = await tx.execute<{ n: number }>(sql`select count(*)::int as n from transfers t join sub_outlets f on f.id = t.from_sub_outlet_id where t.outlet_id = ${ctx.outletId} and (f.outlet_stock or t.from_sub_outlet_id = ${so} or t.to_sub_outlet_id = ${so}) and ${where}`);
    const total = count.rows[0]?.n ?? 0;
    const size = state.size;
    const page = Math.min(state.page, Math.max(1, Math.ceil(total / size)));
    const dir = state.dir === "asc" ? sql`asc` : sql`desc`;
    const order = state.sort === "no" ? sql`t.transfer_no ${dir}` : state.sort === "value" ? sql`(select coalesce(sum(l.qty * l.unit_cost), 0) from transfer_lines l where l.transfer_id = t.id) ${dir}, t.created_at desc` : sql`t.occurred_on ${dir}, t.created_at ${dir}`;
    const rows = await queryTransfers(tx, ctx, where, order, size, (page - 1) * size);
    return pageOf(rows, total, page, size);
  });
}

