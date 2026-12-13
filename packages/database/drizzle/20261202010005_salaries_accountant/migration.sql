CREATE TYPE "salary_status" AS ENUM('UNPAID', 'PAID');--> statement-breakpoint
CREATE TABLE "salary_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"month" date NOT NULL,
	"amount_due" numeric(14,2) NOT NULL,
	"status" "salary_status" DEFAULT 'UNPAID'::"salary_status" NOT NULL,
	"settled_amount" numeric(14,2),
	"reason" text,
	"paid_on" date,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "monthly_salary" numeric(14,2);--> statement-breakpoint
ALTER TABLE "memberships" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
-- The Storekeeper and Transfer manager roles are removed; their members become Inventory managers.
UPDATE "memberships" SET "role" = 'INVENTORY_MANAGER' WHERE "role" IN ('STOREKEEPER', 'TRANSFER_MANAGER');--> statement-breakpoint
DROP TYPE "membership_role";--> statement-breakpoint
CREATE TYPE "membership_role" AS ENUM('OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'INVENTORY_MANAGER', 'ACCOUNTANT');--> statement-breakpoint
ALTER TABLE "memberships" ALTER COLUMN "role" SET DATA TYPE "membership_role" USING "role"::"membership_role";--> statement-breakpoint
CREATE UNIQUE INDEX "salary_payments_user_month_unique" ON "salary_payments" ("outlet_id","user_id","month");--> statement-breakpoint
CREATE INDEX "salary_payments_outlet_month_idx" ON "salary_payments" ("outlet_id","month");--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_updated_by_users_id_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id");
ALTER TABLE "salary_payments" ADD CONSTRAINT "salary_payments_reason_check" CHECK ("status" = 'UNPAID' OR "settled_amount" = "amount_due" OR length(btrim(coalesce("reason", ''))) > 0);--> statement-breakpoint
ALTER TABLE "salary_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "salary_payments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "salary_payments_tenant_policy" ON "salary_payments" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
