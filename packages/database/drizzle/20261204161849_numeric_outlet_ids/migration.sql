-- ===========================================================================
-- Outlet IDs become numbers only. Every outlet whose ID has letters or dashes
-- gets the next free number after the highest numeric ID (at least 1001),
-- oldest outlet first. Staff usernames carry the Outlet ID as a prefix
-- ("mfc_01.meena"), so those are renamed to match ("1002.meena"). Staff then
-- sign in with the new Outlet ID and the same username and PIN.
-- ===========================================================================
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
CREATE TEMP TABLE outlet_code_map ON COMMIT DROP AS
  WITH base AS (
    SELECT greatest(coalesce(max(outlet_code::bigint) FILTER (WHERE outlet_code ~ '^[0-9]{1,18}$'), 0), 1000) AS n FROM outlets
  )
  SELECT o.id,
    o.outlet_code AS old_code,
    ((SELECT n FROM base) + row_number() OVER (ORDER BY o.created_at, o.id))::text AS new_code,
    regexp_replace(lower(o.outlet_code), '[^a-z0-9]', '_', 'g') || '.' AS old_prefix
  FROM outlets o
  WHERE o.outlet_code !~ '^[0-9]{4,10}$';--> statement-breakpoint
UPDATE users u SET username = m.new_code || '.' || substr(u.username, length(m.old_prefix) + 1)
  FROM outlet_code_map m
  WHERE left(u.username, length(m.old_prefix)) = m.old_prefix;--> statement-breakpoint
UPDATE outlets o SET outlet_code = m.new_code FROM outlet_code_map m WHERE o.id = m.id;--> statement-breakpoint
ALTER TABLE "outlets" ADD CONSTRAINT "outlets_code_digits" CHECK ("outlet_code" ~ '^[0-9]{4,10}$');