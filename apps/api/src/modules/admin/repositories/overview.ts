import { eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, outlets, users } from "@outlett/database/schema";

export function getAdminOverview() {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const outletRows = await tx.select({ id: outlets.id, name: outlets.name, slug: outlets.slug, outletCode: outlets.outletCode, status: outlets.status }).from(outlets).orderBy(outlets.name);
    const [{ count: userCount }] = await tx.select({ count: sql<number>`count(*)::int` })
      .from(users).where(eq(users.platformAdmin, false));
    const [{ count: membershipCount }] = await tx.select({ count: sql<number>`count(*)::int` }).from(memberships);
    return { outlets: outletRows, userCount, membershipCount };
  });
}
