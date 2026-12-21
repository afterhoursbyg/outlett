import { loadUnitsData } from "../queries/inventory-units";
import { respond } from "../../../server/http";

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(async () => loadUnitsData(params));
}
