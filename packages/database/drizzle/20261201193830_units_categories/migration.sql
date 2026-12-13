CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unit_conversions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"from_unit_id" uuid NOT NULL,
	"to_unit_id" uuid NOT NULL,
	"factor" numeric(18,6) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unit_conversions_factor_positive" CHECK ("factor" > 0),
	CONSTRAINT "unit_conversions_different_units" CHECK ("from_unit_id" <> "to_unit_id")
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"name" varchar(60) NOT NULL,
	"symbol" varchar(12) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "purchase_lines" DROP CONSTRAINT "purchase_lines_item_unit_id_item_units_id_fkey";--> statement-breakpoint
DROP TABLE "item_units";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "base_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD COLUMN "unit_id" uuid;--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD COLUMN "entered_qty" numeric(14,3);--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD COLUMN "unit_id" uuid;--> statement-breakpoint
-- Backfill: default units and conversions for every existing outlet.
INSERT INTO "units" ("outlet_id", "name", "symbol", "created_by")
SELECT o."id", u."name", u."symbol", COALESCE(o."created_by", (SELECT "id" FROM "users" WHERE "platform_admin" ORDER BY "created_at" LIMIT 1))
FROM "outlets" o
CROSS JOIN (VALUES ('Kilogram', 'kg'), ('Gram', 'g'), ('Litre', 'l'), ('Millilitre', 'ml'), ('Piece', 'pc')) AS u("name", "symbol");--> statement-breakpoint
INSERT INTO "unit_conversions" ("outlet_id", "from_unit_id", "to_unit_id", "factor", "created_by")
SELECT f."outlet_id", f."id", t."id", 1000, f."created_by"
FROM "units" f
JOIN "units" t ON t."outlet_id" = f."outlet_id"
WHERE (f."symbol" = 'kg' AND t."symbol" = 'g') OR (f."symbol" = 'l' AND t."symbol" = 'ml');--> statement-breakpoint
-- Backfill: one category row per distinct text category already used by items.
INSERT INTO "categories" ("outlet_id", "name", "created_by")
SELECT DISTINCT ON (i."outlet_id", lower(i."category")) i."outlet_id", i."category", i."created_by"
FROM "items" i
ORDER BY i."outlet_id", lower(i."category"), i."created_at";--> statement-breakpoint
UPDATE "items" i SET
  "category_id" = (SELECT c."id" FROM "categories" c WHERE c."outlet_id" = i."outlet_id" AND lower(c."name") = lower(i."category")),
  "base_unit_id" = (SELECT u."id" FROM "units" u WHERE u."outlet_id" = i."outlet_id" AND lower(u."symbol") = lower(i."base_unit"::text));--> statement-breakpoint
UPDATE "purchase_lines" pl SET "unit_id" = (SELECT i."base_unit_id" FROM "items" i WHERE i."id" = pl."item_id");--> statement-breakpoint
UPDATE "wastage_entries" w SET "unit_id" = (SELECT i."base_unit_id" FROM "items" i WHERE i."id" = w."item_id"), "entered_qty" = w."qty_base";--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "category_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "base_unit_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_lines" ALTER COLUMN "unit_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "category";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "base_unit";--> statement-breakpoint
ALTER TABLE "purchase_lines" DROP COLUMN "item_unit_id";--> statement-breakpoint
CREATE UNIQUE INDEX "categories_outlet_name_unique" ON "categories" ("outlet_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "unit_conversions_pair_unique" ON "unit_conversions" ("outlet_id","from_unit_id","to_unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "units_outlet_symbol_unique" ON "units" ("outlet_id",lower("symbol"));--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_base_unit_id_units_id_fkey" FOREIGN KEY ("base_unit_id") REFERENCES "units"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_unit_id_units_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "unit_conversions" ADD CONSTRAINT "unit_conversions_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "unit_conversions" ADD CONSTRAINT "unit_conversions_from_unit_id_units_id_fkey" FOREIGN KEY ("from_unit_id") REFERENCES "units"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "unit_conversions" ADD CONSTRAINT "unit_conversions_to_unit_id_units_id_fkey" FOREIGN KEY ("to_unit_id") REFERENCES "units"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "unit_conversions" ADD CONSTRAINT "unit_conversions_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD CONSTRAINT "wastage_entries_unit_id_units_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT;--> statement-breakpoint
DROP TYPE "base_unit";--> statement-breakpoint
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['units', 'unit_conversions', 'categories'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id))',
      table_name || '_tenant_policy', table_name
    );
  END LOOP;
END $$;
