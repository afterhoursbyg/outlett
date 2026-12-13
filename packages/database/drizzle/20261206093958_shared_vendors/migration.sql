ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_sub_outlet_id_sub_outlets_id_fkey";--> statement-breakpoint
DROP INDEX "suppliers_sub_outlet_name_idx";--> statement-breakpoint
ALTER TABLE "suppliers" DROP COLUMN "sub_outlet_id";--> statement-breakpoint
CREATE INDEX "suppliers_outlet_name_idx" ON "suppliers" ("outlet_id","name");