import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, subOutlets, users } from "@outlett/database/schema";

import { can } from "@outlett/auth/permissions";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listTables } from "../services/billing";

import { searchRecord } from "../../../server/search";
const TABS = [
  { key: "billers", label: "Biller", role: "BILLER" },
  { key: "waiters", label: "Waiter / Captain", role: "WAITER" },
  { key: "tables", label: "Tables" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export async function loadBillerAppData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["staff:manage", "item:write"]);
  const tab: TabKey = TABS.find((t) => t.key === sp.tab)?.key ?? "billers";
  const base = `/outlet/${outletSlug}`;
  const isOwner = access.role === "OWNER";
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "item:write");

  const { people, staff } = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${access.outletId}, true)`);
    const people = await tx
      .select({ id: users.id, name: users.name, email: users.email, username: users.displayUsername, role: memberships.role, status: users.status, subOutletName: subOutlets.name, subOutletActive: subOutlets.active, billingPermissions: memberships.billingPermissions })
      .from(memberships).innerJoin(users, eq(memberships.userId, users.id))
      .leftJoin(subOutlets, and(eq(subOutlets.id, memberships.subOutletId), eq(subOutlets.outletId, memberships.outletId), eq(subOutlets.outletStock, false)))
      .where(and(eq(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE"), inArray(memberships.role, ["BILLER", "WAITER"])))
      .orderBy(asc(sql`lower(${users.name})`));
    const staff = isOwner && tab !== "tables" ? await tx
      .select({ id: users.id, name: users.name, username: users.displayUsername, subOutletName: subOutlets.name })
      .from(memberships).innerJoin(users, eq(memberships.userId, users.id))
      .innerJoin(subOutlets, and(eq(subOutlets.id, memberships.subOutletId), eq(subOutlets.outletId, memberships.outletId)))
      .where(and(
        eq(memberships.outletId, access.outletId), eq(memberships.status, "ACTIVE"), eq(memberships.role, "STAFF"),
        eq(users.status, "ACTIVE"), eq(users.platformAdmin, false), eq(subOutlets.active, true), eq(subOutlets.outletStock, false),
      ))
      .orderBy(asc(sql`lower(${users.name})`), asc(users.id)) : [];
    return { people, staff };
  });
  const tables = tab === "tables" && !subOutlet.outletStock ? await listTables(ctx) : [];
  return { tab, people, staff, outletSlug, base, isOwner, subOutlet, tables, canWrite };
}

export type BillerAppData = Awaited<ReturnType<typeof loadBillerAppData>>;
