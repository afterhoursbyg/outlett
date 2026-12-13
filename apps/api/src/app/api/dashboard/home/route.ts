import { and, eq, sql } from "drizzle-orm";



import { db } from "@outlett/database";
import { memberships, outlets, users } from "@outlett/database/schema";
import { getCurrentSession } from "../../../../server/session";



export async function GET() {
  const session = await getCurrentSession();
  if (!session) return Response.json({ destination: "/sign-in" });

  const destination = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ platformAdmin: users.platformAdmin }).from(users).where(eq(users.id, session.user.id)).limit(1);
    if (user?.platformAdmin) return "/admin";
    const [membership] = await tx.select({ slug: outlets.slug }).from(memberships).innerJoin(outlets, eq(memberships.outletId, outlets.id)).where(and(eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"), eq(outlets.status, "ACTIVE"))).limit(1);
    return membership ? `/outlet/${membership.slug}` : "/sign-in";
  });
  return Response.json({ destination }, { headers: { "Cache-Control": "no-store" } });
}
