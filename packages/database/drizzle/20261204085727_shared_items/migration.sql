-- ===========================================================================
-- One item catalog per outlet. Per-sub-outlet copies of the same item (same
-- kind, name and base unit) merge into the oldest live copy, and every row
-- that pointed at a copy is repointed to it. If one sub-outlet had two copies
-- of the same item, they stay separate items so its stock rows never collide.
-- ===========================================================================
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
CREATE TEMP TABLE item_merge ON COMMIT DROP AS
  WITH ranked AS (
    SELECT id, outlet_id, kind, lower(name) AS n, base_unit_id, deleted_at, created_at,
      row_number() OVER (PARTITION BY outlet_id, kind, lower(name), base_unit_id, sub_outlet_id ORDER BY deleted_at NULLS FIRST, created_at, id) AS r
    FROM items
  )
  SELECT id AS old_id,
    first_value(id) OVER (PARTITION BY outlet_id, kind, n, base_unit_id, r ORDER BY deleted_at NULLS FIRST, created_at, id) AS new_id
  FROM ranked;--> statement-breakpoint
DELETE FROM item_merge WHERE old_id = new_id;--> statement-breakpoint

UPDATE stock_movements x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE stock_balances x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE stock_snapshots_daily x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE alert_state x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE wastage_entries x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE adjustments x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE purchase_lines x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE stock_count_lines x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE transfer_lines x SET item_id = m.new_id FROM item_merge m WHERE m.old_id = x.item_id;--> statement-breakpoint
UPDATE transfer_lines x SET to_item_id = m.new_id FROM item_merge m WHERE m.old_id = x.to_item_id;--> statement-breakpoint
CREATE TEMP TABLE si_merge ON COMMIT DROP AS
  SELECT DISTINCT si.outlet_id, si.supplier_id, coalesce(m.new_id, si.item_id) AS item_id FROM supplier_items si LEFT JOIN item_merge m ON m.old_id = si.item_id;--> statement-breakpoint
DELETE FROM supplier_items;--> statement-breakpoint
INSERT INTO supplier_items (outlet_id, supplier_id, item_id) SELECT outlet_id, supplier_id, item_id FROM si_merge;--> statement-breakpoint

-- The merged item is live if any copy was, and active if any live copy was.
UPDATE items i SET active = agg.active, deleted_at = agg.deleted_at
  FROM (
    SELECT m.new_id, coalesce(bool_or(c.active) FILTER (WHERE c.deleted_at IS NULL), false) AS active, CASE WHEN bool_and(c.deleted_at IS NOT NULL) THEN max(c.deleted_at) END AS deleted_at
    FROM (SELECT new_id, old_id FROM item_merge UNION SELECT DISTINCT new_id, new_id FROM item_merge) m JOIN items c ON c.id = m.old_id
    GROUP BY m.new_id
  ) agg
  WHERE i.id = agg.new_id;--> statement-breakpoint
DELETE FROM items i USING item_merge m WHERE m.old_id = i.id;--> statement-breakpoint

-- Codes become unique per outlet: the oldest holder of a code keeps it, later
-- holders get the next free number for their kind.
WITH dup AS (
    SELECT id, outlet_id, kind, created_at, row_number() OVER (PARTITION BY outlet_id, code ORDER BY created_at, id) AS rn FROM items
  ), todo AS (
    SELECT id, outlet_id, kind, row_number() OVER (PARTITION BY outlet_id, kind ORDER BY created_at, id) AS k FROM dup WHERE rn > 1
  ), mx AS (
    SELECT outlet_id, kind, coalesce(max(substring(code from '^(?:RM|P)([0-9]+)$')::bigint), 0) AS m FROM items GROUP BY outlet_id, kind
  )
UPDATE items i SET code = (CASE WHEN t.kind = 'PRODUCT' THEN 'P' ELSE 'RM' END) || lpad((mx.m + t.k)::text, 3, '0')
  FROM todo t JOIN mx ON mx.outlet_id = t.outlet_id AND mx.kind = t.kind
  WHERE i.id = t.id;--> statement-breakpoint
ALTER TABLE "items" DROP CONSTRAINT "items_sub_outlet_id_sub_outlets_id_fkey";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP CONSTRAINT "transfer_lines_to_item_id_items_id_fkey";--> statement-breakpoint
DROP INDEX "items_sub_outlet_code_unique";--> statement-breakpoint
DROP INDEX "items_sub_outlet_name_idx";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "sub_outlet_id";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "to_item_id";--> statement-breakpoint
CREATE UNIQUE INDEX "items_outlet_code_unique" ON "items" ("outlet_id","code");--> statement-breakpoint
CREATE INDEX "items_outlet_name_idx" ON "items" ("outlet_id","name");