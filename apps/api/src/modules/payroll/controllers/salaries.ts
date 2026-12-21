import { loadSalariesData } from "../queries/salaries";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadSalariesData(params, searchRecord(request)));
}
