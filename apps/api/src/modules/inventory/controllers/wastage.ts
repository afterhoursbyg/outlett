import { loadWastageData } from "../queries/inventory-wastage";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadWastageData(params, searchRecord(request)));
}
