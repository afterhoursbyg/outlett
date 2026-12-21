import { loadItemCatalogData } from "../queries/inventory-item-catalog";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadItemCatalogData(params, searchRecord(request), "RAW_MATERIAL"));
}
