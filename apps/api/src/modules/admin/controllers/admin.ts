import { loadAdminData } from "../queries/admin";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request) {
  return respond(async () => loadAdminData(searchRecord(request)));
}
