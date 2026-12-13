import { loadStockData } from "@/server/dashboard/outlet/inventory-stock";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadStockData(await params, searchRecord(request)));
}
