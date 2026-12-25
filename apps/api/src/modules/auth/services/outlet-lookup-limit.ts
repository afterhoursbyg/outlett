import { randomInt } from "node:crypto";
import { sql } from "drizzle-orm";

import { db } from "@outlett/database";
import { ApiProblem } from "../../../server/errors";
import { clientIp } from "../../../server/client-ip";

const WINDOW_SECONDS = 5 * 60;

export async function limitOutletLookup(headers: Headers) {
  await limitPublicAttempts(headers, "outlet", 10, "Too many Outlet ID attempts. Wait five minutes and try again.");
}

export async function limitPublicAttempts(headers: Headers, bucket: "outlet" | "sign-in" | "two-factor" | "app-pin" | "app-pin-change", max: number, message: string, userId?: string) {
  const ip = clientIp(headers);
  const key = userId ? sql`${userId}` : ip
    ? sql`encode(sha256(convert_to(network(set_masklen(${ip}::inet,
        case
          when family(${ip}::inet) = 4 then 32
          when ${ip}::inet <<= '::ffff:0:0/96'::inet then 128
          else 64
        end))::text, 'UTF8')), 'hex')`
    : sql`'unknown'`;

  const { rows } = await db.execute<{ attempts: number }>(sql`
    insert into outlet_lookup_limits (key, attempts, expires_at)
    values (${bucket} || ':' || ${key}, 1, now() + make_interval(secs => ${WINDOW_SECONDS}))
    on conflict (key) do update
    set attempts = case when outlet_lookup_limits.expires_at <= now() then 1 else outlet_lookup_limits.attempts + 1 end,
        expires_at = case when outlet_lookup_limits.expires_at <= now() then excluded.expires_at else outlet_lookup_limits.expires_at end
    where outlet_lookup_limits.expires_at <= now() or outlet_lookup_limits.attempts < ${max}
    returning attempts`);

  if (randomInt(100) === 0) await db.execute(sql`delete from outlet_lookup_limits where expires_at <= now()`);
  if (!rows.length) {
    throw new ApiProblem(429, message, undefined, {
      "Retry-After": String(WINDOW_SECONDS),
    });
  }
}
