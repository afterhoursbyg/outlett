import { loadClosingData } from "../queries/inventory-closing";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadClosingData(params, searchRecord(request)));
}
