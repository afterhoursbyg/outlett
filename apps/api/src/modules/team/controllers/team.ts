import { loadTeamData } from "../queries/team";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadTeamData(params, searchRecord(request)));
}
