import { todayIST } from "@core/lib/format";

import { requireOutletContext, requirePermission } from "../../session";
import { getMySalary } from "@outlett/services/salaries";

import { searchRecord } from "../search";

export async function loadMySalaryData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["salary:self"]);
  const months = await getMySalary(ctx, todayIST());
  const { page: requestedPage, size } = searchParams;
  return { requestedPage, size, months, outletSlug };
}

export type MySalaryData = Awaited<ReturnType<typeof loadMySalaryData>>;
