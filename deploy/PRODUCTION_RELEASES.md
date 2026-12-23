# Coordinated production releases

The two legacy workflows remain available during validation. The replacement production workflows are disabled unless `OUTLETT_RELEASE_ENABLED=true`. The validation workflow can run independently and puts tested images in the existing GHCR package under `candidate-<SHA>`. The candidate image applies Alpine package updates and removes build-time package managers. Its migration and bootstrap entry points are `sh /outlett/migrate.sh` and `node /outlett/bootstrap-admin.cjs`. The **Security rescan** workflow checks dependencies weekly and can scan a specific retained production digest on demand.

## GitHub configuration

| Type | Name | Value |
| --- | --- | --- |
| Variable | `OUTLETT_RELEASE_ENABLED` | `false` during validation, then `true` at cutover |
| Variable | `AUTO_DEPLOY_API` | `false` initially. Set to `true` after the manual deployment and rollback drills to promote routine API releases on push. A pending migration additionally requires digest-specific host approval and a verified backup. |
| Variable | `OUTLETT_USE_PRODUCTION_ENVIRONMENT` | `true` only after configuring the production environment. Leave unset on private GitHub Free. |
| Variable | `OUTLETT_DEPLOY_HOST` | Production SSH hostname or address on port 22 |
| Variable | `DINEIN_DOMAIN_READY` | Existing setting controlled by the Dine-in custom domain transfer runbook |
| Variables | `VITE_API_URL`, `VITE_BILLING_URL`, `VITE_CAPTAIN_URL` | Preserve existing values. The workflows default to the documented production origins. |
| Secret | `OUTLETT_DEPLOY_SSH_KEY` | Private key dedicated to the forced-command deployment account |
| Secret | `OUTLETT_DEPLOY_KNOWN_HOSTS` | Hostname and host public key verified out of band |
| Secrets | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Existing Worker deployment credentials scoped to the Outlett account with permission to read deployments, versions and domains and update the four Workers |

Use read-only default GitHub token permissions. Require **Required validation** on main where branch protection is available. The publishing job alone grants `packages: write`. Confirm that the workflow can write the existing GHCR package and retain candidate manifests and recorded rollback digests. Limit write access to trusted maintainers. On a private GitHub Free repository, repository secrets are accessible to workflows within GitHub's repository-secret rules. Treat repository workflow authors as production-trusted. Where your plan supports deployment environments, configure `production` to permit main only, place deployment secrets there, and set `OUTLETT_USE_PRODUCTION_ENVIRONMENT=true`. On private GitHub Free repositories, leave the variable unset and use repository secrets. Both modes enforce the same workflow gates. Candidate publishing writes a SHA-bound digest status, which promotion matches against a successful trusted workflow run. A manual workflow dispatch requires repository write access.

## VPS installation

Do this from a separately authenticated Ubuntu admin session after validating the source locally. Transfer the reviewed files in `deploy/vps/` and `deploy/backup/` to an admin-owned directory, then run the following from that directory's parent. Preserve the installed Compose and Nginx files and the existing production env files.

```sh
sudo apt-get install -y jq curl util-linux python3
sudo install -d -o root -g root -m 0755 /usr/local/lib/outlett
sudo install -o root -g root -m 0755 deploy/vps/forced-command.sh /usr/local/lib/outlett/
sudo install -o root -g root -m 0700 deploy/vps/{dispatch,deploy-api,health,prune-images,inspect-journal}.sh /usr/local/lib/outlett/
sudo install -o root -g root -m 0600 deploy/vps/verify-journal.py /usr/local/lib/outlett/
sudo install -o root -g root -m 0644 deploy/vps/outlett-release@.service /etc/systemd/system/
sudo install -d -m 0700 /var/lib/outlett-release /opt/outlett/.docker
sudo systemctl daemon-reload
sudo systemd-analyze verify /etc/systemd/system/outlett-release@.service
sudo docker compose run --help | grep -- --env-from-file
```

In this installation `/opt/outlett`, its production configuration, and all referenced Compose files must be root-controlled. Verify the production project is named `outlett` and the fixed package is `ghcr.io/afterhoursbyg/outlett-api`. The host checks for a 2 GiB disk reserve, 10,000 free inodes, and 256 MiB available RAM. For migrations it also reserves twice the database size on both the Docker and backup filesystems. Validate those estimates against your largest migration, available swap, and WAL and table rewrite requirements. If GHCR is private, log this Docker config into GHCR with a dedicated pull-only identity and password on stdin. Keep `/opt/outlett/.docker/config.json` root-only.

### VPS migration journal reader

Run these commands from the directory containing the transferred `deploy/vps/` files. The running database must already have a Drizzle migration journal. Create this role once using the existing database administrator connection.

```bash
sudo docker compose --project-name outlett --env-file /opt/outlett/.env.production \
  -f /opt/outlett/compose.production.yaml exec -T postgres sh -ec \
  'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < deploy/vps/create-journal-role.sql
sudo docker compose --project-name outlett --env-file /opt/outlett/.env.production \
  -f /opt/outlett/compose.production.yaml exec postgres sh -ec \
  'exec psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\password outlett_journal"'
sudo install -o root -g root -m 0600 /dev/null /opt/outlett/journal-password
sudoedit /opt/outlett/journal-password
```

Generate a strong password in your password manager. Enter the same value at both `psql` prompts and in `journal-password` on a single line ending in a newline. The root-owned inspector extracts and hashes the candidate's SQL from an unstarted container and compares it with the journal over a read-only connection in the existing PostgreSQL container. The candidate receives `.env.migrate` only after approval and remote backup verification.

### MacBook key generation and VPS SSH account

Create a separate Ed25519 key on the trusted operator workstation and configure a dedicated key-only deployment account. The key has no shell command interface, forwarding, agent forwarding or PTY. The account needs neither `docker` nor `sudo` group membership.

```sh
# On the operator workstation
ssh-keygen -t ed25519 -N '' -C outlett-github-production -f ./outlett-deploy
# On the VPS
sudo useradd --system --home-dir /var/lib/outlett-deploy --shell /bin/sh outlett-deploy
sudo install -d -o root -g root -m 0755 /var/lib/outlett-deploy /var/lib/outlett-deploy/.ssh
sudoedit /var/lib/outlett-deploy/.ssh/authorized_keys
sudo chmod 0644 /var/lib/outlett-deploy/.ssh/authorized_keys
sudo visudo -f /etc/sudoers.d/outlett-deploy
```

Use this authorized key entry, replacing the public key placeholder with the single public key line.

```text
restrict,command="/usr/local/lib/outlett/forced-command.sh" ssh-ed25519 <public-key-material> outlett-github-production
```

Use this sudoers rule. The empty argument list is intentional.

```sudoers
outlett-deploy ALL=(root) NOPASSWD: /usr/local/lib/outlett/dispatch.sh ""
```

Verify `PermitRootLogin no` and that the effective SSH configuration for `outlett-deploy` accepts only public-key authentication. Validate sshd configuration before reloading it and keep the separate admin session open during SSH tests. Read the host key from `/etc/ssh/ssh_host_ed25519_key.pub` over the trusted admin session and set the GitHub known-hosts value to `<OUTLETT_DEPLOY_HOST> ssh-ed25519 <host-public-key-material>`. Confirm the deployment key can invoke `state` after seeding the baseline, and that attempts to invoke `id`, allocate a PTY, or forward a port fail. Store the private key only in the deployment secret once the test is complete. The forced command trusts credentials that can submit release requests against the approved GHCR namespace. Candidate images execute app code and, for explicitly approved migrations, SQL with the database owner role.

## Activate and verify R2

1. Follow [the existing backup setup](../DEPLOYMENT.md#back-up-postgresql-hourly) for the private bucket, scoped token, AWS CLI v2, lifecycle expiration and multipart cleanup, and root-only `.env.backup`. Install the **new** backup script and the existing service and timer using the runbook commands.
2. Start `outlett-postgres-backup.service` once. Check its exit result and the journal, and read `/var/lib/outlett-backup/verified` as root. It contains the dump start time, exact object key basename, and verified SHA-256. Confirm the object exists and the timer is enabled. Configure the optional hourly heartbeat or monitor missed successful runs through your existing alerting.
3. Download that exact object using a separate read-only bucket credential on an isolated machine with enough disk space. Check the downloaded SHA-256 against the receipt. Use a disposable Compose project with PostgreSQL 17 and a fresh volume as described in [Test a restore](../DEPLOYMENT.md#test-a-restore). Run `pg_restore --exit-on-error --no-owner --no-acl`, configure the restricted runtime role, and start the compatible API. Check representative outlet and order counts, readiness, and scoped access. Keep production data and secrets out of GitHub CI and keep the restore project and dump private.
4. On success, write the verified object name, checksum, tester and date into the root-only file `/var/lib/outlett-release/restore-verified`. Its modification time must be within 30 days for migrations. Repeat the drill before expiry and after changes to backup or restore tooling. Hourly dumps provide a normal recovery point of up to roughly one hour when backups succeed.

## Seed production records and cut over

1. Rehearse the validation, candidate scan, isolated database tests, and forced-command installation before touching production. Push the reviewed implementation with both rollout variables false. Verify GitHub's **Outlett validation and candidates** run and resolve the candidate digest in GHCR. A manual dispatch of that workflow validates all applications and builds a candidate for current main. GitHub can restrict publishing to main, so any branch rehearsal should use the PR validation path.
2. Record the running API Git SHA and exact registry digest. Verify the running container image ID equals the image ID of that digest. Use a digest from the serving image and its OCI revision label. If either cannot be established, reconcile with the legacy runbook before seeding state. As root, set shell variables `API_SHA` and `API_DIGEST` to the verified values, then write the initial records.

   ```sh
   umask 077
   cd /var/lib/outlett-release
   printf '%s %s\n' "$API_SHA" "$API_DIGEST" > active
   cp active "good-${API_DIGEST#sha256:}"
   ```

3. For each of `dashboard billing captain dinein`, verify the Git SHA of the active Cloudflare version using the previous deployment records and the UUID from the Cloudflare deployments screen or API. Use the live version serving 100% of traffic. If the revision is unknown, reconcile through the legacy rollout first. From the same root directory, repeat the following with the verified `WORKER`, `WORKER_SHA` and `WORKER_VERSION`.

   ```sh
   printf 'verified %s %s\n' "$WORKER_SHA" "$WORKER_VERSION" > "worker-$WORKER"
   printf '%s %s\n' "$WORKER_SHA" "$WORKER_VERSION" > "worker-good-$WORKER-$WORKER_VERSION"
   ```

4. Freeze deliveries for cutover. Wait for legacy deployments to finish, then disable **Publish API image** and **Cloudflare Workers CI/CD** in GitHub Actions so their independent queues cannot race the replacement. Keep the old workflow files for fallback. Set `OUTLETT_RELEASE_ENABLED=true` and keep `AUTO_DEPLOY_API=false`. Dispatch **Deploy Production** from main, then verify GitHub summaries, the VPS active record, and Cloudflare versions. Keep the existing Dine-in domain gate and origin settings. A pending Worker record forces retry, while a verified record that drifts from Cloudflare blocks for reconciliation.
5. Verify a release with no pending SQL and a rollback between two known-good candidate images with the same migration journal. Check that the API is the only recreated Compose service. Once the drills pass, optionally set `AUTO_DEPLOY_API=true`. Backend changes that are ahead of production can hold a mixed frontend rollout until the API is promoted. Unchanged API deployments skip backup and migration. UI-only production changes use the per-Worker affected plan.

### Admin Compose operations after cutover

The release service passes the selected digest through `API_IMAGE_TAG` for every Compose invocation. Before an infrastructure operation that can create the API container, take the release lock and export the recorded image pin. Run the infrastructure commands from the same administrative shell while the lock is held.

```sh
# Root shell
cd /opt/outlett
exec 9>/var/lib/outlett-release/deploy.lock
flock -n 9 || exit 1
test ! -e /var/lib/outlett-release/inflight && test ! -e /var/lib/outlett-release/scheduled || exit 1
read -r API_SHA API_DIGEST < /var/lib/outlett-release/active
export API_IMAGE_TAG="$API_SHA@$API_DIGEST"
# Follow the infrastructure-specific commands in DEPLOYMENT.md.
```

Close the shell after the operation to release the lock. The root-owned ledger and the running container define the current release. A legacy `API_IMAGE_TAG` in the environment file can be older.

## Schema changes and interrupted releases

Review every pending migration from the live journal to the target. Never edit or delete an applied migration. Rehearse using a disposable restored or representative database. Confirm that old clients continue working during an additive migration or arrange a maintenance window. Record approval on the VPS as root only after verifying the target artifact. Set `TARGET_SHA` and `TARGET_DIGEST` from candidate metadata and choose the reviewed policy.

```sh
umask 077
printf '%s %s\n' "$TARGET_DIGEST" compatible > "/var/lib/outlett-release/approve-$TARGET_SHA"
# Use maintenance in place of compatible only for an approved write freeze.
```

Dispatch **Deploy Production**, or let an automatic release process a compatible approval when enabled. Maintenance mode requires a manual dispatch and stops the API before the backup and records the interruption durably. Compatible mode keeps the old API serving during the migration. The deployment requires a backup started after preflight or, in maintenance mode, after the API has stopped. It requires a verified remote checksum and uses the existing owner and restricted runtime roles. A migration failure can occur after SQL commits and before grants finish. If the host job dies or a health check fails after schema changes, `scheduled` or `inflight` blocks additional releases. A stale `scheduled` marker with no running unit also requires administrator reconciliation. Inspect the fixed systemd journal and actual schema history, active/candidate container image, PostgreSQL runtime grants, and backup receipt. Check for the named one-shot container `outlett-migrate-<run-id>-<attempt>` before assuming a timed-out migration has stopped. Use the host lock for manual operations. Reconcile to a verified state and archive the in-flight marker under the lock only after establishing the outcome. Prefer a forward fix. Infrastructure changes to Compose, Nginx, Certbot, units, or host policy follow the legacy administrator runbook separately.

## Rollback

Use **Rollback Production** with the component, a recorded successful SHA, and its API digest or Worker UUID. Confirm frontend and API compatibility before requesting it. The API rollback requires the candidate's complete migration inventory to match the live journal. The legacy bootstrap image can be recovered through the old administrator procedure after schema compatibility is verified. Worker rollback checks the configured domain, active version, HTTPS and frontend checks. Rollback creates a hold that prevents queued automatic runs from undoing it. After reviewing a forward release, use **Deploy Production** and reconcile or remove any remaining root-owned `hold` file when it is safe to resume normal delivery. If the replacement system needs to be disabled, set `OUTLETT_RELEASE_ENABLED=false`, allow in-flight jobs to settle, then restore the legacy workflows and reconcile their deployment baselines before resuming releases.

The API deployer can automatically restore the previous image after a bad container rollout only if it observed a current migration journal and executed no migration. It never restores the database. For disaster recovery, use [the production recovery runbook](../DEPLOYMENT.md#recover-production-from-a-backup) and account for customer writes made after the selected backup.

## Operating cost

Plan for roughly 4–8 Linux runner-minutes for common PR checks and 8–15 when Docker and PostgreSQL are involved. An API candidate also uploads and downloads a one-day image artifact to isolate the publishing credential from testing. Track the actual cache size, artifact size, and unit costs before configuring a budget. No new host is needed. Hourly R2 archives average about 720 retained objects at 30 days. A 10 MB average dump uses roughly 7.2 GB-month. A 100 MB average uses roughly 72 GB-month, or approximately $1.15 monthly after the Standard free tier at $0.0185/GB-month, excluding extra retention and operations.
