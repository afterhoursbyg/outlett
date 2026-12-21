import { loadPurchasesData } from "../queries/inventory-purchases";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadPurchasesData(params, searchRecord(request)));
}
