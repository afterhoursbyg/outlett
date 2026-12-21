import { redirectTo } from "../../../server/http";

import { parseList, type ListSpec } from "@core/lib/list-params";

import { requireOutletContext, requirePermission } from "../../auth/session";
import { listCategories, listUnits } from "../services/catalog";
import { listItems } from "../services/items";
import { searchRecord } from "../../../server/search";
const catalogSpec = {
  sorts: ["code", "name", "category", "unit", "alert", "par", "onHand", "value", "status"],
  defaultSort: "code",
  filters: { state: ["active", "inactive"] },
} as const satisfies ListSpec;

export type CatalogKind = "RAW_MATERIAL" | "PRODUCT";

const copy = {
  RAW_MATERIAL: { path: "raw-materials", singular: "raw material", plural: "Raw materials", prefix: "RM", blurb: "raw material master", panel: "Stock, purchases and wastage for it all use its base unit." },
  PRODUCT: { path: "products", singular: "product", plural: "Products", prefix: "P", blurb: "Finished goods: just a name, unit, stock count and amount. They are kept in the sub-outlets, never in Outlet Store, and move between sub-outlets from Transfers.", panel: "Stock, purchases, wastage and transfers between sub-outlets for it all use its base unit." },
} as const;

export async function loadItemCatalogData(routeParams: { outletSlug: string }, query: ReturnType<typeof searchRecord>, kind: CatalogKind) {
  const params = routeParams;
  const searchParams = query;
  const c = copy[kind];
  const { outletSlug } = params;
  const sp = searchParams;
  const state = parseList(sp, catalogSpec);
  const { q } = state;
  const category = typeof sp.category === "string" ? sp.category : "";
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);
  if (kind === "PRODUCT" && !subOutlet.productStock) redirectTo(`/outlet/${outletSlug}#inventory`);
  const [all, categoryRows, unitRows] = await Promise.all([listItems(ctx, { kind }), listCategories(ctx), listUnits(ctx)]);
  return { ctx: { role: ctx.role, isPlatformAdmin: ctx.isPlatformAdmin, userId: ctx.userId }, access, categoryRows, unitRows, all, category, state, q, kind, c, outletSlug };
}

export type ItemCatalogData = Awaited<ReturnType<typeof loadItemCatalogData>>;
