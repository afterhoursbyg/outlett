import { findActiveOutletByCode } from "../../outlets/services/outlet-code";
import { ADMIN_OUTLET_CODE, outletCodeSchema } from "@outlett/validators/accounts";
import { and, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, outlets, subOutlets, users } from "@outlett/database/schema";
import { getCurrentSession } from "../session";
import { canUseBillingApp, effectiveBillingPermissions, type BillingAppMode } from "@outlett/auth/billing-permissions";

const genericOutletError = "We could not continue with those details.";

export async function checkOutletCode(rawCode: string) {
  const code = rawCode.trim();
  if (code === ADMIN_OUTLET_CODE || !outletCodeSchema.safeParse(code).success) return { ok: false as const, message: genericOutletError };

  const row = await findActiveOutletByCode(code);
  if (!row) return { ok: false as const, message: genericOutletError };
  return { ok: true as const, code: row.code, name: row.name };
}

export async function resolveSignedInDestination(rawCode: string, mode: BillingAppMode) {
  const session = await getCurrentSession();
  if (!session) return { ok: false as const, message: genericOutletError };
  const code = rawCode.trim();

  if (code === ADMIN_OUTLET_CODE || !outletCodeSchema.safeParse(code).success) return { ok: false as const, message: genericOutletError };

  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ status: users.status }).from(users).where(eq(users.id, session.user.id)).limit(1);
    if (!user || user.status !== "ACTIVE") return null;
    const [access] = await tx.select({ slug: outlets.slug, outletId: outlets.id, role: memberships.role, subOutletId: memberships.subOutletId, billingPermissions: memberships.billingPermissions }).from(memberships).innerJoin(outlets, eq(memberships.outletId, outlets.id)).where(and(eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"), eq(outlets.outletCode, code), eq(outlets.status, "ACTIVE"))).limit(1);
    if (!access) return null;
    if (!canUseBillingApp(access.role, effectiveBillingPermissions(access.role, access.billingPermissions), mode)) {
      return { error: `Ask an outlet owner to grant you ${mode === "captain" ? "Captain" : "Billing"} access in Dashboard → Billing.` };
    }
    const [assigned] = access.subOutletId ? await tx.select({ id: subOutlets.id }).from(subOutlets).where(and(eq(subOutlets.id, access.subOutletId), eq(subOutlets.outletId, access.outletId), eq(subOutlets.active, true), eq(subOutlets.outletStock, false))).limit(1) : [];
    if (!assigned) return { error: "Ask an outlet owner to assign you to an active sub-outlet." };
    return { destination: `/outlet/${access.slug}` };
  });

  if (result?.error) return { ok: false as const, message: result.error };
  return result?.destination ? { ok: true as const, destination: result.destination } : { ok: false as const, message: genericOutletError };
}
