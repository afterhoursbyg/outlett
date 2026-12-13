import { loadClosingData } from "@/server/dashboard/outlet/inventory-closing";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadClosingData(await params, searchRecord(request)));
}
