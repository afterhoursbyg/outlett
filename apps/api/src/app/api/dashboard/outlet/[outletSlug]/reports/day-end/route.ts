import { loadDayEndData } from "@/server/dashboard/outlet/reports-day-end";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadDayEndData(await params, searchRecord(request)));
}
