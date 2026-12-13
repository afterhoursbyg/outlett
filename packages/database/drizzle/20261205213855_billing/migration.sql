CREATE TYPE "order_status" AS ENUM('OPEN', 'BILLED', 'SETTLED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "order_type" AS ENUM('DINE_IN', 'TAKEAWAY', 'DELIVERY');--> statement-breakpoint
CREATE TABLE "dining_tables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sub_outlet_id" uuid NOT NULL,
	"area" varchar(60) DEFAULT 'Main' NOT NULL,
	"name" varchar(40) NOT NULL,
	"seats" integer DEFAULT 4 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dining_tables_seats_positive" CHECK ("seats" > 0)
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"menu_item_id" uuid,
	"name" varchar(160) NOT NULL,
	"price" numeric(14,2) NOT NULL,
	"qty" integer NOT NULL,
	"note" varchar(200),
	"kot_no" integer NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_items_qty_positive" CHECK ("qty" > 0),
	CONSTRAINT "order_items_price_not_negative" CHECK ("price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sub_outlet_id" uuid NOT NULL,
	"business_date" date NOT NULL,
	"order_no" integer NOT NULL,
	"type" "order_type" NOT NULL,
	"table_id" uuid,
	"status" "order_status" DEFAULT 'OPEN'::"order_status" NOT NULL,
	"customer_name" varchar(120),
	"customer_phone" varchar(20),
	"note" text,
	"kot_count" integer DEFAULT 0 NOT NULL,
	"subtotal" numeric(14,2) DEFAULT '0' NOT NULL,
	"discount" numeric(14,2) DEFAULT '0' NOT NULL,
	"total" numeric(14,2) DEFAULT '0' NOT NULL,
	"cash" numeric(14,2) DEFAULT '0' NOT NULL,
	"upi" numeric(14,2) DEFAULT '0' NOT NULL,
	"card" numeric(14,2) DEFAULT '0' NOT NULL,
	"other" numeric(14,2) DEFAULT '0' NOT NULL,
	"cancel_reason" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"billed_by" uuid,
	"billed_at" timestamp with time zone,
	"settled_by" uuid,
	"settled_at" timestamp with time zone,
	"cancelled_by" uuid,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "orders_discount_range" CHECK ("discount" >= 0 and "discount" <= "subtotal")
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "billing_permissions" text[];--> statement-breakpoint
CREATE UNIQUE INDEX "dining_tables_sub_outlet_name_unique" ON "dining_tables" ("sub_outlet_id",lower("area"),lower("name"));--> statement-breakpoint
CREATE INDEX "order_items_order_idx" ON "order_items" ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_sub_outlet_day_no_unique" ON "orders" ("sub_outlet_id","business_date","order_no");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_running_per_table" ON "orders" ("table_id") WHERE "status" in ('OPEN', 'BILLED') and "table_id" is not null;--> statement-breakpoint
CREATE INDEX "orders_outlet_idx" ON "orders" ("outlet_id");--> statement-breakpoint
CREATE INDEX "orders_sub_outlet_status_idx" ON "orders" ("sub_outlet_id","status");--> statement-breakpoint
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "dining_tables" ADD CONSTRAINT "dining_tables_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menu_item_id_menu_items_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_table_id_dining_tables_id_fkey" FOREIGN KEY ("table_id") REFERENCES "dining_tables"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_billed_by_users_id_fkey" FOREIGN KEY ("billed_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_settled_by_users_id_fkey" FOREIGN KEY ("settled_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_cancelled_by_users_id_fkey" FOREIGN KEY ("cancelled_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "dining_tables" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dining_tables" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "dining_tables_tenant_policy" ON "dining_tables" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "orders" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "orders_tenant_policy" ON "orders" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));--> statement-breakpoint
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "order_items_tenant_policy" ON "order_items" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));