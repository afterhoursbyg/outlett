import { z } from "zod";
import { effectiveBillingPermissions, isBillingRole } from "@outlett/auth/billing-permissions";
import { and, eq, ne, sql } from "drizzle-orm";

import { toInternalUsername } from "@core/lib/outlet-username";
import { db } from "@outlett/database";
import { accounts, auditLog, billingAppAssignments, memberships, sessions, subOutlets, users } from "@outlett/database/schema";
import { isSubOutletRole } from "@outlett/auth/permissions";
import { hashSecret, isStaffAccount } from "@outlett/auth/pin";
import { ServiceError } from "@outlett/auth/context";
import { requireOutletAccess } from "../../auth/session";
import { assertOutletUsernameAvailable, insertCredentialUser, lockOutletUsernames } from "../../auth/services/users";
import { credentialIssue, firstIssue, pinSchema, staffEditSchema, staffSchema } from "@outlett/validators/accounts";

import type { TeamState } from "./team-state";

export async function createStaffUser(outletSlug: string, _: TeamState, formData: FormData): Promise<TeamState> {
  const { session, access } = await requireOutletAccess(outletSlug);
  if (access.role !== "OWNER") return { ok: false, message: "Only an outlet owner can create staff accounts.", at: Date.now() };
  const parsed = staffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error), at: Date.now() };
  if (parsed.data.role === "OWNER") return { ok: false, message: "Ask a platform administrator to add an owner.", at: Date.now() };
  if (isBillingRole(parsed.data.role)) return { ok: false, message: "Create the account as Staff, then grant app access in Billing.", at: Date.now() };
  const issue = credentialIssue(parsed.data.role, parsed.data.password);
  if (issue) return { ok: false, message: issue, at: Date.now() };
  // Billers, waiters and staff belong to one sub-outlet; every other role sees all of them.
  const subOutletId = isSubOutletRole(parsed.data.role) ? parsed.data.subOutletId ?? null : null;
  if (isSubOutletRole(parsed.data.role) && !(subOutletId && (await assignableSubOutlet(access.outletId, subOutletId)))) {
    return { ok: false, message: "Choose the sub-outlet this person works in.", at: Date.now() };
  }

  try {
    const passwordHash = await hashSecret(parsed.data.password);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
      await lockOutletUsernames(tx, access.outletId);
      await assertOutletUsernameAvailable(tx, access.outletId, parsed.data.username);
      const userId = await insertCredentialUser(tx, { ...parsed.data, outletCode: access.outletCode, passwordHash });
      await tx.insert(memberships).values({ userId, outletId: access.outletId, role: parsed.data.role, subOutletId, createdBy: session.user.id });
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.provisioned", entityType: "membership", entityId: userId, after: { username: parsed.data.username, role: parsed.data.role, subOutletId }, adminAction: false });
    });

    return { ok: true, message: `${parsed.data.name} can now sign in with Outlet ID ${access.outletCode} and username ${parsed.data.username}.`, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error("Staff provisioning failed");
    return { ok: false, message: "The account could not be created.", at: Date.now() };
  }
}


/** The member must belong to this outlet and be eligible for staff account management. */
async function staffTarget(outletSlug: string, userId: string) {
  const { session, access } = await requireOutletAccess(outletSlug);
  if (access.role !== "OWNER") throw new Error("Only an outlet owner can do that.");
  const member = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
    const [row] = await tx.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"))).limit(1);
    return row;
  });
  if (!member || !(await isStaffAccount(userId))) throw new Error("That account cannot be managed here.");
  return { session, access };
}

async function updateStaffCredential(outletSlug: string, userId: string, pin?: string): Promise<TeamState> {
  const { session, access } = await requireOutletAccess(outletSlug);
  if (access.role !== "OWNER" || !z.uuid().safeParse(userId).success) {
    return { ok: false, message: "That account cannot be managed here.", at: Date.now() };
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ status: users.status, platformAdmin: users.platformAdmin })
      .from(users).where(eq(users.id, userId)).for("update");
    const active = await tx.select({ outletId: memberships.outletId, role: memberships.role })
      .from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"))).for("update");
    if (!user || user.platformAdmin || user.status === "DISABLED" || active.length !== 1 ||
      active[0].outletId !== access.outletId || active[0].role === "OWNER") {
      return { ok: false, message: "Only staff accounts active exclusively at this outlet can be unlocked or have their PIN reset here.", at: Date.now() };
    }
    if (pin !== undefined) {
      const changed = await tx.update(accounts).set({ password: await hashSecret(pin) })
        .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential"))).returning({ id: accounts.id });
      if (!changed.length) return { ok: false, message: "This account has no credential to reset.", at: Date.now() };
      await tx.delete(sessions).where(eq(sessions.userId, userId));
    }
    await tx.update(users).set({ status: "ACTIVE", failedSignIns: 0 }).where(eq(users.id, userId));
    await tx.insert(auditLog).values({
      outletId: access.outletId,
      actorId: session.user.id,
      action: pin === undefined ? "staff.unlocked" : "staff.pin_reset",
      entityType: "membership",
      entityId: userId,
      adminAction: false,
    });
    return { ok: true, message: pin === undefined ? "Account unlocked." : "PIN saved. They have been signed out everywhere.", at: Date.now() };
  });
}

export async function unlockStaffUser(outletSlug: string, userId: string): Promise<TeamState> {
  return updateStaffCredential(outletSlug, userId);
}

export async function resetStaffPin(outletSlug: string, userId: string, _: TeamState, formData: FormData): Promise<TeamState> {
  const parsed = pinSchema.safeParse(String(formData.get("pin") ?? ""));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Enter a 6-digit PIN.", at: Date.now() };
  return updateStaffCredential(outletSlug, userId, parsed.data);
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
 * Owner edits a staff member: name, username, role and (billers, waiters and
 * staff) the sub-outlet they work in. Changes apply from their next page load.
 */
export async function updateStaffMember(outletSlug: string, userId: string, _: TeamState, formData: FormData): Promise<TeamState> {
  const parsed = staffEditSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error), at: Date.now() };
  const input = parsed.data;
  const target = await staffTarget(outletSlug, userId).catch(() => null);
  if (!target) return { ok: false, message: "That account cannot be managed here.", at: Date.now() };
  const { session, access } = target;
  try {
    // Billers, waiters and staff need a sub-outlet; every other role sees all of them.
    const subOutletId = isSubOutletRole(input.role) ? input.subOutletId ?? null : null;
    if (isSubOutletRole(input.role) && !(subOutletId && (await assignableSubOutlet(access.outletId, subOutletId)))) {
      return { ok: false, message: "Choose the sub-outlet this person works in.", at: Date.now() };
    }
    const result = await db.transaction(async (tx) => {
      // Account fields are shared if the person works at multiple outlets.
      await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
      await lockOutletUsernames(tx, access.outletId);
      const [user] = await tx.select({ name: users.name, displayUsername: users.displayUsername }).from(users).where(eq(users.id, userId)).for("update").limit(1);
      const [before] = await tx.select({ role: memberships.role, subOutletId: memberships.subOutletId, billingPermissions: memberships.billingPermissions }).from(memberships).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId), eq(memberships.status, "ACTIVE"))).for("update").limit(1);
      if (!user || !before) return { error: "That account cannot be managed here." };
      if (isBillingRole(input.role) && input.role !== before.role) return { error: "App roles are assigned in Billing." };
      const displayUsername = input.username ?? user.displayUsername;
      const usernameChanged = displayUsername !== user.displayUsername;
      const accountChanged = user.name !== input.name || usernameChanged;
      if (accountChanged) {
        const [elsewhere] = await tx.select({ outletId: memberships.outletId }).from(memberships).where(and(eq(memberships.userId, userId), ne(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE"))).limit(1);
        if (elsewhere) return { error: "This person also works at another outlet, so their account details can't be changed from here." };
        const username = usernameChanged && displayUsername ? toInternalUsername(access.outletCode, displayUsername) : undefined;
        if (username && displayUsername) await assertOutletUsernameAvailable(tx, access.outletId, displayUsername, userId);
        await tx.update(users).set({ name: input.name, username, displayUsername }).where(eq(users.id, userId));
      }
      // A role change clears the old app grant.
      const billingPermissions = input.role === before.role ? before.billingPermissions : null;
      await tx.update(memberships).set({ role: input.role, subOutletId, billingPermissions }).where(and(eq(memberships.outletId, access.outletId), eq(memberships.userId, userId)));
      await tx.insert(auditLog).values({ outletId: access.outletId, actorId: session.user.id, action: "staff.updated", entityType: "membership", entityId: userId, before: { name: user.name, username: user.displayUsername, role: before.role, subOutletId: before.subOutletId, billingPermissions: effectiveBillingPermissions(before.role, before.billingPermissions) }, after: { name: input.name, username: displayUsername, role: input.role, subOutletId, billingPermissions: effectiveBillingPermissions(input.role, billingPermissions) }, adminAction: false });
      return { error: null };
    });
    if (result.error) return { ok: false, message: result.error, at: Date.now() };

    return { ok: true, message: `${input.name} updated.`, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error("updateStaffMember failed", error);
    const cause = error instanceof Error ? error.cause ?? error : error;
    if (cause && typeof cause === "object" && "code" in cause && cause.code === "23505") {
      return { ok: false, message: "That username is already taken in this outlet.", at: Date.now() };
    }
    return { ok: false, message: "Could not update this team member.", at: Date.now() };
  }
}

/** Remove outlet access while preserving the account and its historical records. */
export async function removeStaffMember(outletSlug: string, userId: string): Promise<TeamState> {
  const { session, access } = await requireOutletAccess(outletSlug);
  if (access.role !== "OWNER" || session.user.id === userId || !z.uuid().safeParse(userId).success) {
    return { ok: false, message: "Only an outlet owner can remove another team member.", at: Date.now() };
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
    const member = and(
      eq(memberships.outletId, access.outletId),
      eq(memberships.userId, userId),
      eq(memberships.status, "ACTIVE"),
      ne(memberships.role, "OWNER"),
    );
    const [before] = await tx.select({ name: users.name, role: memberships.role, billingPermissions: memberships.billingPermissions })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(member, eq(users.platformAdmin, false)))
      .for("update", { of: memberships })
      .limit(1);
    if (!before) return { ok: false, message: "That team member cannot be removed from this outlet.", at: Date.now() };

    await tx.update(memberships).set({ status: "DISABLED", billingPermissions: null }).where(member);
    await tx.delete(billingAppAssignments).where(and(
      eq(billingAppAssignments.outletId, access.outletId), eq(billingAppAssignments.userId, userId),
    ));
    await tx.insert(auditLog).values({
      outletId: access.outletId,
      actorId: session.user.id,
      action: "staff.removed",
      entityType: "membership",
      entityId: userId,
      before: { role: before.role, status: "ACTIVE", billingPermissions: before.billingPermissions },
      after: { status: "DISABLED", billingPermissions: null },
      adminAction: false,
    });
    return { ok: true, message: `${before.name} was removed from this outlet.`, at: Date.now() };
  });
}
