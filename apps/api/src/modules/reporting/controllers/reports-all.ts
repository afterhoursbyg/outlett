import { loadOtherReportsData } from "../queries/reports-all";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadOtherReportsData(params));
}
