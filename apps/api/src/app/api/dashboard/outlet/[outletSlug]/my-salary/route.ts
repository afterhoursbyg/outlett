import { loadMySalaryData } from "@/server/dashboard/outlet/my-salary";
import { searchRecord } from "@/server/dashboard/search";
import { respond } from "@/server/http";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadMySalaryData(await params, searchRecord(request)));
}
