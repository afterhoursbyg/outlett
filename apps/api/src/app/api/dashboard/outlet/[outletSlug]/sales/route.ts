import { loadSalesData } from "@/server/dashboard/outlet/sales";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadSalesData(await params, searchRecord(request)));
}
