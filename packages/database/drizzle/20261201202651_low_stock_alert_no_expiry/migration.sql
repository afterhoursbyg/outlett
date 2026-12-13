DROP TABLE "stock_lots";--> statement-breakpoint
ALTER TABLE "items" RENAME COLUMN "reorder_level" TO "low_stock_alert";--> statement-breakpoint
-- One low-stock alert per item: an explicit alert quantity wins over the old reorder level.
UPDATE "items" SET "low_stock_alert" = COALESCE("alert_qty", "low_stock_alert");--> statement-breakpoint
-- Item codes become RM001, RM002... per outlet in creation order (via a temporary code to keep the unique index happy).
UPDATE "items" SET "code" = 'TMP-' || "id"::text;--> statement-breakpoint
UPDATE "items" i SET "code" = 'RM' || lpad(n.rn::text, 3, '0')
FROM (SELECT "id", row_number() OVER (PARTITION BY "outlet_id" ORDER BY "created_at", "id") AS rn FROM "items") n
WHERE n."id" = i."id";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "alert_qty";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "track_expiry";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN "expiry_alert_days";--> statement-breakpoint
ALTER TABLE "purchase_lines" DROP COLUMN "expiry_date";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "expiry_date";