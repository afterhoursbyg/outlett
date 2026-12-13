import { loadTransfersData } from "@/server/dashboard/outlet/inventory-transfers";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadTransfersData(await params, searchRecord(request)));
}
