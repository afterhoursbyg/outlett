import { and, eq, sql } from "drizzle-orm";
import { db } from "@outlett/database";
import { memberships, outlets } from "@outlett/database/schema";

export async function getOutletAccess(userId: string, outletSlug: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', '00000000-0000-0000-0000-000000000000', true)`);
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [row] = await tx
      .select({
        outletId: outlets.id,
        outletName: outlets.name,
        outletCode: outlets.outletCode,
        outletSlug: outlets.slug,
        outletStatus: outlets.status,
        role: memberships.role,
        membershipStatus: memberships.status,
      })
      .from(memberships)
      .innerJoin(outlets, eq(memberships.outletId, outlets.id))
      .where(and(eq(memberships.userId, userId), eq(outlets.slug, outletSlug)))
      .limit(1);
    return row;
  });
}
