import { loadSalesData } from "../queries/sales";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadSalesData(params, searchRecord(request)));
}
