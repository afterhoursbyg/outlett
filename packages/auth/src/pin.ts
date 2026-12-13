import { createHmac } from "node:crypto";

import { and, eq, sql } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";

import { db } from "@outlett/database";
import { memberships, users } from "@outlett/database/schema";

const PIN = /^\d{6}$/;
const PREFIX = "pin$";
export const MAX_FAILED_SIGN_INS = 5;

/**
 * A 6-digit PIN has only a million possibilities, so it is mixed with a server
 * secret before hashing. A copy of the database alone is not enough to guess PINs.
 * Rotating BETTER_AUTH_SECRET invalidates every PIN (owners must reset them).
 */
function pepper(pin: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is required to hash PINs.");
  return createHmac("sha256", secret).update(pin).digest("hex");
}

/** Used by Better Auth for every credential: PINs are peppered, owner passwords are hashed as usual. */
export async function hashSecret(secret: string) {
  return PIN.test(secret) ? PREFIX + (await hashPassword(pepper(secret))) : hashPassword(secret);
}

export async function verifySecret({ hash, password }: { hash: string; password: string }) {
  return hash.startsWith(PREFIX) ? verifyPassword({ hash: hash.slice(PREFIX.length), password: pepper(password) }) : verifyPassword({ hash, password });
}

/** Owners and platform admins keep passwords; everyone else signs in with a PIN. */
export async function isPinUser(userId: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ platformAdmin: users.platformAdmin }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user || user.platformAdmin) return false;
    const [owner] = await tx.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.role, "OWNER"))).limit(1);
    return !owner;
  });
}
