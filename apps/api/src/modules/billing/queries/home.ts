import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, outlets, subOutlets, users } from "@outlett/database/schema";
import { BILLING_APP_ROLES, canUseBillingApp, effectiveBillingPermissions, type BillingAppMode } from "@outlett/auth/billing-permissions";
import { getCurrentSession } from "../../auth/session";

export async function loadBillingHome(mode: BillingAppMode) {
  const session = await getCurrentSession();
  if (!session) return { destination: "/sign-in" };

  const eligible = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    return tx.select({ slug: outlets.slug, role: memberships.role, billingPermissions: memberships.billingPermissions })
      .from(memberships)
      .innerJoin(outlets, eq(memberships.outletId, outlets.id))
      .innerJoin(users, eq(memberships.userId, users.id))
      .innerJoin(subOutlets, and(eq(subOutlets.id, memberships.subOutletId), eq(subOutlets.outletId, outlets.id)))
      .where(and(
        eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"),
        inArray(memberships.role, ["STAFF", BILLING_APP_ROLES[mode]]), eq(users.status, "ACTIVE"),
        eq(outlets.status, "ACTIVE"), eq(subOutlets.active, true), eq(subOutlets.outletStock, false),
      ))
      .orderBy(asc(memberships.createdAt), asc(outlets.slug));
  });
  const membership = eligible.find(({ role, billingPermissions }) => canUseBillingApp(role, effectiveBillingPermissions(role, billingPermissions), mode));
  return { destination: membership ? `/outlet/${membership.slug}` : "/no-access" };
}
