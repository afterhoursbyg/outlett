CREATE TYPE "sale_request_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TABLE "sale_edit_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"cash" numeric(14,2) NOT NULL,
	"upi" numeric(14,2) NOT NULL,
	"card" numeric(14,2) NOT NULL,
	"other" numeric(14,2) NOT NULL,
	"note" text,
	"status" "sale_request_status" DEFAULT 'PENDING'::"sale_request_status" NOT NULL,
	"requested_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	CONSTRAINT "sale_edit_requests_amounts_not_negative" CHECK ("cash" >= 0 and "upi" >= 0 and "card" >= 0 and "other" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"sub_outlet_id" uuid NOT NULL,
	"sale_date" date NOT NULL,
	"cash" numeric(14,2) DEFAULT '0' NOT NULL,
	"upi" numeric(14,2) DEFAULT '0' NOT NULL,
	"card" numeric(14,2) DEFAULT '0' NOT NULL,
	"other" numeric(14,2) DEFAULT '0' NOT NULL,
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone,
	CONSTRAINT "sales_amounts_not_negative" CHECK ("cash" >= 0 and "upi" >= 0 and "card" >= 0 and "other" >= 0)
);
--> statement-breakpoint
CREATE INDEX "sale_edit_requests_outlet_status_idx" ON "sale_edit_requests" ("outlet_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sale_edit_requests_open_unique" ON "sale_edit_requests" ("sale_id") WHERE "status" = 'PENDING';--> statement-breakpoint
CREATE UNIQUE INDEX "sales_sub_outlet_date_unique" ON "sales" ("sub_outlet_id","sale_date");--> statement-breakpoint
CREATE INDEX "sales_outlet_date_idx" ON "sales" ("outlet_id","sale_date");--> statement-breakpoint
ALTER TABLE "sale_edit_requests" ADD CONSTRAINT "sale_edit_requests_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "sale_edit_requests" ADD CONSTRAINT "sale_edit_requests_sale_id_sales_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sale_edit_requests" ADD CONSTRAINT "sale_edit_requests_requested_by_users_id_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "sale_edit_requests" ADD CONSTRAINT "sale_edit_requests_decided_by_users_id_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id");--> statement-breakpoint
-- Same tenant isolation as every other outlet table: rows are only visible inside their own outlet.
ALTER TABLE "sales" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sales" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "sales_tenant_policy" ON "sales" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));--> statement-breakpoint
ALTER TABLE "sale_edit_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sale_edit_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "sale_edit_requests_tenant_policy" ON "sale_edit_requests" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
