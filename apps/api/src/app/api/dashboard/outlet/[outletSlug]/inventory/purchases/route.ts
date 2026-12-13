import { loadPurchasesData } from "@/server/dashboard/outlet/inventory-purchases";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadPurchasesData(await params, searchRecord(request)));
}
