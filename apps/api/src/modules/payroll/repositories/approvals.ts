import { and, eq } from "drizzle-orm";
import { memberships } from "@outlett/database/schema";
import type { Tx } from "@outlett/database/with-outlet";

export async function hasActiveAccountant(tx: Tx, outletId: string) {
  const [acc] = await tx.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.outletId, outletId), eq(memberships.role, "ACCOUNTANT"), eq(memberships.status, "ACTIVE"))).limit(1);
  return !!acc;
}
