import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";

config({ path: ["../../.env.local", "../../.env"], quiet: true });

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "Outlett Administrator";
  const username = process.env.BOOTSTRAP_ADMIN_USERNAME?.trim().toLowerCase() || "admin";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    throw new Error("Set BOOTSTRAP_ADMIN_EMAIL to a valid email address.");
  }
  if (!/^[a-z0-9_.]{3,100}$/.test(username)) {
    throw new Error("BOOTSTRAP_ADMIN_USERNAME must contain 3–100 letters, digits, underscores or periods.");
  }

  const { db, pool } = await import("@outlett/database");
  try {
    const { accounts, users } = await import("@outlett/database/schema");
    const { hashSecret } = await import("@outlett/auth/pin");

    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('outlett:bootstrap-admin'))`);
      const [existing] = await tx.select({ platformAdmin: users.platformAdmin }).from(users).where(eq(users.email, email)).limit(1);
      if (existing) {
        if (!existing.platformAdmin) throw new Error("The bootstrap email belongs to a non-admin account. Use a separate email for the platform administrator.");
        return;
      }
      const minLength = process.env.NODE_ENV === "production" ? 12 : 6;
      if (!password || password.length < minLength || password.length > 128) {
        throw new Error(`Set BOOTSTRAP_ADMIN_PASSWORD to a password of ${minLength}–128 characters.`);
      }

      const [user] = await tx.insert(users).values({
        name, email, username, displayUsername: username,
        platformAdmin: true, role: "admin", emailVerified: true,
      }).onConflictDoNothing().returning({ id: users.id });
      if (!user) throw new Error("The bootstrap email or username is already in use.");

      await tx.insert(accounts).values({
        userId: user.id, accountId: user.id, providerId: "credential", password: await hashSecret(password),
      });
    });
    console.log("Platform administrator is provisioned.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  // Database errors can include the insert parameters. Keep deployment output free of credentials.
  console.error(error instanceof Error && !("query" in error) && !("code" in error)
    ? error.message
    : "Could not provision the platform administrator. Check the database connection, permissions and migrations.");
  process.exitCode = 1;
});
