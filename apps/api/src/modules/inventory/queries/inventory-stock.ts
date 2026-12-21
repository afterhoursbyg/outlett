import { parseList, type ListSpec } from "@core/lib/list-params";

import { can } from "@outlett/auth/permissions";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listItems } from "../services/items";
import { listMyPendingIssues } from "../services/transfers";
import { searchRecord } from "../../../server/search";
const stockSpec = {
  sorts: ["name", "code", "category", "onHand", "alert", "avgCost", "value", "status"],
  defaultSort: "name",
  filters: { status: ["LOW", "OUT", "OK", "INACTIVE"] },
} as const satisfies ListSpec;

export async function loadStockData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const sp = searchParams;
  const state = parseList(sp, stockSpec);
  const { q } = state;
  const status = state.filters.status || "ALL";
  const { ctx, subOutlet, outletStock } = await requireOutletContext(outletSlug);
  requirePermission(ctx.role, ["stock:read"]);
  // Billers, waiters and staff see quantities only: no costs, amounts or stock value.
  const showCost = can(ctx.role, "stock:cost");
  if (!showCost && (state.sort === "avgCost" || state.sort === "value")) state.sort = "name";
  // Raw materials and products are stocked separately; products only where the owner turned that on.
  // Purchases land in Outlet Store, which lists the whole catalog. A sub-outlet
  // only lists what has been issued to it (it has a stock balance there).
  const [items, waitingForMe] = await Promise.all([listItems(ctx), listMyPendingIssues(ctx)]);
  const listed = showCost ? items : items.map((item) => ({ ...item, avgCost: "0", value: "0" }));
  return { listed, subOutlet, sp, status, q, showCost, state, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, outletSlug, waitingForMe, outletStock };
}

export type StockData = Awaited<ReturnType<typeof loadStockData>>;
