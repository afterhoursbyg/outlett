
import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeRead, ServiceError, type RequestContext } from "@outlett/auth/context";
import { findReport, type ReportDef } from "@core/lib/report-catalog";
import { queries, readBillingReport, readDayEnd, type DayEnd, type ReportRow } from "../repositories/billing-reports";

export type { DayEnd, ReportRow } from "../repositories/billing-reports";
export type ReportResult = { report: ReportDef; from: string; to: string; rows: ReportRow[]; /** True when the result was cut at the row limit. */ truncated: boolean };


const LIMIT = 5000;

/** Runs one catalog report for a date range (today when no dates are given). */
export async function runBillingReport(ctx: RequestContext, key: string, from?: string, to?: string): Promise<ReportResult> {
  authorizeRead(ctx, "reports:read");
  const report = findReport(key);
  const query = queries[key];
  if (!report || !query) throw new ServiceError("That report does not exist.");
  return withOutlet(ctx, async (tx) => {
    const r = await readBillingReport(tx, ctx, query, from, to, LIMIT + 1);
    const { rows } = r;
    return { report, from: r.from, to: r.to, rows: rows.slice(0, LIMIT), truncated: rows.length > LIMIT };
  });
}

/** Everything an owner checks when the day closes, for one sub-outlet and one business day. */
export async function getDayEnd(ctx: RequestContext, date?: string): Promise<DayEnd> {
  authorizeRead(ctx, "reports:read");
  return withOutlet(ctx, (tx) => readDayEnd(tx, ctx, date));
}
