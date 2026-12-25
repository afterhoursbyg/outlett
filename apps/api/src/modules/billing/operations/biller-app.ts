import { notifyBillingChange, type BillingChange } from "../changes";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { accounts, auditLog, billingAppAssignments, memberships, subOutlets, users } from "@outlett/database/schema";
import { parseBillingPermissions, type BillingRole } from "@outlett/auth/billing-permissions";
import { ServiceError } from "@outlett/auth/context";
import { limitPublicAttempts } from "../../auth/services/outlet-lookup-limit";
import { requestHeaders } from "../../../server/request-context";
import { findBillingAppAssignment } from "../repositories/app-assignments";
import { requireOutletContext } from "../../auth/session";
import { createTable, deleteTable, setTableActive, updateTable } from "../services/billing";
import { hashSecret, isPinUser, verifySecret } from "@outlett/auth/pin";
import { pinSchema } from "@outlett/validators/accounts";
import { tableSchema } from "@outlett/validators/billing";

import type { ActionState } from "../../../server/action-state";

async function run(fn: () => Promise<string>, outletId?: string, change: BillingChange = "session"): Promise<ActionState> {
  try {
    const message = await fn();
    if (outletId) notifyBillingChange(outletId, change);
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved.", at: Date.now() };
  }
}

export async function saveTableAction(outletSlug: string, tableId: string | null, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = tableSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again.", at: Date.now() };
  return run(async () => {
    if (tableId) await updateTable(ctx, tableId, parsed.data);
    else await createTable(ctx, parsed.data);
    return tableId ? `Table ${parsed.data.name} saved.` : `Table ${parsed.data.name} added to ${parsed.data.area}.`;
  }, tableId === null ? ctx.outletId : undefined, "orders");
}

export async function toggleTableAction(outletSlug: string, tableId: string, active: boolean): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => `Table ${await setTableActive(ctx, tableId, active)} turned ${active ? "on" : "off"}.`, ctx.outletId, "orders");
}

export async function deleteTableAction(outletSlug: string, tableId: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => `Table ${await deleteTable(ctx, tableId)} deleted.`, ctx.outletId, "orders");
}

type AssignmentChange =
  | { kind: "add"; permissions: string[]; subOutletId?: string | null; pin?: string | null }
  | { kind: "edit"; permissions: string[] }
  | { kind: "remove" };

async function changeAssignment(outletSlug: string, userId: string, role: BillingRole, change: AssignmentChange): Promise<ActionState> {
  const { access, session } = await requireOutletContext(outletSlug);
  if (access.role !== "OWNER") return { ok: false, message: "Only an owner can assign app access.", at: Date.now() };
  const permissions = change.kind === "remove" ? [] : parseBillingPermissions(change.permissions);
  return run(async () => db.transaction(async (tx) => {
    if (change.kind !== "remove" && permissions.length === 0) throw new ServiceError("Select at least one permission.");
    await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
    const [member] = await tx.select({ name: users.name, subOutletId: memberships.subOutletId, role: memberships.role })
      .from(memberships).innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId),
        eq(memberships.status, "ACTIVE"), change.kind === "add" ? eq(users.status, "ACTIVE") : undefined, eq(users.platformAdmin, false)))
      .for("update", { of: memberships });
    if (!member) throw new ServiceError("Choose an active member of this outlet.");

    const key = { outletId: access.outletId, userId, role };
    const scope = and(eq(billingAppAssignments.outletId, key.outletId), eq(billingAppAssignments.userId, userId), eq(billingAppAssignments.role, role));
    const [before] = await tx.select().from(billingAppAssignments).where(scope);
    if (change.kind === "add" && before) throw new ServiceError("This person already has access to this app.");
    if (change.kind !== "add" && !before) throw new ServiceError("This app assignment no longer exists.");

    const subOutletId = change.kind === "add" ? (change.subOutletId ?? member.subOutletId) : before?.subOutletId;
    if (change.kind === "add") {
      const [location] = subOutletId ? await tx.select({ id: subOutlets.id }).from(subOutlets)
        .where(and(eq(subOutlets.id, subOutletId), eq(subOutlets.outletId, access.outletId),
          eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).for("share") : [];
      if (!location) throw new ServiceError("Choose an active sub-outlet for this app.");
      let pinHash: string | undefined;
      if (change.pin != null) {
        if (member.role !== "OWNER") throw new ServiceError("App PIN setup here is only for owners.");
        const validated = pinSchema.safeParse(change.pin);
        if (!validated.success) throw new ServiceError("Enter a six-digit PIN.");
        pinHash = await hashSecret(validated.data);
      }
      await tx.insert(billingAppAssignments).values({ ...key, subOutletId: location.id, permissions, pinHash });
    } else if (change.kind === "edit") {
      await tx.update(billingAppAssignments).set({ permissions }).where(scope);
    } else {
      await tx.delete(billingAppAssignments).where(scope);
    }

    const app = role === "WAITER" ? "Captain" : "Billing";
    await tx.insert(auditLog).values({
      outletId: access.outletId, actorId: session.user.id, action: "staff.updated", entityType: "membership", entityId: userId,
      before: { billingPermissions: before?.permissions ?? [], subOutletId: before?.subOutletId },
      after: { billingApp: app, billingPermissions: permissions, subOutletId: change.kind === "remove" ? null : subOutletId },
      adminAction: false,
    });
    return change.kind === "remove" ? `${app} access removed for ${member.name}.`
      : change.kind === "add" ? `${app} access granted to ${member.name}.` : `${app} permissions saved.`;
  }), access.outletId);
}

export function saveBillingPermissionsAction(outletSlug: string, userId: string, role: BillingRole, permissions: string[]) {
  return changeAssignment(outletSlug, userId, role, { kind: "edit", permissions });
}

export function setBillingRoleAction(outletSlug: string, userId: string, role: BillingRole, permissions: string[] | null, subOutletId?: string | null, pin?: string | null) {
  return changeAssignment(outletSlug, userId, role, permissions === null ? { kind: "remove" } : { kind: "add", permissions, subOutletId, pin });
}

export async function changeAppPinAction(outletSlug: string, role: BillingRole, password: string, pin: string) {
  const { access, session } = await requireOutletContext(outletSlug);
  await limitPublicAttempts(requestHeaders(), "app-pin-change", 5, "Too many attempts. Wait five minutes and try again.", session.user.id);
  return run(async () => {
    const validated = pinSchema.safeParse(pin);
    if (!validated.success) throw new ServiceError("Enter a six-digit PIN.");
    const assignment = await findBillingAppAssignment(session.user.id, role, { slug: outletSlug });
    if (!assignment) throw new ServiceError("You do not have an active assignment for this app.");
    if (await isPinUser(session.user.id)) throw new ServiceError("Use the Change PIN form for your staff account.");
    return db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      const [account] = await tx.select({ password: accounts.password }).from(accounts).where(and(
        eq(accounts.userId, session.user.id), eq(accounts.providerId, "credential"),
      )).for("share");
      if (!account?.password || !(await verifySecret({ hash: account.password, password }))) {
        throw new ServiceError("Your current password is incorrect.");
      }
      const [updated] = await tx.update(billingAppAssignments).set({ pinHash: await hashSecret(validated.data) }).where(and(
        eq(billingAppAssignments.outletId, access.outletId), eq(billingAppAssignments.userId, session.user.id),
        eq(billingAppAssignments.role, role),
      )).returning({ userId: billingAppAssignments.userId });
      if (!updated) throw new ServiceError("You do not have an active assignment for this app.");
      await tx.insert(auditLog).values({
        outletId: access.outletId, actorId: session.user.id, action: "staff.app_pin_changed",
        entityType: "membership", entityId: session.user.id, after: { billingApp: role === "BILLER" ? "Billing" : "Captain" },
      });
      return `${role === "BILLER" ? "Billing" : "Captain"} PIN updated.`;
    });
  }, access.outletId);
}
