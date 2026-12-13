CREATE TYPE "salary_request_kind" AS ENUM('SALARY_SET', 'ADVANCE_EDIT', 'ADVANCE_DELETE');--> statement-breakpoint
CREATE TYPE "salary_request_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TABLE "salary_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"outlet_id" uuid NOT NULL,
	"kind" "salary_request_kind" NOT NULL,
	"user_id" uuid NOT NULL,
	"advance_id" uuid,
	"month" date,
	"payload" jsonb NOT NULL,
	"snapshot" jsonb NOT NULL,
	"status" "salary_request_status" DEFAULT 'PENDING'::"salary_request_status" NOT NULL,
	"requested_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text
);
--> statement-breakpoint
CREATE INDEX "salary_requests_outlet_status_idx" ON "salary_requests" ("outlet_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "salary_requests_open_unique" ON "salary_requests" ("outlet_id","user_id","kind",coalesce("advance_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "status" = 'PENDING';--> statement-breakpoint
ALTER TABLE "salary_requests" ADD CONSTRAINT "salary_requests_outlet_id_outlets_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id");--> statement-breakpoint
ALTER TABLE "salary_requests" ADD CONSTRAINT "salary_requests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "salary_requests" ADD CONSTRAINT "salary_requests_requested_by_users_id_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "salary_requests" ADD CONSTRAINT "salary_requests_decided_by_users_id_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "salary_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "salary_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "salary_requests_tenant_policy" ON "salary_requests" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
