import { parseList, type ListSpec } from "@core/lib/list-params";

import { requireOutletContext, requirePermission } from "../../auth/session";
import { listItems } from "../services/items";
import { listSuppliers } from "../services/suppliers";
import { searchRecord } from "../../../server/search";
const vendorSpec = {
  sorts: ["name"],
  defaultSort: "name",
  filters: { state: ["active", "archived"] },
} as const satisfies ListSpec;

export async function loadVendorsData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>) {
  const params = routeParams;
  const searchParams = query;
  const { outletSlug } = params;
  const state = parseList(searchParams, vendorSpec);
  const { access, ctx } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["supplier:write", "supplier:read"]);
  const [rows, items] = await Promise.all([listSuppliers(ctx), listItems(ctx, { activeOnly: true })]);
  return { state, rows, ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, items, outletSlug };
}

export type VendorsData = Awaited<ReturnType<typeof loadVendorsData>>;
