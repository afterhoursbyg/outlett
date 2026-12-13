CREATE TYPE "base_unit" AS ENUM('KG', 'G', 'L', 'ML', 'PC');--> statement-breakpoint
CREATE TYPE "count_frequency" AS ENUM('DAILY', 'WEEKLY', 'MONTHLY', 'AD_HOC');--> statement-breakpoint
CREATE TYPE "count_status" AS ENUM('DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "document_status" AS ENUM('DRAFT', 'PENDING_APPROVAL', 'POSTED', 'REVERSED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "link_status" AS ENUM('REQUESTED', 'ACTIVE', 'REJECTED', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "membership_role" AS ENUM('OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'STOREKEEPER');--> statement-breakpoint
CREATE TYPE "membership_status" AS ENUM('ACTIVE', 'INVITED', 'DISABLED');--> statement-breakpoint
CREATE TYPE "movement_type" AS ENUM('OPENING', 'PURCHASE', 'PURCHASE_RETURN', 'TRANSFER_OUT', 'TRANSFER_IN', 'TRANSIT_RETURN', 'WASTAGE', 'ADJUSTMENT', 'COUNT_VARIANCE', 'CONSUMPTION');--> statement-breakpoint
CREATE TYPE "notification_type" AS ENUM('LOW_STOCK', 'EXPIRY', 'TRANSFER_WAITING', 'LINK_REQUEST', 'APPROVAL_REQUIRED', 'COUNT_OVERDUE', 'SYSTEM');--> statement-breakpoint
CREATE TYPE "outlet_status" AS ENUM('ACTIVE', 'SUSPENDED', 'DISABLED');--> statement-breakpoint
CREATE TYPE "outlet_type" AS ENUM('RESTAURANT', 'BAKERY', 'CAFE', 'OTHER');--> statement-breakpoint
CREATE TYPE "transfer_status" AS ENUM('DRAFT', 'DISPATCHED', 'PARTIALLY_RECEIVED', 'ACCEPTED', 'REJECTED', 'DISCREPANCY_OPEN');--> statement-breakpoint
CREATE TYPE "user_status" AS ENUM('ACTIVE', 'LOCKED', 'DISABLED');--> statement-breakpoint
CREATE TYPE "wastage_reason" AS ENUM('SPOILAGE', 'EXPIRY', 'BREAKAGE', 'SAMPLE', 'STAFF_MEAL', 'OTHER');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"id_token" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"qty_base" numeric(14,3) NOT NULL,
	"reason" text NOT NULL,
	"status" "document_status" DEFAULT 'PENDING_APPROVAL'::"document_status" NOT NULL,
	"occurred_on" date NOT NULL,
	"approved_by" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adjustments_qty_nonzero" CHECK ("qty_base" <> 0)
);
--> statement-breakpoint
CREATE TABLE "alert_state" (
	"outlet_id" uuid,
	"item_id" uuid,
	"type" "notification_type",
	"active" boolean DEFAULT true NOT NULL,
	"last_raised_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recovered_at" timestamp with time zone,
	CONSTRAINT "alert_state_pkey" PRIMARY KEY("outlet_id","item_id","type")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid,
	"actor_id" uuid NOT NULL,
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(80) NOT NULL,
	"entity_id" uuid,
	"reason" text,
	"before" jsonb,
	"after" jsonb,
	"ip_address" text,
	"user_agent" text,
	"admin_action" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"key" text PRIMARY KEY,
	"outlet_id" uuid NOT NULL,
	"operation" varchar(100) NOT NULL,
	"response" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_link_id" uuid NOT NULL,
	"item_a_id" uuid NOT NULL,
	"item_b_id" uuid NOT NULL,
	"factor" numeric(14,6) DEFAULT '1' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"unit" varchar(40) NOT NULL,
	"factor_to_base" numeric(14,6) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_units_factor_positive" CHECK ("factor_to_base" > 0)
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"code" varchar(40) NOT NULL,
	"name" varchar(180) NOT NULL,
	"category" varchar(100) NOT NULL,
	"base_unit" "base_unit" NOT NULL,
	"reorder_level" numeric(14,3) DEFAULT '0' NOT NULL,
	"par_level" numeric(14,3),
	"alert_qty" numeric(14,3),
	"track_expiry" boolean DEFAULT false NOT NULL,
	"expiry_alert_days" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"user_id" uuid,
	"outlet_id" uuid,
	"role" "membership_role" NOT NULL,
	"status" "membership_status" DEFAULT 'ACTIVE'::"membership_status" NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_pkey" PRIMARY KEY("user_id","outlet_id")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" varchar(180) NOT NULL,
	"message" text NOT NULL,
	"entity_type" text,
	"entity_id" uuid,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outlet_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_a_id" uuid NOT NULL,
	"outlet_b_id" uuid NOT NULL,
	"status" "link_status" DEFAULT 'REQUESTED'::"link_status" NOT NULL,
	"requested_by" uuid NOT NULL,
	"responded_by" uuid,
	"response_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone,
	CONSTRAINT "outlet_links_different_outlets" CHECK ("outlet_a_id" <> "outlet_b_id")
);
--> statement-breakpoint
CREATE TABLE "outlet_settings" (
	"outlet_id" uuid PRIMARY KEY,
	"timezone" varchar(64) DEFAULT 'Asia/Kolkata' NOT NULL,
	"currency" varchar(3) DEFAULT 'INR' NOT NULL,
	"default_tax_pct" numeric(5,2) DEFAULT '0' NOT NULL,
	"closing_lock_date" date,
	"wastage_approval_threshold" numeric(14,2) DEFAULT '0' NOT NULL,
	"adjustment_approval_threshold" numeric(14,2) DEFAULT '0' NOT NULL,
	"allow_negative_stock" boolean DEFAULT false NOT NULL,
	"transfer_reminder_hours" integer DEFAULT 24 NOT NULL,
	"count_frequency" "count_frequency" DEFAULT 'WEEKLY'::"count_frequency" NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "outlets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" varchar(160) NOT NULL,
	"slug" varchar(120) NOT NULL UNIQUE,
	"outlet_code" varchar(24) NOT NULL UNIQUE,
	"type" "outlet_type" DEFAULT 'RESTAURANT'::"outlet_type" NOT NULL,
	"status" "outlet_status" DEFAULT 'ACTIVE'::"outlet_status" NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"purchase_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"item_unit_id" uuid,
	"qty" numeric(14,3) NOT NULL,
	"qty_base" numeric(14,3) NOT NULL,
	"rate" numeric(14,4) NOT NULL,
	"tax_pct" numeric(5,2) DEFAULT '0' NOT NULL,
	"expiry_date" date,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_lines_qty_positive" CHECK ("qty" > 0 AND "qty_base" > 0)
);
--> statement-breakpoint
CREATE TABLE "purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"supplier_id" uuid NOT NULL,
	"invoice_no" varchar(80) NOT NULL,
	"invoice_date" date NOT NULL,
	"status" "document_status" DEFAULT 'DRAFT'::"document_status" NOT NULL,
	"subtotal" numeric(14,2) DEFAULT '0' NOT NULL,
	"tax_total" numeric(14,2) DEFAULT '0' NOT NULL,
	"grand_total" numeric(14,2) DEFAULT '0' NOT NULL,
	"notes" text,
	"posted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"token" text NOT NULL UNIQUE,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_balances" (
	"outlet_id" uuid,
	"item_id" uuid,
	"qty_on_hand" numeric(14,3) DEFAULT '0' NOT NULL,
	"avg_cost" numeric(14,4) DEFAULT '0' NOT NULL,
	"floor_qty" numeric(14,3) DEFAULT '0' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_balances_pkey" PRIMARY KEY("outlet_id","item_id"),
	CONSTRAINT "stock_balances_floor_check" CHECK ("qty_on_hand" >= "floor_qty")
);
--> statement-breakpoint
CREATE TABLE "stock_count_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"stock_count_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"expected_qty" numeric(14,3) NOT NULL,
	"counted_qty" numeric(14,3),
	"variance_qty" numeric(14,3),
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_counts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"count_date" date NOT NULL,
	"frequency" "count_frequency" NOT NULL,
	"blind_count" boolean DEFAULT false NOT NULL,
	"status" "count_status" DEFAULT 'DRAFT'::"count_status" NOT NULL,
	"submitted_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"source_type" text NOT NULL,
	"source_id" uuid NOT NULL,
	"original_qty" numeric(14,3) NOT NULL,
	"expiry_date" date,
	"unit_cost" numeric(14,4) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"type" "movement_type" NOT NULL,
	"qty_base" numeric(14,3) NOT NULL,
	"unit_cost" numeric(14,4) NOT NULL,
	"occurred_on" date NOT NULL,
	"source_type" text NOT NULL,
	"source_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"reverses_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_qty_nonzero" CHECK ("qty_base" <> 0)
);
--> statement-breakpoint
CREATE TABLE "stock_snapshots_daily" (
	"outlet_id" uuid,
	"item_id" uuid,
	"snapshot_date" date,
	"opening_qty" numeric(14,3) NOT NULL,
	"closing_qty" numeric(14,3) NOT NULL,
	"avg_cost" numeric(14,4) NOT NULL,
	"value" numeric(14,2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_snapshots_daily_pkey" PRIMARY KEY("outlet_id","item_id","snapshot_date")
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"name" varchar(180) NOT NULL,
	"phone" varchar(24),
	"gstin" varchar(15),
	"payment_terms" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfer_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"transfer_id" uuid NOT NULL,
	"from_item_id" uuid NOT NULL,
	"to_item_id" uuid,
	"sent_qty" numeric(14,3) NOT NULL,
	"received_qty" numeric(14,3),
	"unit_cost" numeric(14,4) NOT NULL,
	"expiry_date" date,
	"shortage_reason" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfer_lines_sent_positive" CHECK ("sent_qty" > 0)
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"transfer_no" varchar(40) NOT NULL UNIQUE,
	"from_outlet_id" uuid NOT NULL,
	"to_outlet_id" uuid NOT NULL,
	"outlet_link_id" uuid NOT NULL,
	"status" "transfer_status" DEFAULT 'DRAFT'::"transfer_status" NOT NULL,
	"dispatched_at" timestamp with time zone,
	"responded_at" timestamp with time zone,
	"rejection_reason" text,
	"discrepancy_reason" text,
	"idempotency_key" text NOT NULL UNIQUE,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfers_different_outlets" CHECK ("from_outlet_id" <> "to_outlet_id")
);
--> statement-breakpoint
CREATE TABLE "two_factors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"username" varchar(100),
	"email" varchar(320) NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"platform_admin" boolean DEFAULT false NOT NULL,
	"status" "user_status" DEFAULT 'ACTIVE'::"user_status" NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wastage_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"qty_base" numeric(14,3) NOT NULL,
	"reason" "wastage_reason" NOT NULL,
	"note" text,
	"photo_key" text,
	"cost_snapshot" numeric(14,4) NOT NULL,
	"status" "document_status" DEFAULT 'DRAFT'::"document_status" NOT NULL,
	"occurred_on" date NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wastage_qty_positive" CHECK ("qty_base" > 0)
);
--> statement-breakpoint
CREATE INDEX "accounts_user_idx" ON "accounts" ("user_id");--> statement-breakpoint
CREATE INDEX "audit_log_outlet_date_idx" ON "audit_log" ("outlet_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "item_links_pair_unique" ON "item_links" ("outlet_link_id","item_a_id","item_b_id");--> statement-breakpoint
CREATE UNIQUE INDEX "item_units_item_unit_unique" ON "item_units" ("item_id","unit");--> statement-breakpoint
CREATE UNIQUE INDEX "items_outlet_code_unique" ON "items" ("outlet_id","code");--> statement-breakpoint
CREATE INDEX "items_outlet_name_idx" ON "items" ("outlet_id","name");--> statement-breakpoint
CREATE INDEX "memberships_outlet_idx" ON "memberships" ("outlet_id");--> statement-breakpoint
CREATE INDEX "notifications_user_unread_idx" ON "notifications" ("user_id","read_at");--> statement-breakpoint
CREATE UNIQUE INDEX "outlet_links_pair_unique" ON "outlet_links" ("outlet_a_id","outlet_b_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchases_supplier_invoice_unique" ON "purchases" ("outlet_id","supplier_id","invoice_no");--> statement-breakpoint
CREATE INDEX "purchases_outlet_date_idx" ON "purchases" ("outlet_id","invoice_date");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_count_lines_item_unique" ON "stock_count_lines" ("stock_count_id","item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_counts_outlet_date_unique" ON "stock_counts" ("outlet_id","count_date");--> statement-breakpoint
CREATE INDEX "stock_lots_expiry_idx" ON "stock_lots" ("outlet_id","expiry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_movements_idempotency_unique" ON "stock_movements" ("outlet_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "stock_movements_item_date_idx" ON "stock_movements" ("outlet_id","item_id","occurred_on");--> statement-breakpoint
CREATE INDEX "suppliers_outlet_name_idx" ON "suppliers" ("outlet_id","name");--> statement-breakpoint
CREATE INDEX "transfers_from_status_idx" ON "transfers" ("from_outlet_id","status");--> statement-breakpoint
CREATE INDEX "transfers_to_status_idx" ON "transfers" ("to_outlet_id","status");--> statement-breakpoint
CREATE INDEX "two_factors_user_idx" ON "two_factors" ("user_id");--> statement-breakpoint
CREATE INDEX "wastage_outlet_date_idx" ON "wastage_entries" ("outlet_id","occurred_on");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "adjustments" ADD CONSTRAINT "adjustments_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "adjustments" ADD CONSTRAINT "adjustments_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "adjustments" ADD CONSTRAINT "adjustments_approved_by_users_id_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "adjustments" ADD CONSTRAINT "adjustments_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "alert_state" ADD CONSTRAINT "alert_state_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "alert_state" ADD CONSTRAINT "alert_state_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "item_links" ADD CONSTRAINT "item_links_outlet_link_id_outlet_links_id_fkey" FOREIGN KEY ("outlet_link_id") REFERENCES "outlet_links"("id");--> statement-breakpoint
ALTER TABLE "item_links" ADD CONSTRAINT "item_links_item_a_id_items_id_fkey" FOREIGN KEY ("item_a_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "item_links" ADD CONSTRAINT "item_links_item_b_id_items_id_fkey" FOREIGN KEY ("item_b_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "item_links" ADD CONSTRAINT "item_links_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "item_units" ADD CONSTRAINT "item_units_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "item_units" ADD CONSTRAINT "item_units_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "item_units" ADD CONSTRAINT "item_units_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "outlet_links" ADD CONSTRAINT "outlet_links_outlet_a_id_outlets_id_fkey" FOREIGN KEY ("outlet_a_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "outlet_links" ADD CONSTRAINT "outlet_links_outlet_b_id_outlets_id_fkey" FOREIGN KEY ("outlet_b_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "outlet_links" ADD CONSTRAINT "outlet_links_requested_by_users_id_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "outlet_links" ADD CONSTRAINT "outlet_links_responded_by_users_id_fkey" FOREIGN KEY ("responded_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "outlet_settings" ADD CONSTRAINT "outlet_settings_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "outlet_settings" ADD CONSTRAINT "outlet_settings_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "outlets" ADD CONSTRAINT "outlets_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_purchase_id_purchases_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_item_unit_id_item_units_id_fkey" FOREIGN KEY ("item_unit_id") REFERENCES "item_units"("id");--> statement-breakpoint
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_id_suppliers_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id");--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "stock_count_lines" ADD CONSTRAINT "stock_count_lines_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_count_lines" ADD CONSTRAINT "stock_count_lines_stock_count_id_stock_counts_id_fkey" FOREIGN KEY ("stock_count_id") REFERENCES "stock_counts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stock_count_lines" ADD CONSTRAINT "stock_count_lines_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "stock_count_lines" ADD CONSTRAINT "stock_count_lines_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_counts" ADD CONSTRAINT "stock_counts_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" ADD CONSTRAINT "stock_snapshots_daily_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "stock_snapshots_daily" ADD CONSTRAINT "stock_snapshots_daily_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_transfer_id_transfers_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "transfers"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_from_item_id_items_id_fkey" FOREIGN KEY ("from_item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_to_item_id_items_id_fkey" FOREIGN KEY ("to_item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "transfer_lines" ADD CONSTRAINT "transfer_lines_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_outlet_id_outlets_id_fkey" FOREIGN KEY ("from_outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_to_outlet_id_outlets_id_fkey" FOREIGN KEY ("to_outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_outlet_link_id_outlet_links_id_fkey" FOREIGN KEY ("outlet_link_id") REFERENCES "outlet_links"("id");--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "two_factors" ADD CONSTRAINT "two_factors_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD CONSTRAINT "wastage_entries_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD CONSTRAINT "wastage_entries_item_id_items_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id");--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD CONSTRAINT "wastage_entries_approved_by_users_id_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "wastage_entries" ADD CONSTRAINT "wastage_entries_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "app_private";
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app_private"."can_access_outlet"(target_outlet uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
    OR target_outlet = ANY(
      string_to_array(
        COALESCE(NULLIF(current_setting('app.outlet_ids', true), ''), '00000000-0000-0000-0000-000000000000'),
        ','
      )::uuid[]
    );
$$;
--> statement-breakpoint
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'adjustments', 'alert_state', 'audit_log', 'idempotency_keys', 'item_units',
    'items', 'memberships', 'notifications', 'outlet_settings', 'purchase_lines',
    'purchases', 'stock_balances', 'stock_count_lines', 'stock_counts', 'stock_lots',
    'stock_movements', 'stock_snapshots_daily', 'suppliers', 'wastage_entries'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id))',
      table_name || '_tenant_policy', table_name
    );
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "outlets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "outlets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "outlets_tenant_policy" ON "outlets" FOR ALL
USING ("app_private"."can_access_outlet"("id"))
WITH CHECK ("app_private"."can_access_outlet"("id"));
--> statement-breakpoint
ALTER TABLE "outlet_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "outlet_links" FORCE ROW LEVEL SECURITY;
CREATE POLICY "outlet_links_tenant_policy" ON "outlet_links" FOR ALL
USING ("app_private"."can_access_outlet"("outlet_a_id") OR "app_private"."can_access_outlet"("outlet_b_id"))
WITH CHECK ("app_private"."can_access_outlet"("outlet_a_id") OR "app_private"."can_access_outlet"("outlet_b_id"));
--> statement-breakpoint
ALTER TABLE "transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transfers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfers_tenant_policy" ON "transfers" FOR ALL
USING ("app_private"."can_access_outlet"("from_outlet_id") OR "app_private"."can_access_outlet"("to_outlet_id"))
WITH CHECK ("app_private"."can_access_outlet"("from_outlet_id") OR "app_private"."can_access_outlet"("to_outlet_id"));
--> statement-breakpoint
ALTER TABLE "transfer_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transfer_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_lines_tenant_policy" ON "transfer_lines" FOR ALL
USING (EXISTS (SELECT 1 FROM "transfers" t WHERE t."id" = "transfer_id"))
WITH CHECK (EXISTS (SELECT 1 FROM "transfers" t WHERE t."id" = "transfer_id"));
