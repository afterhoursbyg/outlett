import { and, asc, eq } from "drizzle-orm";
import { redirectTo } from "../http";

import { db } from "@outlett/database";
import { memberships, outlets } from "@outlett/database/schema";

import { isPinUser } from "@outlett/auth/pin";
import { requireSession } from "../session";

export async function loadProfileData() {
  const session = await requireSession();
  // Members see the profile inside their outlet so the sidebar stays visible.
  const [home] = await db.select({ slug: outlets.slug }).from(memberships).innerJoin(outlets, eq(memberships.outletId, outlets.id)).where(and(eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"), eq(outlets.status, "ACTIVE"))).orderBy(asc(outlets.name)).limit(1);
  if (home) redirectTo(`/outlet/${home.slug}/profile`);
  const pin = await isPinUser(session.user.id);
  return { session: { user: { name: session.user.name, email: session.user.email } }, pin };
}

export type ProfileData = Awaited<ReturnType<typeof loadProfileData>>;
