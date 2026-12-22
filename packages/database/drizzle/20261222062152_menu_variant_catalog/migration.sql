CREATE TABLE "menu_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sub_outlet_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "menu_variants_sub_outlet_name_unique" ON "menu_variants" ("sub_outlet_id",lower("name"));--> statement-breakpoint
ALTER TABLE "menu_variants" ADD CONSTRAINT "menu_variants_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "menu_variants" ADD CONSTRAINT "menu_variants_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");
--> statement-breakpoint
LOCK TABLE "menu_items" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
INSERT INTO "menu_variants" ("outlet_id", "sub_outlet_id", "name")
SELECT DISTINCT ON (i.sub_outlet_id, lower(v.entry->>'name'))
  i.outlet_id, i.sub_outlet_id, v.entry->>'name'
FROM menu_items i
CROSS JOIN LATERAL jsonb_array_elements(i.details->'variants') v(entry)
ORDER BY i.sub_outlet_id, lower(v.entry->>'name'), i.created_at, i.id;
--> statement-breakpoint
UPDATE menu_items i
SET details = jsonb_set(i.details, '{variants}', (
  SELECT jsonb_agg(v.entry || jsonb_build_object('catalogId', c.id, 'catalogActive', c.active) ORDER BY v.position)
  FROM jsonb_array_elements(i.details->'variants') WITH ORDINALITY v(entry, position)
  JOIN menu_variants c ON c.outlet_id = i.outlet_id AND c.sub_outlet_id = i.sub_outlet_id
    AND lower(c.name) = lower(v.entry->>'name')
))
WHERE jsonb_array_length(i.details->'variants') > 0;
--> statement-breakpoint
ALTER TABLE "menu_variants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "menu_variants" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "menu_variants_tenant_policy" ON "menu_variants" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
