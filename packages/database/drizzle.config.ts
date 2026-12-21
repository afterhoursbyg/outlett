import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Env files live at the repo root; these commands run from packages/database.
config({ path: ["../../.env.local", "../../.env"] });

const url = process.env.DATABASE_URL;

export default defineConfig({
  out: "./drizzle",
  schema: "./src/schema.ts",
  dialect: "postgresql",
  ...(url && { dbCredentials: { url } }),
});
