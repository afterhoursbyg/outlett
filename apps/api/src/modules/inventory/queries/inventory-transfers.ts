import { todayIST } from "@core/lib/format";
import { parseList } from "@core/lib/list-params";

import { can } from "@outlett/auth/permissions";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listItems } from "../services/items";
import { getOutletSettings } from "../../outlets/services/settings";
import { getMonthlyOutletIssues, listIssueReceivers, listOpenTransfers, listPendingReturns, listTransferHistory } from "../services/transfers";
import { transferSpec } from "@core/lib/transfers-list";
import { searchRecord } from "../../../server/search";

export async function loadTransfersData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const state = parseList(searchParams, transferSpec);
  const { access, ctx, subOutlet, subOutlets, outletStock } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["transfer:send", "transfer:accept"]);
  const today = todayIST();
  // Products move between sub-outlets that keep product stock; Outlet Store never holds them.
  const productHere = !subOutlet.outletStock && subOutlet.productStock;
  const admin = ctx.isPlatformAdmin;
  const canSend = !admin && can(access.role, "transfer:send");
  const [open, historyPage, items, settings, issues, localItems, receivers] = await Promise.all([listOpenTransfers(ctx), listTransferHistory(ctx, state), listItems({ ...ctx, subOutletId: outletStock.id }, { activeOnly: true }), getOutletSettings(ctx), getMonthlyOutletIssues(ctx), productHere ? listItems(ctx, { activeOnly: true, kind: "PRODUCT" }) : Promise.resolve([]), canSend ? listIssueReceivers(ctx) : Promise.resolve([])]);
  const returns = canSend ? await listPendingReturns(ctx) : [];
  return { admin, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, subOutlets, subOutlet, open, state, productHere, outletStock, outletSlug, canSend, returns, today, settings: { ...settings }, receivers, items, localItems, issues, historyPage };
}

export type TransfersData = Awaited<ReturnType<typeof loadTransfersData>>;
