CREATE TYPE "transfer_type" AS ENUM('KITCHEN', 'SUB_OUTLET');--> statement-breakpoint
ALTER TYPE "membership_role" ADD VALUE 'INVENTORY_MANAGER';--> statement-breakpoint
ALTER TYPE "membership_role" ADD VALUE 'TRANSFER_MANAGER';--> statement-breakpoint
ALTER TYPE "movement_type" ADD VALUE 'KITCHEN_ISSUE';--> statement-breakpoint
CREATE TABLE "sub_outlets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"closing_lock_date" date,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "supplier_items" (
	"outlet_id" uuid NOT NULL,
	"supplier_id" uuid,
	"item_id" uuid,
	CONSTRAINT "supplier_items_pkey" PRIMARY KEY("supplier_id","item_id")
);--> statement-breakpoint
-- Old cross-outlet transfers are replaced by sub-outlet transfers; their policy references dropped columns.
DROP POLICY IF EXISTS "transfers_tenant_policy" ON "transfers";--> statement-breakpoint
DROP POLICY IF EXISTS "transfer_lines_tenant_policy" ON "transfer_lines";--> statement-breakpoint
DELETE FROM "transfer_lines";--> statement-breakpoint
DELETE FROM "transfers";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP CONSTRAINT "transfer_lines_from_item_id_items_id_fkey";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP CONSTRAINT "transfer_lines_to_item_id_items_id_fkey";--> statement-breakpoint
ALTER TABLE "transfers" DROP CONSTRAINT "transfers_from_outlet_id_outlets_id_fkey";--> statement-breakpoint
ALTER TABLE "transfers" DROP CONSTRAINT "transfers_to_outlet_id_outlets_id_fkey";--> statement-breakpoint
ALTER TABLE "transfers" DROP CONSTRAINT "transfers_outlet_link_id_outlet_links_id_fkey";--> statement-breakpoint
ALTER TABLE "item_links" DROP CONSTRAINT "item_links_outlet_link_id_outlet_links_id_fkey";--> statement-breakpoint
DROP TABLE "item_links";--> statement-breakpoint
DROP TABLE "outlet_links";--> statement-breakpoint
ALTER TABLE "transfers" DROP CONSTRAINT "transfers_transfer_no_key";--> statement-breakpoint
ALTER TABLE "transfers" DROP CONSTRAINT "transfers_idempotency_key_key";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP CONSTRAINT "transfer_lines_sent_positive";--> statement-breakpoint
ALTER TABLE "transfers" DROP CONSTRAINT "transfers_different_outlets";--> statement-breakpoint
DROP INDEX "stock_counts_outlet_date_unique";--> statement-breakpoint
ALTER TABLE "adjustments" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "alert_state" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "stock_counts" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "account_holder" varchar(180);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "bank_name" varchar(120);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "account_number" varchar(34);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "ifsc" varchar(11);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "branch" varchar(120);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "upi_id" varchar(100);--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "payment_qr" bytea;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "payment_qr_type" varchar(40);--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD COLUMN "item_id" uuid;--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD COLUMN "qty" numeric(14,3);--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "type" "transfer_type";--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "from_sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "to_sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "occurred_on" date;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "transfers" ADD COLUMN "responded_by" uuid;--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "from_item_id";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "to_item_id";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "sent_qty";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "received_qty";--> statement-breakpoint
ALTER TABLE "transfer_lines" DROP COLUMN "shortage_reason";--> statement-breakpoint
ALTER TABLE "transfers" DROP COLUMN "from_outlet_id";--> statement-breakpoint
ALTER TABLE "transfers" DROP COLUMN "to_outlet_id";--> statement-breakpoint
ALTER TABLE "transfers" DROP COLUMN "outlet_link_id";--> statement-breakpoint
ALTER TABLE "transfers" DROP COLUMN "discrepancy_reason";--> statement-breakpoint
ALTER TABLE "outlet_settings" DROP COLUMN "closing_lock_date";--> statement-breakpoint
-- Every existing outlet gets one sub-outlet; all existing stock records move into it.
INSERT INTO "sub_outlets" ("outlet_id", "name", "created_by")
SELECT o."id", 'Main store', COALESCE(o."created_by", (SELECT "id" FROM "users" WHERE "platform_admin" ORDER BY "created_at" LIMIT 1))
FROM "outlets" o;--> statement-breakpoint
UPDATE "adjustments" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "alert_state" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "purchases" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "stock_balances" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "stock_counts" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "stock_movements" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "stock_snapshots_daily" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
UPDATE "wastage_entries" x SET "sub_outlet_id" = (SELECT so."id" FROM "sub_outlets" so WHERE so."outlet_id" = x."outlet_id" ORDER BY so."created_at" LIMIT 1);--> statement-breakpoint
-- Closing lock moves from the outlet to each sub-outlet (dropped column value is not carried; no outlet had one set in production).
ALTER TABLE "adjustments" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "purchases" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_counts" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_movements" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transfer_lines" ALTER COLUMN "item_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transfer_lines" ALTER COLUMN "qty" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "from_sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "occurred_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "wastage_entries" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_balances" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_state" ALTER COLUMN "sub_outlet_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "alert_state" DROP CONSTRAINT "alert_state_pkey";--> statement-breakpoint
ALTER TABLE "alert_state" ADD PRIMARY KEY ("sub_outlet_id","item_id","type");--> statement-breakpoint
ALTER TABLE "stock_balances" DROP CONSTRAINT "stock_balances_pkey";--> statement-breakpoint
ALTER TABLE "stock_balances" ADD PRIMARY KEY ("sub_outlet_id","item_id");--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" DROP CONSTRAINT "stock_snapshots_daily_pkey";--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" ADD PRIMARY KEY ("sub_outlet_id","item_id","snapshot_date");--> statement-breakpoint
ALTER TABLE "transfers" ALTER COLUMN "status" SET DEFAULT 'DISPATCHED'::"transfer_status";--> statement-breakpoint
DROP INDEX "stock_movements_item_date_idx";--> statement-breakpoint
CREATE INDEX "stock_movements_item_date_idx" ON "stock_movements" ("sub_outlet_id","item_id","occurred_on");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_counts_sub_outlet_date_unique" ON "stock_counts" ("sub_outlet_id","count_date");--> statement-breakpoint
CREATE UNIQUE INDEX "sub_outlets_outlet_name_unique" ON "sub_outlets" ("outlet_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "transfers_outlet_no_unique" ON "transfers" ("outlet_id","transfer_no");--> statement-breakpoint
CREATE UNIQUE INDEX "transfers_outlet_idempotency_unique" ON "transfers" ("outlet_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "transfers_from_status_idx" ON "transfers" ("from_sub_outlet_id","status");--> statement-breakpoint
CREATE INDEX "transfers_to_status_idx" ON "transfers" ("to_sub_outlet_id","status");--> statement-breakpoint
ALTER TABLE "adjustments" ADD CONSTRAINT "adjustments_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "alert_state" ADD CONSTRAINT "alert_state_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" ADD CONSTRAINT "stock_snapshots_daily_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "sub_outlets" ADD CONSTRAINT "sub_outlets_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "sub_outlets" ADD CONSTRAINT "sub_outlets_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "supplier_items" ADD CONSTRAINT "supplier_items_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "supplier_items" ADD CONSTRAINT "supplier_items_supplier_id_suppliers_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "supplier_items" ADD CONSTRAINT "supplier_items_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("from_sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_to_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("to_sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_responded_by_users_id_fkey" FOREIGN KEY ("responded_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD CONSTRAINT "wastage_entries_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_qty_positive" CHECK ("qty" > 0);--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_different_sub_outlets" CHECK ("to_sub_outlet_id" is null or "from_sub_outlet_id" <> "to_sub_outlet_id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_kind_matches" CHECK (("type" = 'KITCHEN') = ("to_sub_outlet_id" is null));--> statement-breakpoint
DROP TYPE "link_status";--> statement-breakpoint
CREATE POLICY "transfers_tenant_policy" ON "transfers" FOR ALL
USING ("app_private"."can_access_outlet"("outlet_id"))
WITH CHECK ("app_private"."can_access_outlet"("outlet_id"));--> statement-breakpoint
CREATE POLICY "transfer_lines_tenant_policy" ON "transfer_lines" FOR ALL
USING (EXISTS (SELECT 1 FROM "transfers" t WHERE t."id" = "transfer_id"))
WITH CHECK (EXISTS (SELECT 1 FROM "transfers" t WHERE t."id" = "transfer_id"));--> statement-breakpoint
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['sub_outlets', 'supplier_items'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id))',
      table_name || '_tenant_policy', table_name
    );
  END LOOP;
END $$;
