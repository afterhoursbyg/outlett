import { notifyBillingChange, type BillingChange } from "../changes";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { auditLog, memberships, subOutlets, users } from "@outlett/database/schema";
import { effectiveBillingPermissions, parseBillingPermissions, type BillingRole } from "@outlett/auth/billing-permissions";
import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext } from "../../auth/session";
import { createTable, deleteTable, setTableActive, updateTable } from "../services/billing";
import { tableSchema } from "@outlett/validators/billing";

import type { ActionState } from "../../../server/action-state";

async function run(fn: () => Promise<string>, outletId?: string, change: BillingChange = "orders"): Promise<ActionState> {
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
  }, ctx.outletId);
}

export async function toggleTableAction(outletSlug: string, tableId: string, active: boolean): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => `Table ${await setTableActive(ctx, tableId, active)} turned ${active ? "on" : "off"}.`, ctx.outletId);
}

export async function deleteTableAction(outletSlug: string, tableId: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  return run(async () => `Table ${await deleteTable(ctx, tableId)} deleted.`, ctx.outletId);
}

/** Owner sets what one biller or waiter may do in the billing app. */
export async function saveBillingPermissionsAction(outletSlug: string, userId: string, role: BillingRole, permissions: string[]): Promise<ActionState> {
  const { access, session } = await requireOutletContext(outletSlug);
  if (access.role !== "OWNER") return { ok: false, message: "Only an owner can change billing permissions.", at: Date.now() };
  const next = parseBillingPermissions(permissions);
  return run(async () => {
    const name = await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      const [before] = await tx.select({ role: memberships.role, billingPermissions: memberships.billingPermissions }).from(memberships).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"))).for("update").limit(1);
      if (!before || before.role !== role) throw new ServiceError("This person is no longer assigned to this app.");
      await tx.update(memberships).set({ billingPermissions: next }).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId)));
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.updated", entityType: "membership", entityId: userId, before: { billingPermissions: effectiveBillingPermissions(before.role, before.billingPermissions) }, after: { billingPermissions: next }, adminAction: false });
      const res = await tx.execute<{ name: string }>(sql`select name from users where id = ${userId}`);
      return res.rows[0]?.name ?? "This person";
    });
    return `${name}'s billing permissions saved.`;
  }, access.outletId, "session");
}

/** Add a Staff member with their selected permissions, or return them to Staff. */
export async function setBillingRoleAction(outletSlug: string, userId: string, role: BillingRole, permissions: string[] | null): Promise<ActionState> {
  const { access, session } = await requireOutletContext(outletSlug);
  if (access.role !== "OWNER") return { ok: false, message: "Only an owner can assign billing roles.", at: Date.now() };
  const next = permissions === null ? null : parseBillingPermissions(permissions);
  return run(async () => {
    if (next?.length === 0) throw new ServiceError("Select at least one permission.");
    const roleLabel = role === "WAITER" ? "Captain" : "Biller";
    return db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      const member = and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"));
      const [before] = await tx.select({
        role: memberships.role, billingPermissions: memberships.billingPermissions, subOutletId: memberships.subOutletId,
        name: users.name, userStatus: users.status, platformAdmin: users.platformAdmin,
      }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
        .where(member).for("update", { of: memberships }).limit(1);
      if (!before || before.role !== (next ? "STAFF" : role)) {
        throw new ServiceError(next ? "Choose a person who is currently Staff." : "This person is no longer assigned to this app.");
      }
      if (next) {
        const [location] = before.subOutletId ? await tx.select({ id: subOutlets.id }).from(subOutlets)
          .where(and(eq(subOutlets.id, before.subOutletId), eq(subOutlets.outletId, access.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))) : [];
        if (before.userStatus !== "ACTIVE" || before.platformAdmin || !location) {
          throw new ServiceError("Choose an active Staff account assigned to an active sub-outlet.");
        }
      }
      const newRole = next ? role : "STAFF";
      await tx.update(memberships).set({ role: newRole, billingPermissions: next }).where(member);
      await tx.insert(auditLog).values({
        outletId: access.outletId, actorId: session.user.id, action: "staff.updated", entityType: "membership", entityId: userId,
        before: { role: before.role, billingPermissions: effectiveBillingPermissions(before.role, before.billingPermissions) },
        after: { role: newRole, billingPermissions: next ?? [] }, adminAction: false,
      });
      return next ? `${before.name} added as ${roleLabel}.` : `${before.name} moved to Staff.`;
    });
  }, access.outletId, "session");
}
