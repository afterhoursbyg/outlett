SELECT pg_advisory_xact_lock(hashtext('outlet-code'));--> statement-breakpoint
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
CREATE TEMP TABLE legacy_outlet_code_map ON COMMIT DROP AS
WITH legacy AS (
  SELECT id, outlet_code AS old_code, row_number() OVER (ORDER BY created_at, id) AS position
  FROM outlets
  WHERE outlet_code !~ '^[0-9]{6}$' OR outlet_code = '000000'
), available AS (
  SELECT code::text AS new_code, row_number() OVER (ORDER BY code) AS position
  FROM generate_series(100000, 999999) AS codes(code)
  WHERE NOT EXISTS (SELECT 1 FROM outlets WHERE outlet_code = code::text)
  ORDER BY code
  LIMIT (SELECT count(*) FROM legacy)
)
SELECT legacy.id, legacy.old_code, available.new_code
FROM legacy LEFT JOIN available USING (position);
--> statement-breakpoint
-- If there are too few available IDs, the outlet's NOT NULL constraint aborts the migration.
UPDATE users AS u
SET username = m.new_code || '.' || substr(u.username, length(m.old_code) + 2)
FROM legacy_outlet_code_map AS m
WHERE NOT u.platform_admin AND left(u.username, length(m.old_code) + 1) = m.old_code || '.';
--> statement-breakpoint
UPDATE outlets AS o SET outlet_code = m.new_code FROM legacy_outlet_code_map AS m WHERE o.id = m.id;
--> statement-breakpoint
ALTER TABLE "outlets" DROP CONSTRAINT "outlets_code_digits", ADD CONSTRAINT "outlets_code_digits" CHECK ("outlet_code" ~ '^[0-9]{6}$' and "outlet_code" <> '000000');
