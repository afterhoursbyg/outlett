import { authorizeRead } from "@outlett/auth/context";
import { todayIST } from "@core/lib/format";
import { respond } from "../../../server/http";
import { requireOutletContext } from "../../auth/session";
import { readSalesRange } from "../../billing/schemas/sales-range";
import { getSalesSummary, listDashboardOrders } from "../../billing/services/billing";
import type { SalesDateRange } from "@outlett/types/billing";

async function loadDashboardOrders(outletSlug: string, range: SalesDateRange) {
  const { ctx, subOutlet } = await requireOutletContext(outletSlug);
  authorizeRead(ctx, "sale:read");
  if (subOutlet.outletStock) return { view: "restricted" as const, location: subOutlet.name };
  const today = todayIST();
  const firstDay = new Date(`${today}T00:00:00Z`);
  firstDay.setUTCDate(firstDay.getUTCDate() - 14);
  const [orders, trend] = await Promise.all([
    listDashboardOrders(ctx, range),
    getSalesSummary(ctx, { from: firstDay.toISOString().slice(0, 10), to: today }),
  ]);
  return { view: "main" as const, outletSlug, location: subOutlet.name, range, orders, trend };
}

export type DashboardOrdersData = Awaited<ReturnType<typeof loadDashboardOrders>>;

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(() => loadDashboardOrders(params.outletSlug, readSalesRange(request)));
}
