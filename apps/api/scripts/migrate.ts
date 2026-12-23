import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { pool } from "@outlett/database";

async function main() {
  const client = await pool.connect();
  try {
    const inspect = process.argv.includes("--status");
    const guarded = inspect || process.env.OUTLETT_RELEASE_MIGRATION === "1";
    if (guarded) {
      await client.query("SET lock_timeout = '15s'");
      await client.query("SET statement_timeout = '10min'");
    }
    await client.query("select pg_advisory_lock(hashtext('outlett:database-migrations'))");
    const migrationsFolder = join(__dirname, "migrations");
    if (guarded) {
      const inventory = readMigrationFiles({ migrationsFolder });
      const { rows: [journal] } = await client.query(
        "SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS present",
      );
      const applied = journal.present
        ? (await client.query("SELECT hash, to_jsonb(m)->>'name' AS name FROM drizzle.__drizzle_migrations m ORDER BY id")).rows
        : [];
      if (applied.length > inventory.length || applied.some((row, index) =>
        row.hash !== inventory[index].hash || (row.name && row.name !== inventory[index].name))) {
        throw new Error("Unexpected migration history.");
      }
      const pending = !journal.present || applied.length !== inventory.length || applied.some((row) => !row.name);
      if (inspect) {
        console.log(pending ? "pending" : "current");
        return;
      }
    }
    const result = await migrate(drizzle({ client }), { migrationsFolder });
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
