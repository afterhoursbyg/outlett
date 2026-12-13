ALTER TYPE "membership_role" ADD VALUE 'STAFF';--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "sub_outlet_id" uuid;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_sub_outlet_id_sub_outlets_id_fkey" FOREIGN KEY ("sub_outlet_id") REFERENCES "sub_outlets"("id");--> statement-breakpoint
-- Cashiers and waiters now work in one sub-outlet. Existing ones start in the
-- outlet's Main Sub Outlet (or its oldest sub-outlet); an owner can move them.
SELECT set_config('app.is_platform_admin', 'true', true);--> statement-breakpoint
UPDATE memberships m SET sub_outlet_id = (
  SELECT s.id FROM sub_outlets s
  WHERE s.outlet_id = m.outlet_id AND NOT s.outlet_stock AND s.active
  ORDER BY lower(s.name) = 'main sub outlet' DESC, s.created_at, s.id
  LIMIT 1
) WHERE m.role IN ('CASHIER', 'WAITER') AND m.sub_outlet_id IS NULL;
