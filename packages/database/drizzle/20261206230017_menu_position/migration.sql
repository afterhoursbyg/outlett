ALTER TABLE "menu_categories" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_items" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Start from the A to Z order everyone has seen so far.
UPDATE "menu_categories" c SET "position" = r.pos FROM (SELECT id, row_number() OVER (PARTITION BY sub_outlet_id ORDER BY lower(name)) AS pos FROM "menu_categories") r WHERE c.id = r.id;
--> statement-breakpoint
UPDATE "menu_items" i SET "position" = r.pos FROM (SELECT id, row_number() OVER (PARTITION BY sub_outlet_id ORDER BY lower(name)) AS pos FROM "menu_items") r WHERE i.id = r.id;
