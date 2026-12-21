import { loadTransfersData } from "../queries/inventory-transfers";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadTransfersData(params, searchRecord(request)));
}
