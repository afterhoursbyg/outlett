# Historical data reset · 54-migration schema

**Historical maintenance only.** This procedure targets the original 54-migration schema and is incompatible with the tax catalog and later schema revisions. Use it only for that verified schema and only after explicit owner approval. The operation permanently removes the disposable production data covered by the SQL. Existing hourly R2 backups remain available under their normal retention policy. This procedure starts no extra backup and changes no backup units, schedules or objects.

## Scope

The reset recognizes the 42 public application tables listed in [the SQL](reset-business-data.sql), plus `drizzle.__drizzle_migrations`. It aborts on additional or missing application tables or relations. The migration history includes historical tables that were subsequently dropped. The reset uses the current schema.

| Scope | Action |
| --- | --- |
| `users` | Preserve the complete row for the email confirmed by the operator. It must uniquely match an active, unbanned platform administrator with `platform_admin=true` and `role='admin'`. |
| `accounts`, `two_factors` | Preserve every row for that user, including the credential hash, linked providers, MFA secret and backup codes. Require a password credential, plus a verified factor if MFA is enabled. |
| `sessions`, `verifications` | Empty both, including the retained administrator’s sessions and outstanding authentication challenges. The administrator signs in again using the same credentials and configured MFA. |
| `outlets`, `outlet_settings`, `sub_outlets`, `memberships`, `dining_tables` | Empty all rows. Outlet settings are tenant data. QR enablement and guest/table state belong to these rows and the order graph. |
| `items`, `menu_categories`, `menu_items`, `menu_variants`, `recipe_lines`, `units`, `categories` | Empty all rows. Units and categories are outlet data. The outlet-provisioning operation creates settings, stock locations, and its required defaults. |
| `orders`, `order_items`, `sales`, `sale_edit_requests`, `salary_advances`, `salary_payments`, `salary_requests` | Empty all rows. Payment and settlement amounts, guest requests and KOT state live in the order graph. |
| `suppliers`, `supplier_items`, `purchases`, `purchase_lines`, `transfers`, `transfer_lines`, `wastage_entries`, `adjustments`, `stock_counts`, `stock_count_lines`, `stock_movements`, `stock_balances`, `stock_snapshots_daily` | Empty all rows. |
| `notifications`, `alert_state`, `audit_log`, `idempotency_keys`, `outlet_lookup_limits` | Empty all rows. |
| `drizzle.__drizzle_migrations` | Preserve all 54 rows. The transaction compares the full journal before and after. |
| Database infrastructure and host configuration | Preserve schemas, tables, sequences, roles, passwords, grants, policies, functions, triggers, indexes, constraints, extensions and the existing production environment and signing secrets. |

No separate global reference records are required by the reviewed schema. Bootstrap creates the administrator on a fresh install. This reset preserves the existing administrator, so skip bootstrap and demo seeds. The reviewed business tables use UUID keys or tenant-scoped identifiers. Leaving sequences intact preserves infrastructure counters, including the migration journal sequence.

The SQL locks the journal and application tables, deletes business rows in child-before-parent order derived from PostgreSQL foreign keys, then deletes the other account, MFA and user rows. It leaves triggers and constraints enabled. It reports the actual deletion order and row counts and aborts on an unresolved dependency cycle. The existing PostgreSQL administrator connects over the container-local socket. The restricted runtime and journal identities retain their current permissions and RLS remains enabled.

The PostgreSQL 17 rehearsal reported this order for the reviewed schema:

```text
adjustments → alert_state → audit_log → idempotency_keys → memberships →
menu_variants → notifications → order_items → orders → dining_tables →
outlet_lookup_limits → outlet_settings → purchase_lines → purchases →
recipe_lines → menu_items → menu_categories → salary_advances →
salary_payments → salary_requests → sale_edit_requests → sales → sessions →
stock_balances → stock_count_lines → stock_counts → stock_movements →
stock_snapshots_daily → supplier_items → suppliers → transfer_lines →
transfers → verifications → wastage_entries → items → categories →
sub_outlets → units → outlets → non-retained accounts → non-retained
two_factors → non-retained users
```

## MacBook preparation

Verify the intended administrator email and confirm that you have its password and any MFA method. Schedule a maintenance window and pause manual production releases, rollbacks and other administrative writes. Wait for any active release to finish. Transfer only the reviewed SQL using your existing administrator SSH access.

```bash
scp deploy/maintenance/reset-business-data.sql <ADMIN_SSH_DESTINATION>:~/reset-business-data.sql
```

For a historical rehearsal, build the API from the verified 54-migration revision and run the disposable fixture test. The test uses synthetic credentials and an internal Docker network.

```bash
(
  set -euo pipefail
  source_dir=$(mktemp -d)
  trap 'rm -rf "$source_dir"' EXIT
  git archive 78f56ffd30e59e7a2a981409f338d2d1ec6b3f0b | tar -xf - -C "$source_dir"
  docker build --target release -t outlett-local-ci:historic-reset-54 -f "$source_dir/apps/api/Dockerfile" "$source_dir"
  docker pull postgres:17-alpine
  bash deploy/maintenance/test-reset.sh outlett-local-ci:historic-reset-54
)
```

## Production maintenance preparation

After approval, temporarily disable **Deploy Production** and **Rollback Production** in GitHub Actions, confirm the legacy production workflows are disabled, and wait until all production runs and queued requests have finished. Keep the workflows disabled until the selected procedure completes and the maintenance hold is removed. Pause direct release requests and other administrator writes throughout the window. A GitHub workflow already past the SSH gate can publish a Worker through Cloudflare, so drain those runs before taking the host locks.

The dispatcher takes `dispatch.lock` before scheduling any API release or writing Worker state. The API host job takes `deploy.lock` before handling its request. Each block below takes both locks, in that order, and checks `scheduled` and `inflight` while holding both. A pending request or unresolved deployment aborts maintenance before API shutdown. The host job checks `hold` only for automatic API deployment. Manual deployment and rollback can pass that check after a shell loses its locks, so keeping the workflows disabled throughout recovery is essential.

On the VPS, install the SQL using the administrator account that received it:

```bash
sudo install -o root -g root -m 0600 "$HOME/reset-business-data.sql" /opt/outlett/reset-business-data.sql
```

## VPS preview only

Run this block from the administrator SSH terminal after the maintenance preparation. It stops the API, runs the full transaction with `apply=false`, and rolls it back. It restarts the original container, checks readiness, public health, the journal and the backup timer, and clears the maintenance hold only after those checks pass. Allow a maintenance window even for preview.

```bash
sudo bash <<'PREVIEW'
set -Eeuo pipefail
umask 077
cd /opt/outlett
state=/var/lib/outlett-release
exec 8<>"$state/dispatch.lock"
flock -n 8
exec 9<>"$state/deploy.lock"
flock -n 9
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
test ! -e "$state/hold"
read -r API_SHA API_DIGEST < "$state/active"
[[ "$API_SHA" =~ ^[0-9a-f]{40}$ && "$API_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]
export API_IMAGE_TAG="candidate-$API_SHA@$API_DIGEST"

compose=(docker compose --project-name outlett --env-file /opt/outlett/.env.production -f /opt/outlett/compose.production.yaml)
app_id=$("${compose[@]}" ps -q app)
test -n "$app_id"
expected_image=$(docker image inspect --format '{{.Id}}' "ghcr.io/afterhoursbyg/outlett-api@$API_DIGEST")
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$expected_image")" = "$API_SHA"
test "$(docker inspect --format '{{.State.Health.Status}}' "$app_id")" = healthy
systemctl is-active --quiet outlett-postgres-backup.timer
curl -fsS --max-time 10 https://api.outlett.in/health | jq -e '.status == "ready"' >/dev/null

printf 'Confirmed administrator email: '
read -r ADMIN_EMAIL </dev/tty
test -n "$ADMIN_EMAIL"
printf 'Type PREVIEW OUTLETT RESET to confirm: '
read -r confirm </dev/tty
test "$confirm" = 'PREVIEW OUTLETT RESET'

# Keep the maintenance hold on disk if any subsequent command fails.
printf '%s\n' maintenance-data-reset > "$state/hold"
sync -f "$state"
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
"${compose[@]}" stop app
test "$(docker inspect --format '{{.State.Running}}' "$app_id")" = false
test ! -e "$state/scheduled"

"${compose[@]}" exec -T postgres sh -ec '
  test "$POSTGRES_DB" = outlett
  export PGAPPNAME=outlett-maintenance-reset
  exec psql -X --no-password -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"
' sh -v admin_email="$ADMIN_EMAIL" -v apply=false -f - < /opt/outlett/reset-business-data.sql

# Start the original stopped container. Compose start does not pull or recreate it.
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
"${compose[@]}" start --wait --wait-timeout 90 app
test "$("${compose[@]}" ps -q app)" = "$app_id"
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
"${compose[@]}" exec -T app node -e 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/readyz").then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))'
curl -fsS --retry 3 --max-time 10 https://api.outlett.in/health | jq -e '.status == "ready"' >/dev/null
"${compose[@]}" exec -T postgres sh -ec '
  exec psql -XAtq --no-password -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "SELECT count(*) FROM drizzle.__drizzle_migrations"
' | grep -Fx 54
systemctl is-active outlett-postgres-backup.timer
test "$(cat "$state/hold")" = maintenance-data-reset
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
rm -- "$state/hold"
sync -f "$state"
PREVIEW
```

## VPS reset

Run this separate block only with explicit approval to commit the reset. After it restarts the API, use Dashboard to verify sign-in and the empty outlet list before entering the resume phrase. Provision the first intended outlet later through the normal platform-admin UI.

```bash
sudo bash <<'RESET'
set -Eeuo pipefail
umask 077
cd /opt/outlett
state=/var/lib/outlett-release
exec 8<>"$state/dispatch.lock"
flock -n 8
exec 9<>"$state/deploy.lock"
flock -n 9
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
test ! -e "$state/hold"
read -r API_SHA API_DIGEST < "$state/active"
[[ "$API_SHA" =~ ^[0-9a-f]{40}$ && "$API_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]
export API_IMAGE_TAG="candidate-$API_SHA@$API_DIGEST"

compose=(docker compose --project-name outlett --env-file /opt/outlett/.env.production -f /opt/outlett/compose.production.yaml)
app_id=$("${compose[@]}" ps -q app)
test -n "$app_id"
expected_image=$(docker image inspect --format '{{.Id}}' "ghcr.io/afterhoursbyg/outlett-api@$API_DIGEST")
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$expected_image")" = "$API_SHA"
test "$(docker inspect --format '{{.State.Health.Status}}' "$app_id")" = healthy
systemctl is-active --quiet outlett-postgres-backup.timer
curl -fsS --max-time 10 https://api.outlett.in/health | jq -e '.status == "ready"' >/dev/null

printf 'Confirmed administrator email: '
read -r ADMIN_EMAIL </dev/tty
test -n "$ADMIN_EMAIL"
printf 'Type RESET OUTLETT PRODUCTION to confirm: '
read -r confirm </dev/tty
test "$confirm" = 'RESET OUTLETT PRODUCTION'

# Keep the maintenance hold on disk if any subsequent command fails.
printf '%s\n' maintenance-data-reset > "$state/hold"
sync -f "$state"
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
"${compose[@]}" stop app
test "$(docker inspect --format '{{.State.Running}}' "$app_id")" = false
test ! -e "$state/scheduled"

"${compose[@]}" exec -T postgres sh -ec '
  test "$POSTGRES_DB" = outlett
  export PGAPPNAME=outlett-maintenance-reset
  exec psql -X --no-password -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"
' sh -v admin_email="$ADMIN_EMAIL" -v apply=true -f - < /opt/outlett/reset-business-data.sql

# Start the original stopped container. Compose start does not pull or recreate it.
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
"${compose[@]}" start --wait --wait-timeout 90 app
test "$("${compose[@]}" ps -q app)" = "$app_id"
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
"${compose[@]}" exec -T app node -e 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/readyz").then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))'
curl -fsS --retry 3 --max-time 10 https://api.outlett.in/health | jq -e '.status == "ready"' >/dev/null
"${compose[@]}" exec -T postgres sh -ec '
  exec psql -XAtq --no-password -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "SELECT count(*) FROM drizzle.__drizzle_migrations"
' | grep -Fx 54
systemctl is-active outlett-postgres-backup.timer

printf 'Sign in again as the retained admin and verify the outlet list is empty. Type RESUME OUTLETT to clear the maintenance hold: '
read -r resume </dev/tty
test "$resume" = 'RESUME OUTLETT'
test "$(cat "$state/hold")" = maintenance-data-reset
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
rm -- "$state/hold"
sync -f "$state"
RESET
```

After successful preview or reset cleanup, restore the previous enabled state of the two coordinated deployment workflows. Keep the legacy production workflows disabled.

## Recovery and downtime

Budget a maintenance window for API shutdown, the table deletes and assertions, container startup, and an administrator sign-in. Delete duration, lock contention, WAL space and Nginx upstream refresh depend on the live environment. The SQL uses a 15-minute statement deadline. Include free disk for WAL and maintenance work. Database space from deletions is reusable by PostgreSQL. The procedure performs no vacuum or file compaction.

If the SQL, SSH session or API startup fails after the hold is written, keep the workflows disabled and leave the hold in place. The execution blocks have no exit trap that clears it. Acquire both locks again in the order below. If either lock fails, another process may still be working. Wait and investigate before proceeding.

```bash
sudo -i
set -Eeuo pipefail
cd /opt/outlett
state=/var/lib/outlett-release
exec 8<>"$state/dispatch.lock"
flock -n 8
exec 9<>"$state/deploy.lock"
flock -n 9
test "$(cat "$state/hold")" = maintenance-data-reset
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
read -r API_SHA API_DIGEST < "$state/active"
[[ "$API_SHA" =~ ^[0-9a-f]{40}$ && "$API_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]
export API_IMAGE_TAG="candidate-$API_SHA@$API_DIGEST"
compose=(docker compose --project-name outlett --env-file /opt/outlett/.env.production -f /opt/outlett/compose.production.yaml)
"${compose[@]}" exec -T postgres sh -ec '
  exec psql -X --no-password -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
' <<'SQL'
SELECT pid, state, xact_start
FROM pg_stat_activity
WHERE datname = current_database() AND application_name = 'outlett-maintenance-reset';
SELECT (SELECT count(*) FROM public.users) AS users,
       (SELECT count(*) FROM public.outlets) AS outlets,
       (SELECT count(*) FROM public.sessions) AS sessions,
       (SELECT count(*) FROM drizzle.__drizzle_migrations) AS journal_entries;
SQL
```

- **SQL failure before commit.** Confirm the session is gone and the original counts are intact. A failed SQL invocation exits without committing. If the hourly backup overlapped the reset, let it finish on its normal schedule.
- **SSH disconnection.** A Docker exec session can outlive the SSH connection. If the query above shows the tagged backend, wait for it to finish before restarting the API or issuing another reset. A disconnected preview can only roll back. For a disconnected apply, reconcile the database counts and audit the result before deciding whether any further SQL is needed.
- **API startup failure.** Inspect the existing container health and logs privately. Restart that container after resolving the issue. If it is missing, verify the ledger image is locally available and recreate only `app` with `"${compose[@]}" up -d --no-deps --no-build --pull never --wait app` using the exported digest pin. Recreating a container does not reverse committed data deletion.

After reconciliation, restart and verify under the same locks. This recovery block leaves the hold in place.

```bash
app_id=$("${compose[@]}" ps -a -q app)
test -n "$app_id"
expected_image=$(docker image inspect --format '{{.Id}}' "ghcr.io/afterhoursbyg/outlett-api@$API_DIGEST")
test "$(docker inspect --format '{{.Image}}' "$app_id")" = "$expected_image"
"${compose[@]}" start --wait --wait-timeout 90 app
test "$(docker inspect --format '{{.State.Health.Status}}' "$app_id")" = healthy
curl -fsS --retry 3 --max-time 10 https://api.outlett.in/health | jq -e '.status == "ready"' >/dev/null
systemctl is-active outlett-postgres-backup.timer
```

Only after confirming the database outcome, journal count, and application health, clear this maintenance hold explicitly while both locks are still held:

```bash
test "$(cat "$state/hold")" = maintenance-data-reset
test ! -e "$state/scheduled"
test ! -e "$state/inflight"
rm -- "$state/hold"
sync -f "$state"
exit
```

Restore the previous coordinated workflow state after closing the recovery shell. Existing R2 archives remain available for a separately authorized recovery. Restoring an older archive can reintroduce deleted test data and requires reconciling subsequent writes.
