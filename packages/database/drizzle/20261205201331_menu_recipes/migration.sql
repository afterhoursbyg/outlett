CREATE TABLE "menu_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sub_outlet_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"price" numeric(14,2),
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "menu_items_price_not_negative" CHECK ("price" is null or "price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "recipe_lines" (
	"outlet_id" uuid NOT NULL,
	"menu_item_id" uuid,
	"item_id" uuid,
	"qty" numeric(14,3) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_lines_pkey" PRIMARY KEY("menu_item_id","item_id"),
	CONSTRAINT "recipe_lines_qty_positive" CHECK ("qty" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "menu_items_sub_outlet_name_unique" ON "menu_items" ("sub_outlet_id",lower("name"));--> statement-breakpoint
CREATE INDEX "menu_items_outlet_idx" ON "menu_items" ("outlet_id");--> statement-breakpoint
CREATE INDEX "recipe_lines_item_idx" ON "recipe_lines" ("item_id");--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_menu_item_id_menu_items_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
-- Same tenant isolation as every other outlet table: rows are only visible inside their own outlet.
ALTER TABLE "menu_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "menu_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "menu_items_tenant_policy" ON "menu_items" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));--> statement-breakpoint
ALTER TABLE "recipe_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "recipe_lines" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "recipe_lines_tenant_policy" ON "recipe_lines" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
