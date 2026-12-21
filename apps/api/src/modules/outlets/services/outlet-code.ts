import { randomInt } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { outlets } from "@outlett/database/schema";
import type { Tx } from "@outlett/database/with-outlet";
import { ServiceError } from "@outlett/auth/context";

const FIRST_CODE = 100_000;
const LAST_CODE = 999_999;

/** Allocate and insert the outlet in the same transaction as this lock. */
export async function nextOutletCode(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('outlet-code'))`);
  const { rows } = await tx.execute<{ outlet_code: string }>(sql`
    select outlet_code from outlets where outlet_code ~ '^[1-9][0-9]{5}$'`);
  const taken = new Set(rows.map(({ outlet_code }) => Number(outlet_code)));

  const available = LAST_CODE - FIRST_CODE + 1 - taken.size;
  if (available === 0) throw new ServiceError("Every six-digit Outlet ID is already in use.");

  // Pick a position in the unused codes, skipping occupied numbers in order.
  let code = FIRST_CODE + randomInt(available);
  for (const occupied of [...taken].sort((a, b) => a - b)) {
    if (occupied > code) break;
    code++;
  }
  return String(code);
}

export async function findActiveOutletByCode(code: string) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.is_platform_admin', 'true', true)`);
    const [outlet] = await tx.select({ name: outlets.name, code: outlets.outletCode })
      .from(outlets).where(and(eq(outlets.outletCode, code), eq(outlets.status, "ACTIVE"))).limit(1);
    return outlet;
  });
}
