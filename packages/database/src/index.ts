import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is missing. Copy .env.example to .env.local and update it if needed.",
  );
}

const globalForDatabase = globalThis as unknown as {
  pool: Pool | undefined;
};

export const pool =
  globalForDatabase.pool ??
  new Pool({
    connectionString,
    connectionTimeoutMillis: 3_000,
    max: process.env.NODE_ENV === "production" ? 10 : 5,
  });

pool.on("error", (error) => console.error("Idle PostgreSQL connection failed", (error as NodeJS.ErrnoException).code ?? ""));

if (process.env.NODE_ENV !== "production") {
  globalForDatabase.pool = pool;
}

export const db = drizzle({ client: pool });
