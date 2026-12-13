import { loadBillerAppData } from "@/server/dashboard/outlet/biller-app";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadBillerAppData(await params, searchRecord(request)));
}
