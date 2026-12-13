import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { createAuthMiddleware, APIError, isAPIError } from "better-auth/api";
import { admin, twoFactor, username } from "better-auth/plugins";
import { eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { accounts, memberships, sessions, twoFactors, users, verifications } from "@outlett/database/schema";

import { hashSecret, MAX_FAILED_SIGN_INS, verifySecret } from "./pin";

const authUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3003";

function trustedOrigins() {
  const origins = new Set([new URL(authUrl).origin]);
  if (process.env.NODE_ENV !== "production") {
    for (const port of [3000, 3001, 3002, 3003]) {
      for (const host of ["localhost", "127.0.0.1"]) origins.add(`http://${host}:${port}`);
    }
  }
  for (const origin of (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",")) {
    if (origin.trim()) origins.add(origin.trim());
  }
  return [...origins];
}

const SIGN_IN_PATHS = new Set(["/sign-in/username", "/sign-in/email"]);

/** Warn about the lockout once this many tries (or fewer) remain. */
const WARN_WHEN_LEFT = 3;

const lockedError = () =>
  new APIError("UNAUTHORIZED", { code: "ACCOUNT_LOCKED", message: "This account is locked after too many wrong attempts. Ask an owner to unlock it or reset the PIN." });

/** The account a sign-in attempt is for, and whether PIN lockout applies (staff only, not owners or platform admins). */
async function loginTarget(body: unknown) {
  const { username: name, email } = (body ?? {}) as { username?: string; email?: string };
  const key = typeof email === "string" ? { col: users.email, value: email.trim().toLowerCase() } : typeof name === "string" ? { col: users.username, value: name.trim().toLowerCase() } : null;
  if (!key) return null;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ id: users.id, status: users.status, platformAdmin: users.platformAdmin }).from(users).where(eq(key.col, key.value)).limit(1);
    if (!user) return null;
    const [owner] = await tx.select({ userId: memberships.userId }).from(memberships).where(sql`${memberships.userId} = ${user.id} and ${memberships.role} = 'OWNER'`).limit(1);
    return { id: user.id, status: user.status, lockable: !user.platformAdmin && !owner };
  });
}

const origins = trustedOrigins();

export const auth = betterAuth({
  appName: "Outlett Inventory",
  baseURL: {
    allowedHosts: origins.filter((origin) => URL.canParse(origin)).map((origin) => new URL(origin).host),
    fallback: authUrl,
    protocol: process.env.NODE_ENV === "production" ? "https" : "http",
  },
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: origins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
      twoFactor: twoFactors,
    },
  }),
  emailAndPassword: {
    enabled: true,
    // Staff sign in with a 6-digit PIN; owners and admins are held to the longer password rule in the app's own forms.
    minPasswordLength: 6,
    requireEmailVerification: false,
    password: { hash: hashSecret, verify: verifySecret },
  },
  plugins: [
    username({ minUsernameLength: 3, maxUsernameLength: 100, immutableUsername: true }),
    twoFactor({ issuer: "Outlett Inventory" }),
    admin(),
  ],
  hooks: {
    // Locked staff accounts cannot sign in until an owner unlocks them.
    before: createAuthMiddleware(async (ctx) => {
      if (!SIGN_IN_PATHS.has(ctx.path)) return;
      const target = await loginTarget(ctx.body);
      if (target?.lockable && target.status === "LOCKED") throw lockedError();
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (!SIGN_IN_PATHS.has(ctx.path)) return;
      const target = await loginTarget(ctx.body);
      if (!target?.lockable) return;
      const failed = isAPIError(ctx.context.returned);
      const after = await db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
        if (failed) {
          const res = await tx.execute<{ failed_sign_ins: number; status: string }>(sql`update users set failed_sign_ins = failed_sign_ins + 1, status = case when failed_sign_ins + 1 >= ${MAX_FAILED_SIGN_INS} and status = 'ACTIVE' then 'LOCKED'::user_status else status end where id = ${target.id} returning failed_sign_ins, status`);
          return res.rows[0];
        }
        await tx.execute(sql`update users set failed_sign_ins = 0 where id = ${target.id} and failed_sign_ins <> 0`);
        return null;
      });
      // Staff are told how many tries are left once they are close to the
      // lockout, and told plainly when the account has just been locked.
      if (!after) return;
      if (after.status === "LOCKED") throw lockedError();
      const attemptsLeft = MAX_FAILED_SIGN_INS - after.failed_sign_ins;
      if (attemptsLeft <= WARN_WHEN_LEFT) {
        throw new APIError("UNAUTHORIZED", { code: "INVALID_CREDENTIALS", message: "Invalid credentials", attemptsLeft });
      }
    }),
  },
  session: {
    expiresIn: 60 * 60 * 12,
    updateAge: 60 * 60,
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    database: {
      generateId: "uuid",
    },
  },
  disabledPaths: ["/is-username-available"],
});
