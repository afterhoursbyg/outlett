-- Purchases no longer carry tax: the total becomes the sum of qty x rate.
UPDATE "purchases" p SET "grand_total" = t.total FROM (SELECT purchase_id, round(sum(qty * rate), 2) AS total FROM "purchase_lines" GROUP BY purchase_id) t WHERE p.id = t.purchase_id;--> statement-breakpoint
ALTER TABLE "outlet_settings" DROP COLUMN "default_tax_pct";--> statement-breakpoint
ALTER TABLE "purchase_lines" DROP COLUMN "tax_pct";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "subtotal";--> statement-breakpoint
ALTER TABLE "purchases" DROP COLUMN "tax_total";