import { randomUUID } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { accounts, memberships, users } from "@outlett/database/schema";
import { toInternalUsername } from "@core/lib/outlet-username";
import { type Tx } from "@outlett/database/with-outlet";
import { ServiceError } from "@outlett/auth/context";
import { auth } from "@outlett/auth/auth";

type ProvisionUserInput = {
  name: string;
  email: string;
  password: string;
  outletCode?: string;
  username?: string;
};

export async function provisionAuthUser(input: ProvisionUserInput) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existing) return { userId: existing.id, created: false };

  const internalUsername = input.outletCode && input.username ? toInternalUsername(input.outletCode, input.username) : undefined;
  const result = await auth.api.signUpEmail({
    body: {
      name: input.name.trim(),
      email: normalizedEmail,
      password: input.password,
      username: internalUsername,
      displayUsername: input.username?.trim(),
    },
  });
  if (!result.user?.id) throw new Error("Unable to create the user account.");
  await db.update(users).set({ mustChangePassword: true }).where(eq(users.id, result.user.id));
  return { userId: result.user.id, created: true };
}

export async function lockOutletUsernames(tx: Tx, outletId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`outlet-usernames:${outletId}`}))`);
}

/** Call after locking outlet usernames, before inserting or renaming a member. */
export async function assertOutletUsernameAvailable(tx: Tx, outletId: string, username: string, exceptUserId?: string) {
  const [taken] = await tx.select({ id: users.id }).from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(
      eq(memberships.outletId, outletId),
      sql`lower(${users.displayUsername}) = ${username.trim().toLowerCase()}`,
      exceptUserId ? ne(users.id, exceptUserId) : undefined,
    )).limit(1);
  if (taken) throw new ServiceError("That username is already taken in this outlet.");
}

export async function findExistingOutletOwner(tx: Tx, email: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`owner-email:${email}`}))`);
  const [owner] = await tx.select({
    id: users.id,
    username: users.displayUsername,
    status: users.status,
    platformAdmin: users.platformAdmin,
    isOwner: sql<boolean>`exists (select 1 from ${memberships}
      where ${memberships.userId} = ${users.id}
        and ${memberships.role} = 'OWNER' and ${memberships.status} = 'ACTIVE')`,
  }).from(users).where(eq(users.email, email)).for("update");
  if (!owner) return null;
  if (owner.status !== "ACTIVE" || owner.platformAdmin || !owner.isOwner) {
    throw new ServiceError("That email belongs to an account that cannot be assigned as an owner.");
  }
  return owner;
}

/** Insert a Better Auth credential account within the transaction that grants outlet access. */
export async function insertCredentialUser(tx: Tx, input: {
  name: string;
  email?: string;
  outletCode: string;
  username: string;
  passwordHash: string;
}) {
  const [user] = await tx.insert(users).values({
    name: input.name,
    // Better Auth requires an email value even for username-only accounts.
    email: input.email?.trim().toLowerCase() ?? `${randomUUID()}@staff.outlett.invalid`,
    username: toInternalUsername(input.outletCode, input.username),
    displayUsername: input.username,
    mustChangePassword: true,
  }).onConflictDoNothing().returning({ id: users.id });

  if (!user) throw new ServiceError(input.email ? "That email or outlet username is already in use." : "That username is already taken in this outlet.");

  await tx.insert(accounts).values({
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password: input.passwordHash,
  });
  return user.id;
}
