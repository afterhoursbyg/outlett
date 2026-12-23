# Outlett production deployment

The [coordinated release runbook](deploy/PRODUCTION_RELEASES.md) covers the replacement workflows, the read-only migration journal credential, secure VPS installation, cutover, and rollback. The procedures below remain the legacy and infrastructure runbook during validation.

Use the Ubuntu 24.04 LTS Lightsail instance with 2 GB RAM, 2 GB swap and a 60 GB SSD. Docker Compose runs the API, PostgreSQL 17 and Nginx. Host Certbot manages certificates for `api.outlett.in`. Dashboard, Billing and Captain run as Cloudflare Workers static assets.

## Prepare the host and transfer configuration

1. Allocate and attach a Lightsail static IPv4 address. Point the DNS-only `api.outlett.in` A record at it. Publish an AAAA record only if IPv6 reaches this host. Allow inbound TCP 80 and 443 in Lightsail for the API and ACME and restrict SSH to your administration addresses.
2. Verify the swap and disk with `swapon --show` and `df -h`. Install Docker Engine and the Compose plugin from [Docker's Ubuntu packages](https://docs.docker.com/engine/install/ubuntu/). Use a Compose release that shows `--env-from-file` in `docker compose run --help`. Install the host packages with `sudo apt install certbot curl openssl util-linux` and install [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) for backups.
3. From the repository root, transfer only the Compose, Nginx, Certbot and backup files. Set `VPS` to your SSH destination, such as `ubuntu@<static-ip>`.

   ```bash
   tar -czf /tmp/outlett-deployment.tgz \
     compose.production.yaml deploy/docker/compose.app.yaml \
     deploy/docker/nginx/https.conf deploy/docker/nginx/api.inc deploy/docker/nginx/upgrade.inc \
     deploy/certbot/reload-nginx.sh deploy/backup/postgres-backup.sh \
     deploy/backup/outlett-postgres-backup.service deploy/backup/outlett-postgres-backup.timer
   scp /tmp/outlett-deployment.tgz "$VPS:outlett-deployment.tgz"
   ```

4. On the VPS, install the files and run the remaining host commands in a root Bash session. Keep `outlett` as the Compose project name for every command, timer and hook. It identifies the production volume and networks.

   ```bash
   sudo install -d -m 0700 /opt/outlett
   sudo tar --no-same-owner -xzf "$HOME/outlett-deployment.tgz" -C /opt/outlett
   sudo -i
   cd /opt/outlett
   umask 077
   compose=(docker compose --project-name outlett --env-file .env.production -f compose.production.yaml)
   ```

## Create production environment files

Run the following once for a fresh installation, from `/opt/outlett`. Replace `<published-full-commit-sha>` and enter the desired administrator values in `.env.bootstrap`. The generated hex credentials can be embedded in PostgreSQL URLs without percent-encoding. If supplying your own passwords, percent-encode URL credentials and use distinct owner and runtime passwords. Keep the files root-owned and mode `0600`.

```bash
(
  set -Ceu
  umask 077
  for file in .env.production .env.migrate .env.bootstrap; do
    if test -e "$file"; then
      printf '%s already exists\n' "$file" >&2
      exit 1
    fi
  done
  owner_password=$(openssl rand -hex 32)
  runtime_password=$(openssl rand -hex 32)
  auth_secret=$(openssl rand -hex 32)
  cat > .env.production <<ENV
GHCR_OWNER=afterhoursbyg
API_IMAGE_TAG=<published-full-commit-sha>
POSTGRES_USER=outlett
POSTGRES_DB=outlett
POSTGRES_PASSWORD=$owner_password
DATABASE_URL=postgresql://outlett_app:$runtime_password@postgres:5432/outlett
JWT_SECRET=$auth_secret
ALLOWED_ORIGINS=https://dashboard.outlett.in,https://billing.outlett.in,https://captain.outlett.in
BETTER_AUTH_URL=https://api.outlett.in
OUTLETT_TRUST_PROXY=1
ENV
  cat > .env.migrate <<ENV
MIGRATION_DATABASE_URL=postgresql://outlett:$owner_password@postgres:5432/outlett
POSTGRES_APP_PASSWORD=$runtime_password
ENV
  cat > .env.bootstrap <<'ENV'
BOOTSTRAP_ADMIN_EMAIL=
BOOTSTRAP_ADMIN_PASSWORD=
BOOTSTRAP_ADMIN_NAME=Outlett Administrator
BOOTSTRAP_ADMIN_USERNAME=admin
ENV
)
```

`GHCR_OWNER`, `API_IMAGE_TAG`, `POSTGRES_USER`, `POSTGRES_DB` and `OUTLETT_TRUST_PROXY` default to `afterhoursbyg`, `latest`, `outlett`, `outlett` and `0`. Use the exact HTTPS origins above. Better Auth uses the HTTPS API URL for secure, host-scoped cookies and namespaces the cookie by trusted frontend origin. Keep `JWT_SECRET` stable across API updates and disaster recovery. It protects sessions and staff PINs.

Enable `OUTLETT_TRUST_PROXY=1` with the supplied Nginx configuration and DNS-only API record. Nginx replaces `X-Outlett-Client-IP` with the direct peer address for HTTP and Socket.IO. Keep the app reachable only on the private Compose networks and avoid attaching untrusted services to them.

## Issue the certificate and start PostgreSQL

With port 80 free and DNS pointing to the VPS, run Certbot in standalone mode as root, entering your operations email and accepting the terms when prompted. This creates the certificate lineage referenced by Nginx.

```bash
install -d -m 0755 /var/www/certbot
certbot certonly --standalone --cert-name api.outlett.in -d api.outlett.in
```

GitHub Actions publishes Linux x86-64 images to `ghcr.io/afterhoursbyg/outlett-api` on pushes to `main`. It tags each image with the full SHA and updates `latest` when the build is still at the branch tip. Check the publish step for the chosen revision. Set `API_IMAGE_TAG=<full-commit-sha>` to select it, or `API_IMAGE_TAG=<full-commit-sha>@sha256:<registry-digest>` to pin the image bytes even if a workflow rerun republishes a tag. For a private package, authenticate the root Docker client with a dedicated package-read credential passed via stdin.

```bash
read -rs -p 'GHCR package-read token: ' outlett_ghcr_token
printf '\n'
printf '%s' "$outlett_ghcr_token" | docker login ghcr.io --username '<github-user>' --password-stdin
unset outlett_ghcr_token
```

Run these steps in order.

```bash
"${compose[@]}" config --quiet
"${compose[@]}" pull
"${compose[@]}" up -d --wait postgres
"${compose[@]}" run --rm --no-deps --env-from-file .env.migrate app sh /outlett/migrate.sh
"${compose[@]}" run --rm --no-deps --env-from-file .env.bootstrap app node /outlett/bootstrap-admin.cjs
"${compose[@]}" up -d --no-build --wait app nginx
"${compose[@]}" exec -T nginx nginx -t
curl -fsS https://api.outlett.in/health
```

- PostgreSQL initializes only on a fresh volume. The image's `POSTGRES_USER` is the cluster administrator and owns the database. Use its URL for migrations and restores. The migration job creates or reconciles `outlett_app` and grants CRUD on existing public tables, sequence access and usage of the application schemas. Run this job on every release so new tables and sequences receive grants. The runtime login receives no blanket default table grants and has no access to modify the Drizzle migration history.
- Bootstrap uses the restricted runtime connection. It inserts credential and user records in a transaction, and requires a valid email and a password of 12–128 characters. Name and username are optional. Once Dashboard is published, use Outlet ID `000000` and the bootstrap email or username to sign in and create the first outlet and owner. Remove `.env.bootstrap` after verified sign-in and keep the administrator password in a password manager.
- Tenant tables enforce RLS using transaction-local outlet and platform-admin context. The application derives that context from authenticated membership. The runtime login is shared across requests, and auth tables rely on application access checks. Keep owner and runtime credentials private.
- The database starts at a 768 MiB container limit with 128 MiB shared memory, 128 MiB shared buffers, a 512 MiB planner cache estimate, 4 MiB work memory, 64 MiB maintenance memory, 50 connections and WAL compression. The application pool has 10 connections and a 3-second acquisition timeout. Keep an eye on actual memory, swap and pool pressure as usage grows, since work memory is per operation.
- The API stays at 500 MiB with a 320 MiB Node heap. It serves HTTP and Socket.IO on one port, drains background jobs and closes its database pool on termination. Nginx is limited to 128 MiB. Its 2 MiB body cap matches the operation parser and accommodates the 1 MiB supplier QR upload. Its 75-second Socket.IO read timeout covers the Engine.IO heartbeat and supports polling and WebSocket upgrades. Nginx resolves the API container through Docker DNS; only `/health` is public among the health routes. It returns 503 when PostgreSQL is unreachable.
- The API, PostgreSQL and their dependency calls stay on internal networks. Host Certbot and the backup job use host networking. Only Nginx publishes Docker host ports 80 and 443.

## Enable HTTPS renewal

Run these after Nginx serves HTTPS. `certbot reconfigure` tests webroot validation before persisting the new renewal settings.

```bash
install -D -m 0700 deploy/certbot/reload-nginx.sh \
  /etc/letsencrypt/renewal-hooks/deploy/outlett-reload-nginx
certbot reconfigure --cert-name api.outlett.in --webroot --webroot-path /var/www/certbot
systemctl enable --now certbot.timer
systemctl list-timers certbot.timer
certbot renew --cert-name api.outlett.in --dry-run --run-deploy-hooks
```

The deploy hook checks Nginx configuration and gracefully reloads it after a successful renewal of the API lineage. Port 80 continues serving the ACME webroot and redirects other requests to HTTPS. Keep the host certificate and webroot mounts read-only in Nginx.

## Deploy the static frontends

1. From the repository root, authenticate Wrangler with `pnpm exec wrangler login`. Check `pnpm exec wrangler whoami` and select the account owning the zone. If you can access several accounts, export `CLOUDFLARE_ACCOUNT_ID` for the correct account.
2. For a fresh deployment, in **Cloudflare → DNS**, check that `dashboard`, `dinein`, `billing`, and `captain` are free to attach as Worker Custom Domains. Resolve old records on those hostnames before attaching them. Wrangler declares each Custom Domain, and Cloudflare manages its DNS record and certificate. Keep the `api` record DNS-only and pointed at Lightsail. [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. Verify the required API revision is running on the VPS and relevant migrations have completed. Verify the staff and guest preflights below before publishing the frontend assets.
4. If Dine-in still belongs to Dashboard, complete the one-time transfer below before deploying Dashboard or Dine-in. For regular releases, deploy the frontend assets from the repository root or use the workflow below. The Wrangler configs retain the custom domains and SPA fallback.

   ```sh
   export VITE_API_URL=https://api.outlett.in
   VITE_BILLING_URL=https://billing.outlett.in VITE_CAPTAIN_URL=https://captain.outlett.in pnpm deploy:dashboard --keep-vars
   pnpm deploy:billing --keep-vars
   pnpm deploy:captain --keep-vars
   pnpm deploy:dinein --keep-vars
   ```

| Worker | Exact custom domains |
| --- | --- |
| `outlett-dashboard` | `dashboard.outlett.in` |
| `outlett-billing` | `billing.outlett.in` |
| `outlett-captain` | `captain.outlett.in` |
| `outlett-dinein` | `dinein.outlett.in` |

Dine-in publishes an independent guest-only build. Production Vite builds ignore local `.env` files and use the public HTTPS defaults or explicit build environment overrides. The public menu origin has its own guest API access. Keep `https://dinein.outlett.in` out of the staff `ALLOWED_ORIGINS` list. Production QR links use `https://dinein.outlett.in/dine-in/:tableId`, and existing Dashboard QR links redirect there. Local QR links use the Dine-in dev server at `http://localhost:3004`.

The frontends publish static assets only. Their pages, SPA fallbacks, and `/sw.js` do not invoke Worker code. Browser requests go straight to the API, including credentialed CORS preflights. Express handles API and Socket.IO traffic on the VPS. [Cloudflare static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

Apply the database migrations before deploying the authentication routes. Sign-in and two-step verification use the PostgreSQL-backed limiter in `outlet_lookup_limits`. Release the API and frontend builds together when their contracts change. Verify that a KOT sent from one device updates the other.

The frontend `public/_headers` files allow browser connections to the production API and, for Billing and Captain, WebSocket connections to the API host. Update both the HTTPS and WSS entries in `connect-src` when changing the API hostname.

### Enable GitHub Actions deployments

1. In Cloudflare, open **My Profile → API Tokens → Create Token**. Create a custom token named `outlett-github-deploy` with **Account → Workers Scripts → Edit** and **Zone → Workers Routes → Edit** (shown as **Write** in some views). Scope the account permission to the account hosting Outlett and the zone permission to `outlett.in`. Copy the token when Cloudflare shows it. [Worker permissions](https://developers.cloudflare.com/workers/authorization/workers/)
2. In Cloudflare **Workers & Pages**, copy the **Account ID** for that same account. In the GitHub repository, open **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Add `CLOUDFLARE_API_TOKEN` with the token value, then add `CLOUDFLARE_ACCOUNT_ID` with the account ID. The existing Worker secrets stay in Cloudflare. [Cloudflare GitHub Actions setup](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
3. If the build configuration differs from the existing public domains, set `VITE_API_URL`, `VITE_BILLING_URL` or `VITE_CAPTAIN_URL` under **Settings → Secrets and variables → Actions → Variables**. Otherwise the workflow uses the Outlett production domains. The API must be HTTPS and same-site with all four HTTPS frontends, as it is for the current `outlett.in` subdomains.
4. Complete the one-time domain transfer if needed, then set the repository Actions variable `DINEIN_DOMAIN_READY=true`. Merge subsequent changes into `main`. Under **Actions → Cloudflare Workers CI/CD**, check the selected applications and deployment results for that commit. Pull requests validate affected applications without publishing. Pushes that affect only documentation or the API skip frontend builds and uploads.

Dependency selection follows each frontend's declared workspace dependencies. Changes to the root lockfile, workspace configuration, or frontend CI select all four frontends. Production compares with the last successful automatic run and includes intervening commits, even if a change was later reverted. This lets the next run reconcile applications after a partial deployment. If the first automatic rollout fails before a baseline exists, the next push reconciles all four frontends.

The production jobs share a queue. Each checks that its revision is still at the tip of `main` before publishing. A superseded run stops and the newer push picks up the outstanding changes. Cloudflare credentials are passed to Wrangler only in the publish step. The workflow builds each selected frontend once and publishes the verified `dist/` using its existing Wrangler configuration. It validates the exact custom domains in any order and runs Wrangler in dry-run mode before publishing. For a Dine-in rollout, it checks the guest API preflight and staff API isolation before publishing, then checks the Dine-in deep link, deployed bundle, and API CSP after publishing.

### One-time Dine-in custom domain transfer

Use the Cloudflare account that currently owns `dinein.outlett.in`. This is a frontend-only change. Keep the running API image, VPS files, PostgreSQL and staff origin allowlist in place. Schedule a quiet service window and keep the previous Dashboard deployment ID handy. Prepare a test table QR and an old Dashboard QR link before the cutover.

1. Before merging the split, disable the **Cloudflare** workflow. Cancel any queued or in-progress Cloudflare runs and wait for them to finish stopping. Leave GHCR publishing alone. Set the rollout gate to false and then merge the reviewed code. [GitHub workflow controls](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)

   ```bash
   gh workflow disable cloudflare.yml
   gh variable set DINEIN_DOMAIN_READY --body false
   gh run list --workflow cloudflare.yml --limit 20
   # Run once for each active or queued Cloudflare run shown.
   gh run cancel RUN_ID
   gh run watch RUN_ID
   ```

2. Check out the reviewed revision now on `main`. Use the same Bash shell for the remaining commands. From the repository root, authenticate Wrangler, confirm the account, and supply `CLOUDFLARE_ACCOUNT_ID` and a scoped `CLOUDFLARE_API_TOKEN` in your shell using your existing credential process. Never paste a token into a command or enable shell tracing. Confirm exactly one current domain attachment and that its service is `outlett-dashboard`.

   ```bash
   set -euo pipefail
   pnpm install --frozen-lockfile
   pnpm exec wrangler whoami
   domains="https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/workers/domains"
   auth="Authorization: Bearer ${CLOUDFLARE_API_TOKEN}"
   zone_id=$(curl -fsS -H "$auth" "$domains?hostname=dinein.outlett.in" |
     jq -er 'select(.success and (.result | length == 1)) | .result[0] |
       select(.hostname == "dinein.outlett.in" and .service == "outlett-dashboard") | .zone_id')
   test -n "$zone_id"
   ```

3. Build and dry-run the final configuration. Stage the new Worker with no routes, with `workers.dev` and previews disabled. Leave the live Dashboard deployment and custom domain attached. Use the staging command only for this first cutover, while the ownership check above still identifies Dashboard.

   ```bash
   VITE_API_URL=https://api.outlett.in pnpm --filter @outlett/dinein build
   python3 deploy/validate-cloudflare.py dinein
   staging=$(mktemp -d)
   pnpm exec wrangler deploy --config apps/dinein/wrangler.toml --dry-run --outdir "$staging/dry-run"
   python3 - "$staging/wrangler.toml" <<'PY'
   import json
   import sys
   import tomllib
   from pathlib import Path

   config = Path("apps/dinein/wrangler.toml").read_text()
   config = config.replace(
       'routes = [{ pattern = "dinein.outlett.in", custom_domain = true }]',
       "routes = []",
   )
   assets = json.dumps(str(Path("apps/dinein/dist").resolve()))
   staged = config.replace('directory = "./dist"', f"directory = {assets}")
   parsed = tomllib.loads(staged)
   assert parsed["routes"] == [] and parsed["workers_dev"] is False and parsed["preview_urls"] is False
   assert parsed["name"] == "outlett-dinein" and Path(parsed["assets"]["directory"]).is_absolute()
   Path(sys.argv[1]).write_text(staged)
   PY
   pnpm exec wrangler deploy --config "$staging/wrangler.toml" --keep-vars
   ```

4. Run the guest and staff-denial preflights under **Verify guest ordering**. Transfer the existing binding in one Cloudflare API call. The explicit origin override reassigns the hostname from Dashboard to Dine-in. Keep the old Dashboard deployment available for rollback and avoid deleting the DNS record. If the override fails, stop and inspect the current binding before retrying. [Cloudflare Custom Domain reassignment](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Attach Worker Domain API](https://developers.cloudflare.com/api/workers/domains/methods/update/)

   ```bash
   curl -fsS -H "$auth" "$domains?hostname=dinein.outlett.in" |
     jq -e --arg zone "$zone_id" '.success and (.result | length == 1) and
       (.result[0] | .hostname == "dinein.outlett.in" and .zone_id == $zone and .service == "outlett-dashboard")'
   jq -n --arg zone "$zone_id" '{
     hostname: "dinein.outlett.in", service: "outlett-dinein", zone_id: $zone,
     enabled: true, previews_enabled: false, override_existing_origin: true
   }' | curl -fsS -X PUT -H "$auth" -H 'Content-Type: application/json' \
     --data-binary @- "$domains" |
     jq -e '.success and .result.hostname == "dinein.outlett.in" and .result.service == "outlett-dinein"'
   curl -fsS -H "$auth" "$domains?hostname=dinein.outlett.in" |
     jq -e '.success and ([.result[] | select(.hostname == "dinein.outlett.in") | .service] == ["outlett-dinein"])'
   curl -fsS -H 'Sec-Fetch-Mode: navigate' \
     https://dinein.outlett.in/dine-in/00000000-0000-0000-0000-000000000000
   ```

   Confirm HTTPS and the Dine-in HTML and CSP. Use a real test QR to check menu loading, staff approval, and the legacy Dashboard redirect. Allow time for edge and certificate propagation. The all-zero table ID is only a static SPA probe.

5. After confirming the transfer, unblock production publishing and manually reconcile all four frontends. The workflow also checks actual Cloudflare ownership before publishing Dashboard or Dine-in.

   ```bash
   gh variable set DINEIN_DOMAIN_READY --body true
   gh workflow enable cloudflare.yml
   gh workflow run cloudflare.yml --ref main -f worker=all
   ```

#### Roll back the transfer

Disable the workflow, set `DINEIN_DOMAIN_READY=false`, and cancel any active or queued Cloudflare runs as in step 1. If Dashboard has already been redeployed with the split, first restore its last known-good **shared guest build** via **Cloudflare → Workers & Pages → outlett-dashboard → Deployments → Rollback**. Keep `dashboard.outlett.in` on Dashboard.

Use the same variables and authorization as the transfer. First assert the currently attached service is Dine-in, then reassign the domain to Dashboard and verify the real guest QR opens again.

```bash
zone_id=$(curl -fsS -H "$auth" "$domains?hostname=dinein.outlett.in" |
  jq -er 'select(.success and (.result | length == 1)) | .result[0] |
    select(.hostname == "dinein.outlett.in" and .service == "outlett-dinein") | .zone_id')
test -n "$zone_id"
jq -n --arg zone "$zone_id" '{
  hostname: "dinein.outlett.in", service: "outlett-dashboard", zone_id: $zone,
  enabled: true, previews_enabled: false, override_existing_origin: true
}' | curl -fsS -X PUT -H "$auth" -H 'Content-Type: application/json' \
  --data-binary @- "$domains" |
  jq -e '.success and .result.hostname == "dinein.outlett.in" and .result.service == "outlett-dashboard"'
```

Keep the split workflow gated while Dashboard owns the guest hostname. For a permanent rollback, revert the split on `main` before enabling its production workflow again. Leave the isolated Dine-in Worker unbound for a later retry. No database restore or VPS rollback is involved.

### Redeploy or roll back

- To redeploy the current code, open **Actions → Cloudflare Workers CI/CD → Run workflow**, select `main`, and choose `dashboard`, `billing`, `captain`, `dinein`, or `all` for all four frontends.
- For a persistent rollback, revert the relevant change on `main` so CI builds and deploys the corrected revision. For an immediate rollback, open the affected frontend under **Cloudflare → Workers & Pages → Deployments**, select a previous known-good static version, and use **Rollback**. Let any in-flight publish finish before using the dashboard. A later workflow deployment can supersede the dashboard rollback. [Cloudflare rollback guide](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Verify the deployment

1. Run the preflight against the API, repeating with each authenticated staff frontend origin. Expect HTTP 204, that exact origin, `Access-Control-Allow-Credentials: true`, and a 600-second preflight lifetime. An origin outside the allowlist should receive HTTP 403.

   ```sh
   curl -i -X OPTIONS https://api.outlett.in/api/auth/get-session \
     -H 'Origin: https://dashboard.outlett.in' \
     -H 'Access-Control-Request-Method: POST' \
     -H 'Access-Control-Request-Headers: content-type'
   ```

   Open a frontend deep link, then use browser DevTools to confirm that API requests target `api.outlett.in` and responses use `Cache-Control: private, no-store`.
2. Sign in separately on each frontend. Use an owner for Dashboard, an assigned Biller for Billing and an assigned Waiter/Captain for Captain. Reload and verify the session persists on the same hostname. Inspect response cookies for `Secure`, `HttpOnly` on the session cookie, and host scoping. Verify sign-out and wrong-role rejection. Use separate test credentials for two outlets to verify tenant isolation.
3. Confirm Engine.IO polling returns an open packet with a session ID. Then open Billing and Captain for the same sub-outlet on different devices. Submit a test KOT and verify the other screen updates without refresh. In the Network panel, check the Socket.IO connection at `wss://api.outlett.in/socket.io/`. Change item availability and settle a bill to verify both menu and order updates.

   ```bash
   curl -fsS 'https://api.outlett.in/socket.io/?EIO=4&transport=polling' \
     -H 'Origin: https://billing.outlett.in'
   ```
4. Install or open each staff PWA. Confirm `/sw.js` revalidates, secure-origin registration succeeds, offline navigation shows the offline page, and no authenticated `/api` responses appear in Cache Storage.
5. In **Cloudflare → Workers & Pages**, open each frontend and verify its current deployment uses only static assets. In **Metrics**, select a time range starting after the deployment and make a few page loads and API calls. The frontend should show no new script invocations or CPU time. Zone HTTP analytics can still count asset traffic. [Cloudflare Workers metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)
6. Monitor the backend with `"${compose[@]}" logs --tail=100 app nginx postgres`.

### Verify guest ordering

The production guest API preflight must return HTTP 204 and `Access-Control-Allow-Origin: https://dinein.outlett.in` without an `Access-Control-Allow-Credentials` header. The same preflight against `/api/auth/get-session` must return HTTP 403 without CORS access headers.

```sh
curl -i -X OPTIONS https://api.outlett.in/api/dine-in/00000000-0000-0000-0000-000000000000/request \
  -H 'Origin: https://dinein.outlett.in' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type'
```

Open the Dine-in link directly and confirm the HTML response has a CSP whose `connect-src` allows `https://api.outlett.in`. The Dine-in host exposes guest menu navigation. Dashboard sign-in and outlet pages are unavailable on that host. The guest app omits cookies on API requests and does not register the Dashboard service worker.

Enable **Dine-in QR** for a dining location in Dashboard and scan one of its table codes. The menu opens on `dinein.outlett.in`. Check that the bottom-right **Menu** button scrolls to the selected category and that items switched off for the table’s area remain visible without an order button. Items and variants are available in all areas by default unless turned off.

A table without an open order starts locked. Start a dine-in order to unlock its QR menu automatically, or use the table’s lock button for a manual unlock. The guest page refreshes the ordering status automatically. Locking the table, printing, settling or cancelling its bill, moving the order off the table, or disabling Dine-in QR closes its ordering window. A manual lock keeps submitted requests available for staff review.

Submit a guest request and check that a red bell appears on the correct Billing or Captain table. Review the items there and confirm to create the KOT. **Print KOT in kitchen** opens the browser print dialog for that KOT using the existing printing setup. Repeat with another table and verify each guest session can submit only for its own table.

## Back up PostgreSQL hourly

Create a dedicated, private R2 bucket with public access disabled. Create an R2 **Object Read & Write** token scoped to that bucket. Configure an R2 lifecycle rule on the `postgres/` prefix to expire dumps after your chosen retention window, for example 30 days, and a rule to abort incomplete multipart uploads. Keep the lifecycle configuration in R2 so the backup job only uploads objects. [R2 credentials](https://developers.cloudflare.com/r2/get-started/cli/) · [R2 lifecycle rules](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)

Create `/opt/outlett/.env.backup` as a root-owned file with mode `0600`. Enter these assignments using a private editor. Set a Healthchecks.io check to an hourly period and a grace period that covers expected dump and upload time. `HEALTHCHECKS_URL` and `BACKUP_LOCAL_RETENTION_DAYS` are optional. Local retention defaults to two days.

```dotenv
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_BUCKET=<private-backup-bucket>
AWS_ACCESS_KEY_ID=<bucket-scoped-access-key-id>
AWS_SECRET_ACCESS_KEY=<bucket-scoped-secret-access-key>
BACKUP_LOCAL_RETENTION_DAYS=2
HEALTHCHECKS_URL=
```

Install the service and timer from `/opt/outlett`. The job uses the owner over the local PostgreSQL socket inside the database container. It validates the archive table of contents, uploads to R2, and then keeps a mode-`0600` local copy under `/var/lib/outlett-backup`. A lock prevents overlap. Failures remove the partial file, signal Healthchecks.io when configured, and fail the unit. Stale partial files from forced termination are removed on the next run. Store a protected copy of the application environment and `JWT_SECRET` separately from database archives.

```bash
install -m 0700 deploy/backup/postgres-backup.sh /usr/local/sbin/outlett-postgres-backup
install -m 0644 deploy/backup/outlett-postgres-backup.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl start outlett-postgres-backup.service
journalctl -u outlett-postgres-backup.service -n 30 --no-pager
systemctl enable --now outlett-postgres-backup.timer
systemctl list-timers outlett-postgres-backup.timer
```

Confirm the first object appears in the private bucket and that Healthchecks.io receives a success ping. Run `systemctl start outlett-postgres-backup.service` to take a pre-deploy backup. Verify available disk space against dump size and local retention.

### Test a restore

Use a separate Docker host with enough disk space or a separate Compose project on a test host. Use a dedicated bucket-scoped read-only AWS CLI profile and a known backup object. Download it to a private directory.

```bash
umask 077
aws --profile outlett-r2-restore --endpoint-url "$R2_ENDPOINT" --region auto \
  s3 cp "s3://$R2_BUCKET/postgres/$BACKUP_OBJECT" ./restore.dump
```

Create `.env.restore` and `.env.restore-migrate` with the same variable sets as `.env.production` and `.env.migrate`, fresh test database passwords, and the API image compatible with the backup. Keep the restored data private. Use the original `JWT_SECRET` in this secured test environment when testing restored staff PINs. Set `OUTLETT_TRUST_PROXY=0` for direct container probes. The project name below creates its own database volume. Start only PostgreSQL and the API.

```bash
restore=(docker compose --project-name outlett-restore --env-file .env.restore -f compose.production.yaml)
"${restore[@]}" pull app postgres
"${restore[@]}" up -d --wait postgres
"${restore[@]}" exec -T postgres pg_restore --list < restore.dump
"${restore[@]}" exec -T postgres sh -ec '
  exec pg_restore --exit-on-error --single-transaction --no-owner --no-acl \
    -U "$POSTGRES_USER" -d "$POSTGRES_DB"
' < restore.dump
"${restore[@]}" run --rm --no-deps --env-from-file .env.restore-migrate app sh /outlett/migrate.sh
"${restore[@]}" up -d --wait app
"${restore[@]}" exec -T app node -e \
  'fetch("http://127.0.0.1:3000/readyz").then(r => { if (!r.ok) process.exitCode = 1 })'
```

The dump includes Drizzle migration history. The migration command reconciles runtime privileges on the restored schema. Verify representative outlet, order and account records, sign-in, and tenant separation in the isolated environment. Record the snapshot timestamp and elapsed restore time. Stop the test project with `"${restore[@]}" down`. Use a fresh test project or empty target database for the next rehearsal.

### Recover production from a backup

1. Rehearse the selected snapshot with its compatible API revision. Stop the backup timer, let any active backup finish, then stop the API to freeze writes. Keep the existing production database and volume.
2. Create a new empty database in the cluster, with a fresh name such as `outlett_recovery`. Verify the Compose project and database name before restoring. Run the restore as the database owner.

   ```bash
   "${compose[@]}" exec -T postgres sh -ec 'createdb -U "$POSTGRES_USER" outlett_recovery'
   "${compose[@]}" exec -T postgres sh -ec '
     exec pg_restore --exit-on-error --single-transaction --no-owner --no-acl \
       -U "$POSTGRES_USER" -d outlett_recovery
   ' < restore.dump
   ```

3. Keep restricted copies of the original environment files. Update `POSTGRES_DB` and the database component of `DATABASE_URL` in `.env.production`, and update `MIGRATION_DATABASE_URL` in `.env.migrate`. Keep both role passwords and `JWT_SECRET` stable. Set the tested API SHA. Run the database, migration and API start commands from the initial deployment. PostgreSQL reuses the existing volume and the updated database name makes the backup job target the recovery database.
4. Verify HTTPS, sign-in and representative data before reopening writes. Restart the backup timer and verify a fresh off-host dump. The original database stays available for investigation. Switching database targets again after writes resume requires reconciling the intervening data.

## Update or roll back the API

1. Review migration SQL for compatibility with the old and new APIs and take a verified off-host backup before schema changes. Record the currently serving commit SHA, digest and deployment configuration revision.
2. To update Compose or Nginx configuration, transfer the same explicit archive after reviewing its diff. Inspect it with `tar -tzf` before extracting. The file list leaves all VPS environment files, the database volume and Certbot state in place. Reinstall changed host scripts or systemd units, run `systemctl daemon-reload` for changed units and restart the timer if its schedule changed.
3. Set `API_IMAGE_TAG` in `.env.production` to the new full SHA. Pull the app and run the migration with the new image. For incompatible changes, stop writes first by placing clients in a maintenance window and stopping the app before the backup and migration. For compatible changes the previous revision can serve until replacement.

   ```bash
   "${compose[@]}" config --quiet
   "${compose[@]}" pull app
   "${compose[@]}" run --rm --no-deps --env-from-file .env.migrate app sh /outlett/migrate.sh
   "${compose[@]}" up -d --no-build --wait app nginx
   "${compose[@]}" exec -T nginx nginx -t
   "${compose[@]}" exec -T nginx nginx -s reload
   curl -fsS https://api.outlett.in/health
   ```

   After replacing an individually bind-mounted Nginx file, run `"${compose[@]}" run --rm --no-deps nginx nginx -t` to validate the files on disk, then `"${compose[@]}" up -d --wait --no-deps --force-recreate nginx` so the service opens the new file. Check HTTPS, sign-in and realtime after replacement.

4. For application rollback, set `API_IMAGE_TAG` to the recorded compatible SHA, then run `"${compose[@]}" pull app` and `"${compose[@]}" up -d --no-build --wait app`. Repeat the smoke checks. Schema migrations are forward-only. If the old API cannot use the new schema, prefer a reviewed forward fix or use the recovery runbook above to restore a pre-migration backup with its compatible image. Recovery from a backup loses writes made after that snapshot. GitHub Actions publishes the API image and deployment to the VPS is manual.

## Local development

The local port layout has no VPS port changes. The production API image, Compose health check, and Nginx upstream use internal port 3000.

Run `pnpm dev` from the repository root with Docker running. It starts the Compose backend, waits for it, then launches Vite. Compose uses `.env.local` when present and otherwise uses its default `.env` lookup. Ctrl+C stops Vite. Use `docker compose --env-file .env.local stop` to stop the backend when using `.env.local`. Dashboard, Billing, Captain, and Dine-in use ports 3001, 3002, 3003, and 3004 respectively. Local Nginx exposes the API and Better Auth at `127.0.0.1:4000`. When updating an existing `.env.local`, align its local URL and port values with `.env.example` while keeping the credentials for the existing database volume. Use `localhost` consistently in browser URLs for cookie scoping. For an existing local Docker volume, keep its original `POSTGRES_USER`, `POSTGRES_DB`, and owner password in `.env.local`. The image initializes those values only on an empty volume.
