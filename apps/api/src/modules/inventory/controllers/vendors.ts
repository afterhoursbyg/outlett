import { loadVendorsData } from "../queries/inventory-vendors";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadVendorsData(params, searchRecord(request)));
}
