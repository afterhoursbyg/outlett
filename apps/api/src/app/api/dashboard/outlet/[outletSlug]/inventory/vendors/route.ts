import { loadVendorsData } from "@/server/dashboard/outlet/inventory-vendors";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadVendorsData(await params, searchRecord(request)));
}
