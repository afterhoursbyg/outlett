CREATE TABLE "menu_item_additional_taxes" (
	"outlet_id" uuid NOT NULL,
	"menu_item_id" uuid,
	"tax_id" uuid,
	CONSTRAINT "menu_item_additional_taxes_pkey" PRIMARY KEY("menu_item_id","tax_id")
);
--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_outlet_id_id_unique" UNIQUE("outlet_id","id");--> statement-breakpoint
CREATE INDEX "menu_item_additional_taxes_outlet_tax_idx" ON "menu_item_additional_taxes" ("outlet_id","tax_id");--> statement-breakpoint
ALTER TABLE "menu_item_additional_taxes" ADD CONSTRAINT "menu_item_additional_taxes_item_fk" FOREIGN KEY ("outlet_id","menu_item_id") REFERENCES "menu_items"("outlet_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "menu_item_additional_taxes" ADD CONSTRAINT "menu_item_additional_taxes_tax_fk" FOREIGN KEY ("outlet_id","tax_id") REFERENCES "menu_taxes"("outlet_id","id");
--> statement-breakpoint
ALTER TABLE "menu_item_additional_taxes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "menu_item_additional_taxes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "menu_item_additional_taxes_tenant_policy" ON "menu_item_additional_taxes" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
