import { getOutletAccess } from "./repositories/outlet-access";
import { and, asc, eq, sql } from "drizzle-orm";
import { requestCookie, requestHeaders, setResponseCookie } from "../../server/request-context";


import { db } from "@outlett/database";
import { memberships, outlets, subOutlets, users } from "@outlett/database/schema";
import { cookieNamespace, requestAuthOrigin, secureCookies } from "@outlett/auth/origins";
import { authForHeaders } from "@outlett/auth/auth";
import { effectiveBillingPermissions } from "@outlett/auth/billing-permissions";
import type { RequestContext } from "@outlett/auth/context";
import { canAny, isSubOutletRole, type AppRole, type Permission } from "@outlett/auth/permissions";
import { clientIp } from "../../server/client-ip";
import { ApiProblem } from "../../server/errors";

class AccessError extends ApiProblem {}

export async function getCurrentSession() {
  const headers = requestHeaders();
  const session = await authForHeaders(headers).api.getSession({ headers });
  return session?.user.status === "ACTIVE" ? session : null;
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

export type SubOutletOption = { id: string; name: string; productStock: boolean; outletStock: boolean; dineInEnabled: boolean };

/** Remember the selection separately for each frontend and outlet. */
function subOutletCookie(requestHeaders: Headers, outletId: string) {
  return `${cookieNamespace(requestAuthOrigin(requestHeaders))}.sub_${outletId}`;
}

export function rememberSubOutlet(outletId: string, subOutletId: string) {
  setResponseCookie(subOutletCookie(requestHeaders(), outletId), subOutletId, {
    httpOnly: true, sameSite: "lax", secure: secureCookies, path: "/", maxAge: 365 * 24 * 60 * 60 * 1_000,
  });
}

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
    const [here] = await tx.select({ role: memberships.role, subOutletId: memberships.subOutletId, billingPermissions: memberships.billingPermissions })
      .from(memberships).where(and(eq(memberships.userId, session.user.id), eq(memberships.outletId, outlet.id), eq(memberships.status, "ACTIVE")));
    if (!here && !user.platformAdmin) return null;
    const subs = await tx.select({ id: subOutlets.id, name: subOutlets.name, productStock: subOutlets.productStockEnabled, outletStock: subOutlets.outletStock, dineInEnabled: subOutlets.dineInEnabled }).from(subOutlets).where(and(eq(subOutlets.outletId, outlet.id), eq(subOutlets.active, true))).orderBy(asc(subOutlets.createdAt), asc(sql`lower(${subOutlets.name})`));
    return { outlet, role: (here?.role ?? "PLATFORM_ADMIN") as AppRole, assignedSubOutletId: here?.subOutletId ?? null, billing: here ? effectiveBillingPermissions(here.role, here.billingPermissions) : [], platformAdmin: user.platformAdmin && !here, subs };
  });
  if (!result) throw new AccessError(401, "Please sign in.", "/sign-in");
  if (result.subs.length === 0) throw new Error(`Outlet ${result.outlet.code} has no active sub-outlet.`);

  const h = requestHeaders();
  const remembered = requestCookie(subOutletCookie(h, result.outlet.id));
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
    allowedOutletIds: [result.outlet.id],
    isPlatformAdmin: result.platformAdmin,
    billingPermissions: result.billing,
    ipAddress: clientIp(h),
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
