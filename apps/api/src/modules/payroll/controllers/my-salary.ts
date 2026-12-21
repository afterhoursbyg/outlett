import { loadMySalaryData } from "../queries/my-salary";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadMySalaryData(params, searchRecord(request)));
}
