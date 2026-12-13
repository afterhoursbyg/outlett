import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Env files live at the repo root; these commands run from packages/database.
config({ path: ["../../.env.local", "../../.env"] });

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is missing. Copy .env.example to .env.local and update it if needed.",
  );
}

export default defineConfig({
  out: "./drizzle",
  schema: "./src/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
