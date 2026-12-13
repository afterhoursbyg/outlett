# Outlett online test deployment

Use this setup for the initial 10–15 day test. The three Vite PWAs run on Cloudflare Workers Static Assets, the Next.js API runs on Vercel, PostgreSQL runs on Neon, and the signed realtime relay runs in a SQLite-backed Cloudflare Durable Object. Use one Cloudflare account for the zone and all four Workers. [Route and repository inventory](DEPLOYMENT_CONTEXT.md)

## 1. Prepare the test

1. Put the intended monorepo revision on the Git branch used for testing. Include the root workspace files, all four application configurations, shared packages, and checked-in migrations. Keep `.env.local`, credentials and database dumps out of Git.
2. Install Node.js 22.12 or newer, the pnpm version pinned in `package.json`, and PostgreSQL client utilities at least as recent as the source server. Use `pnpm install --frozen-lockfile` at the repository root.
3. Confirm `outlett.in` is active in Cloudflare DNS. Confirm you have access to Vercel and Neon. Vercel Hobby is limited to personal, non-commercial use. Use a plan that covers this test if it is for the business. [Vercel Hobby terms](https://vercel.com/docs/plans/hobby)
4. Generate three independent secrets with `openssl rand -hex 32`. Save them in a password manager as the Better Auth secret, frontend proxy secret, and realtime secret.

## 2. Prepare Neon

Create an isolated project or branch and an empty database for the test. Choose PostgreSQL 17 or later if importing the Docker PostgreSQL 17 database, and choose a region near the Vercel Functions region you plan to use. In **Neon → Connect**, copy both connection strings for the intended database and role. Keep Neon's TLS settings. Use the pooled string for the running API and the direct string for restore and migrations. The app sets tenant scope inside transactions, which is compatible with transaction pooling. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling)

### Option A — import the existing Docker database

1. Stop local application writes during the export. Keep the PostgreSQL container running. Ensure the selected data is appropriate for the online test. A full dump includes user accounts, password hashes, sessions and outlet data.
2. Set `LOCAL_DATABASE_URL` to your local Docker database connection string and `NEON_DIRECT_URL` to the direct Neon connection string in your shell. Keep these out of shared logs and shell history. Check the database names and hosts before proceeding.
3. Dump and restore the whole database so that the application schema, RLS policies, helper functions and Drizzle migration history travel together. Restore into an empty database before running the deploy environment's migrations.

   ```sh
   umask 077
   pg_dump --format=custom --file=outlett-test.dump "$LOCAL_DATABASE_URL"
   pg_restore --no-owner --no-privileges --single-transaction --exit-on-error \
     --dbname="$NEON_DIRECT_URL" outlett-test.dump
   DATABASE_URL="$NEON_DIRECT_URL" pnpm db:migrate
   ```

4. Keep the dump outside the repository or move it to protected storage. If restore fails, review the error and retry against an empty test database or branch. Do not apply a partial restore to a populated database. [Neon restore guide](https://neon.com/docs/import/migrate-from-postgres)

### Option B — start fresh

Run `DATABASE_URL="$NEON_DIRECT_URL" pnpm db:migrate`. If this database needs its first platform administrator, set the existing `BOOTSTRAP_ADMIN_*` variables to your chosen values and run `DATABASE_URL="$NEON_DIRECT_URL" pnpm admin:bootstrap` manually. Avoid `pnpm db:setup` for this test because it also seeds demo records.

For either option, verify the running API role is neither a PostgreSQL superuser nor a role with `BYPASSRLS`. Check it using the pooled runtime credentials, and confirm representative tenant tables have forced RLS:

```sh
psql "$NEON_POOLED_URL" -c 'SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user'
psql "$NEON_POOLED_URL" -c "SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid IN ('public.orders'::regclass, 'public.memberships'::regclass)"
```

If a different runtime role is needed, grant it only the schema, table, sequence and function access the app requires, then verify login and tenant isolation with that role. Keep the migration URL separate. Do not make the runtime role a superuser or disable RLS to make the test pass.

## 3. Configure Vercel and API DNS

1. In Vercel, **Add New → Project**, import the monorepo, and configure these project settings.

   | Setting | Value |
   | --- | --- |
   | Framework Preset | Next.js |
   | Root Directory | `apps/api` |
   | Include source files outside Root Directory | Enabled |
   | Node.js Version | 22.x |
   | Install Command | Default workspace detection from the root pnpm lockfile |
   | Build Command | Default Next.js build, or `pnpm build` in the project root |
   | Output Directory | Default Next.js output |
   | Functions Region | Near the Neon database |

   The Next.js config traces files from the monorepo root. Vercel builds only the API project. [Vercel monorepo settings](https://vercel.com/docs/monorepos)

2. Under **Settings → Environment Variables**, add these to **Production**. For any Preview deployments, use a separate test database and intentionally configured origins.

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon **pooled** URL with TLS |
   | `BETTER_AUTH_URL` | `https://api.outlett.in` |
   | `BETTER_AUTH_TRUSTED_ORIGINS` | `https://dashboard.outlett.in,https://billing.outlett.in,https://captain.outlett.in` |
   | `BETTER_AUTH_SECRET` | Better Auth secret from step 1 |
   | `OUTLETT_PROXY_SECRET` | Shared frontend proxy secret from step 1 |
   | `OUTLETT_REALTIME_URL` | `https://realtime.outlett.in` |
   | `OUTLETT_REALTIME_SECRET` | Realtime secret from step 1 |

3. Under **Settings → Domains**, add `api.outlett.in`. In **Cloudflare → DNS → Records**, add the **DNS-only** `api` CNAME to the exact target Vercel shows. Add any requested verification TXT record. Wait until Vercel verifies the domain and issues its certificate. Ensure the production API is reachable by the Workers without a Vercel login or deployment-protection interstitial. Outlett continues to authenticate and authorize protected routes itself. [Vercel domain verification](https://vercel.com/docs/domains/troubleshooting)
4. Deploy or redeploy the intended production revision. The API does not run migrations or seed data at build time.

## 4. Configure the Cloudflare Workers

1. From the repository root, authenticate Wrangler with `pnpm --filter @outlett/realtime exec wrangler login`. Check `pnpm --filter @outlett/realtime exec wrangler whoami` and select the account owning the zone. If you can access several accounts, export `CLOUDFLARE_ACCOUNT_ID` for the correct account.
2. In **Cloudflare → DNS**, check that `dashboard`, `billing`, `captain` and `realtime` are free to attach as Worker Custom Domains. Resolve old records on those hostnames before attaching them. Wrangler declares each Custom Domain, and Cloudflare manages its DNS record and certificate. Leave the `api` record managed separately as above. [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. Set secrets from the repository root. Enter the same values as Vercel when prompted. If Wrangler asks to create the Worker before its first deployment, accept for the named project.

   ```sh
   pnpm --filter @outlett/realtime exec wrangler secret put REALTIME_SECRET --config wrangler.toml
   pnpm --filter @outlett/realtime exec wrangler secret put OUTLETT_PROXY_SECRET --config ../dashboard/wrangler.toml
   pnpm --filter @outlett/realtime exec wrangler secret put OUTLETT_PROXY_SECRET --config ../billing/wrangler.toml
   pnpm --filter @outlett/realtime exec wrangler secret put OUTLETT_PROXY_SECRET --config ../captain/wrangler.toml
   ```

4. Deploy the relay and build/deploy the three PWAs.

   ```sh
   pnpm deploy:realtime
   VITE_BILLING_URL=https://billing.outlett.in VITE_CAPTAIN_URL=https://captain.outlett.in pnpm deploy:dashboard
   pnpm deploy:billing
   pnpm deploy:captain
   ```

5. In **Workers & Pages**, open each project and verify **Settings → Domains & Routes** and **Variables and Secrets**.

   | Worker | Custom Domain | Runtime settings |
   | --- | --- | --- |
   | `outlett-dashboard` | `dashboard.outlett.in` | `UPSTREAM_API_ORIGIN=https://api.outlett.in`, proxy secret |
   | `outlett-billing` | `billing.outlett.in` | Same upstream and proxy secret |
   | `outlett-captain` | `captain.outlett.in` | Same upstream and proxy secret |
   | `outlett-realtime` | `realtime.outlett.in` | Realtime secret and `OUTLET_EVENTS` Durable Object binding |

   The repository's Wrangler settings are the source of truth. Update `UPSTREAM_API_ORIGIN` in the three files and redeploy when the API moves. If Cloudflare later supports a Worker serving the same `api.outlett.in` hostname, the frontend origin setting can stay the same. Leave the Vite React apps using relative `/api` URLs.

SQLite-backed Durable Objects and the existing WebSocket Hibernation API are compatible with Workers Free. Free limits apply across the account, including the 100,000 daily Worker requests and separate Durable Object limits. Static assets served directly do not use Worker request quota. API routes and service worker script requests do invoke Worker code. Watch Workers and Durable Object analytics during the test. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Durable Object pricing and limits](https://developers.cloudflare.com/durable-objects/platform/pricing/)

### Enable GitHub Actions deployments

1. In Cloudflare, open **My Profile → API Tokens → Create Token**. Create a custom token named `outlett-github-deploy` with **Account → Workers Scripts → Edit** and **Zone → Workers Routes → Edit** (shown as **Write** in some views). Scope the account permission to the account hosting Outlett and the zone permission to `outlett.in`. Copy the token when Cloudflare shows it. [Worker permissions](https://developers.cloudflare.com/workers/authorization/workers/)
2. In Cloudflare **Workers & Pages**, copy the **Account ID** for that same account. In the GitHub repository, open **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Add `CLOUDFLARE_API_TOKEN` with the token value, then add `CLOUDFLARE_ACCOUNT_ID` with the account ID. The existing Worker secrets stay in Cloudflare. [Cloudflare GitHub Actions setup](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
3. If the Billing or Captain public URL differs from the current domains, set `VITE_BILLING_URL` or `VITE_CAPTAIN_URL` under **Settings → Secrets and variables → Actions → Variables**. Otherwise the workflow uses `https://billing.outlett.in` and `https://captain.outlett.in`.
4. Merge the workflow into `main`. Pull requests run checks and Wrangler dry runs. Pushes to `main` deploy the affected Workers after verification. The first automatic rollout checks and deploys all four. An automatic run after an unsuccessful rollout also deploys all four so a partially deployed release can recover.
5. For a manual rollout, open **Actions → Cloudflare Workers CI/CD → Run workflow**, select the `main` branch, and choose one Worker or `all`. Automatic and manual rollouts share a production queue. Verify the result in the Actions run and under **Workers & Pages** in Cloudflare.

The workflow runs on a standard GitHub-hosted Linux runner and uses the
repository's included Actions minutes where applicable. Wrangler uses the
existing custom domains and Durable Object configuration. The deploy step uses
`--keep-vars` to retain dashboard-managed variables and Wrangler preserves
existing secrets. The API build is a CI check only. Vercel still deploys the
API, and database migrations, resets, and administrator bootstrap stay manual.


## 5. Smoke-test the online deployment

1. Run `curl -i 'https://api.outlett.in/api/billing/home?mode=pos'` and the same request at `https://billing.outlett.in`. Expect JSON directing a signed-out user to `/sign-in`. The frontend response should include `Cache-Control: private, no-store`. Open a frontend deep link directly to verify the SPA fallback. An unknown `/api/*` route must return the API's error response.
2. Sign in separately on each frontend. Use an owner for Dashboard, an assigned Biller for Billing and an assigned Waiter/Captain for Captain. Reload and verify the session persists on the same hostname. Inspect response cookies for `Secure`, `HttpOnly` on the session cookie, and host scoping. Verify sign-out and wrong-role rejection. Use separate test credentials for two outlets to verify tenant isolation.
3. Open Billing and Captain for the same sub-outlet on different devices. Submit a test KOT, then verify the other screen updates without refresh. In the Network panel, the ticket endpoint should issue a signed URL and the WebSocket should connect to `realtime.outlett.in`. Avoid copying signed ticket URLs into shared logs.
4. Install or open each PWA. Confirm `/sw.js` revalidates, secure-origin registration succeeds, offline navigation shows the offline page, and no authenticated `/api` responses appear in Cache Storage.
5. During the test, monitor Vercel function errors, Neon connections and Cloudflare quotas. Roll back frontend and API code together if their contracts differ. Keep database rollback separate and use a reviewed backup or Neon branch rather than applying a destructive reset.

## Local development

Keep `docker compose up -d`, the local `.env.local`, and `pnpm dev` or the existing per-app dev scripts. Vite continues proxying to port 3003 by default. The production proxy secret and Worker configuration are unnecessary for local Vite development. Use `pnpm build`, `pnpm typecheck`, the repository's lint scripts, and `node --test deploy/frontend-worker.test.mjs` for local verification. To verify Worker bundles without publishing, append `--dry-run` to the Wrangler deploy command for each configuration after the frontend builds exist.
