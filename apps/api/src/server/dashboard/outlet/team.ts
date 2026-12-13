import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, subOutlets, users } from "@outlett/database/schema";

import { requireOutletAccess, requirePermission } from "../../session";

import { searchRecord } from "../search";

export async function loadTeamData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const { access } = await requireOutletAccess(outletSlug);
  requirePermission(access.role, ["staff:manage"]);
  const { members, locations } = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
    const members = await tx.select({ id: users.id, name: users.name, username: users.displayUsername, email: users.email, role: memberships.role, subOutletId: memberships.subOutletId, subOutletName: subOutlets.name, userStatus: users.status }).from(memberships).innerJoin(users, eq(memberships.userId, users.id)).leftJoin(subOutlets, eq(subOutlets.id, memberships.subOutletId)).where(and(eq(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE")));
    // Where billers, waiters and staff can be assigned: active sub-outlets, never Outlet Store.
    const locations = await tx.select({ id: subOutlets.id, name: subOutlets.name }).from(subOutlets).where(and(eq(subOutlets.outletId, access.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).orderBy(asc(subOutlets.createdAt), asc(sql`lower(${subOutlets.name})`));
    return { members, locations };
  });
  return { locations, sp, members, access, outletSlug };
}

export type TeamData = Awaited<ReturnType<typeof loadTeamData>>;
