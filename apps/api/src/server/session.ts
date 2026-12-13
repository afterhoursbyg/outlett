import { and, asc, eq, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { authHeaders } from "./frontend-proxy";


import { db } from "@outlett/database";
import { memberships, outlets, subOutlets, users } from "@outlett/database/schema";
import { auth } from "@outlett/auth/auth";
import { effectiveBillingPermissions } from "@outlett/auth/billing-permissions";
import type { RequestContext } from "@outlett/auth/context";
import { canAny, isSubOutletRole, type AppRole, type Permission } from "@outlett/auth/permissions";

export class AccessError extends Error {
  constructor(public readonly status: number, message: string, public readonly destination?: string) {
    super(message);
  }
}

export async function getCurrentSession() {
  return auth.api.getSession({ headers: authHeaders(await headers()) });
}

export async function requireSession() {
  const session = await getCurrentSession();
  if (!session) throw new AccessError(401, "Please sign in.", "/sign-in");
  return session;
}

export async function requirePlatformAdmin() {
  const session = await requireSession();
  const [user] = await db.select({ platformAdmin: users.platformAdmin, status: users.status }).from(users).where(eq(users.id, session.user.id)).limit(1);
  if (!user?.platformAdmin || user.status !== "ACTIVE") throw new AccessError(401, "Please sign in.", "/sign-in");
  return session;
}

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

export async function requireOutletAccess(outletSlug: string) {
  const session = await requireSession();
  const access = await getOutletAccess(session.user.id, outletSlug);
  if (!access || access.membershipStatus !== "ACTIVE" || access.outletStatus !== "ACTIVE") throw new AccessError(401, "Please sign in.", "/sign-in");
  return { session, access };
}

export type OutletAccess = {
  outletId: string;
  outletName: string;
  outletCode: string;
  outletSlug: string;
  role: AppRole;
};

export type SubOutletOption = { id: string; name: string; productStock: boolean; outletStock: boolean };

/** Cookie that remembers which sub-outlet a browser is working in, per outlet. */
export const subOutletCookie = (outletId: string) => `outlett_sub_${outletId}`;

/**
 * Loads the caller's membership for the outlet in the URL (re-read from the
 * database on every request) and builds the service context, including the
 * current sub-outlet. Platform admins can open any active outlet; their
 * writes still require a reason.
 */
export async function requireOutletContext(outletSlug: string, scope: "selected" | "outlet-stock" = "selected"): Promise<{ session: Awaited<ReturnType<typeof requireSession>>; access: OutletAccess; ctx: RequestContext; subOutlets: SubOutletOption[]; subOutlet: SubOutletOption; outletStock: SubOutletOption }> {
  const session = await requireSession();
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [user] = await tx.select({ platformAdmin: users.platformAdmin, status: users.status }).from(users).where(eq(users.id, session.user.id)).limit(1);
    if (!user || user.status !== "ACTIVE") return null;
    const [outlet] = await tx.select({ id: outlets.id, name: outlets.name, code: outlets.outletCode, slug: outlets.slug, status: outlets.status }).from(outlets).where(eq(outlets.slug, outletSlug)).limit(1);
    if (!outlet || outlet.status !== "ACTIVE") return null;
    const memberRows = await tx.select({ outletId: memberships.outletId, role: memberships.role, subOutletId: memberships.subOutletId, billingPermissions: memberships.billingPermissions }).from(memberships).innerJoin(outlets, eq(memberships.outletId, outlets.id)).where(and(eq(memberships.userId, session.user.id), eq(memberships.status, "ACTIVE"), eq(outlets.status, "ACTIVE")));
    const here = memberRows.find((row) => row.outletId === outlet.id);
    if (!here && !user.platformAdmin) return null;
    const subs = await tx.select({ id: subOutlets.id, name: subOutlets.name, productStock: subOutlets.productStockEnabled, outletStock: subOutlets.outletStock }).from(subOutlets).where(and(eq(subOutlets.outletId, outlet.id), eq(subOutlets.active, true))).orderBy(asc(subOutlets.createdAt), asc(sql`lower(${subOutlets.name})`));
    return { outlet, role: (here?.role ?? "PLATFORM_ADMIN") as AppRole, assignedSubOutletId: here?.subOutletId ?? null, billing: here ? effectiveBillingPermissions(here.role, here.billingPermissions) : [], allowed: memberRows.map((row) => row.outletId), platformAdmin: user.platformAdmin && !here, subs };
  });
  if (!result) throw new AccessError(401, "Please sign in.", "/sign-in");
  if (result.subs.length === 0) throw new Error(`Outlet ${result.outlet.code} has no active sub-outlet.`);

  const [h, jar] = await Promise.all([headers(), cookies()]);
  const remembered = jar.get(subOutletCookie(result.outlet.id))?.value;
  const outletStock = result.subs.find((s) => s.outletStock);
  const main = result.subs.find((s) => !s.outletStock && s.name.toLowerCase() === "main sub outlet") ?? result.subs.find((s) => !s.outletStock);
  if (!outletStock || !main) throw new Error(`Outlet ${result.outlet.code} is missing a stock location.`);
  // Billers, waiters and staff are locked to the one sub-outlet they are assigned to:
  // it is the only one they can see or switch to, and Outlet Store is off limits.
  const locked = isSubOutletRole(result.role);
  let subs = result.subs;
  let subOutlet = scope === "outlet-stock" ? outletStock : result.subs.find((s) => s.id === remembered) ?? main;
  if (locked) {
    const assigned = result.subs.find((s) => s.id === result.assignedSubOutletId && !s.outletStock);
    if (!assigned || scope === "outlet-stock") throw new AccessError(404, "Page not found.");
    subs = [assigned];
    subOutlet = assigned;
  }

  const access: OutletAccess = { outletId: result.outlet.id, outletName: result.outlet.name, outletCode: result.outlet.code, outletSlug: result.outlet.slug, role: result.role };
  const ctx: RequestContext = {
    userId: session.user.id,
    outletId: result.outlet.id,
    subOutletId: subOutlet.id,
    role: result.role,
    allowedOutletIds: result.platformAdmin ? [result.outlet.id] : result.allowed,
    isPlatformAdmin: result.platformAdmin,
    billingPermissions: result.billing,
    ipAddress: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined,
    userAgent: h.get("user-agent") ?? undefined,
  };
  return { session, access, ctx, subOutlets: subs, subOutlet, outletStock };
}

/**
 * Page guard: the page does not exist for roles without any of these
 * permissions. Mirrors the sidebar, so typing a URL never opens a page the
 * menu hides (for example prices for quantity-only roles).
 */
export function requirePermission(role: AppRole, needed: readonly Permission[]) {
  if (!canAny(role, needed)) throw new AccessError(404, "Page not found.");
}
