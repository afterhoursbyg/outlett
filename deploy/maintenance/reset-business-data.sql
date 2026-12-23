\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '15min';
SELECT set_config('outlett.reset_admin_email', :'admin_email', true) IS NOT NULL AS identity_configured;

DO $reset$
DECLARE
  retained uuid;
  relation text;
  pending text[] := ARRAY[
    'adjustments','alert_state','audit_log','categories','dining_tables',
    'idempotency_keys','items','memberships','menu_categories','menu_items','menu_variants',
    'notifications','order_items','orders','outlet_lookup_limits','outlet_settings','outlets',
    'purchase_lines','purchases','recipe_lines','salary_advances','salary_payments',
    'salary_requests','sale_edit_requests','sales','sessions','stock_balances',
    'stock_count_lines','stock_counts','stock_movements','stock_snapshots_daily','sub_outlets',
    'supplier_items','suppliers','transfer_lines','transfers','units','verifications','wastage_entries'
  ];
  wiped text[] := pending;
  expected text[];
  actual text[];
  journal jsonb;
  admin_row jsonb;
  linked_accounts jsonb;
  linked_factors jsonb;
  affected bigint;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = current_user AND rolsuper) THEN
    RAISE EXCEPTION 'Use the existing PostgreSQL administrator in the database container.';
  END IF;
  IF EXISTS (SELECT FROM pg_stat_activity WHERE datname = current_database()
      AND backend_type = 'client backend' AND pid <> pg_backend_pid()) THEN
    RAISE EXCEPTION 'Other database client connections are present. Stop application writers first.';
  END IF;
  SELECT array_agg(name ORDER BY name) INTO expected
    FROM unnest(wiped || ARRAY['accounts','two_factors','users']) AS names(name);
  SELECT array_agg(c.relname::text ORDER BY c.relname::text) INTO actual
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p','m','f');
  IF actual IS DISTINCT FROM expected OR EXISTS (
    SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r','p','m','f') AND n.nspname NOT IN ('public','pg_catalog','information_schema')
      AND n.nspname !~ '^pg_(toast|temp)'
      AND (n.nspname, c.relname) <> ('drizzle','__drizzle_migrations')
  ) THEN
    RAISE EXCEPTION 'Database table inventory differs from the reviewed schema.';
  END IF;

  LOCK TABLE drizzle.__drizzle_migrations IN SHARE MODE NOWAIT;
  FOREACH relation IN ARRAY expected LOOP
    EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE NOWAIT', relation);
  END LOOP;
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 54 THEN
    RAISE EXCEPTION 'Expected exactly 54 migration journal entries.';
  END IF;
  SELECT jsonb_agg(to_jsonb(m) ORDER BY id) INTO journal FROM drizzle.__drizzle_migrations m;

  SELECT id, to_jsonb(u) INTO STRICT retained, admin_row
    FROM public.users u
    WHERE lower(email) = lower(trim(current_setting('outlett.reset_admin_email')))
      AND platform_admin AND role = 'admin' AND status = 'ACTIVE' AND NOT banned;
  IF NOT EXISTS (SELECT FROM public.accounts WHERE user_id = retained
    AND provider_id = 'credential' AND password IS NOT NULL AND password <> '') THEN
    RAISE EXCEPTION 'Selected platform administrator has no usable password credential record.';
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY id), '[]') INTO linked_accounts
    FROM public.accounts a WHERE user_id = retained;
  SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY id), '[]') INTO linked_factors
    FROM public.two_factors f WHERE user_id = retained;
  IF (admin_row->>'two_factor_enabled')::boolean AND NOT EXISTS (
    SELECT FROM public.two_factors WHERE user_id = retained AND verified
  ) THEN
    RAISE EXCEPTION 'Selected administrator has MFA enabled without a verified factor.';
  END IF;
  RAISE NOTICE 'Preflight passed. Preserving one active platform administrator, % account records, % MFA records and 54 journal rows.',
    jsonb_array_length(linked_accounts), jsonb_array_length(linked_factors);

  WHILE cardinality(pending) > 0 LOOP
    SELECT name INTO relation FROM unnest(pending) AS names(name)
      WHERE NOT EXISTS (
        SELECT FROM pg_constraint fk
          JOIN pg_class child ON child.oid = fk.conrelid
          JOIN pg_namespace n ON n.oid = child.relnamespace
        WHERE fk.contype = 'f' AND fk.confrelid = to_regclass(format('public.%I', name))
          AND child.oid <> fk.confrelid AND n.nspname = 'public' AND child.relname = ANY(pending)
      ) ORDER BY name LIMIT 1;
    IF relation IS NULL THEN
      RAISE EXCEPTION 'Foreign-key cycle in reviewed business tables.';
    END IF;
    EXECUTE format('DELETE FROM public.%I', relation);
    GET DIAGNOSTICS affected = ROW_COUNT;
    RAISE NOTICE 'Deleted % rows from %.', affected, relation;
    pending := array_remove(pending, relation);
  END LOOP;

  DELETE FROM public.accounts WHERE user_id <> retained;
  DELETE FROM public.two_factors WHERE user_id <> retained;
  DELETE FROM public.users WHERE id <> retained;
  SET CONSTRAINTS ALL IMMEDIATE;

  FOREACH relation IN ARRAY wiped LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', relation) INTO affected;
    IF affected <> 0 THEN
      RAISE EXCEPTION 'Post-reset table is not empty: %.', relation;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.users) <> 1
    OR (SELECT to_jsonb(u) FROM public.users u WHERE id = retained) IS DISTINCT FROM admin_row
    OR (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY id), '[]') FROM public.accounts a) IS DISTINCT FROM linked_accounts
    OR (SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY id), '[]') FROM public.two_factors f) IS DISTINCT FROM linked_factors
    OR (SELECT jsonb_agg(to_jsonb(m) ORDER BY id) FROM drizzle.__drizzle_migrations m) IS DISTINCT FROM journal THEN
    RAISE EXCEPTION 'Post-reset preservation check failed.';
  END IF;
  RAISE NOTICE 'Post-reset assertions passed.';
END
$reset$;

\if :apply
COMMIT;
\echo Reset committed.
\else
ROLLBACK;
\echo Preview rolled back. No reset committed.
\endif
