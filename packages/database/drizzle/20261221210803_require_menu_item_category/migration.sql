LOCK TABLE "menu_categories", "menu_items" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
-- Keep existing items in their own menu. Reuse its Other category when present.
INSERT INTO "menu_categories" ("outlet_id", "sub_outlet_id", "name", "position", "created_by")
SELECT DISTINCT ON (i."sub_outlet_id")
  i."outlet_id", i."sub_outlet_id", 'Other',
  COALESCE((SELECT MAX(existing."position") FROM "menu_categories" existing WHERE existing."sub_outlet_id" = i."sub_outlet_id"), 0) + 1,
  i."created_by"
FROM "menu_items" i
WHERE i."category_id" IS NULL
ORDER BY i."sub_outlet_id", i."created_at", i."id"
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "menu_items" i
SET "category_id" = c."id"
FROM "menu_categories" c
WHERE i."category_id" IS NULL AND c."outlet_id" = i."outlet_id"
  AND c."sub_outlet_id" = i."sub_outlet_id" AND LOWER(c."name") = 'other';
--> statement-breakpoint
ALTER TABLE "menu_items" ALTER COLUMN "category_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "menu_items" DROP CONSTRAINT "menu_items_category_id_menu_categories_id_fkey", ADD CONSTRAINT "menu_items_category_id_menu_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE RESTRICT;
