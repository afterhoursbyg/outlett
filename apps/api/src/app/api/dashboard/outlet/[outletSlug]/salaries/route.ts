import { loadSalariesData } from "@/server/dashboard/outlet/salaries";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadSalariesData(await params, searchRecord(request)));
}
