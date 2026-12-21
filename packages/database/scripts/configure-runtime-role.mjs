import { Client } from "pg";

async function configureRuntimeRole() {
  const password = process.env.POSTGRES_APP_PASSWORD;
  if (decodeURIComponent(new URL(process.env.DATABASE_URL).username) === "outlett_app") {
    throw new Error("Use a separate PostgreSQL owner for migrations.");
  }
  if (!password || password.length < 16 || password === decodeURIComponent(new URL(process.env.DATABASE_URL).password)) {
    throw new Error("Set a distinct POSTGRES_APP_PASSWORD of at least 16 characters.");
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('outlett:runtime-role'))");

    const { rows: [existing] } = await client.query("SELECT oid FROM pg_roles WHERE rolname = 'outlett_app'");
    // Utility statements cannot bind passwords directly. PostgreSQL quotes the value as a SQL literal.
    const { rows: [credential] } = await client.query("SELECT format('%L', $1::text) AS password", [password]);
    const command = existing ? "ALTER" : "CREATE";
    await client.query(`${command} ROLE outlett_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION PASSWORD ${credential.password}`);
    await client.query("GRANT USAGE ON SCHEMA public, app_private TO outlett_app");
    await client.query("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO outlett_app");
    await client.query("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO outlett_app");
    await client.query("COMMIT");
    console.log("PostgreSQL runtime role is ready.");
  } catch (error) {
    console.error("Could not configure the PostgreSQL runtime role.", error?.code ?? "");
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

void configureRuntimeRole().catch(() => {
  console.error("Could not configure the PostgreSQL runtime role. Check the owner URL and runtime password.");
  process.exitCode = 1;
});
