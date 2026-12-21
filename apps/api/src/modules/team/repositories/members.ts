import { and, asc, eq, sql } from "drizzle-orm";

import { withOutlet } from "@outlett/database/with-outlet";
import { memberships, subOutlets, users } from "@outlett/database/schema";

import type { RequestContext } from "@outlett/auth/context";

export function getTeamMembers(ctx: RequestContext) {
  return withOutlet(ctx, async (tx) => {
    const members = await tx.select({ id: users.id, name: users.name, username: users.displayUsername, email: sql<string | null>`case when ${memberships.role} = 'OWNER' then ${users.email} end`, role: memberships.role, subOutletId: memberships.subOutletId, subOutletName: subOutlets.name, userStatus: users.status, platformAdmin: users.platformAdmin }).from(memberships).innerJoin(users, eq(memberships.userId, users.id)).leftJoin(subOutlets, and(eq(subOutlets.id, memberships.subOutletId), eq(subOutlets.outletId, memberships.outletId))).where(and(eq(memberships.outletId, ctx.outletId), eq(memberships.status, "ACTIVE")));
    // Where billers, waiters and staff can be assigned: active sub-outlets, never Outlet Store.
    const locations = await tx.select({ id: subOutlets.id, name: subOutlets.name }).from(subOutlets).where(and(eq(subOutlets.outletId, ctx.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).orderBy(asc(subOutlets.createdAt), asc(sql`lower(${subOutlets.name})`));
    return { members, locations };
  });
}
