import { missing } from "../../../server/http";

import { findReport } from "@core/lib/report-catalog";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { runBillingReport } from "../services/billing-reports";

import { searchRecord } from "../../../server/search";
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export async function loadReportData(routeParams: { outletSlug: string; report: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug, report: key } = params;
  const sp = searchParams;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["reports:read"]);
  const report = findReport(key);
  if (!report) missing();
  const result = await runBillingReport(ctx, key, one(sp.from), one(sp.to));
  return { report, subOutlet, outletSlug, result };
}

export type ReportData = Awaited<ReturnType<typeof loadReportData>>;
