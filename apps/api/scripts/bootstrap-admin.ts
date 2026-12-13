import { config } from "dotenv";
import { eq } from "drizzle-orm";

// Env files live at the repo root; these commands run from apps/api.
config({ path: ["../../.env.local", "../../.env"] });

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "Outlett Administrator";
const username = process.env.BOOTSTRAP_ADMIN_USERNAME?.trim().toLowerCase() || "admin";

if (!email || !password) {
  throw new Error("Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD before running admin:bootstrap.");
}

async function main() {
  const { db, pool } = await import("@outlett/database");
  const { users } = await import("@outlett/database/schema");
  const { auth } = await import("@outlett/auth/auth");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email!)).limit(1);
  let userId = existing?.id;

  if (!userId) {
    const result = await auth.api.signUpEmail({ body: { name, email: email!, password: password!, username, displayUsername: username } });
    userId = result.user?.id;
  }

  if (!userId) throw new Error("Better Auth did not return an administrator user ID.");
  await db.update(users).set({ username, displayUsername: username, platformAdmin: true, role: "admin", emailVerified: true, status: "ACTIVE", mustChangePassword: false }).where(eq(users.id, userId));
  console.log(`Platform administrator ready: ${email}`);
  await pool.end();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
