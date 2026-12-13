CREATE TYPE "item_kind" AS ENUM('RAW_MATERIAL', 'PRODUCT');--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "kind" "item_kind" DEFAULT 'RAW_MATERIAL'::"item_kind" NOT NULL;--> statement-breakpoint
ALTER TABLE "sub_outlets" ADD COLUMN "product_stock_enabled" boolean DEFAULT false NOT NULL;