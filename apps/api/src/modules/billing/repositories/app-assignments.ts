import { and, asc, eq, sql } from "drizzle-orm";

import { effectiveBillingPermissions, type BillingRole } from "@outlett/auth/billing-permissions";
import { db } from "@outlett/database";
import { billingAppAssignments, memberships, outlets, subOutlets, users } from "@outlett/database/schema";

export async function findBillingAppAssignment(
  userId: string,
  role: BillingRole,
  outlet: { slug?: string; code?: string } = {},
) {
  const rows = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    return tx.select({
      outletId: outlets.id,
      outletName: outlets.name,
      outletCode: outlets.outletCode,
      outletSlug: outlets.slug,
      subOutlet: {
        id: subOutlets.id, name: subOutlets.name, dineInEnabled: subOutlets.dineInEnabled, pickupEnabled: subOutlets.pickupEnabled, deliveryEnabled: subOutlets.deliveryEnabled, liveViewEnabled: subOutlets.liveViewEnabled,
        outletStock: subOutlets.outletStock, productStock: subOutlets.productStockEnabled,
      },
      pinHash: billingAppAssignments.pinHash,
      storedPermissions: billingAppAssignments.permissions,
    })
      .from(billingAppAssignments)
      .innerJoin(memberships, and(eq(memberships.outletId, billingAppAssignments.outletId), eq(memberships.userId, billingAppAssignments.userId)))
      .innerJoin(users, eq(users.id, memberships.userId))
      .innerJoin(outlets, eq(outlets.id, memberships.outletId))
      .innerJoin(subOutlets, and(eq(subOutlets.id, billingAppAssignments.subOutletId), eq(subOutlets.outletId, outlets.id)))
      .where(and(
        eq(billingAppAssignments.userId, userId), eq(billingAppAssignments.role, role),
        eq(memberships.status, "ACTIVE"), eq(users.status, "ACTIVE"), eq(users.platformAdmin, false),
        eq(outlets.status, "ACTIVE"), eq(subOutlets.active, true), eq(subOutlets.outletStock, false),
        role === "WAITER" ? eq(subOutlets.dineInEnabled, true) : undefined,
        outlet.slug === undefined ? undefined : eq(outlets.slug, outlet.slug),
        outlet.code === undefined ? undefined : eq(outlets.outletCode, outlet.code),
      ))
      .orderBy(asc(memberships.createdAt), asc(outlets.slug));
  });
  return rows.map(({ storedPermissions, ...assignment }) => ({
    ...assignment, billingPermissions: effectiveBillingPermissions(role, storedPermissions),
  })).find(({ billingPermissions }) => billingPermissions.length > 0);
}
