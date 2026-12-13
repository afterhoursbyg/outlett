import { loadReportData } from "@/server/dashboard/outlet/reports-all-report";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string; report: string }> }) {
  return respond(async () => loadReportData(await params, searchRecord(request)));
}
