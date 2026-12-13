import { summarize, type RequestKind, type Outcome, type AdvanceEntry, type SalaryRequestRow, type SalaryRow } from "@outlett/types/salary";
export type { RequestKind, Outcome, AdvanceEntry, SalaryRequestRow, SalaryRow, SalarySummary } from "@outlett/types/salary";
import { and, asc, eq, notInArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { auditLog, memberships, salaryAdvances, salaryPayments, salaryRequests, users } from "@outlett/database/schema";
import { withOutlet, type Tx } from "@outlett/database/with-outlet";
import { authorize, authorizeReadAny, ServiceError, type RequestContext } from "@outlett/auth/context";
import { can } from "@outlett/auth/permissions";
import type { AdvanceEditInput, AdvanceInput, SettleSalaryInput } from "@outlett/validators/salaries";

const notPayrollRoles = notInArray(memberships.role, ["OWNER", "ACCOUNTANT"]);

/**
 * Payroll is settled after the month ends, so the list starts with last month
 * (in December, November) and goes back 12 months, newest first. Payroll
 * tracking began in November 2026, so earlier months are never listed.
 */
const FIRST_PAYROLL_MONTH = "2026-11";

export function payrollMonths(today: string, includeCurrent = false, limit: number | null = 12) {
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  const out: string[] = [];
  for (let i = 0; limit === null || i < limit; i++) {
    if (!(includeCurrent && i === 0) && --m === 0) { m = 12; y--; }
    const month = `${y}-${String(m).padStart(2, "0")}`;
    if (month < FIRST_PAYROLL_MONTH) break;
    out.push(month);
  }
  return out.length ? out : [FIRST_PAYROLL_MONTH];
}

export const monthStart = (month: string) => `${month}-01`;

export async function listSalaries(ctx: RequestContext, month: string): Promise<SalaryRow[]> {
  authorizeReadAny(ctx, ["salary:manage"]);
  return withOutlet(ctx, async (tx) => {
    const rows = await tx
      .select({
        userId: users.id,
        name: users.name,
        role: memberships.role,
        monthlySalary: memberships.monthlySalary,
        paidStatus: salaryPayments.status,
        paidDue: salaryPayments.amountDue,
        settledAmount: salaryPayments.settledAmount,
        reason: salaryPayments.reason,
        paymentMethod: salaryPayments.paymentMethod,
        paidOn: salaryPayments.paidOn,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .leftJoin(salaryPayments, and(eq(salaryPayments.outletId, memberships.outletId), eq(salaryPayments.userId, memberships.userId), eq(salaryPayments.month, monthStart(month))))
      .where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.status, "ACTIVE"), notPayrollRoles))
      .orderBy(asc(users.name));
    const advanceRows = await tx
      .select({ id: salaryAdvances.id, userId: salaryAdvances.userId, amount: salaryAdvances.amount, paidOn: salaryAdvances.paidOn, paymentMethod: salaryAdvances.paymentMethod, note: salaryAdvances.note, createdByName: users.name, createdAt: sql<string>`${salaryAdvances.createdAt}::text` })
      .from(salaryAdvances)
      .innerJoin(users, eq(salaryAdvances.createdBy, users.id))
      .where(and(eq(salaryAdvances.outletId, ctx.outletId), eq(salaryAdvances.month, monthStart(month))))
      .orderBy(asc(salaryAdvances.paidOn), asc(salaryAdvances.createdAt));
    const open = await tx
      .select({ kind: salaryRequests.kind, userId: salaryRequests.userId, advanceId: salaryRequests.advanceId, month: salaryRequests.month, payload: salaryRequests.payload, requestedByName: users.name })
      .from(salaryRequests)
      .innerJoin(users, eq(salaryRequests.requestedBy, users.id))
      .where(and(eq(salaryRequests.outletId, ctx.outletId), eq(salaryRequests.status, "PENDING")));
    const pendingAdvance = new Map(open.filter((r) => r.advanceId).map((r) => [r.advanceId!, { kind: r.kind as "ADVANCE_EDIT" | "ADVANCE_DELETE", requestedByName: r.requestedByName }]));
    const pendingSalary = new Map(open.filter((r) => r.kind === "SALARY_SET").map((r) => [r.userId, { amount: String(r.payload.monthlySalary ?? ""), requestedByName: r.requestedByName }]));
    const pendingPay = new Map(open.filter((r) => r.kind === "SALARY_PAY" && r.month === monthStart(month)).map((r) => [r.userId, { total: String(r.payload.total ?? ""), requestedByName: r.requestedByName }]));
    const byUser = new Map<string, AdvanceEntry[]>();
    for (const a of advanceRows) byUser.set(a.userId, [...(byUser.get(a.userId) ?? []), { id: a.id, amount: a.amount, paidOn: a.paidOn, paymentMethod: a.paymentMethod, note: a.note, createdByName: a.createdByName, createdAt: a.createdAt, pending: pendingAdvance.get(a.id) ?? null }]);
    return rows.map((r) => {
      const paid = r.paidStatus === "PAID";
      const advances = byUser.get(r.userId) ?? [];
      const advance = advances.reduce((t, a) => t + Number(a.amount), 0);
      const due = paid ? r.paidDue : r.monthlySalary;
      return {
        userId: r.userId,
        name: r.name,
        role: r.role,
        monthlySalary: r.monthlySalary,
        amountDue: paid ? r.paidDue : r.monthlySalary,
        status: paid ? "PAID" : "UNPAID",
        settledAmount: paid ? r.settledAmount : null,
        reason: paid ? r.reason : null,
        paymentMethod: paid ? r.paymentMethod : null,
        paidOn: paid ? r.paidOn : null,
        advance: advance.toFixed(2),
        balance: due ? (Number(due) - (paid ? Number(r.settledAmount ?? 0) : advance)).toFixed(2) : null,
        advances,
        pendingSalary: pendingSalary.get(r.userId) ?? null,
        pendingPay: pendingPay.get(r.userId) ?? null,
      };
    });
  });
}



export async function getSalarySummary(ctx: RequestContext, month: string) {
  const rows = await listSalaries(ctx, month);
  return { summary: summarize(month, rows), unpaid: rows.filter((r) => r.status === "UNPAID" && Number(r.amountDue) > 0) };
}

/** True when this caller's salary and advance changes must wait for the accountant: an owner in an outlet that has one. */
async function approvalRequired(tx: Tx, ctx: RequestContext) {
  if (ctx.isPlatformAdmin || can(ctx.role, "salary:approve")) return false;
  const [acc] = await tx.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.role, "ACCOUNTANT"), eq(memberships.status, "ACTIVE"))).limit(1);
  return !!acc;
}

export async function salaryApprovalRequired(ctx: RequestContext) {
  return withOutlet(ctx, (tx) => approvalRequired(tx, ctx));
}

type AuditMeta = { requestId?: string; requestedBy?: string };

async function queueRequest(tx: Tx, ctx: RequestContext, req: { kind: RequestKind; userId: string; advanceId?: string; month?: string; payload: Record<string, unknown>; snapshot: Record<string, unknown> }) {
  const dup = await tx.select({ id: salaryRequests.id }).from(salaryRequests).where(and(eq(salaryRequests.outletId, ctx.outletId), eq(salaryRequests.userId, req.userId), eq(salaryRequests.kind, req.kind), eq(salaryRequests.status, "PENDING"), req.advanceId ? eq(salaryRequests.advanceId, req.advanceId) : sql`true`)).limit(1);
  if (dup.length) throw new ServiceError("A request for this is already waiting for the accountant's approval.");
  const [row] = await tx.insert(salaryRequests).values({ outletId: ctx.outletId, kind: req.kind, userId: req.userId, advanceId: req.advanceId ?? null, month: req.month ?? null, payload: req.payload, snapshot: req.snapshot, requestedBy: ctx.userId }).returning({ id: salaryRequests.id });
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: `salary.request_${req.kind.toLowerCase()}`, entityType: "salary_request", entityId: row.id, before: req.snapshot, after: req.payload, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
}

async function applySalarySet(tx: Tx, ctx: RequestContext, userId: string, amount: string, meta: AuditMeta = {}) {
  const [before] = await tx.select({ monthlySalary: memberships.monthlySalary }).from(memberships).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"), notPayrollRoles)).limit(1);
  if (!before) throw new ServiceError("That staff member is not in this outlet.");
  await tx.update(memberships).set({ monthlySalary: amount }).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, userId)));
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "salary.rate_set", entityType: "membership", entityId: userId, before: { monthlySalary: before.monthlySalary }, after: { monthlySalary: amount, ...meta }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
}

/**
 * Only the owner sets what each person earns. When the outlet has an accountant
 * the change is a request until the accountant approves it.
 */
export async function setMonthlySalary(ctx: RequestContext, userId: string, amount: string): Promise<Outcome> {
  authorize(ctx, "salary:set");
  return withOutlet(ctx, async (tx) => {
    const [member] = await tx.select({ monthlySalary: memberships.monthlySalary }).from(memberships).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"), notPayrollRoles)).limit(1);
    if (!member) throw new ServiceError("That staff member is not in this outlet.");
    if (member.monthlySalary !== null && Number(member.monthlySalary) === Number(amount)) throw new ServiceError("That is already the monthly salary.");
    if (await approvalRequired(tx, ctx)) {
      await queueRequest(tx, ctx, { kind: "SALARY_SET", userId, payload: { monthlySalary: amount }, snapshot: { monthlySalary: member.monthlySalary } });
      return "requested" as const;
    }
    await applySalarySet(tx, ctx, userId, amount);
    return "applied" as const;
  });
}

/** Checks a payment and works out its totals. The amount typed is the final payment; advances count toward the total settled. */
async function preparePayment(tx: Tx, ctx: RequestContext, userId: string, input: SettleSalaryInput) {
  const month = monthStart(input.month);
  const [member] = await tx.select({ monthlySalary: memberships.monthlySalary }).from(memberships).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"), notPayrollRoles)).limit(1);
  if (!member) throw new ServiceError("That staff member is not in this outlet.");
  const [existing] = await tx.select({ amountDue: salaryPayments.amountDue, status: salaryPayments.status }).from(salaryPayments).where(and(eq(salaryPayments.outletId, ctx.outletId), eq(salaryPayments.userId, userId), eq(salaryPayments.month, month))).limit(1);
  if (existing?.status === "PAID") throw new ServiceError("This month is already marked as paid.");
  const due = existing?.amountDue ?? member.monthlySalary;
  if (!due || !(Number(due) > 0)) throw new ServiceError("Set a monthly salary for this staff member first.");
  const [adv] = await tx.select({ total: sql<string>`coalesce(sum(${salaryAdvances.amount}), 0)::text` }).from(salaryAdvances).where(and(eq(salaryAdvances.outletId, ctx.outletId), eq(salaryAdvances.userId, userId), eq(salaryAdvances.month, month)));
  const advance = Number(adv?.total ?? 0);
  const total = (Number(input.settledAmount) + advance).toFixed(2);
  const exact = Number(total) === Number(due);
  if (!exact && !input.reason) throw new ServiceError("The total paid (advances plus this payment) differs from the salary. Add a reason.");
  return { month, due, advance: advance.toFixed(2), total, reason: exact ? null : input.reason! };
}

async function applyPayment(tx: Tx, ctx: RequestContext, userId: string, input: SettleSalaryInput, meta: AuditMeta = {}) {
  const p = await preparePayment(tx, ctx, userId, input);
  const values = { amountDue: p.due, status: "PAID" as const, settledAmount: p.total, reason: p.reason, paymentMethod: input.paymentMethod, paidOn: input.paidOn, updatedBy: ctx.userId, updatedAt: new Date() };
  await tx.insert(salaryPayments).values({ outletId: ctx.outletId, userId, month: p.month, ...values }).onConflictDoUpdate({ target: [salaryPayments.outletId, salaryPayments.userId, salaryPayments.month], set: values });
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "salary.paid", entityType: "salary_payment", entityId: userId, after: { month: input.month, amountDue: p.due, settledAmount: input.settledAmount, total: p.total, paymentMethod: input.paymentMethod, paidOn: input.paidOn, reason: p.reason, ...meta }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
}

/**
 * Marks one staff member's month as paid. When the outlet has an accountant
 * and someone else (the owner) does this, it becomes a request the accountant
 * approves; the month stays unpaid until then. A total different from the
 * salary needs a reason.
 */
export async function settleSalary(ctx: RequestContext, userId: string, input: SettleSalaryInput): Promise<Outcome> {
  authorize(ctx, "salary:manage");
  return withOutlet(ctx, async (tx) => {
    if (await approvalRequired(tx, ctx)) {
      const p = await preparePayment(tx, ctx, userId, input);
      await queueRequest(tx, ctx, {
        kind: "SALARY_PAY", userId, month: p.month,
        payload: { settledAmount: input.settledAmount, total: p.total, paymentMethod: input.paymentMethod, paidOn: input.paidOn, reason: input.reason ?? null },
        snapshot: { amountDue: p.due, advance: p.advance },
      });
      return "requested" as const;
    }
    await applyPayment(tx, ctx, userId, input);
    return "applied" as const;
  });
}

export async function markSalaryUnpaid(ctx: RequestContext, userId: string, monthInput: string) {
  authorize(ctx, "salary:manage");
  const month = monthStart(monthInput);
  await withOutlet(ctx, async (tx) => {
    const updated = await tx.update(salaryPayments).set({ status: "UNPAID", settledAmount: null, reason: null, paymentMethod: null, paidOn: null, updatedBy: ctx.userId, updatedAt: sql`now()` }).where(and(eq(salaryPayments.outletId, ctx.outletId), eq(salaryPayments.userId, userId), eq(salaryPayments.month, month), eq(salaryPayments.status, "PAID"))).returning({ id: salaryPayments.id });
    if (!updated.length) throw new ServiceError("This salary is not marked as paid.");
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "salary.unpaid", entityType: "salary_payment", entityId: userId, after: { month: monthInput }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin });
  });
}

/** Locks the staff member's membership row so two advances at once cannot together exceed the salary. */
async function lockedBalance(tx: Tx, ctx: RequestContext, userId: string, month: string) {
  const [member] = await tx.select({ monthlySalary: memberships.monthlySalary }).from(memberships).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"), notPayrollRoles)).for("update").limit(1);
  if (!member) throw new ServiceError("That staff member is not in this outlet.");
  const [payment] = await tx.select({ status: salaryPayments.status }).from(salaryPayments).where(and(eq(salaryPayments.outletId, ctx.outletId), eq(salaryPayments.userId, userId), eq(salaryPayments.month, month))).limit(1);
  if (payment?.status === "PAID") throw new ServiceError("This month's salary is already marked as paid. Undo it first to change advances.");
  const [adv] = await tx.select({ total: sql<string>`coalesce(sum(${salaryAdvances.amount}), 0)::text` }).from(salaryAdvances).where(and(eq(salaryAdvances.outletId, ctx.outletId), eq(salaryAdvances.userId, userId), eq(salaryAdvances.month, month)));
  return { salary: member.monthlySalary, advances: Number(adv?.total ?? 0) };
}

async function applyAdvanceAdd(tx: Tx, ctx: RequestContext, userId: string, input: AdvanceInput, meta: AuditMeta = {}) {
  const month = monthStart(input.month);
  const { salary, advances } = await lockedBalance(tx, ctx, userId, month);
  if (!salary || !(Number(salary) > 0)) throw new ServiceError("Set a monthly salary for this staff member first.");
  const balance = Number(salary) - advances;
  if (Number(input.amount) > balance + 1e-9) throw new ServiceError(`The advance is more than the balance left (${balance.toFixed(2)}).`);
  const [row] = await tx.insert(salaryAdvances).values({ outletId: ctx.outletId, userId, month, amount: input.amount, paymentMethod: input.paymentMethod, paidOn: input.paidOn, note: input.note ?? null, createdBy: meta.requestedBy ?? ctx.userId }).returning({ id: salaryAdvances.id });
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "salary.advance_added", entityType: "salary_advance", entityId: row.id, after: { userId, month: input.month, amount: input.amount, paymentMethod: input.paymentMethod, paidOn: input.paidOn, note: input.note ?? null, ...meta }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
}

/** Owner or accountant hands over part of a month's salary early; an owner's entry waits for accountant approval. */
export async function addSalaryAdvance(ctx: RequestContext, userId: string, input: AdvanceInput): Promise<Outcome> {
  authorize(ctx, "salary:manage");
  return withOutlet(ctx, async (tx) => {
    const month = monthStart(input.month);
    const { salary, advances } = await lockedBalance(tx, ctx, userId, month);
    if (!salary || !(Number(salary) > 0)) throw new ServiceError("Set a monthly salary for this staff member first.");
    const balance = Number(salary) - advances;
    if (Number(input.amount) > balance + 1e-9) throw new ServiceError(`The advance is more than the balance left (${balance.toFixed(2)}).`);
    if (await approvalRequired(tx, ctx)) {
      await queueRequest(tx, ctx, { kind: "ADVANCE_ADD", userId, month, payload: { amount: input.amount, paymentMethod: input.paymentMethod, paidOn: input.paidOn, note: input.note ?? null }, snapshot: {} });
      return "requested" as const;
    }
    await applyAdvanceAdd(tx, ctx, userId, input);
    return "applied" as const;
  });
}

type AdvanceRow = typeof salaryAdvances.$inferSelect;

const advanceSnapshot = (a: AdvanceRow) => ({ amount: a.amount, paymentMethod: a.paymentMethod, paidOn: a.paidOn, note: a.note });

async function applyAdvanceEdit(tx: Tx, ctx: RequestContext, adv: AdvanceRow, input: AdvanceEditInput, meta: AuditMeta = {}) {
  const { salary, advances } = await lockedBalance(tx, ctx, adv.userId, adv.month);
  const room = Number(salary ?? 0) - (advances - Number(adv.amount));
  if (Number(input.amount) > room + 1e-9) throw new ServiceError(`The advance is more than the salary leaves room for (${Math.max(room, 0).toFixed(2)}).`);
  await tx.update(salaryAdvances).set({ amount: input.amount, paymentMethod: input.paymentMethod, paidOn: input.paidOn, note: input.note ?? null }).where(eq(salaryAdvances.id, adv.id));
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "salary.advance_edited", entityType: "salary_advance", entityId: adv.id, before: advanceSnapshot(adv), after: { amount: input.amount, paymentMethod: input.paymentMethod, paidOn: input.paidOn, note: input.note ?? null, ...meta }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
}

async function applyAdvanceDelete(tx: Tx, ctx: RequestContext, adv: AdvanceRow, meta: AuditMeta = {}) {
  await lockedBalance(tx, ctx, adv.userId, adv.month);
  await tx.delete(salaryAdvances).where(eq(salaryAdvances.id, adv.id));
  // Anything still waiting on this advance is moot now.
  await tx.update(salaryRequests).set({ status: "REJECTED", decidedBy: ctx.userId, decidedAt: sql`now()`, decisionNote: "The advance was removed." }).where(and(eq(salaryRequests.advanceId, adv.id), eq(salaryRequests.status, "PENDING"), meta.requestId ? sql`${salaryRequests.id} <> ${meta.requestId}` : sql`true`));
  await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: "salary.advance_removed", entityType: "salary_advance", entityId: adv.id, before: { userId: adv.userId, month: adv.month, ...advanceSnapshot(adv) }, after: meta.requestId ? { ...meta } : null, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
}

async function loadAdvance(tx: Tx, ctx: RequestContext, advanceId: string) {
  const [adv] = await tx.select().from(salaryAdvances).where(and(eq(salaryAdvances.id, advanceId), eq(salaryAdvances.outletId, ctx.outletId))).limit(1);
  if (!adv) throw new ServiceError("That advance no longer exists.");
  return adv;
}

/** Edits a logged advance while its month is unpaid. An owner's edit waits for the accountant's approval. */
export async function editSalaryAdvance(ctx: RequestContext, advanceId: string, input: AdvanceEditInput): Promise<Outcome> {
  authorize(ctx, "salary:manage");
  return withOutlet(ctx, async (tx) => {
    const adv = await loadAdvance(tx, ctx, advanceId);
    const { salary, advances } = await lockedBalance(tx, ctx, adv.userId, adv.month);
    const room = Number(salary ?? 0) - (advances - Number(adv.amount));
    if (Number(input.amount) > room + 1e-9) throw new ServiceError(`The advance is more than the salary leaves room for (${Math.max(room, 0).toFixed(2)}).`);
    if (await approvalRequired(tx, ctx)) {
      await queueRequest(tx, ctx, { kind: "ADVANCE_EDIT", userId: adv.userId, advanceId, month: adv.month, payload: { amount: input.amount, paymentMethod: input.paymentMethod, paidOn: input.paidOn, note: input.note ?? null }, snapshot: advanceSnapshot(adv) });
      return "requested" as const;
    }
    await applyAdvanceEdit(tx, ctx, adv, input);
    return "applied" as const;
  });
}

/** Removes a logged advance while its month is unpaid. An owner's removal waits for the accountant's approval. */
export async function deleteSalaryAdvance(ctx: RequestContext, advanceId: string): Promise<Outcome> {
  authorize(ctx, "salary:manage");
  return withOutlet(ctx, async (tx) => {
    const adv = await loadAdvance(tx, ctx, advanceId);
    await lockedBalance(tx, ctx, adv.userId, adv.month);
    if (await approvalRequired(tx, ctx)) {
      await queueRequest(tx, ctx, { kind: "ADVANCE_DELETE", userId: adv.userId, advanceId, month: adv.month, payload: {}, snapshot: advanceSnapshot(adv) });
      return "requested" as const;
    }
    await applyAdvanceDelete(tx, ctx, adv);
    return "applied" as const;
  });
}

/** The accountant approves or rejects a waiting change; approving applies it in the same transaction. */
export async function decideSalaryRequest(ctx: RequestContext, requestId: string, decision: "APPROVE" | "REJECT", note?: string) {
  authorize(ctx, "salary:approve");
  await withOutlet(ctx, async (tx) => {
    const [req] = await tx.select().from(salaryRequests).where(and(eq(salaryRequests.id, requestId), eq(salaryRequests.outletId, ctx.outletId))).for("update").limit(1);
    if (!req) throw new ServiceError("That request no longer exists.");
    if (req.status !== "PENDING") throw new ServiceError(`This request was already ${req.status.toLowerCase()}.`);
    if (decision === "REJECT" && !note) throw new ServiceError("Add a short reason so the owner knows why it was rejected.");
    if (decision === "APPROVE") {
      const meta = { requestId: req.id, requestedBy: req.requestedBy };
      const p = req.payload as { monthlySalary?: string; amount?: string; settledAmount?: string; reason?: string | null; paymentMethod?: AdvanceEditInput["paymentMethod"]; paidOn?: string; note?: string | null };
      if (req.kind === "SALARY_SET") await applySalarySet(tx, ctx, req.userId, p.monthlySalary!, meta);
      else if (req.kind === "SALARY_PAY") {
        await applyPayment(tx, ctx, req.userId, { month: req.month!.slice(0, 7), settledAmount: p.settledAmount!, paymentMethod: p.paymentMethod!, paidOn: p.paidOn!, reason: p.reason ?? undefined } as SettleSalaryInput, meta);
      }
      else if (req.kind === "ADVANCE_ADD") {
        await applyAdvanceAdd(tx, ctx, req.userId, { month: req.month!.slice(0, 7), amount: p.amount!, paymentMethod: p.paymentMethod!, paidOn: p.paidOn!, note: p.note ?? undefined }, meta);
      } else {
        const adv = await loadAdvance(tx, ctx, req.advanceId!);
        if (req.kind === "ADVANCE_DELETE") await applyAdvanceDelete(tx, ctx, adv, meta);
        else await applyAdvanceEdit(tx, ctx, adv, { amount: p.amount!, paymentMethod: p.paymentMethod!, paidOn: p.paidOn!, note: p.note ?? undefined }, meta);
      }
    }
    await tx.update(salaryRequests).set({ status: decision === "APPROVE" ? "APPROVED" : "REJECTED", decidedBy: ctx.userId, decidedAt: sql`now()`, decisionNote: note || null }).where(eq(salaryRequests.id, req.id));
    await tx.insert(auditLog).values({ outletId: ctx.outletId, actorId: ctx.userId, action: decision === "APPROVE" ? "salary.request_approved" : "salary.request_rejected", entityType: "salary_request", entityId: req.id, before: req.snapshot, after: { kind: req.kind, ...req.payload, note: note || null }, reason: ctx.adminReason, adminAction: ctx.isPlatformAdmin, ipAddress: ctx.ipAddress, userAgent: ctx.userAgent });
  });
}

function selectSalaryRequests(tx: Tx) {
  const staff = alias(users, "staff");
  const requester = alias(users, "requester");
  const decider = alias(users, "decider");
  return tx
      .select({ id: salaryRequests.id, kind: salaryRequests.kind, status: salaryRequests.status, userId: salaryRequests.userId, staffName: staff.name, month: salaryRequests.month, payload: salaryRequests.payload, snapshot: salaryRequests.snapshot, requestedByName: requester.name, requestedAt: sql<string>`${salaryRequests.requestedAt}::text`, decidedByName: decider.name, decidedAt: sql<string | null>`${salaryRequests.decidedAt}::text`, decisionNote: salaryRequests.decisionNote })
      .from(salaryRequests)
      .innerJoin(staff, eq(salaryRequests.userId, staff.id))
      .innerJoin(requester, eq(salaryRequests.requestedBy, requester.id))
      .leftJoin(decider, eq(salaryRequests.decidedBy, decider.id));
}

export async function listSalaryRequests(ctx: RequestContext): Promise<SalaryRequestRow[]> {
  authorizeReadAny(ctx, ["salary:manage"]);
  return withOutlet(ctx, (tx) => selectSalaryRequests(tx)
    .where(and(eq(salaryRequests.outletId, ctx.outletId), eq(salaryRequests.status, "PENDING")))
    .orderBy(asc(salaryRequests.requestedAt)));
}

export async function getStaffSalaryHistory(ctx: RequestContext, userId: string) {
  authorizeReadAny(ctx, ["salary:manage"]);
  return withOutlet(ctx, async (tx) => {
    const history = await salaryHistory(tx, ctx, userId);
    if (!history) return null;
    const decisions = await selectSalaryRequests(tx)
      .where(and(eq(salaryRequests.outletId, ctx.outletId), eq(salaryRequests.userId, userId), sql`${salaryRequests.status} <> 'PENDING'`))
      .orderBy(asc(salaryRequests.decidedAt));
    return { ...history, decisions };
  });
}

/**
 * The signed-in person's own salary logs for one month (YYYY-MM): payments,
 * payment reversals and advances.
 */
export async function getMySalaryLogs(ctx: RequestContext, month: string) {
  authorizeReadAny(ctx, ["salary:self"]);
  return withOutlet(ctx, async (tx) => {
    const history = await salaryHistory(tx, ctx, ctx.userId);
    if (!history) return null;
    const ym = (v: unknown) => (typeof v === "string" ? v.slice(0, 7) : null);
    // Advance edits don't carry the month; take it from the advance's "added" or "removed" entry.
    const advanceMonth = new Map<string, string>();
    for (const u of history.updates) {
      const b = (u.before ?? {}) as Record<string, unknown>, a = (u.after ?? {}) as Record<string, unknown>;
      const m = ym(a.month) ?? ym(b.month);
      if (u.entityId && m && u.action.startsWith("salary.advance_")) advanceMonth.set(u.entityId, m);
    }
    const updates = history.updates.filter((u) => {
      if (u.action === "salary.rate_set") return false;
      const b = (u.before ?? {}) as Record<string, unknown>, a = (u.after ?? {}) as Record<string, unknown>;
      const m = ym(a.month) ?? ym(b.month) ?? (u.entityId ? advanceMonth.get(u.entityId) ?? null : null);
      return m === month;
    });
    return { name: history.name, updates };
  });
}

/** Recorded salary updates shared by the staff and personal salary logs. */
async function salaryHistory(tx: Tx, ctx: RequestContext, userId: string) {
  const [staff] = await tx.select({ name: users.name })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, userId), notPayrollRoles));
  if (!staff) return null;

  const advanceOwner = alias(auditLog, "advance_owner");
  const updates = await tx.select({
    id: auditLog.id,
    action: auditLog.action,
    entityId: auditLog.entityId,
    before: auditLog.before,
    after: auditLog.after,
    at: sql<string>`${auditLog.createdAt}::text`,
    actor: users.name,
  })
    .from(auditLog)
    .innerJoin(users, eq(auditLog.actorId, users.id))
    .where(and(eq(auditLog.outletId, ctx.outletId), sql`(
      (${auditLog.entityId} = ${userId} and ${auditLog.action} in ('salary.rate_set', 'salary.paid', 'salary.unpaid'))
      or (${auditLog.action} in ('salary.advance_added', 'salary.advance_edited', 'salary.advance_removed')
        and exists (
          select 1 from ${auditLog} as "advance_owner"
          where ${advanceOwner.outletId} = ${ctx.outletId}
            and ${advanceOwner.entityId} = ${auditLog.entityId}
            and (
              (${advanceOwner.action} = 'salary.advance_added' and ${advanceOwner.after}->>'userId' = ${userId})
              or (${advanceOwner.action} = 'salary.advance_removed' and ${advanceOwner.before}->>'userId' = ${userId})
            )
        )
      )
    )`))
    // Oldest first, so the logs read in the order things happened.
    .orderBy(asc(auditLog.createdAt), asc(auditLog.id));

  return { name: staff.name, updates };
}

export type MySalaryMonth = {
  month: string;
  /** The month is not over yet, so it can't be paid. */
  current: boolean;
  salary: string | null;
  advance: string;
  advances: { amount: string; paidOn: string; paymentMethod: string }[];
  status: "PAID" | "UNPAID";
  /** Everything received for the month: advances plus the final payment (settled), or just advances so far. */
  received: string;
  paidOn: string | null;
  paymentMethod: string | null;
  reason: string | null;
  balance: string | null;
};

/**
 * The signed-in person's own salary, one row per month (newest first, the
 * current month included): salary due, advances taken, what was paid and when.
 * Months start when they joined the outlet, so a month before that is never
 * shown as owed, unless a payment or advance was actually recorded for it.
 * Unpaid months use today's monthly salary, as the Salaries page does.
 */
export async function getMySalary(ctx: RequestContext, today: string): Promise<MySalaryMonth[]> {
  authorizeReadAny(ctx, ["salary:self"]);
  return withOutlet(ctx, async (tx) => {
    const [me] = await tx.select({ monthlySalary: memberships.monthlySalary, joined: sql<string>`to_char(${memberships.createdAt} at time zone 'Asia/Kolkata', 'YYYY-MM')` }).from(memberships).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.userId, ctx.userId))).limit(1);
    const payments = await tx.select().from(salaryPayments).where(and(eq(salaryPayments.outletId, ctx.outletId), eq(salaryPayments.userId, ctx.userId)));
    const advances = await tx.select({ month: salaryAdvances.month, amount: salaryAdvances.amount, paidOn: salaryAdvances.paidOn, paymentMethod: salaryAdvances.paymentMethod }).from(salaryAdvances)
      .where(and(eq(salaryAdvances.outletId, ctx.outletId), eq(salaryAdvances.userId, ctx.userId))).orderBy(asc(salaryAdvances.paidOn));
    const thisMonth = today.slice(0, 7);
    const recorded = new Set([...payments.map((p) => p.month.slice(0, 7)), ...advances.map((a) => a.month.slice(0, 7))]);
    const months = payrollMonths(today, true, null).filter((m) => !me?.joined || m >= me.joined || recorded.has(m));
    return months.map((month) => {
      const pay = payments.find((p) => p.month === monthStart(month) && p.status === "PAID");
      const taken = advances.filter((a) => a.month === monthStart(month));
      const advance = taken.reduce((t, a) => t + Number(a.amount), 0);
      const salary = pay ? pay.amountDue : me?.monthlySalary ?? null;
      return {
        month,
        current: month === thisMonth,
        salary,
        advance: advance.toFixed(2),
        advances: taken.map((a) => ({ amount: a.amount, paidOn: a.paidOn, paymentMethod: a.paymentMethod })),
        status: pay ? "PAID" : "UNPAID",
        // A settled month's total already includes its advances.
        received: (pay ? Number(pay.settledAmount ?? 0) : advance).toFixed(2),
        paidOn: pay ? pay.paidOn : null,
        paymentMethod: pay ? pay.paymentMethod : null,
        reason: pay ? pay.reason : null,
        balance: salary ? (Number(salary) - (pay ? Number(pay.settledAmount ?? 0) : advance)).toFixed(2) : null,
      };
    });
  });
}
