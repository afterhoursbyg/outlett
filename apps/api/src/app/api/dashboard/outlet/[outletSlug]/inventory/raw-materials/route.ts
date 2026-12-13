import { loadItemCatalogData } from "@/server/dashboard/outlet/inventory-item-catalog";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadItemCatalogData(await params, searchRecord(request), "RAW_MATERIAL"));
}
