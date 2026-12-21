import { todayIST } from "@core/lib/format";

import { parseList, type ListSpec } from "@core/lib/list-params";

import { requireOutletContext, requirePermission } from "../../auth/session";
import { listSalaries, listSalaryRequests, payrollMonths, salaryApprovalRequired } from "../services/salaries";
import { monthSchema } from "@outlett/validators/salaries";
import { searchRecord } from "../../../server/search";
const salarySpec = {
  sorts: ["name", "role", "salary", "advance", "balance", "status"],
  defaultSort: "name",
  filters: { status: ["paid", "unpaid"] },
} as const satisfies ListSpec;

export async function loadSalariesData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const monthParam = sp.month;
  const state = parseList(sp, salarySpec);
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["salary:manage", "salary:approve"]);
  const today = todayIST();
  const months = payrollMonths(today, true);
  const requested = typeof monthParam === "string" && monthSchema.safeParse(monthParam).success ? monthParam : null;
  const month = requested && months.includes(requested) ? requested : months[0];
  const [rows, pending, needsApproval] = await Promise.all([listSalaries(ctx, month), listSalaryRequests(ctx), salaryApprovalRequired(ctx)]);
  return { month, rows, state, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, months, outletSlug, pending, today, needsApproval };
}

export type SalariesData = Awaited<ReturnType<typeof loadSalariesData>>;
