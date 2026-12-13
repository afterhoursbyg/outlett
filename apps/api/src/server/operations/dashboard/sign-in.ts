import { and, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, outlets, subOutlets, users } from "@outlett/database/schema";
import { getCurrentSession } from "../../session";
import { isSubOutletRole } from "@outlett/auth/permissions";

const genericOutletError = "We could not continue with those details.";

export async function checkOutletCode(rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (code === (process.env.BOOTSTRAP_ADMIN_OUTLET_ID?.trim().toUpperCase() || "ADMIN")) return { ok: true as const, code, name: "Platform administration" };

  const row = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [found] = await tx.select({ name: outlets.name, code: outlets.outletCode }).from(outlets).where(and(eq(outlets.outletCode, code), eq(outlets.status, "ACTIVE"))).limit(1);
    return found;
  });
  if (!row) return { ok: false as const, message: genericOutletError };
  return { ok: true as const, code: row.code, name: row.name };
}

export async function resolveSignedInDestination(rawCode: string) {
  const session = await getCurrentSession();
  if (!session) return { ok: false as const, message: genericOutletError };
  const code = rawCode.trim().toUpperCase();

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ platformAdmin: users.platformAdmin, status: users.status }).from(users).where(eq(users.id, session.user.id)).limit(1);
    if (!user || user.status !== "ACTIVE") return null;
    if (code === (process.env.BOOTSTRAP_ADMIN_OUTLET_ID?.trim().toUpperCase() || "ADMIN")) return user.platformAdmin ? { destination: "/admin" } : null;

    const [access] = await tx.select({ slug: outlets.slug, role: memberships.role, subOutletId: memberships.subOutletId }).from(memberships).innerJoin(outlets, eq(memberships.outletId, outlets.id)).where(and(eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"), eq(outlets.outletCode, code), eq(outlets.status, "ACTIVE"))).limit(1);
    if (!access) return null;
    // Billers, waiters and staff can only work in their assigned sub-outlet, so it must exist and be active.
    if (isSubOutletRole(access.role)) {
      const [assigned] = access.subOutletId ? await tx.select({ id: subOutlets.id }).from(subOutlets).where(and(eq(subOutlets.id, access.subOutletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).limit(1) : [];
      if (!assigned) return { error: "You are not assigned to an active sub-outlet yet. Ask an owner to assign you on the Team page." };
    }
    return { destination: `/outlet/${access.slug}` };
  });

  if (result?.error) return { ok: false as const, message: result.error };
  return result?.destination ? { ok: true as const, destination: result.destination } : { ok: false as const, message: genericOutletError };
}
