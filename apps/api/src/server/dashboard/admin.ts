import { sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { memberships, outlets, users } from "@outlett/database/schema";

import { parseList, type ListSpec } from "@core/lib/list-params";
import { requirePlatformAdmin } from "../session";

import { searchRecord } from "./search";
const adminSpec = {
  sorts: ["name", "code", "status"],
  defaultSort: "name",
  filters: { status: ["ACTIVE", "SUSPENDED", "DISABLED"] },
} as const satisfies ListSpec;

export async function loadAdminData(query: ReturnType<typeof searchRecord>) {
  const searchParams = query;
  const state = parseList(searchParams, adminSpec);
  const session = await requirePlatformAdmin();
  const data = await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const outletRows = await tx.select({ id: outlets.id, name: outlets.name, slug: outlets.slug, outletCode: outlets.outletCode, status: outlets.status }).from(outlets).orderBy(outlets.name);
    const [{ count: userCount }] = await tx.select({ count: sql<number>`count(*)::int` }).from(users);
    const [{ count: membershipCount }] = await tx.select({ count: sql<number>`count(*)::int` }).from(memberships);
    return { outlets: outletRows, userCount, membershipCount };
  });
  return { data, state, session: { user: { name: session.user.name, email: session.user.email } } };
}

export type AdminData = Awaited<ReturnType<typeof loadAdminData>>;
