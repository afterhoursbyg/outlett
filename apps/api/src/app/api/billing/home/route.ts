import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, outlets, subOutlets, users } from "@outlett/database/schema";
import { BILLING_APP_ROLES, effectiveBillingPermissions } from "@outlett/auth/billing-permissions";
import { billingModeFromRequest } from "@/server/context";
import { respond } from "@/server/http";
import { getCurrentSession } from "@/server/session";

export async function GET(request: Request) {
  return respond(async () => {
    const mode = billingModeFromRequest(request);
    const session = await getCurrentSession();
    if (!session) return { destination: "/sign-in" };

    const eligible = await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
      return tx.select({ slug: outlets.slug, billingPermissions: memberships.billingPermissions })
        .from(memberships)
        .innerJoin(outlets, eq(memberships.outletId, outlets.id))
        .innerJoin(users, eq(memberships.userId, users.id))
        .innerJoin(subOutlets, and(eq(subOutlets.id, memberships.subOutletId), eq(subOutlets.outletId, outlets.id)))
        .where(and(
          eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"),
          eq(memberships.role, BILLING_APP_ROLES[mode]), eq(users.status, "ACTIVE"),
          eq(outlets.status, "ACTIVE"), eq(subOutlets.active, true), eq(subOutlets.outletStock, false),
        ))
        .orderBy(asc(memberships.createdAt), asc(outlets.slug));
    });
    const membership = eligible.find(({ billingPermissions }) => effectiveBillingPermissions(BILLING_APP_ROLES[mode], billingPermissions).length > 0);
    return { destination: membership ? `/outlet/${membership.slug}` : "/no-access" };
  });
}
