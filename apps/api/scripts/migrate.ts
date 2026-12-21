import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pool } from "@outlett/database";

async function main() {
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock(hashtext('outlett:database-migrations'))");
    const result = await migrate(drizzle({ client }), { migrationsFolder: join(__dirname, "migrations") });
    if (result) throw new Error("Drizzle could not initialise the migration history.");
    console.log("Database migrations are up to date.");
  } finally {
    // Release and close the dedicated session to relinquish the advisory lock.
    client.release(true);
  }
}

void main().catch((error: unknown) => {
  const failure = error as { cause?: { code?: string }; code?: string } | undefined;
  console.error("Database migration failed.", failure?.cause?.code ?? failure?.code ?? "Check the migration credentials and database history.");
  process.exitCode = 1;
}).finally(() => pool.end());
