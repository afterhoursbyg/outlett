import { loadDayEndData } from "../queries/reports-day-end";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadDayEndData(params, searchRecord(request)));
}
