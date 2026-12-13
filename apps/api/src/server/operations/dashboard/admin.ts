import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@outlett/database";
import { auditLog, memberships, outlets, outletSettings, subOutlets, users } from "@outlett/database/schema";
import { isSubOutletRole } from "@outlett/auth/permissions";
import { isBillingRole } from "@outlett/auth/billing-permissions";
import { requirePlatformAdmin } from "../../session";
import { createInitialSubOutletInTx } from "@outlett/services/sub-outlets";
import { nextOutletCode } from "@outlett/services/outlet-code";
import { provisionAuthUser } from "@outlett/services/users";
import { createOutletSchema, credentialIssue, firstIssue, slugify, staffSchema } from "@outlett/validators/accounts";

import type { AdminActionState } from "./admin-state";

const adminStaffSchema = staffSchema.extend({ outletId: z.uuid("Choose an outlet") });

function asAdmin<T>(fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    return fn(tx);
  });
}

function done(ok: boolean, message: string): AdminActionState {
  return { ok, message, at: Date.now() };
}

export async function createOutletWithOwner(_: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const session = await requirePlatformAdmin();
  const parsed = createOutletSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return done(false, firstIssue(parsed.error));
  const input = parsed.data;
  const ownerEmail = input.ownerEmail.trim().toLowerCase();

  try {
    // Check everything that can collide before creating any account.
    const { slug } = await asAdmin(async (tx) => {
      const base = slugify(input.name);
      const taken = new Set((await tx.select({ slug: outlets.slug }).from(outlets).where(or(eq(outlets.slug, base), like(outlets.slug, `${base}-%`)))).map((r) => r.slug));
      let candidate = base;
      for (let n = 2; taken.has(candidate); n++) candidate = `${base}-${n}`;
      return { slug: candidate };
    });

    const [existingOwner] = await db.select({ id: users.id, platformAdmin: users.platformAdmin }).from(users).where(eq(users.email, ownerEmail)).limit(1);
    if (existingOwner?.platformAdmin) return done(false, "That email belongs to a platform administrator. Use a different owner email.");

    const owner = existingOwner ? { userId: existingOwner.id, created: false } : await provisionAuthUser({ name: input.ownerName, email: ownerEmail, password: input.ownerPassword });

    const outletCode = await asAdmin(async (tx) => {
      // Outlet IDs are assigned automatically: the lowest free number from 1001 up.
      const outletCode = await nextOutletCode(tx);
      const [outlet] = await tx.insert(outlets).values({ name: input.name, slug, outletCode, createdBy: session.user.id }).returning({ id: outlets.id });
      await tx.insert(outletSettings).values({ outletId: outlet.id, updatedBy: session.user.id });
      await createInitialSubOutletInTx(tx, outlet.id, input.subOutletName, session.user.id);
      await tx.insert(memberships).values({ userId: owner.userId, outletId: outlet.id, role: "OWNER", createdBy: session.user.id });
      await tx.insert(auditLog).values({ outletId: outlet.id, actorId: session.user.id, action: "outlet.created", entityType: "outlet", entityId: outlet.id, reason: "Platform admin created outlet and owner", after: { name: input.name, slug, outletCode, subOutlets: [input.subOutletName], ownerEmail, ownerAccountCreated: owner.created }, adminAction: true });
      return outletCode;
    });

    return done(true, owner.created
      ? `${input.name} created with Outlet ID ${outletCode}. The owner signs in with Outlet ID ${outletCode}, ${ownerEmail} and the temporary password, then must change it.`
      : `${input.name} created with Outlet ID ${outletCode} and added to the existing account ${ownerEmail}. Their current password is unchanged.`);
  } catch (error) {
    console.error("createOutletWithOwner failed", error);
    return done(false, error instanceof Error && /password/i.test(error.message) ? error.message : "Could not create the outlet. Nothing was saved to the outlet list; check the server log for details.");
  }
}

export async function createOutletUser(_: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const session = await requirePlatformAdmin();
  const parsed = adminStaffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return done(false, firstIssue(parsed.error));
  const input = parsed.data;
  if (isBillingRole(input.role)) return done(false, "Create the account as Staff. The outlet owner grants app access in Billing.");
  const issue = credentialIssue(input.role, input.password);
  if (issue) return done(false, issue);

  try {
    const selectedOutlet = await asAdmin(async (tx) => {
      const [row] = await tx.select({ outletCode: outlets.outletCode }).from(outlets).where(and(eq(outlets.id, input.outletId), eq(outlets.status, "ACTIVE"))).limit(1);
      return row;
    });
    if (!selectedOutlet) return done(false, "Choose an active outlet.");
    const provisioned = await provisionAuthUser({ name: input.name, email: input.email, password: input.password, outletCode: selectedOutlet.outletCode, username: input.username });
    await asAdmin(async (tx) => {
      // Staff need a sub-outlet to work in: start them in the outlet's
      // Main Sub Outlet (or its oldest one). The owner can move them on the Team page.
      const [home] = isSubOutletRole(input.role)
        ? await tx.select({ id: subOutlets.id }).from(subOutlets).where(and(eq(subOutlets.outletId, input.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).orderBy(desc(sql`lower(${subOutlets.name}) = 'main sub outlet'`), asc(subOutlets.createdAt)).limit(1)
        : [];
      const subOutletId = home?.id ?? null;
      await tx.insert(memberships).values({ userId: provisioned.userId, outletId: input.outletId, role: input.role, subOutletId, createdBy: session.user.id }).onConflictDoUpdate({ target: [memberships.userId, memberships.outletId], set: { role: input.role, subOutletId, status: "ACTIVE", billingPermissions: null } });
      await tx.insert(auditLog).values({ outletId: input.outletId, actorId: session.user.id, action: "membership.upserted", entityType: "membership", entityId: provisioned.userId, reason: "Platform admin provisioned outlet user", after: { email: input.email, role: input.role }, adminAction: true });
    });

    return done(true, provisioned.created ? `${input.name} created as ${input.role.toLowerCase()}.` : `${input.email} already had an account; it now has the ${input.role.toLowerCase()} role here.`);
  } catch (error) {
    console.error("createOutletUser failed", error);
    return done(false, "That username is already taken in this outlet, or the account could not be created.");
  }
}

const outletStatusChange = z.object({
  outletId: z.uuid(),
  status: z.enum(["ACTIVE", "SUSPENDED", "DISABLED"]),
});

export async function setOutletStatus(outletId: string, status: string) {
  const session = await requirePlatformAdmin();
  const parsed = outletStatusChange.safeParse({ outletId, status });
  if (!parsed.success) return done(false, "Choose a valid outlet and status.");
  const input = parsed.data;

  return asAdmin(async (tx) => {
    const [outlet] = await tx.select({ status: outlets.status })
      .from(outlets).where(eq(outlets.id, input.outletId)).for("update");
    if (!outlet) return done(false, "Outlet not found.");

    const message = { ACTIVE: "Outlet activated.", SUSPENDED: "Outlet suspended.", DISABLED: "Outlet disabled." }[input.status];
    if (outlet.status === input.status) return done(true, message);
    await tx.update(outlets).set({ status: input.status }).where(eq(outlets.id, input.outletId));
    await tx.insert(auditLog).values({
      outletId: input.outletId,
      actorId: session.user.id,
      action: "outlet.status_changed",
      entityType: "outlet",
      entityId: input.outletId,
      before: { status: outlet.status },
      after: { status: input.status },
      adminAction: true,
    });
    return done(true, message);
  });
}
