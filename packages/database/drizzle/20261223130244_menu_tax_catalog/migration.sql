CREATE TABLE "menu_taxes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"percent" numeric(4,2) NOT NULL,
	CONSTRAINT "menu_taxes_percent_nonnegative" CHECK ("percent" >= 0)
);
--> statement-breakpoint
ALTER TABLE "menu_items" ADD COLUMN "tax_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "menu_taxes_outlet_name_unique" ON "menu_taxes" ("outlet_id",lower("name"));--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_tax_id_menu_taxes_id_fkey" FOREIGN KEY ("tax_id") REFERENCES "menu_taxes"("id");--> statement-breakpoint
ALTER TABLE "menu_taxes" ADD CONSTRAINT "menu_taxes_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");
--> statement-breakpoint
ALTER TABLE "menu_taxes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "menu_taxes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "menu_taxes_tenant_policy" ON "menu_taxes" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
