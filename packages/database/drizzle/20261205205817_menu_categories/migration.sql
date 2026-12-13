CREATE TABLE "menu_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sub_outlet_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "menu_items" ADD COLUMN "category_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "menu_categories_sub_outlet_name_unique" ON "menu_categories" ("sub_outlet_id",lower("name"));--> statement-breakpoint
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "menu_categories" ADD CONSTRAINT "menu_categories_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_category_id_menu_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "menu_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "menu_categories" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "menu_categories_tenant_policy" ON "menu_categories" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
