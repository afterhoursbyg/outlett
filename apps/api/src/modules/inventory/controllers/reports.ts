import { loadReportsData } from "../queries/inventory-reports";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadReportsData(params, searchRecord(request)));
}
