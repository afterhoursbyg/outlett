# Outlett deployment

Run Express, Socket.IO, PostgreSQL, and Nginx on the VPS with Docker Compose. Only Nginx publishes host ports. Dashboard, Billing, and Captain deploy independently as static assets.

## Backend on the VPS

Every push to `main` builds the runtime image in GitHub Actions and publishes
it to `ghcr.io/<owner>/outlett-api` with the full Git commit SHA. When the
revision is still at the tip of `main`, it also updates `latest`. The workflow uses the repository's `GITHUB_TOKEN`. For a private image,
log the VPS into GHCR with a credential that can read the package. Pass the
credential to `docker login ghcr.io --username <github-user> --password-stdin`.
The publishing workflow builds for Linux x86-64.

Use [compose.production.yaml](compose.production.yaml) on its own. To use your
existing Compose stack, copy the `app` service from
[deploy/docker/compose.app.yaml](deploy/docker/compose.app.yaml) and attach it to
the existing PostgreSQL and reverse proxy networks. Keep PostgreSQL and the
API private. Forward both HTTP and WebSocket traffic to `app:3000`. In the
provided production stack, Nginx publishes ports 80 and 443 and terminates TLS
for `api.outlett.in`. Provision its certificate on the host before starting
Nginx. If using a different API hostname, update Nginx's names and certificate
paths as well as the auth and frontend URLs.

### Configure the server

Create the environment files with restrictive permissions, for example by
first running `umask 077`. Use the [.env.example](.env.example) variable names.

| File | Variables |
| --- | --- |
| `.env.production` | `GHCR_OWNER` (lowercase GitHub namespace), `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `DATABASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS`, `BETTER_AUTH_URL` and optionally `OUTLETT_TRUST_PROXY`. |
| `.env.migrate` | `MIGRATION_DATABASE_URL` for the PostgreSQL owner and `POSTGRES_APP_PASSWORD` for the restricted runtime role. |
| `.env.bootstrap` | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, and optionally `BOOTSTRAP_ADMIN_NAME` and `BOOTSTRAP_ADMIN_USERNAME`. Only needed to create a platform administrator. |

The runtime `DATABASE_URL` uses `outlett_app` and the password from
`POSTGRES_APP_PASSWORD`. Both database URLs use host `postgres`, port 5432,
and the same database. Percent-encode special characters in URL credentials.
The migration command creates or updates the restricted role when
`POSTGRES_APP_PASSWORD` is provided. Use a different password for the owner.

Set `JWT_SECRET` to the existing Better Auth secret if migrating an
installation. The secret also protects staff PINs. For a fresh setup generate a
new secret, for example with `openssl rand -hex 32`. Set `BETTER_AUTH_URL` to
the public HTTPS API origin and `ALLOWED_ORIGINS` to exact comma-separated
frontend origins. Set `OUTLETT_TRUST_PROXY=1` with the provided Nginx config,
which overwrites the forwarded client IP header on every request.

### Pull and deploy

When upgrading from the repository's old build-based Compose stack, stop the
old Nginx/API and reuse its Compose project name and PostgreSQL volume. Do not
remove the volume. Use a Compose version with `run --env-from-file` support.

```bash
compose=(docker compose --env-file .env.production -f compose.production.yaml)
"${compose[@]}" pull app
"${compose[@]}" up -d --wait postgres
"${compose[@]}" run --rm --env-from-file .env.migrate app npm run migrate
"${compose[@]}" up -d --no-build --wait
curl -fsS https://api.outlett.in/health
```

Run the migration before starting the new API revision. Use a maintenance
window when a migration is incompatible with the currently running version.
On a fresh database, create the admin with the same image after migration:

```bash
"${compose[@]}" run --rm --env-from-file .env.bootstrap app npm run admin:bootstrap
```

`GET /health` checks the PostgreSQL connection and returns HTTP 503 while it
is unavailable. The app container is limited to 500 MB, and its Node heap is
capped at 320 MiB to leave room for native memory. HTTP and Socket.IO share one
process and one port. After renewing the TLS certificate, run
`"${compose[@]}" exec nginx nginx -s reload`.

## Move an existing PostgreSQL database

Use a maintenance window and stop writes to the old database before the final dump. Use `pg_dump` from the source PostgreSQL major version or newer. Confirm the destination version supports the source schema and extensions, and rehearse the restore into an empty test volume.

```bash
umask 077
PGDATABASE="$SOURCE_DATABASE_URL" pg_dump --format=custom --no-owner --no-acl --file=outlett.dump
"${compose[@]}" up -d --wait postgres
"${compose[@]}" exec -T postgres sh -ec   'pg_restore --exit-on-error --single-transaction --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"'   < outlett.dump
"${compose[@]}" run --rm --env-from-file .env.migrate app npm run migrate
"${compose[@]}" up -d --no-build --wait
```

Restore before starting the migration job so the dump includes the original data and Drizzle migration history. Keep the old database and its credentials available until sign-in, outlet data, and realtime ordering have been verified on the VPS.

## Deploy the static frontends

1. From the repository root, authenticate Wrangler with `pnpm exec wrangler login`. Check `pnpm exec wrangler whoami` and select the account owning the zone. If you can access several accounts, export `CLOUDFLARE_ACCOUNT_ID` for the correct account.
2. In **Cloudflare → DNS**, check that `dashboard`, `billing`, and `captain` are free to attach as Worker Custom Domains. Resolve old records on those hostnames before attaching them. Wrangler declares each Custom Domain, and Cloudflare manages its DNS record and certificate. Leave the `api` record managed separately as above. [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. Deploy the API revision first on the VPS. Verify the credentialed preflight below before publishing the frontend assets. Existing frontend-host cookies cannot move to `api.outlett.in`, so users must sign in once per app after the cutover. Schedule a short cutover window for old open tabs and reload them after all three frontends deploy.
4. Deploy the frontend assets with the existing commands from the repository root, or use the workflow below. The Wrangler configs retain the custom domains and SPA fallback.

   ```sh
   export VITE_API_URL=https://api.outlett.in
   VITE_BILLING_URL=https://billing.outlett.in VITE_CAPTAIN_URL=https://captain.outlett.in pnpm deploy:dashboard --keep-vars
   pnpm deploy:billing --keep-vars
   pnpm deploy:captain --keep-vars
   ```

The frontends publish static assets only. Their pages, SPA fallbacks, and `/sw.js` do not invoke Worker code. Browser requests go straight to the API, including credentialed CORS preflights. Express handles API and Socket.IO traffic on the VPS. [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

Apply the database migrations before deploying the authentication routes. Sign-in and two-step verification use the PostgreSQL-backed limiter in `outlet_lookup_limits`. Release the API and frontend builds together when their contracts change. Verify that a KOT sent from one device updates the other.

The frontend `public/_headers` files allow browser connections to the production API and, for Billing and Captain, WebSocket connections to the API host. Update both the HTTPS and WSS entries in `connect-src` when changing the API hostname.

### Enable GitHub Actions deployments

1. In Cloudflare, open **My Profile → API Tokens → Create Token**. Create a custom token named `outlett-github-deploy` with **Account → Workers Scripts → Edit** and **Zone → Workers Routes → Edit** (shown as **Write** in some views). Scope the account permission to the account hosting Outlett and the zone permission to `outlett.in`. Copy the token when Cloudflare shows it. [Worker permissions](https://developers.cloudflare.com/workers/authorization/workers/)
2. In Cloudflare **Workers & Pages**, copy the **Account ID** for that same account. In the GitHub repository, open **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Add `CLOUDFLARE_API_TOKEN` with the token value, then add `CLOUDFLARE_ACCOUNT_ID` with the account ID. The existing Worker secrets stay in Cloudflare. [Cloudflare GitHub Actions setup](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
3. If the build configuration differs from the existing public domains, set `VITE_API_URL`, `VITE_BILLING_URL` or `VITE_CAPTAIN_URL` under **Settings → Secrets and variables → Actions → Variables**. Otherwise the workflow uses the Outlett production domains. The API must be HTTPS and same-site with all three HTTPS frontends, as it is for the current `outlett.in` subdomains.
4. Merge the workflow into `main`. Under **Actions → Cloudflare Workers CI/CD**, check the selected applications and deployment results for that commit. Pull requests validate affected applications without publishing. Pushes that affect only documentation or the API skip frontend builds and uploads.

Dependency selection follows each frontend's declared workspace dependencies. Changes to the root lockfile, workspace configuration, or frontend CI select all three frontends. Production compares with the last successful automatic run and includes intervening commits, even if a change was later reverted. This lets the next run reconcile applications after a partial deployment. If the first automatic rollout fails before a baseline exists, the next push reconciles all three frontends.

The production jobs share a queue. Each checks that its revision is still at the tip of `main` before publishing. A superseded run stops and the newer push picks up the outstanding changes. Cloudflare credentials are passed to Wrangler only in the publish step. The workflow builds each selected frontend once and publishes the verified `dist/` using its existing Wrangler configuration.

### Redeploy or roll back

- To redeploy the current code, open **Actions → Cloudflare Workers CI/CD → Run workflow**, select `main`, and choose `dashboard`, `billing`, `captain`, or `all` for all three frontends.
- For a persistent rollback, revert the relevant change on `main` so CI builds and deploys the corrected revision. For an immediate rollback, open the affected frontend under **Cloudflare → Workers & Pages → Deployments**, select a previous known-good static version, and use **Rollback**. Let any in-flight publish finish before using the dashboard. A later workflow deployment can supersede the dashboard rollback. [Cloudflare rollback guide](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Verify the deployment

1. Run the preflight against the API, repeating with each frontend origin. Expect HTTP 204, that exact origin, `Access-Control-Allow-Credentials: true`, and a 600-second preflight lifetime. An origin outside the allowlist should receive HTTP 403.

   ```sh
   curl -i -X OPTIONS https://api.outlett.in/api/auth/get-session \
     -H 'Origin: https://dashboard.outlett.in' \
     -H 'Access-Control-Request-Method: POST' \
     -H 'Access-Control-Request-Headers: content-type'
   ```

   Open a frontend deep link, then use browser DevTools to confirm that API requests target `api.outlett.in` and responses use `Cache-Control: private, no-store`.
2. Sign in separately on each frontend. Use an owner for Dashboard, an assigned Biller for Billing and an assigned Waiter/Captain for Captain. Reload and verify the session persists on the same hostname. Inspect response cookies for `Secure`, `HttpOnly` on the session cookie, and host scoping. Verify sign-out and wrong-role rejection. Use separate test credentials for two outlets to verify tenant isolation.
3. Open Billing and Captain for the same sub-outlet on different devices. Submit a test KOT, then verify the other screen updates without refresh. In the Network panel, check the Socket.IO connection at `wss://api.outlett.in/socket.io/`. Change item availability and settle a bill to verify both menu and order updates.
4. Install or open each PWA. Confirm `/sw.js` revalidates, secure-origin registration succeeds, offline navigation shows the offline page, and no authenticated `/api` responses appear in Cache Storage.
5. In **Cloudflare → Workers & Pages**, open each frontend and verify its current deployment uses only static assets. In **Metrics**, select a time range starting after the deployment and make a few page loads and API calls. The frontend should show no new script invocations or CPU time. Zone HTTP analytics can still count asset traffic. [Cloudflare Workers metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)
6. Monitor the backend with `"${compose[@]}" logs --tail=100 app nginx postgres`. To roll back, set the Compose image tag to a previous compatible commit SHA, pull it, and recreate the app. Restore a database backup separately if the schema change requires it.

## Back up PostgreSQL

Save dumps with restrictive permissions and copy them to protected off-host storage. Keep the Better Auth secret in a separate protected backup.

```bash
umask 077
backup="outlett-$(date -u +%Y%m%dT%H%M%SZ).dump"
"${compose[@]}" exec -T postgres sh -ec   'pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"'   > "$backup.partial" && mv "$backup.partial" "$backup"
```

For cron, run this from the absolute repository path with the same Compose flags. Verify restores into a separate empty stack. Keep the named volume when recreating containers. `docker compose down -v` deletes it.

## Local development

Run `pnpm dev` from the repository root with Docker running. It starts the Compose backend, waits for it, then launches Vite. Compose uses `.env.local` when present and otherwise uses its default `.env` lookup. Ctrl+C stops Vite. Use `docker compose --env-file .env.local stop` to stop the backend when using `.env.local`. Local Nginx binds to `127.0.0.1:3003`. Use `localhost` consistently in browser URLs for cookie scoping. For an existing local Docker volume, keep its original `POSTGRES_USER`, `POSTGRES_DB`, and owner password in `.env.local`. The image initializes those values only on an empty volume.
