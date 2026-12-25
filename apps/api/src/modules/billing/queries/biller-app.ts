import { and, asc, eq, sql } from "drizzle-orm";

import { withOutlet } from "@outlett/database/with-outlet";
import { billingAppAssignments, memberships, subOutlets, users } from "@outlett/database/schema";

import { requireOutletContext, requirePermission } from "../../auth/session";

import { searchRecord } from "../../../server/search";
const TABS = [
  { key: "billers", label: "Biller", role: "BILLER" },
  { key: "waiters", label: "Captain", role: "WAITER" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export async function loadBillerAppData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const { access, ctx, subOutlets: locations } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["staff:manage", "item:write"]);
  const tab: TabKey = TABS.find((t) => t.key === sp.tab)?.key ?? "billers";
  const base = `/outlet/${outletSlug}`;
  const isOwner = access.role === "OWNER";

  const { people, staff } = await withOutlet(ctx, async (tx) => {
    const people = await tx.select({
      id: users.id, name: users.name, email: users.email, username: users.displayUsername,
      role: billingAppAssignments.role, dashboardRole: memberships.role, status: users.status,
      subOutletName: subOutlets.name, subOutletActive: subOutlets.active, billingPermissions: billingAppAssignments.permissions,
    })
      .from(billingAppAssignments)
      .innerJoin(memberships, and(eq(memberships.outletId, billingAppAssignments.outletId), eq(memberships.userId, billingAppAssignments.userId)))
      .innerJoin(users, eq(memberships.userId, users.id))
      .innerJoin(subOutlets, and(eq(subOutlets.id, billingAppAssignments.subOutletId), eq(subOutlets.outletId, memberships.outletId)))
      .where(and(eq(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE"), eq(users.platformAdmin, false)))
      .orderBy(asc(sql`lower(${users.name})`));
    const staff = isOwner ? await tx
      .select({ id: users.id, name: users.name, username: users.displayUsername, role: memberships.role, subOutletId: memberships.subOutletId })
      .from(memberships).innerJoin(users, eq(memberships.userId, users.id))
      .where(and(eq(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE"),
        eq(users.status, "ACTIVE"), eq(users.platformAdmin, false)))
      .orderBy(asc(sql`lower(${users.name})`), asc(users.id)) : [];
    return { people, staff };
  });
  return { tab, people, staff, locations: locations.filter((location) => !location.outletStock), outletSlug, base, isOwner };
}

export type BillerAppData = Awaited<ReturnType<typeof loadBillerAppData>>;
