import { loadReportData } from "../queries/reports-all-report";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string; report: string } }) {
  return respond(async () => loadReportData(params, searchRecord(request)));
}
