ALTER TABLE "menu_items" ADD COLUMN "details" jsonb DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "sub_outlets" ADD COLUMN "dine_in_qr_enabled" boolean DEFAULT false NOT NULL;