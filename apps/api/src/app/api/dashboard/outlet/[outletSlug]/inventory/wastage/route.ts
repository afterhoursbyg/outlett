import { loadWastageData } from "@/server/dashboard/outlet/inventory-wastage";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadWastageData(await params, searchRecord(request)));
}
