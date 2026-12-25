CREATE TABLE "billing_app_assignments" (
	"outlet_id" uuid,
	"user_id" uuid,
	"role" text,
	"sub_outlet_id" uuid NOT NULL,
	"permissions" text[] NOT NULL,
	CONSTRAINT "billing_app_assignments_pkey" PRIMARY KEY("outlet_id","user_id","role"),
	CONSTRAINT "billing_app_assignments_role_check" CHECK ("role" in ('BILLER', 'WAITER'))
);
--> statement-breakpoint
ALTER TABLE "sub_outlets" ADD CONSTRAINT "sub_outlets_outlet_id_id_unique" UNIQUE("outlet_id","id");--> statement-breakpoint
CREATE INDEX "billing_app_assignments_user_role_idx" ON "billing_app_assignments" ("user_id","role");--> statement-breakpoint
ALTER TABLE "billing_app_assignments" ADD CONSTRAINT "billing_app_assignments_membership_fk" FOREIGN KEY ("user_id","outlet_id") REFERENCES "memberships"("user_id","outlet_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing_app_assignments" ADD CONSTRAINT "billing_app_assignments_location_fk" FOREIGN KEY ("outlet_id","sub_outlet_id") REFERENCES "sub_outlets"("outlet_id","id") ON DELETE CASCADE;
--> statement-breakpoint
SELECT set_config('app.is_platform_admin', 'true', true);
--> statement-breakpoint
-- Preserve standalone access for current Billers, Captains, and legacy Staff.
INSERT INTO "billing_app_assignments" ("outlet_id", "user_id", "role", "sub_outlet_id", "permissions")
SELECT m.outlet_id, m.user_id, app.role, m.sub_outlet_id, m.billing_permissions
FROM memberships m
JOIN users u ON u.id = m.user_id AND NOT u.platform_admin
JOIN sub_outlets s ON s.id = m.sub_outlet_id AND s.outlet_id = m.outlet_id AND NOT s.outlet_stock
CROSS JOIN (VALUES ('BILLER'), ('WAITER')) AS app(role)
WHERE m.status = 'ACTIVE'
  AND (m.role::text = app.role OR m.role = 'STAFF')
  AND cardinality(m.billing_permissions) > 0;
--> statement-breakpoint
ALTER TABLE "billing_app_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "billing_app_assignments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "billing_app_assignments_tenant_policy" ON "billing_app_assignments" FOR ALL USING (app_private.can_access_outlet(outlet_id)) WITH CHECK (app_private.can_access_outlet(outlet_id));
