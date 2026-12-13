-- ===========================================================================
-- Units and categories become one shared list per outlet. Copies of the same
-- unit (by symbol) or category (by name) across sub-outlets collapse into the
-- oldest row, and everything that pointed at a copy is repointed to it.
-- ===========================================================================
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
CREATE TEMP TABLE unit_merge ON COMMIT DROP AS
  SELECT id AS old_id, first_value(id) OVER (PARTITION BY outlet_id, lower(symbol) ORDER BY created_at, id) AS new_id FROM units;--> statement-breakpoint
UPDATE items x SET base_unit_id = m.new_id FROM unit_merge m WHERE m.old_id = x.base_unit_id AND m.new_id <> m.old_id;--> statement-breakpoint
UPDATE purchase_lines x SET unit_id = m.new_id FROM unit_merge m WHERE m.old_id = x.unit_id AND m.new_id <> m.old_id;--> statement-breakpoint
DELETE FROM units u USING unit_merge m WHERE m.old_id = u.id AND m.new_id <> m.old_id;--> statement-breakpoint
CREATE TEMP TABLE category_merge ON COMMIT DROP AS
  SELECT id AS old_id, first_value(id) OVER (PARTITION BY outlet_id, lower(name) ORDER BY created_at, id) AS new_id FROM categories;--> statement-breakpoint
UPDATE items x SET category_id = m.new_id FROM category_merge m WHERE m.old_id = x.category_id AND m.new_id <> m.old_id;--> statement-breakpoint
DELETE FROM categories c USING category_merge m WHERE m.old_id = c.id AND m.new_id <> m.old_id;--> statement-breakpoint
ALTER TABLE "categories" DROP CONSTRAINT "categories_sub_outlet_id_sub_outlets_id_fkey";--> statement-breakpoint
ALTER TABLE "units" DROP CONSTRAINT "units_sub_outlet_id_sub_outlets_id_fkey";--> statement-breakpoint
DROP INDEX "categories_sub_outlet_name_unique";--> statement-breakpoint
DROP INDEX "units_sub_outlet_symbol_unique";--> statement-breakpoint
ALTER TABLE "categories" DROP COLUMN "sub_outlet_id";--> statement-breakpoint
ALTER TABLE "units" DROP COLUMN "sub_outlet_id";--> statement-breakpoint
CREATE UNIQUE INDEX "categories_outlet_name_unique" ON "categories" ("outlet_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "units_outlet_symbol_unique" ON "units" ("outlet_id",lower("symbol"));