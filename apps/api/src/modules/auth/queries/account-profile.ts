import { and, asc, eq, sql } from "drizzle-orm";
import { redirectTo } from "../../../server/http";

import { db } from "@outlett/database";
import { memberships, outlets, users } from "@outlett/database/schema";

import { isPinUser } from "@outlett/auth/pin";
import { requireSession } from "../session";

export async function loadProfileData() {
  const session = await requireSession();
  const [user] = await db.select({ platformAdmin: users.platformAdmin }).from(users).where(eq(users.id, session.user.id)).limit(1);
  const platformAdmin = user?.platformAdmin ?? false;
  // Members see the profile inside their outlet so the sidebar stays visible.
  const [home] = platformAdmin ? [] : await db.transaction(async (tx) => {
    // Discover the signed-in user's memberships before an outlet scope is known.
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    return tx.select({ slug: outlets.slug })
      .from(memberships)
      .innerJoin(outlets, eq(memberships.outletId, outlets.id))
      .where(and(
        eq(memberships.userId, session.user.id),
        eq(memberships.status, "ACTIVE"),
        eq(outlets.status, "ACTIVE"),
      ))
      .orderBy(asc(outlets.name))
      .limit(1);
  });
  if (home) redirectTo(`/outlet/${home.slug}/profile`);
  const pin = await isPinUser(session.user.id);
  return { session: { user: { name: session.user.name, email: session.user.email } }, pin, platformAdmin };
}

export type ProfileData = Awaited<ReturnType<typeof loadProfileData>>;
