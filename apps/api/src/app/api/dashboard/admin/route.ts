import { loadAdminData } from "@/server/dashboard/admin";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request) {
  return respond(async () => loadAdminData(searchRecord(request)));
}
