ALTER TABLE "menu_items" DROP CONSTRAINT "menu_items_tax_id_menu_taxes_id_fkey";--> statement-breakpoint
ALTER TABLE "menu_taxes" ADD CONSTRAINT "menu_taxes_outlet_id_id_unique" UNIQUE("outlet_id","id");--> statement-breakpoint
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_outlet_tax_fk" FOREIGN KEY ("outlet_id","tax_id") REFERENCES "menu_taxes"("outlet_id","id");