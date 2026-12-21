import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@outlett/database";
import type { Tx } from "@outlett/database/with-outlet";
import { auditLog, memberships, outlets, outletSettings, subOutlets } from "@outlett/database/schema";
import { isSubOutletRole } from "@outlett/auth/permissions";
import { isBillingRole } from "@outlett/auth/billing-permissions";
import { requirePlatformAdmin } from "../../auth/session";
import { createInitialSubOutletInTx } from "../../outlets/services/sub-outlets";
import { nextOutletCode } from "../../outlets/services/outlet-code";
import { hashSecret } from "@outlett/auth/pin";
import { ServiceError } from "@outlett/auth/context";
import { assertOutletUsernameAvailable, findExistingOutletOwner, insertCredentialUser, lockOutletUsernames } from "../../auth/services/users";
import { createOutletSchema, credentialIssue, firstIssue, ownerCredentialsSchema, ownerModeSchema, slugify, staffSchema } from "@outlett/validators/accounts";

import type { AdminActionState } from "./admin-state";

const outletIdSchema = z.uuid("Choose an outlet");
const ownerEmailSchema = z.string().trim().pipe(z.email("Enter a valid owner email"));
const adminStaffSchema = z.discriminatedUnion("role", [
  staffSchema.extend({ outletId: outletIdSchema, role: staffSchema.shape.role.exclude(["OWNER"]) }),
  z.object({ outletId: outletIdSchema, role: z.literal("OWNER"), email: ownerEmailSchema, ownerMode: ownerModeSchema }),
]);

async function resolveOwner(tx: Tx, email: string, mode: "new" | "existing", credentials: unknown) {
  const existing = await findExistingOutletOwner(tx, email);
  if (mode === "existing") {
    if (!existing) throw new ServiceError("Enter the email of an active outlet owner.");
    return { existing, newOwner: null };
  }
  if (existing) throw new ServiceError("That email already belongs to an owner. Select Existing user.");
  const parsed = ownerCredentialsSchema.safeParse(credentials);
  if (!parsed.success) throw new ServiceError(firstIssue(parsed.error));
  const { name, username, password } = parsed.data;
  return { existing: null, newOwner: { name, username, email, passwordHash: await hashSecret(password) } };
}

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
  const fields = Object.fromEntries(formData);
  const parsed = createOutletSchema.safeParse(fields);
  if (!parsed.success) return done(false, firstIssue(parsed.error));
  const input = parsed.data;
  const ownerEmail = input.ownerEmail.trim().toLowerCase();

  try {
    const { outletCode, newOwner } = await asAdmin(async (tx) => {
      const owner = await resolveOwner(tx, ownerEmail, input.ownerMode, {
        name: fields.ownerName, username: fields.ownerUsername, password: fields.ownerPassword,
      });
      const outletCode = await nextOutletCode(tx);
      const base = slugify(input.name);
      const taken = new Set((await tx.select({ slug: outlets.slug }).from(outlets).where(or(eq(outlets.slug, base), like(outlets.slug, `${base}-%`)))).map((r) => r.slug));
      let slug = base;
      for (let suffix = 2; taken.has(slug); suffix++) slug = `${base}-${suffix}`;

      const ownerId = owner.existing ? owner.existing.id : await insertCredentialUser(tx, { ...owner.newOwner, outletCode });
      const [outlet] = await tx.insert(outlets).values({ name: input.name, slug, outletCode, createdBy: session.user.id }).returning({ id: outlets.id });
      await tx.insert(outletSettings).values({ outletId: outlet.id, updatedBy: session.user.id });
      await createInitialSubOutletInTx(tx, outlet.id, input.subOutletName, session.user.id);
      await tx.insert(memberships).values({ userId: ownerId, outletId: outlet.id, role: "OWNER", createdBy: session.user.id });
      await tx.insert(auditLog).values({ outletId: outlet.id, actorId: session.user.id, action: "outlet.created", entityType: "outlet", entityId: outlet.id, reason: "Platform admin created outlet and owner", after: { name: input.name, slug, outletCode, subOutlets: [input.subOutletName], ownerEmail, ownerAccountCreated: owner.newOwner !== null }, adminAction: true });
      return { outletCode, newOwner: owner.newOwner };
    });

    const signIn = newOwner
      ? `The owner can sign in with username ${newOwner.username} or email and their temporary password.`
      : "The owner can sign in with their existing email and password.";
    return done(true, `${input.name} created with Outlet ID ${outletCode}. ${signIn}`);
  } catch (error) {
    console.error("createOutletWithOwner failed", error);
    return done(false, error instanceof ServiceError ? error.message : "Could not create the outlet. Nothing was saved to the outlet list; check the server log for details.");
  }
}

export async function createOutletUser(_: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const session = await requirePlatformAdmin();
  const fields = Object.fromEntries(formData);
  const parsed = adminStaffSchema.safeParse(fields);
  if (!parsed.success) return done(false, firstIssue(parsed.error));
  const input = parsed.data;
  if (isBillingRole(input.role)) return done(false, "Create the account as Staff. The outlet owner grants app access in Billing.");
  if (input.role !== "OWNER") {
    const issue = credentialIssue(input.role, input.password);
    if (issue) return done(false, issue);
  }

  try {
    const staff = input.role === "OWNER" ? null : {
      name: input.name, username: input.username, passwordHash: await hashSecret(input.password),
    };
    const message = await asAdmin(async (tx) => {
      const [outlet] = await tx.select({ outletCode: outlets.outletCode }).from(outlets)
        .where(and(eq(outlets.id, input.outletId), eq(outlets.status, "ACTIVE"))).for("share");
      if (!outlet) throw new ServiceError("Choose an active outlet.");
      // Staff need a sub-outlet to work in: start them in the outlet's
      // Main Sub Outlet (or its oldest one). The owner can move them on the Team page.
      const [home] = isSubOutletRole(input.role)
        ? await tx.select({ id: subOutlets.id }).from(subOutlets).where(and(eq(subOutlets.outletId, input.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).orderBy(desc(sql`lower(${subOutlets.name}) = 'main sub outlet'`), asc(subOutlets.createdAt)).limit(1)
        : [];
      if (isSubOutletRole(input.role) && !home) throw new ServiceError("This outlet needs an active sub-outlet before you can add staff.");
      await lockOutletUsernames(tx, input.outletId);
      const email = input.role === "OWNER" ? input.email.toLowerCase() : undefined;
      const owner = input.role === "OWNER" ? await resolveOwner(tx, input.email.toLowerCase(), input.ownerMode, fields) : null;
      const existing = owner?.existing;
      const credentials = owner?.newOwner ?? staff;
      const username = existing?.username ?? credentials?.username;
      if (existing) {
        const [member] = await tx.select({ id: memberships.userId }).from(memberships)
          .where(and(eq(memberships.outletId, input.outletId), eq(memberships.userId, existing.id))).limit(1);
        if (member) throw new ServiceError("That owner already has a membership in this outlet.");
      }
      if (username) await assertOutletUsernameAvailable(tx, input.outletId, username);
      const userId = existing ? existing.id : credentials
        ? await insertCredentialUser(tx, { ...credentials, outletCode: outlet.outletCode })
        : null;
      if (!userId) throw new Error("Missing account credentials.");
      await tx.insert(memberships).values({ userId, outletId: input.outletId, role: input.role, subOutletId: home?.id ?? null, createdBy: session.user.id });
      await tx.insert(auditLog).values({ outletId: input.outletId, actorId: session.user.id, action: "staff.provisioned", entityType: "membership", entityId: userId, reason: "Platform admin provisioned outlet user", after: { email, username, role: input.role }, adminAction: true });
      return existing ? "Existing owner added to the outlet." : `Account created as ${input.role.toLowerCase()}.`;
    });

    return done(true, message);
  } catch (error) {
    console.error("createOutletUser failed", error);
    return done(false, error instanceof ServiceError ? error.message : "Could not create the outlet user.");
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
