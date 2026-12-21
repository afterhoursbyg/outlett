import { parseList } from "@core/lib/list-params";
import { can, canDecideWastage } from "@outlett/auth/permissions";

import { requireOutletContext, requirePermission } from "../../auth/session";
import { listItems } from "../services/items";
import { getOutletSettings } from "../../outlets/services/settings";
import { listPendingWastage, listWastagePage } from "../services/wastage";
import { wastageSpec } from "@core/lib/wastage-list";
import { searchRecord } from "../../../server/search";

export async function loadWastageData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const state = parseList(searchParams, wastageSpec);
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["wastage:write", "wastage:request", "approval:approve"]);
  const showCost = can(access.role, "stock:cost");
  if (!showCost && state.sort === "value") state.sort = "date";
  const [page, pending, items, settings] = await Promise.all([listWastagePage(ctx, state), listPendingWastage(ctx), listItems(ctx, { activeOnly: true }), getOutletSettings(ctx)]);
  const visiblePending = pending.map((row) => showCost || (!ctx.isPlatformAdmin && canDecideWastage(access.role, row.staffRequest)) ? row : { ...row, value: "0" });
  return {
    access,
    ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId },
    state,
    settings: { wastageApprovalThreshold: showCost ? settings?.wastageApprovalThreshold : undefined },
    subOutlet,
    items: showCost ? items : items.map((item) => ({ ...item, avgCost: "0", value: "0" })),
    outletSlug,
    pending: visiblePending,
    page: showCost ? page : { ...page, rows: page.rows.map((row) => ({ ...row, value: "0" })) },
  };
}

export type WastageData = Awaited<ReturnType<typeof loadWastageData>>;
