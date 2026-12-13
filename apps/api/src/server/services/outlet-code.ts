import { sql } from "drizzle-orm";

import type { Tx } from "@outlett/database/with-outlet";

/** Outlet IDs are handed out from here upwards: 1001, 1002, 1003… */
export const FIRST_OUTLET_ID = 1001;

/**
 * The Outlet ID for a new outlet: the lowest unused number from 1001 up.
 * Call inside the transaction that inserts the outlet. The transaction-level
 * advisory lock means two outlets created at the same moment never get the
 * same number (the unique index on outlet_code is the final safety net).
 */
export async function nextOutletCode(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('outlet-code'))`);
  const res = await tx.execute<{ code: string }>(sql`
    select (min(c) + 1)::text as code from (
      select ${FIRST_OUTLET_ID - 1}::bigint as c
      union all
      select outlet_code::bigint from outlets where outlet_code ~ '^[0-9]{4,10}$' and outlet_code::bigint >= ${FIRST_OUTLET_ID}
    ) taken
    where not exists (select 1 from outlets o where o.outlet_code = (taken.c + 1)::text)`);
  return res.rows[0].code;
}
