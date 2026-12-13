ALTER TABLE "wastage_entries" DROP CONSTRAINT "wastage_entries_unit_id_units_id_fkey";--> statement-breakpoint
DROP TABLE "unit_conversions";--> statement-breakpoint
ALTER TABLE "wastage_entries" DROP COLUMN "entered_qty";--> statement-breakpoint
ALTER TABLE "wastage_entries" DROP COLUMN "unit_id";