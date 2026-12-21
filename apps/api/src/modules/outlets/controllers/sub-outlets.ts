import { loadSubOutletsData } from "../queries/sub-outlets";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadSubOutletsData(params));
}
