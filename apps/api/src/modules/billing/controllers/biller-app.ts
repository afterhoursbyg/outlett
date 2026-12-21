import { loadBillerAppData } from "../queries/biller-app";
import { searchRecord } from "../../../server/search";
import { respond } from "../../../server/http";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadBillerAppData(params, searchRecord(request)));
}
