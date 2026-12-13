import { sql } from "drizzle-orm";

import { db } from "@outlett/database";


type OutletScope = {
  userId: string;
  outletId: string;
  allowedOutletIds: readonly string[];
  isPlatformAdmin: boolean;
};

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Runs `fn` in one transaction with the row-level-security settings for the
 * caller. Settings are transaction-local, so this is safe with pooled connections.
 */
export function withOutlet<T>(ctx: Pick<OutletScope, "allowedOutletIds" | "isPlatformAdmin">, fn: (tx: Tx) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.outlet_ids', ${ctx.allowedOutletIds.join(",")}, true)`);
    await tx.execute(sql`select set_config('app.is_platform_admin', ${ctx.isPlatformAdmin ? "true" : "false"}, true)`);
    return fn(tx);
  });
}
