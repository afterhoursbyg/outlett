const { PGHOST, PGUSER, PGPASSWORD, PGDATABASE } = process.env;

if (!PGHOST || !PGUSER || !PGPASSWORD || !PGDATABASE) {
  throw new Error("Database host, user, password, and name are required.");
}

const user = encodeURIComponent(PGUSER);
const password = encodeURIComponent(PGPASSWORD);
const database = encodeURIComponent(PGDATABASE);
process.stdout.write(`postgresql://${user}:${password}@${PGHOST}:5432/${database}`);
