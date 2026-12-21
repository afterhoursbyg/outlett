import { todayIST } from "@core/lib/format";
import { can } from "@outlett/auth/permissions";
import { monthSchema } from "@outlett/validators/salaries";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listSaleRequests, listSales } from "../services/sales";

import { searchRecord } from "../../../server/search";
function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function loadSalesData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["sale:read", "sale:approve"]);

  const today = todayIST();
  const thisMonth = today.slice(0, 7);
  const requested = monthSchema.safeParse(sp.month).data ?? thisMonth;
  const month = requested > thisMonth ? thisMonth : requested;
  const store = subOutlet.outletStock;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "sale:write") && !store;
  const canApprove = !ctx.isPlatformAdmin && can(access.role, "sale:approve");

  // The form knows this month and last month, so picking a saved day shows its figures.
  const [shown, requests, recent, previous] = await Promise.all([
    store ? Promise.resolve(null) : listSales(ctx, month),
    listSaleRequests(ctx),
    store || month === thisMonth ? Promise.resolve(null) : listSales(ctx, thisMonth),
    store ? Promise.resolve(null) : listSales(ctx, addMonths(thisMonth, -1)),
  ]);
  return { month, thisMonth, shown, recent, previous, today, store, subOutlet, requests, canApprove, outletSlug, canWrite };
}

export type SalesData = Awaited<ReturnType<typeof loadSalesData>>;
