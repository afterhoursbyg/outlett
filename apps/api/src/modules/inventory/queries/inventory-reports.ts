import { todayIST } from "@core/lib/format";
import { parseList } from "@core/lib/list-params";

import { requireOutletContext, requirePermission } from "../../auth/session";
import { getMovementLedger, getMovementSummary } from "../services/reports";
import { ledgerSpec, movementTypes } from "@core/lib/reports-list";
import { searchRecord } from "../../../server/search";
import { isCalendarDate } from "@outlett/validators/dates";

export async function loadReportsData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const state = parseList(sp, ledgerSpec);
  const today = todayIST();
  const from = isCalendarDate(sp.from) ? sp.from : `${today.slice(0, 8)}01`;
  const to = isCalendarDate(sp.to) ? sp.to : today;
  const type = typeof sp.type === "string" && movementTypes.includes(sp.type) ? sp.type : undefined;
  const { ctx } = await requireOutletContext(outletSlug);
  requirePermission(ctx.role, ["reports:read"]);
  const [ledger, summary] = await Promise.all([getMovementLedger(ctx, { from, to, type }, state), getMovementSummary(ctx, { from, to })]);
  return { state, from, to, type, summary, ledger };
}

export type ReportsData = Awaited<ReturnType<typeof loadReportsData>>;
