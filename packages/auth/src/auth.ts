import { authSecret } from "./secret";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { createAuthMiddleware, APIError, getSessionFromCtx, isAPIError } from "better-auth/api";
import { admin, twoFactor, username } from "better-auth/plugins";
import { eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { accounts, memberships, sessions, twoFactors, users, verifications } from "@outlett/database/schema";

import { hashSecret, isStaffAccount, MAX_FAILED_SIGN_INS, verifySecret } from "./pin";

import { authUrl, cookieNamespace, requestAuthOrigin, secureCookies, trustedOrigins } from "./origins";

const SIGN_IN_PATHS = new Set(["/sign-in/username", "/sign-in/email"]);

/** Warn about the lockout once this many tries (or fewer) remain. */
const WARN_WHEN_LEFT = 3;

const lockedError = () =>
  new APIError("UNAUTHORIZED", { code: "ACCOUNT_LOCKED", message: "This account is locked after too many wrong attempts. Ask an owner to unlock it." });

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
    return { id: user.id, status: user.status, platformAdmin: user.platformAdmin, lockable: !user.platformAdmin && !owner };
  });
}

function createAuth(origin: string) {
  return betterAuth({
    appName: "Outlett Inventory",
    baseURL: authUrl,
    secret: authSecret,
    trustedOrigins: [authUrl, origin],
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
      // Existing staff PINs still use the credential flow.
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
        if (ctx.path === "/two-factor/enable" || ctx.path === "/two-factor/disable") {
          const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
          if (!session || session.user.status !== "ACTIVE") throw new APIError("UNAUTHORIZED", { message: "Please sign in again." });
          if (ctx.path === "/two-factor/enable" && session.user.twoFactorEnabled) {
            throw new APIError("BAD_REQUEST", { message: "Two-step verification is already enabled." });
          }
        }
        if (ctx.path === "/change-password") {
          const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
          if (!session || session.user.status !== "ACTIVE") throw new APIError("UNAUTHORIZED", { message: "Please sign in again." });
          const password = ctx.body?.newPassword;
          const staff = await isStaffAccount(session.user.id);
          const valid = typeof password === "string" && (staff
            ? /^[0-9]{6}$/.test(password)
            : password.length >= 10 && password.length <= 128 && /[A-Za-z]/.test(password) && /[0-9]/.test(password));
          if (!valid) throw new APIError("BAD_REQUEST", {
            message: staff ? "PIN must be exactly 6 digits." : "Use 10 to 128 characters with at least one letter and one number.",
          });
          return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
        }
        if (!SIGN_IN_PATHS.has(ctx.path)) return;
        const target = await loginTarget(ctx.body);
        if (ctx.path === "/sign-in/email" && target?.lockable) {
          throw new APIError("UNAUTHORIZED", { message: "Invalid credentials" });
        }
        if (target?.status === "DISABLED") throw new APIError("UNAUTHORIZED", { message: "Invalid credentials" });
        if (target?.lockable && target.status === "LOCKED") throw lockedError();
        const { password } = ctx.body ?? {};
        if (target && !target.platformAdmin && typeof password === "string" && target.lockable !== /^[0-9]{6}$/.test(password)) {
          throw new APIError("UNAUTHORIZED", { message: "Invalid credentials" });
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (!SIGN_IN_PATHS.has(ctx.path)) return;
        const target = await loginTarget(ctx.body);
        if (!target?.lockable || ctx.path === "/sign-in/email") return;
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
    user: {
      additionalFields: {
        status: { type: "string", required: false, input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      disableSessionRefresh: true,
    },
    advanced: {
      ...(process.env.OUTLETT_TRUST_PROXY === "1" && { ipAddress: { ipAddressHeaders: ["x-outlett-client-ip"] } }),
      // Better Auth normally prepends __Secure-. Set __Host- ourselves so a
      // sibling host cannot set these cookies with a parent-domain attribute.
      useSecureCookies: false,
      cookiePrefix: cookieNamespace(origin),
      defaultCookieAttributes: { secure: secureCookies, httpOnly: true, sameSite: "lax", path: "/" },
      database: {
        generateId: "uuid",
      },
    },
    disabledPaths: ["/is-username-available"],
  });
}

export const auth = createAuth(authUrl);
const authByOrigin = new Map([...trustedOrigins].map((origin) =>
  [origin, origin === authUrl ? auth : createAuth(origin)] as const,
));

export function authForHeaders(headers: Headers) {
  return authByOrigin.get(requestAuthOrigin(headers)) ?? auth;
}
