import { redirectTo } from "../../../server/http";

import { todayIST } from "@core/lib/format";

import { requireOutletContext } from "../../auth/session";
import { can } from "@outlett/auth/permissions";
import { getSalesSummary } from "../../billing/services/billing";
import type { SalesDateRange } from "@outlett/types/billing";
import { getOutletDashboard } from "../services/dashboard";
import { getInventoryInsights } from "../../inventory/services/inventory-insights";
import { getSalarySummary, payrollMonths } from "../../payroll/services/salaries";
import { getMonthlyOutletIssues } from "../../inventory/services/transfers";

export async function loadOutletDashboardData(routeParams: { outletSlug: string }, salesRange: SalesDateRange) {
  const params = routeParams;
  const { outletSlug } = params;
  const { session, access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  const base = `/outlet/${outletSlug}`;
  const showSalaries = can(access.role, "salary:manage");
  const salaryMonth = payrollMonths(todayIST())[0];

  // The accountant's dashboard shows the payroll position.
  if (can(access.role, "salary:approve") && !can(access.role, "reports:read")) {
    const salary = await getSalarySummary(ctx, salaryMonth);
    return { view: "restricted" as const, session: { user: { name: session.user.name, email: session.user.email } }, access, salary, salaryMonth, base };
  }

  if (!can(access.role, "reports:read") && !can(access.role, "stock:cost")) {
    const start = can(access.role, "stock:read") ? "inventory/stock" : "inventory/purchases";
    redirectTo(`/outlet/${outletSlug}/${start}`);
  }
  const showBills = can(access.role, "sale:read");
  const [d, salary, issues, bills, inventoryInsights] = await Promise.all([
    getOutletDashboard(ctx),
    showSalaries ? getSalarySummary(ctx, salaryMonth) : null,
    getMonthlyOutletIssues(ctx),
    showBills && !subOutlet.outletStock ? getSalesSummary(ctx, salesRange) : null,
    can(access.role, "stock:cost") ? getInventoryInsights(ctx) : null,
  ]);
  return { view: "main" as const, d, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, base, salary, salaryMonth, subOutlet, session: { user: { name: session.user.name, email: session.user.email } }, showBills, bills, outletSlug, issues, inventoryInsights };
}

export type OutletDashboardData = Awaited<ReturnType<typeof loadOutletDashboardData>>;
