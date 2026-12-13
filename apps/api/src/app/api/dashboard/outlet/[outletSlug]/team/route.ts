import { loadTeamData } from "@/server/dashboard/outlet/team";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadTeamData(await params, searchRecord(request)));
}
