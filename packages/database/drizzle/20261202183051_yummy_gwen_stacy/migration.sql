CREATE TABLE "salary_advances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"month" date NOT NULL,
	"amount" numeric(14,2) NOT NULL,
	"payment_method" "payment_method" NOT NULL,
	"paid_on" date NOT NULL,
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salary_advances_amount_positive" CHECK ("amount" > 0)
);
--> statement-breakpoint
CREATE INDEX "salary_advances_user_month_idx" ON "salary_advances" ("outlet_id","user_id","month");--> statement-breakpoint
ALTER TABLE "salary_advances" ADD CONSTRAINT "salary_advances_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "salary_advances" ADD CONSTRAINT "salary_advances_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "salary_advances" ADD CONSTRAINT "salary_advances_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "salary_advances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "salary_advances" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "salary_advances_tenant_policy" ON "salary_advances" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
