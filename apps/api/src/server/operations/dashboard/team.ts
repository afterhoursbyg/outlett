import { effectiveBillingPermissions, isBillingRole } from "@outlett/auth/billing-permissions";
import { and, eq, ne, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { auditLog, memberships, sessions, subOutlets, users } from "@outlett/database/schema";
import { auth } from "@outlett/auth/auth";
import { isSubOutletRole } from "@outlett/auth/permissions";
import { isPinUser } from "@outlett/auth/pin";
import { requireOutletAccess } from "../../session";
import { provisionAuthUser } from "@outlett/services/users";
import { credentialIssue, firstIssue, pinSchema, staffEditSchema, staffSchema } from "@outlett/validators/accounts";

import type { TeamState } from "./team-state";

export async function createStaffUser(outletSlug: string, _: TeamState, formData: FormData): Promise<TeamState> {
  const { session, access } = await requireOutletAccess(outletSlug);
  if (access.role !== "OWNER") return { ok: false, message: "Only an outlet owner can create staff accounts.", at: Date.now() };
  const parsed = staffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error), at: Date.now() };
  if (isBillingRole(parsed.data.role)) return { ok: false, message: "Create the account as Staff, then grant app access in Billing.", at: Date.now() };
  const issue = credentialIssue(parsed.data.role, parsed.data.password);
  if (issue) return { ok: false, message: issue, at: Date.now() };
  // Billers, waiters and staff belong to one sub-outlet; every other role sees all of them.
  const subOutletId = isSubOutletRole(parsed.data.role) ? parsed.data.subOutletId ?? null : null;
  if (isSubOutletRole(parsed.data.role) && !(subOutletId && (await assignableSubOutlet(access.outletId, subOutletId)))) {
    return { ok: false, message: "Choose the sub-outlet this person works in.", at: Date.now() };
  }

  try {
    const provisioned = await provisionAuthUser({ ...parsed.data, outletCode: access.outletCode });
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      await tx.insert(memberships).values({ userId: provisioned.userId, outletId: access.outletId, role: parsed.data.role, subOutletId, createdBy: session.user.id }).onConflictDoUpdate({ target: [memberships.userId, memberships.outletId], set: { role: parsed.data.role, subOutletId, status: "ACTIVE", billingPermissions: null } });
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.provisioned", entityType: "membership", entityId: provisioned.userId, after: { email: parsed.data.email, username: parsed.data.username, role: parsed.data.role, subOutletId }, adminAction: false });
    });

    return { ok: true, message: provisioned.created ? `${parsed.data.name} can now sign in with Outlet ID ${access.outletCode} and username ${parsed.data.username}. Their temporary ${parsed.data.role === "OWNER" ? "password" : "PIN"} is saved and will not be shown again.` : `${parsed.data.email} already had an account; it now has the ${parsed.data.role.toLowerCase()} role here.`, at: Date.now() };
  } catch (error) {
    console.error("createStaffUser failed", error);
    return { ok: false, message: "That username is already taken in this outlet, or the account could not be created.", at: Date.now() };
  }
}


/** The member must belong to this outlet and be a PIN user (not an owner anywhere, not a platform admin). */
async function staffTarget(outletSlug: string, userId: string) {
  const { session, access } = await requireOutletAccess(outletSlug);
  if (access.role !== "OWNER") throw new Error("Only an outlet owner can do that.");
  const member = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
    const [row] = await tx.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"))).limit(1);
    return row;
  });
  if (!member || !(await isPinUser(userId))) throw new Error("That account cannot be managed here.");
  return { session, access };
}

async function setUserState(userId: string, values: { status: "ACTIVE"; failedSignIns: number }) {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    await tx.update(users).set(values).where(eq(users.id, userId));
  });
}

export async function unlockStaffUser(outletSlug: string, userId: string): Promise<TeamState> {
  try {
    const { session, access } = await staffTarget(outletSlug, userId);
    await setUserState(userId, { status: "ACTIVE", failedSignIns: 0 });
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.unlocked", entityType: "membership", entityId: userId, adminAction: false });
    });

    return { ok: true, message: "Account unlocked.", at: Date.now() };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not unlock the account.", at: Date.now() };
  }
}

export async function resetStaffPin(outletSlug: string, userId: string, _: TeamState, formData: FormData): Promise<TeamState> {
  const parsed = pinSchema.safeParse(String(formData.get("pin") ?? ""));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Enter a 6-digit PIN.", at: Date.now() };
  try {
    const { session, access } = await staffTarget(outletSlug, userId);
    const context = await auth.$context;
    await context.internalAdapter.updatePassword(userId, await context.password.hash(parsed.data));
    await db.delete(sessions).where(eq(sessions.userId, userId));
    await setUserState(userId, { status: "ACTIVE", failedSignIns: 0 });
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.pin_reset", entityType: "membership", entityId: userId, adminAction: false });
    });

    return { ok: true, message: "PIN saved. They have been signed out everywhere.", at: Date.now() };
  } catch (error) {
    console.error("resetStaffPin failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Could not reset the PIN.", at: Date.now() };
  }
}

/** An active, ordinary sub-outlet of this outlet (not Outlet Store): the only places billers, waiters and staff can be assigned. */
async function assignableSubOutlet(outletId: string, subOutletId: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${outletId}, true)`);
    const [row] = await tx.select({ id: subOutlets.id, name: subOutlets.name }).from(subOutlets).where(and(eq(subOutlets.id, subOutletId), eq(subOutlets.outletId, outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).limit(1);
    return row ?? null;
  });
}

/**
 * Owner edits a staff member: name, email, role and (billers, waiters and
 * staff) the sub-outlet they work in. Changes apply from their next page load.
 */
export async function updateStaffMember(outletSlug: string, userId: string, _: TeamState, formData: FormData): Promise<TeamState> {
  const parsed = staffEditSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error), at: Date.now() };
  const input = parsed.data;
  try {
    const { session, access } = await staffTarget(outletSlug, userId);
    // Billers, waiters and staff need a sub-outlet; every other role sees all of them.
    const subOutletId = isSubOutletRole(input.role) ? input.subOutletId ?? null : null;
    if (isSubOutletRole(input.role) && !(subOutletId && (await assignableSubOutlet(access.outletId, subOutletId)))) {
      return { ok: false, message: "Choose the sub-outlet this person works in.", at: Date.now() };
    }
    const email = input.email.trim().toLowerCase();
    const result = await db.transaction(async (tx) => {
      // Name and email belong to the person's account, which is shared if they also work at another outlet.
      await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
      const [user] = await tx.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
      const [before] = await tx.select({ role: memberships.role, subOutletId: memberships.subOutletId, billingPermissions: memberships.billingPermissions }).from(memberships).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"))).for("update").limit(1);
      if (!user || !before) return { error: "That account cannot be managed here." };
      if (isBillingRole(input.role) && input.role !== before.role) return { error: "App roles are assigned in Billing." };
      const accountChanged = user.name !== input.name || user.email !== email;
      if (accountChanged) {
        const [elsewhere] = await tx.select({ outletId: memberships.outletId }).from(memberships).where(and(eq(memberships.userId, userId), ne(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE"))).limit(1);
        if (elsewhere) return { error: "This person also works at another outlet, so their name and email can't be changed from here." };
        const [taken] = await tx.select({ id: users.id }).from(users).where(and(eq(users.email, email), ne(users.id, userId))).limit(1);
        if (taken) return { error: "Another account already uses that email." };
        await tx.update(users).set({ name: input.name, email }).where(eq(users.id, userId));
      }
      // A role change clears the old app grant.
      const billingPermissions = input.role === before.role ? before.billingPermissions : null;
      await tx.update(memberships).set({ role: input.role, subOutletId, billingPermissions }).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId)));
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.updated", entityType: "membership", entityId: userId, before: { name: user.name, email: user.email, role: before.role, subOutletId: before.subOutletId, billingPermissions: effectiveBillingPermissions(before.role, before.billingPermissions) }, after: { name: input.name, email, role: input.role, subOutletId, billingPermissions: effectiveBillingPermissions(input.role, billingPermissions) }, adminAction: false });
      return { error: null };
    });
    if (result.error) return { ok: false, message: result.error, at: Date.now() };

    return { ok: true, message: `${input.name} updated.`, at: Date.now() };
  } catch (error) {
    console.error("updateStaffMember failed", error);
    return { ok: false, message: error instanceof Error ? error.message : "Could not update this team member.", at: Date.now() };
  }
}
