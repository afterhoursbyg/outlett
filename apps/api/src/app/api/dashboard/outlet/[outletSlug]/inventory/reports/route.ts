import { loadReportsData } from "@/server/dashboard/outlet/inventory-reports";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadReportsData(await params, searchRecord(request)));
}
