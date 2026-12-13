ALTER TABLE "purchases" DROP CONSTRAINT "purchases_supplier_id_suppliers_id_fkey";--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD COLUMN "supplier_id" uuid;--> statement-breakpoint
UPDATE "purchase_lines" pl SET "supplier_id" = p."supplier_id" FROM "purchases" p WHERE p."id" = pl."purchase_id";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "supplier_id";--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_supplier_id_suppliers_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id");