#!/usr/bin/env bash
# Run from the repository root with an already built local release image.
set -euo pipefail
image=${1:-outlett-local-ci:rollback-drill-check}
endpoint=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
[[ -z "${DOCKER_HOST:-}" && "$endpoint" == unix://* ]]
docker image inspect "$image" >/dev/null
name="outlett-reset-local-$$"
scratch=$(mktemp -d)
trap 'docker rm -f "$name-api" "$name-db" >/dev/null 2>&1 || true; docker network rm "$name" >/dev/null 2>&1 || true; rm -rf "$scratch"' EXIT
docker network create --internal "$name" >/dev/null
docker run --pull never -d --network "$name" --network-alias postgres --name "$name-db" \
  -e POSTGRES_PASSWORD=fixture-owner-password postgres:17-alpine >/dev/null
psql_local() { docker exec -i "$name-db" psql -XAtq -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
wait_for() {
  for attempt in {1..30}; do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}
ready() {
  docker exec "$name-api" node -e 'fetch("http://localhost:3000/readyz").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
}
wait_for docker exec "$name-db" pg_isready -h localhost
docker run --pull never --rm --network "$name" \
  -e DATABASE_URL=postgresql://postgres:fixture-owner-password@postgres/postgres \
  -e MIGRATION_DATABASE_URL=postgresql://postgres:fixture-owner-password@postgres/postgres \
  -e POSTGRES_APP_PASSWORD=fixture-runtime-password "$image" sh /outlett/migrate.sh
psql_local < deploy/vps/create-journal-role.sql
docker run --pull never -d --network "$name" --name "$name-api" \
  -e DATABASE_URL=postgresql://outlett_app:fixture-runtime-password@postgres/postgres \
  -e BETTER_AUTH_URL=https://api.outlett.in -e JWT_SECRET=synthetic-local-reset-secret-0123456789 "$image" >/dev/null
wait_for ready
for role in admin other; do
  docker exec -e BOOTSTRAP_ADMIN_EMAIL="$role@example.invalid" -e BOOTSTRAP_ADMIN_USERNAME="$role" \
    -e BOOTSTRAP_ADMIN_PASSWORD=LocalFixturePass1234 "$name-api" node /outlett/bootstrap-admin.cjs
done
# Downgrade a second synthetic bootstrap account to a normal user.
psql_local -c "UPDATE users SET platform_admin=false,role='user' WHERE email='other@example.invalid'"
cat > "$scratch/probe.cjs" <<'JS'
(async () => {
  const assert = require('node:assert/strict');
  const base = 'http://localhost:3000';
  function request(path, options = {}) {
    return fetch(base + path, { ...options, headers: { Origin: 'https://api.outlett.in', ...options.headers },
      signal: AbortSignal.timeout(8000) });
  }
  if (process.argv[1] === 'old') {
    const cookie = require('node:fs').readFileSync(0, 'utf8').trim();
    const denied = await request('/api/dashboard/admin', { headers: { Cookie: cookie } });
    assert.ok([401, 403].includes(denied.status), denied.status);
    return;
  }
  const login = await request('/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@example.invalid', password: 'LocalFixturePass1234' }) });
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  assert.ok(cookie);
  const data = new FormData();
  data.set('arguments', '[null,null]');
  for (const [key, value] of Object.entries({ name: 'Reset Drill Outlet', subOutletName: 'Main Sub Outlet',
    ownerMode: 'new', ownerEmail: 'owner@example.invalid', ownerName: 'Test Owner', ownerUsername: 'drillowner',
    ownerPassword: 'LocalOwnerPass1234' })) data.set('field:' + key, value);
  const response = await request('/api/dashboard/admin/createOutletWithOwner',
    { method: 'POST', headers: { Cookie: cookie }, body: data });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  process.stdout.write(cookie);
})().catch(error => { console.error(error.message); process.exit(1); });
JS
probe=$(cat "$scratch/probe.cjs")
business_fixtures() {
  psql_local <<'SQL'
INSERT INTO dining_tables(outlet_id,sub_outlet_id,name,created_by)
SELECT o.id,s.id,'Synthetic Table',o.created_by FROM outlets o JOIN sub_outlets s ON s.outlet_id=o.id WHERE NOT s.outlet_stock;
INSERT INTO menu_categories(outlet_id,sub_outlet_id,name,created_by)
SELECT o.id,s.id,'Synthetic Category',o.created_by FROM outlets o JOIN sub_outlets s ON s.outlet_id=o.id WHERE NOT s.outlet_stock;
INSERT INTO menu_items(outlet_id,sub_outlet_id,category_id,name,created_by)
SELECT outlet_id,sub_outlet_id,id,'Synthetic Menu Item',created_by FROM menu_categories;
INSERT INTO orders(outlet_id,sub_outlet_id,business_date,order_no,type,created_by)
SELECT o.id,s.id,current_date,1,'TAKEAWAY',o.created_by FROM outlets o JOIN sub_outlets s ON s.outlet_id=o.id WHERE NOT s.outlet_stock;
INSERT INTO order_items(outlet_id,order_id,menu_item_id,name,price,qty,kot_no,created_by)
SELECT o.outlet_id,o.id,m.id,m.name,100,1,1,o.created_by
FROM orders o JOIN menu_items m ON m.outlet_id=o.outlet_id AND m.sub_outlet_id=o.sub_outlet_id;
INSERT INTO categories(outlet_id,name,created_by)
SELECT id,'Synthetic Inventory Category',created_by FROM outlets;
INSERT INTO items(outlet_id,code,name,category_id,base_unit_id,created_by)
SELECT c.outlet_id,'RESET-FIXTURE','Synthetic Inventory Item',c.id,u.id,c.created_by
FROM categories c JOIN LATERAL (SELECT id FROM units WHERE outlet_id=c.outlet_id ORDER BY id LIMIT 1) u ON true
WHERE c.name='Synthetic Inventory Category';
INSERT INTO suppliers(outlet_id,name,created_by)
SELECT id,'Synthetic Supplier',created_by FROM outlets;
INSERT INTO supplier_items(outlet_id,supplier_id,item_id)
SELECT i.outlet_id,s.id,i.id FROM items i JOIN suppliers s USING (outlet_id);

SQL
}
old_cookie=$(docker exec "$name-api" node -e "$probe")
business_fixtures
psql_local <<'SQL'
INSERT INTO two_factors(user_id,secret,backup_codes)
SELECT id,'synthetic-unverified-factor','synthetic-unverified-backup' FROM users WHERE email='admin@example.invalid';
INSERT INTO verifications(identifier,value,expires_at)
VALUES ('synthetic-reset-fixture','disposable',now()+interval '1 hour');
SQL
docker stop "$name-api" >/dev/null
snapshot() {
  psql_local <<'SQL'
SELECT json_build_array((SELECT count(*) FROM users),(SELECT count(*) FROM outlets),(SELECT count(*) FROM orders),
 (SELECT md5(jsonb_agg(to_jsonb(m) ORDER BY id)::text) FROM drizzle.__drizzle_migrations m),
 (SELECT md5(jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename,policyname)::text) FROM pg_policies p),
 (SELECT md5(jsonb_agg(to_jsonb(g) ORDER BY grantee,table_name,privilege_type::text)::text) FROM information_schema.table_privileges g WHERE grantee IN ('outlett_app','outlett_journal')),
 (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY rolname)::text) FROM pg_roles r WHERE rolname IN ('outlett_app','outlett_journal')));
SQL
}
before=$(snapshot)
sql=deploy/maintenance/reset-business-data.sql
if psql_local -v admin_email=missing@example.invalid -v apply=true -f - < "$sql" > "$scratch/wrong.log" 2>&1; then exit 1; fi
[[ "$(snapshot)" == "$before" ]]
sed 's/IF (SELECT count(\*) FROM public.users) <> 1/IF (SELECT count(*) FROM public.users) <> 2/' "$sql" > "$scratch/fail.sql"
if psql_local -v admin_email=admin@example.invalid -v apply=true -f - < "$scratch/fail.sql" > "$scratch/fail.log" 2>&1; then exit 1; fi
grep -F 'Post-reset preservation check failed' "$scratch/fail.log"
[[ "$(snapshot)" == "$before" ]]
psql_local -v admin_email=admin@example.invalid -v apply=false -f - < "$sql"
[[ "$(snapshot)" == "$before" ]]
psql_local -v admin_email=admin@example.invalid -v apply=true -f - < "$sql"
after=$(snapshot)
jq -e --argjson after "$after" '.[3:] == $after[3:] and $after[:3] == [1,0,0]' <<< "$before" >/dev/null
docker start "$name-api" >/dev/null
wait_for ready
printf '%s' "$old_cookie" | docker exec -i "$name-api" node -e "$probe" old
docker exec "$name-api" node -e "$probe" >/dev/null
business_fixtures
psql_local -c "SELECT (SELECT count(*) FROM outlets)=1 AND (SELECT count(*) FROM memberships)=1 AND (SELECT count(*) FROM users)=2 AND (SELECT count(*) FROM menu_items)=1 AND (SELECT count(*) FROM orders)=1 AND (SELECT count(*) FROM order_items)=1 AND (SELECT count(*) FROM supplier_items)=1 AND (SELECT count(*) FROM two_factors)=1" | grep -qx t
wait_for ready
echo 'PASS: wrong identity and intentional failure rolled back; preview rolled back; local commit verified; old session denied; same password authenticated and created a fresh outlet and owner; fresh menu, order, order line and supplier inventory inserts passed.'
