import { loadStockData } from "../queries/inventory-stock";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadStockData(params, searchRecord(request)));
}
